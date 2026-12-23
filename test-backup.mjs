import assert from "node:assert/strict";
import { createBackup, mergeMatches, parseBackup } from "./backup.js";

const matches = [{ id: "m1", date: "2026-12-01", finished: true }, { id: "m2", date: "2026-12-02" }];
const text = createBackup({ matches, players: ["Ana"], prefs: { mode: "dark" }, tournament: null });
const valid = parseBackup(text, {
  match: (value) => value && typeof value.id === "string" && value.id !== "m2" ? value : null,
  players: (value) => Array.isArray(value) ? value : null,
  prefs: (value) => value && typeof value.mode === "string" ? value : null,
  tournament: (value) => value === null ? true : null
});
assert.equal(valid.ok, true);
assert.equal(valid.data.matches.length, 1);
assert.equal(valid.skipped, 1);
assert.deepEqual(valid.data.players, ["Ana"]);
assert.equal(parseBackup("not json").ok, false);
assert.equal(parseBackup(" ".repeat(2 * 1024 * 1024 + 1)).ok, false);
assert.equal(parseBackup(JSON.stringify({ app: "other", version: 1, data: { matches: [] } })).ok, false);
assert.equal(parseBackup(JSON.stringify({ app: "padel-reloj", version: 1, exportedAt: "not a date", data: { matches: [] } })).ok, false);
const malicious = '{"app":"padel-reloj","version":1,"data":{"matches":[],"players":[{"__proto__":{"polluted":true}}]}}';
assert.equal(parseBackup(malicious).ok, false);
const many = createBackup({ matches: Array.from({ length: 105 }, (_, index) => ({ id: `m${index}`, date: `2026-12-${String(index % 28 + 1).padStart(2, "0")}` })) });
const capped = parseBackup(many, { match: (value) => value });
assert.equal(capped.data.matches.length, 100);
assert.equal(capped.skipped, 5);
const merged = mergeMatches([{ id: "a", date: "2026-01-01", note: "original" }], [
  { id: "a", date: "2026-02-01", note: "duplicate" },
  { id: "b", date: "2026-03-01" },
  { id: "c", date: "2025-01-01" }
]);
assert.deepEqual(merged.map((entry) => entry.id), ["b", "a", "c"]);
assert.equal(merged[1].note, "original");
assert.equal(mergeMatches([], Array.from({ length: 110 }, (_, index) => ({ id: `${index}`, date: "2026-01-01" }))).length, 100);
console.log("test-backup: ok");
