// The browser fetches one core chosen by Tesseract for its CPU. Package every
// compatible LSTM variant and the pinned Vietnamese model on our own origin.
import { copyFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";

const resolve = createRequire(import.meta.url).resolve;
const destination = new URL("../public/ocr/dist/", import.meta.url);
await mkdir(destination, { recursive: true });

const assets = {
  "worker.min.js": "tesseract.js/dist/worker.min.js",
  "worker.min.js.LICENSE.txt": "tesseract.js/dist/worker.min.js.LICENSE.txt",
  "Tesseract-LICENSE.txt": "tesseract.js/LICENSE.md",
  "Tesseract-Core-LICENSE.txt": "tesseract.js-core/LICENSE",
  "vie.traineddata.gz": "@tesseract.js-data/vie/4.0.0_best_int/vie.traineddata.gz"
};
for (const feature of ["", "simd-", "relaxedsimd-"]) {
  const name = `tesseract-core-${feature}lstm.wasm.js`;
  assets[name] = `tesseract.js-core/${name}`;
}
for (const [name, source] of Object.entries(assets)) {
  await copyFile(resolve(source), new URL(name, destination));
}
