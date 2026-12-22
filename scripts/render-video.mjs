// Deterministic Chrome Headless -> FFmpeg pipe renderer (zero intermediate PNGs on disk).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const getArg = (flag, fallback = null) => {
  const i = args.indexOf(flag);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : fallback;
};

const stillFrame = getArg("--still");
const stillsList = getArg("--stills");
const startFrameArg = getArg("--start");
const endFrameArg = getArg("--end");
const outPath = path.resolve(getArg("--out", stillFrame !== null ? "../../05_OUTPUT/previews/demo_preview.png" : stillsList !== null ? "../../06_TEMP/horloger_stills" : "../../05_OUTPUT/previews/demo_test_5s.mp4"));
const maxFramesArg = getArg("--frames");
const useSwiftShader = args.includes("--swiftshader");
const chromePath = getArg("--chrome", "C:/Program Files/Google/Chrome/Application/chrome.exe");

const root = path.resolve(import.meta.dirname, "..");
const distDir = path.join(root, "dist");
const tempProfile = path.resolve(root, "../../06_TEMP/chrome-render-profile");
fs.mkdirSync(stillsList !== null ? outPath : path.dirname(outPath), { recursive: true });
fs.mkdirSync(tempProfile, { recursive: true });

let ffmpegProc = null;
let ffmpegDone = null;
let receivedFrames = 0;
let renderDoneResolve;
const renderDone = new Promise((resolve, reject) => {
  renderDoneResolve = { resolve, reject };
});

const mime = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css" };

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  if (url.pathname !== "/frame") console.log(`[http] ${req.method} ${url.pathname}${url.search}`);

  if (req.method === "GET" && url.pathname === "/driver.js") {
    res.writeHead(200, { "Content-Type": "application/javascript" });
    res.end(`
      (async () => {
        const log = (m) => fetch("/log", { method: "POST", body: String(m) }).catch(() => {});
        await log("driver start");
        const waitReady = () => new Promise((ok, rej) => {
          const check = () => {
            if (window.__l8_errors && window.__l8_errors.length) return rej(new Error(window.__l8_errors.join("\\n")));
            if (window.__L8NOVA__ && window.__L8NOVA__.ready) return ok(window.__L8NOVA__);
            setTimeout(check, 20);
          };
          check();
        });
        const api = await waitReady();
        await log("api ready, frames=" + api.totalFrames);
        const canvas = document.getElementById("l8nova-canvas");
        const toPngBlob = () => new Promise((ok, err) => canvas.toBlob((b) => (b ? ok(b) : err(new Error("toBlob null"))), "image/png"));
        const params = new URLSearchParams(location.search);
        const still = params.get("still");
        const stills = params.get("stills");
        const startF = params.get("start") ? Number(params.get("start")) : 0;
        const endF = params.get("end") ? Number(params.get("end")) : (params.get("frames") ? Number(params.get("frames")) : api.totalFrames);

        if (still !== null) {
          const f = Number(still);
          api.renderFrame(f);
          const blob = await toPngBlob();
          await fetch("/frame?f=" + f + "&still=1", { method: "POST", body: blob });
          await fetch("/done", { method: "POST" });
          return;
        }

        if (stills !== null) {
          for (const fs of stills.split(",").map(Number)) {
            api.renderFrame(fs);
            const blob = await new Promise((ok, err) => canvas.toBlob((b) => (b ? ok(b) : err(new Error("toBlob null"))), "image/jpeg", 0.9));
            await fetch("/frame?f=" + fs + "&stills=1", { method: "POST", body: blob });
          }
          await fetch("/done", { method: "POST" });
          return;
        }

        for (let f = startF; f < endF; f++) {
          api.renderFrame(f);
          const blob = await toPngBlob();
          const r = await fetch("/frame?f=" + f, { method: "POST", body: blob });
          if (!r.ok) throw new Error("Frame upload failed at " + f);
        }
        await fetch("/done", { method: "POST" });
      })().catch(async (err) => {
        await fetch("/error", { method: "POST", body: String(err && err.stack ? err.stack : err) });
      });
    `);
    return;
  }

  if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
    let html = fs.readFileSync(path.join(distDir, "index.html"), "utf8");
    html = html.replace("</body>", `  <script type="module" src="/driver.js"></script>\n  </body>`);
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end(html);
    return;
  }

  if (req.method === "GET") {
    const rel = url.pathname.replace(/^\/+/, "");
    const candidates = [
      path.join(distDir, rel),
      path.join(path.dirname(distDir), "public", rel),
    ];
    for (const filePath of candidates) {
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        res.writeHead(200, { "Content-Type": mime[path.extname(filePath).toLowerCase()] || "application/octet-stream" });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
    }
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  if (req.method === "POST" && url.pathname === "/frame") {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const buf = Buffer.concat(chunks);
      const isStill = url.searchParams.get("still") === "1";
      const isStills = url.searchParams.get("stills") === "1";
      const f = Number(url.searchParams.get("f"));
      if (isStill) {
        fs.writeFileSync(outPath, buf);
        receivedFrames++;
        res.writeHead(200);
        res.end("ok");
        return;
      }
      if (isStills) {
        fs.writeFileSync(path.join(outPath, `still_${String(f).padStart(4, "0")}.jpg`), buf);
        receivedFrames++;
        console.log(`Saved still ${f}`);
        res.writeHead(200);
        res.end("ok");
        return;
      }

      if (!ffmpegProc) {
        ffmpegProc = spawn(
          "ffmpeg",
          [
            "-y",
            "-v",
            "error",
            "-f",
            "image2pipe",
            "-vcodec",
            "png",
            "-framerate",
            "30",
            "-i",
            "-",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-crf",
            "18",
            "-preset",
            "medium",
            "-movflags",
            "+faststart",
            outPath,
          ],
          { stdio: ["pipe", "inherit", "pipe"] }
        );
        let errText = "";
        ffmpegProc.stderr.on("data", (d) => (errText += d.toString()));
        ffmpegDone = new Promise((ok, fail) => {
          ffmpegProc.on("close", (code) => (code === 0 ? ok() : fail(new Error(`ffmpeg exited ${code}: ${errText}`))));
        });
      }

      const ok = ffmpegProc.stdin.write(buf);
      receivedFrames++;
      if (f % 15 === 0) console.log(`Rendered frame ${f}...`);
      if (ok) {
        res.writeHead(200);
        res.end("ok");
      } else {
        ffmpegProc.stdin.once("drain", () => {
          res.writeHead(200);
          res.end("ok");
        });
      }
    });
    return;
  }

  if (req.method === "POST" && url.pathname === "/done") {
    res.writeHead(200);
    res.end("ok");
    renderDoneResolve.resolve();
    return;
  }

  if (req.method === "POST" && url.pathname === "/log") {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      console.log("[browser]", Buffer.concat(chunks).toString());
      res.writeHead(200);
      res.end("ok");
    });
    return;
  }

  if (req.method === "POST" && url.pathname === "/error") {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      res.writeHead(200);
      res.end("ok");
      renderDoneResolve.reject(new Error(Buffer.concat(chunks).toString()));
    });
    return;
  }

  res.writeHead(404);
  res.end();
});

await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const { port } = server.address();
const qs = new URLSearchParams();
if (stillFrame !== null) qs.set("still", stillFrame);
if (stillsList !== null) qs.set("stills", stillsList);
if (startFrameArg !== null) qs.set("start", startFrameArg);
if (endFrameArg !== null) qs.set("end", endFrameArg);
if (maxFramesArg !== null) qs.set("frames", maxFramesArg);
const targetUrl = `http://127.0.0.1:${port}/?${qs.toString()}`;

const chromeArgs = [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu-sandbox",
  "--disable-dev-shm-usage",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  ...(useSwiftShader ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--use-gl=angle", "--use-angle=d3d11"]),
  "--window-size=1080,1920",
  `--user-data-dir=${tempProfile}`,
  "--no-first-run",
  "--no-default-browser-check",
  "--disable-background-networking",
  targetUrl,
];

console.log(`Listening at ${targetUrl}`);
const t0 = Date.now();
const chromeProc = spawn(chromePath, chromeArgs, { stdio: ["ignore", "pipe", "pipe"] });
let chromeErr = "";
chromeProc.stdout.on("data", (d) => console.log("[chrome]", d.toString().trim()));
chromeProc.stderr.on("data", (d) => {
  const s = d.toString();
  chromeErr += s;
});
chromeProc.on("exit", (code, sig) => console.log(`[chrome exit] code=${code} sig=${sig}`));

let failed = false;
try {
  await Promise.race([
    renderDone,
    new Promise((_, rej) => setTimeout(() => rej(new Error(`Render timeout after 1200s. Chrome stderr:\n${chromeErr.slice(-1200)}`)), 3600000)),
  ]);
  if (ffmpegProc) {
    ffmpegProc.stdin.end();
    await ffmpegDone;
  }
  console.log(`Done: ${receivedFrames} frame(s) -> ${outPath} in ${((Date.now() - t0) / 1000).toFixed(2)}s`);
} catch (err) {
  failed = true;
  console.error("[render error]", err && err.message ? err.message : err);
} finally {
  try {
    if (process.platform === "win32" && chromeProc.pid) {
      spawnSync("taskkill", ["/PID", String(chromeProc.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      chromeProc.kill("SIGKILL");
    }
  } catch {}
  try { server.closeAllConnections?.(); server.close(); } catch {}
  try { fs.rmSync(tempProfile, { recursive: true, force: true }); } catch {}
  process.exit(failed ? 1 : 0);
}
