import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const html = readFileSync(resolve(root, "index.html"), "utf8");
const serviceWorker = readFileSync(resolve(root, "sw.js"), "utf8");
const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
const assetsBlock = serviceWorker.match(/const ASSETS\s*=\s*\[([\s\S]*?)\];/);
assert.ok(assetsBlock, "sw.js debe declarar ASSETS");
const assets = [...assetsBlock[1].matchAll(/["']([^"']+)["']/g)].map((match) => match[1]);
assert.equal(new Set(assets).size, assets.length, "ASSETS no debe repetir archivos");
for (const asset of assets) assert.equal(statSync(resolve(root, asset)).isFile(), true, `Falta ASSET: ${asset}`);

const visited = new Set();
function visitModule(file) {
  if (visited.has(file)) return;
  visited.add(file);
  const source = readFileSync(resolve(root, file), "utf8");
  for (const match of source.matchAll(/\bimport\s+(?:[^;]*?\s+from\s*)?["'](\.\/[^"']+\.js)["']/g)) {
    const imported = match[1].slice(2);
    assert.ok(assets.includes(imported), `${file} importa ${imported}, pero falta en ASSETS`);
    visitModule(imported);
  }
}
visitModule("app.js");

for (const entry of readdirSync(root)) {
  if (!entry.endsWith(".js")) continue;
  const source = readFileSync(resolve(root, entry), "utf8");
  for (const match of source.matchAll(/querySelector\(\s*["']#([^"']+)["']\s*\)/g)) {
    assert.ok(ids.has(match[1]), `${entry} consulta #${match[1]}, pero falta en index.html`);
  }
}

console.log("test-assets: ok");
