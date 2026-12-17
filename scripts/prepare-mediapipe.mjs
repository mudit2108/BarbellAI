// Copies MediaPipe's WASM runtime into public/ and downloads the pose models,
// so the app serves everything itself instead of depending on Google's CDN at runtime.
// Runs automatically before `npm run dev` and `npm run build`. Safe to re-run:
// files that are already present with the expected size are skipped.
import { copyFile, mkdir, readdir, rename, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const wasmSrc = join(root, "node_modules/@mediapipe/tasks-vision/wasm");
const outDir = join(root, "public/mediapipe");
const wasmOut = join(outDir, "wasm");
const modelsOut = join(outDir, "models");

// Full is the default on phones; Heavy is the more accurate option for desktop.
const MODELS = ["full", "heavy"].map((variant) => ({
  file: `pose_landmarker_${variant}.task`,
  url: `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_${variant}/float16/latest/pose_landmarker_${variant}.task`,
}));

async function sizeOf(path) {
  try {
    return (await stat(path)).size;
  } catch {
    return -1;
  }
}

async function copyWasm() {
  await mkdir(wasmOut, { recursive: true });
  // FilesetResolver.forVisionTasks(path) loads the non-module build (vision_wasm_internal.*);
  // skip the ES-module variant so deployments don't ship ~15 MB of unused WASM.
  for (const name of (await readdir(wasmSrc)).filter((n) => !n.includes("_module_"))) {
    const from = join(wasmSrc, name);
    const to = join(wasmOut, name);
    if ((await sizeOf(to)) === (await sizeOf(from))) continue;
    await copyFile(from, to);
    console.log(`[mediapipe] copied ${name}`);
  }
}

async function downloadModels() {
  await mkdir(modelsOut, { recursive: true });
  for (const { file, url } of MODELS) {
    const target = join(modelsOut, file);
    const head = await fetch(url, { method: "HEAD" });
    if (!head.ok) throw new Error(`HEAD ${url} -> ${head.status}`);
    const expected = Number(head.headers.get("content-length") ?? -1);
    if (expected > 0 && (await sizeOf(target)) === expected) continue;

    const res = await fetch(url);
    if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`);
    const bytes = Buffer.from(await res.arrayBuffer());
    if (expected > 0 && bytes.length !== expected) {
      throw new Error(`${file}: got ${bytes.length} bytes, expected ${expected}`);
    }
    // Write to a temp file first so an interrupted download never leaves a half file in place.
    await writeFile(`${target}.part`, bytes);
    await rename(`${target}.part`, target);
    console.log(`[mediapipe] downloaded ${file} (${(bytes.length / 1e6).toFixed(1)} MB)`);
  }
}

await copyWasm();
await downloadModels();
