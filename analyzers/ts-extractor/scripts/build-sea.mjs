import { execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");
const seaConfigPath = path.join(rootDir, "sea-config.json");
const blobPath = path.join(distDir, "sea-prep.blob");

const isWin = process.platform === "win32";
const outName = isWin ? "ts-extractor.exe" : "ts-extractor";
const outPath = path.join(distDir, outName);

mkdirSync(distDir, { recursive: true });

console.log("[build-sea] Generating SEA blob...");
execFileSync(process.execPath, ["--experimental-sea-config", seaConfigPath], {
  cwd: rootDir,
  stdio: "inherit",
});

if (existsSync(outPath)) {
  rmSync(outPath, { force: true });
}

console.log(`[build-sea] Copying Node binary -> ${outPath}`);
copyFileSync(process.execPath, outPath);

if (isWin) {
  try {
    execFileSync("signtool", ["remove", "/s", outPath], { stdio: "ignore" });
  } catch {
    // signtool not installed; continue with postject
  }
}

const postjectCli = require.resolve("postject/dist/cli.js");

console.log("[build-sea] Injecting SEA blob with postject...");
execFileSync(
  process.execPath,
  [
    postjectCli,
    outPath,
    "NODE_SEA_BLOB",
    blobPath,
    "--sentinel-fuse",
    "NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2",
  ],
  {
    cwd: rootDir,
    stdio: "inherit",
  }
);

if (!isWin) {
  chmodSync(outPath, 0o755);
}

if (existsSync(blobPath)) {
  rmSync(blobPath, { force: true });
}

console.log(`[build-sea] Standalone executable ready: ${outPath}`);
