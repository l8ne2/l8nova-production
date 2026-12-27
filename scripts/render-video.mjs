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
const outPath = path.resolve(
  getArg(
    "--out",
    stillFrame !== null
      ? "../../05_OUTPUT/previews/demo_preview.png"
      : stillsList !== null
        ? "../../06_TEMP/horloger_stills"
        : "../../05_OUTPUT/previews/demo_test_5s.mp4"
  )
);
const maxFramesArg = getArg("--frames");
const useSwiftShader = args.includes("--swiftshader");
const useJpeg = args.includes("--jpeg");
const chromePath = getArg("--chrome", "C:/Program Files/Google/Chrome/Application/chrome.exe");

const root = path.resolve(import.meta.dirname, "..");
const distDir = path.join(root, "dist");
const tempProfile = path.resolve(root, "../../06_TEMP/chrome-render-profile");
fs.mkdirSync(stillsList !== null ? outPath : path.dirname(outPath), { recursive: true });
fs.mkdirSync(tempProfile, { recursive: true });

let ffmpegProc = null;
let ffmpegDone = null;
let receivedFrames = 0;
let lastFrameWritten = -1;
let renderDoneResolve;
const renderDone = new Promise((resolve, reject) => {
  renderDoneResolve = { resolve, reject };
});

const mime = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css" };

const safeRespond = (res, status, body = "ok") => {
  if (res.destroyed || res.writableEnded) return;
  try {
    res.writeHead(status);
    res.end(body);
  } catch {}
};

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
        const params = new URLSearchParams(location.search);
        const still = params.get("still");
        const stills = params.get("stills");
        const jpegMode = params.get("jpeg") === "1";
        const startF = params.get("start") ? Number(params.get("start")) : 0;
        const endF = params.get("end") ? Number(params.get("end")) : (params.get("frames") ? Number(params.get("frames")) : api.totalFrames);

        // Convert canvas straight to raw Uint8Array (via dataURL -> atob or blob.arrayBuffer)
        // so Chromium never leaks 150+ Blob handles inside its BlobStorageContext quota.
        const toFrameBytes = async (mimeType, quality) => {
          if (typeof canvas.toDataURL === "function") {
            const dataUrl = quality !== undefined ? canvas.toDataURL(mimeType, quality) : canvas.toDataURL(mimeType);
            const comma = dataUrl.indexOf(",");
            if (comma < 0) throw new Error("toDataURL invalid");
            const bin = atob(dataUrl.slice(comma + 1));
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            return bytes;
          }
          const blob = await new Promise((ok, err) =>
            canvas.toBlob((b) => (b ? ok(b) : err(new Error("toBlob null"))), mimeType, quality)
          );
          const buf = new Uint8Array(await blob.arrayBuffer());
          return buf;
        };

        const postWithRetry = async (target, bytes, label) => {
          const maxRetries = 6;
          for (let attempt = 0; attempt <= maxRetries; attempt++) {
            try {
              const r = await fetch(target, {
                method: "POST",
                headers: { "Content-Type": "application/octet-stream" },
                body: bytes,
                cache: "no-store",
              });
              if (r.ok) return;
              if (attempt === maxRetries) throw new Error(label + " failed HTTP " + r.status + " (" + bytes.byteLength + "B)");
              await log(label + " HTTP " + r.status + " (" + bytes.byteLength + "B), retry " + (attempt + 1));
            } catch (e) {
              if (attempt === maxRetries) {
                throw new Error(
                  label + " failed after " + maxRetries + " retries (" + bytes.byteLength + "B): " + (e && e.message ? e.message : e)
                );
              }
              await log(
                label + " fetch error (" + (e && e.message ? e.message : e) + ", " + bytes.byteLength + "B), retry " + (attempt + 1)
              );
            }
            await new Promise((r) => setTimeout(r, 150 * Math.pow(2, Math.min(attempt, 4))));
          }
        };

        if (still !== null) {
          const f = Number(still);
          api.renderFrame(f);
          const bytes = await toFrameBytes("image/png");
          await postWithRetry("/frame?f=" + f + "&still=1", bytes, "still " + f);
          await fetch("/done", { method: "POST" });
          return;
        }

        if (stills !== null) {
          for (const fs of stills.split(",").map(Number)) {
            api.renderFrame(fs);
            const bytes = await toFrameBytes("image/jpeg", 0.9);
            await postWithRetry("/frame?f=" + fs + "&stills=1", bytes, "still " + fs);
          }
          await fetch("/done", { method: "POST" });
          return;
        }

        for (let f = startF; f < endF; f++) {
          api.renderFrame(f);
          const bytes = jpegMode ? await toFrameBytes("image/jpeg", 0.95) : await toFrameBytes("image/png");
          await postWithRetry("/frame?f=" + f, bytes, "frame " + f);
        }
        await fetch("/done", { method: "POST" });
      })().catch(async (err) => {
        await fetch("/error", { method: "POST", body: String(err && err.stack ? err.stack : err) }).catch(() => {});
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
    safeRespond(res, 404, "Not found");
    return;
  }

  if (req.method === "POST" && url.pathname === "/frame") {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("error", (err) => {
      console.error(`[http] /frame req error:`, err.message);
      safeRespond(res, 500, "req error");
    });
    req.on("end", () => {
      const buf = Buffer.concat(chunks);
      const isStill = url.searchParams.get("still") === "1";
      const isStills = url.searchParams.get("stills") === "1";
      const f = Number(url.searchParams.get("f"));

      if (isStill) {
        fs.writeFileSync(outPath, buf);
        receivedFrames++;
        safeRespond(res, 200, "ok");
        return;
      }
      if (isStills) {
        fs.writeFileSync(path.join(outPath, `still_${String(f).padStart(4, "0")}.jpg`), buf);
        receivedFrames++;
        console.log(`Saved still ${f}`);
        safeRespond(res, 200, "ok");
        return;
      }

      if (f <= lastFrameWritten) {
        console.log(`[dedupe] ignoring duplicate frame ${f} (last=${lastFrameWritten})`);
        safeRespond(res, 200, "ok");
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
            useJpeg ? "mjpeg" : "png",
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
        ffmpegProc.stderr.on("data", (d) => {
          const s = d.toString();
          errText += s;
          console.error("[ffmpeg stderr]", s.trim());
        });
        ffmpegProc.stdin.on("error", (err) => {
          console.error("[ffmpeg stdin error]", err.message);
        });
        ffmpegDone = new Promise((ok, fail) => {
          ffmpegProc.on("close", (code) =>
            code === 0 ? ok() : fail(new Error(`ffmpeg exited ${code}: ${errText}`))
          );
        });
      }

      if (ffmpegProc.stdin.destroyed || ffmpegProc.stdin.writableEnded) {
        safeRespond(res, 500, "ffmpeg stdin closed");
        renderDoneResolve.reject(new Error(`ffmpeg stdin closed at frame ${f}`));
        return;
      }

      const ok = ffmpegProc.stdin.write(buf);
      lastFrameWritten = f;
      receivedFrames++;
      if (f % 15 === 0) console.log(`Rendered frame ${f}... (${(buf.length / 1024).toFixed(0)} KB)`);
      if (ok) {
        safeRespond(res, 200, "ok");
      } else {
        ffmpegProc.stdin.once("drain", () => safeRespond(res, 200, "ok"));
      }
    });
    return;
  }

  if (req.method === "POST" && url.pathname === "/done") {
    safeRespond(res, 200, "ok");
    renderDoneResolve.resolve();
    return;
  }

  if (req.method === "POST" && url.pathname === "/log") {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      console.log("[browser]", Buffer.concat(chunks).toString());
      safeRespond(res, 200, "ok");
    });
    return;
  }

  if (req.method === "POST" && url.pathname === "/error") {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      safeRespond(res, 200, "ok");
      renderDoneResolve.reject(new Error(Buffer.concat(chunks).toString()));
    });
    return;
  }

  safeRespond(res, 404, "Not found");
});

server.keepAliveTimeout = 60000;
server.headersTimeout = 65000;
server.requestTimeout = 0;

await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const { port } = server.address();
const qs = new URLSearchParams();
if (stillFrame !== null) qs.set("still", stillFrame);
if (stillsList !== null) qs.set("stills", stillsList);
if (startFrameArg !== null) qs.set("start", startFrameArg);
if (endFrameArg !== null) qs.set("end", endFrameArg);
if (maxFramesArg !== null) qs.set("frames", maxFramesArg);
if (useJpeg) qs.set("jpeg", "1");
const targetUrl = `http://127.0.0.1:${port}/?${qs.toString()}`;

const chromeArgs = [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu-sandbox",
  "--disable-dev-shm-usage",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  ...(useSwiftShader
    ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    : ["--use-gl=angle", "--use-angle=d3d11"]),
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
    new Promise((_, rej) =>
      setTimeout(
        () => rej(new Error(`Render timeout after 3600s. Chrome stderr:\n${chromeErr.slice(-1200)}`)),
        3600000
      )
    ),
  ]);
  if (ffmpegProc) {
    ffmpegProc.stdin.end();
    await ffmpegDone;
  }
  console.log(`Done: ${receivedFrames} frame(s) -> ${outPath} in ${((Date.now() - t0) / 1000).toFixed(2)}s`);
} catch (err) {
  failed = true;
  console.error("[render error]", err && err.message ? err.message : err);
  if (chromeErr.trim()) console.error("[chrome stderr tail]", chromeErr.slice(-1000));
} finally {
  try {
    if (process.platform === "win32" && chromeProc.pid) {
      spawnSync("taskkill", ["/PID", String(chromeProc.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      chromeProc.kill("SIGKILL");
    }
  } catch {}
  try {
    server.closeAllConnections?.();
    server.close();
  } catch {}
  try {
    fs.rmSync(tempProfile, { recursive: true, force: true });
  } catch {}
  process.exit(failed ? 1 : 0);
}