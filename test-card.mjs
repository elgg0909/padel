import assert from "node:assert/strict";
import { CARD_SIZE, drawResultCard } from "./card.js";

function fakeContext() {
  const ctx = {
    calls: [],
    fillRect(x, y, width, height) { this.calls.push({ type: "rect", x, y, width, height }); },
    fillText(text, x, y, maxWidth) { this.calls.push({ type: "text", text, x, y, maxWidth, align: this.textAlign, font: this.font }); },
    measureText(text) {
      const size = Number.parseInt(this.font.match(/(\d+)px/)?.[1] || "20", 10);
      return { width: [...String(text)].length * size * 0.53 };
    }
  };
  return ctx;
}

const ctx = fakeContext();
const longName = "N".repeat(20);
drawResultCard(ctx, {
  date: "2026-12-23",
  teams: { A: { teamName: longName, players: [longName, longName] }, B: { teamName: longName, players: [longName, longName] } },
  sets: [{ A: 7, B: 6, tb: { A: 8, B: 6 } }, { A: 6, B: 4 }, { A: 10, B: 8, stb: true }],
  setsWon: { A: 2, B: 1 }, winner: "A", finished: true, durationMs: 3700000
}, (value) => value);
assert.equal(CARD_SIZE, 1080);
assert.ok(ctx.calls.every((call) => call.type === "rect"
  ? call.x >= 0 && call.y >= 0 && call.x + call.width <= CARD_SIZE && call.y + call.height <= CARD_SIZE
  : call.x >= 0 && call.x <= CARD_SIZE && call.y >= 0 && call.y <= CARD_SIZE && call.maxWidth <= CARD_SIZE &&
    [...String(call.text)].length * Number.parseInt(call.font.match(/(\d+)px/)?.[1] || "20", 10) * 0.53 <= call.maxWidth + 1));
assert.ok(ctx.calls.some((call) => String(call.text).includes("🏆")));
assert.ok(ctx.calls.some((call) => String(call.text).includes("SÚPER TB")));
assert.ok(ctx.calls.some((call) => String(call.text).includes("TB 8–6")));
assert.ok(ctx.calls.some((call) => String(call.text).includes("Duración")));
assert.throws(() => drawResultCard({}, {}, () => ""));
const unfinished = fakeContext();
drawResultCard(unfinished, { finished: false, teams: {}, sets: [] }, () => "");
assert.ok(unfinished.calls.some((call) => call.text === "Sin terminar"));
console.log("test-card: ok");
