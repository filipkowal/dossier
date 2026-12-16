import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const pdfjsDistDir = path.dirname(require.resolve("pdfjs-dist/package.json"));
const targetRoot = path.join(process.cwd(), "public", "pdfjs");

const assetDirs = ["cmaps", "iccs", "standard_fonts", "wasm"];

fs.rmSync(targetRoot, { recursive: true, force: true });
fs.mkdirSync(targetRoot, { recursive: true });

for (const dir of assetDirs) {
  fs.cpSync(path.join(pdfjsDistDir, dir), path.join(targetRoot, dir), {
    recursive: true,
  });
}
