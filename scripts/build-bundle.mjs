import esbuild from "esbuild";
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const sceneIdx = args.indexOf("--scene");
const entry = sceneIdx >= 0 ? args[sceneIdx + 1] : "src/scenes/demo-scene.ts";

const root = path.resolve(import.meta.dirname, "..");
const distDir = path.join(root, "dist");
fs.mkdirSync(distDir, { recursive: true });

await esbuild.build({
  entryPoints: [path.resolve(root, entry)],
  bundle: true,
  format: "esm",
  platform: "browser",
  target: ["chrome120"],
  outfile: path.join(distDir, "bundle.js"),
  sourcemap: false,
  minify: false,
});

fs.copyFileSync(path.join(root, "src/index.html"), path.join(distDir, "index.html"));
console.log(`Built ${entry} -> dist/bundle.js`);
