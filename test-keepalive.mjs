import assert from "node:assert/strict";
import { makeKeepAliveWav, longestGap, RETRY_DELAYS_MS } from "./keepalive.js";

const wav = makeKeepAliveWav();
const view = new DataView(wav);
const bytes = new Uint8Array(wav);
const textAt = (offset, length) => String.fromCharCode(...bytes.slice(offset, offset + length));

assert.equal(textAt(0, 4), "RIFF");
assert.equal(textAt(8, 4), "WAVE");
assert.equal(textAt(12, 4), "fmt ");
assert.equal(view.getUint32(16, true), 16);
assert.equal(view.getUint16(20, true), 1);
assert.equal(view.getUint16(22, true), 1);
assert.equal(view.getUint32(24, true), 8000);
assert.equal(view.getUint32(28, true), 16000);
assert.equal(view.getUint16(32, true), 2);
assert.equal(view.getUint16(34, true), 16);
assert.equal(textAt(36, 4), "data");
assert.equal(view.getUint32(40, true), 960000);
assert.equal(view.getUint32(40, true) / view.getUint32(28, true), 60);
assert.equal(wav.byteLength, 960044);

const sampleCount = view.getUint32(40, true) / 2;
let squareSum = 0;
let largestInteriorJump = 0;
let previous = view.getInt16(44, true);
for (let index = 0; index < sampleCount; index += 1) {
  const sample = view.getInt16(44 + index * 2, true);
  squareSum += sample * sample;
  if (index > 0) largestInteriorJump = Math.max(largestInteriorJump, Math.abs(sample - previous));
  previous = sample;
}
const rmsDbfs = 20 * Math.log10(Math.sqrt(squareSum / sampleCount) / 32768);
assert(rmsDbfs > -50 && rmsDbfs < -40);
const firstSample = view.getInt16(44, true);
const lastSample = view.getInt16(44 + (sampleCount - 1) * 2, true);
assert(Math.abs(firstSample - lastSample) <= largestInteriorJump);

assert.equal(longestGap(10, 25), 15);
assert.equal(longestGap(25, 10), 0);
assert.equal(longestGap(-1, 25), 0);
assert.equal(longestGap(10, -1), 0);
assert.equal(longestGap(Number.NaN, 25), 0);
assert.equal(longestGap(10, Number.POSITIVE_INFINITY), 0);
assert.equal(longestGap(undefined, 25), 0);
assert.deepEqual(RETRY_DELAYS_MS, [1000, 3000, 10000, 30000]);
assert(RETRY_DELAYS_MS.every((delay) => Number.isFinite(delay) && delay >= 0));

console.log("Todas las pruebas de keepalive han pasado.");
