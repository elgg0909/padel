import assert from "node:assert/strict";
import { createInitialState, scorePoint } from "./score.js";
import { summarizeRecord } from "./summary.js";

function replay(log, bestOf = 1, firstServer = "A", rule = { deuceRule: "golden" }) {
  let state = createInitialState({ bestOf, firstServer, ...rule });
  for (const side of log) state = scorePoint(state, side);
  return state;
}

const simpleLog = "A".repeat(24);
const simpleState = replay(simpleLog);
const simpleRecord = {
  firstServer: "A", bestOf: 1, rule: { deuceRule: "golden" }, log: simpleLog,
  sets: simpleState.sets, setsWon: simpleState.setsWon
};
const summary = summarizeRecord(simpleRecord);
assert.deepEqual(summary.totalPoints, { A: 24, B: 0 });
assert.deepEqual(summary.goldenPoints, { A: 0, B: 0 });
assert.deepEqual(summary.longestStreak, { side: "A", length: 24 });
assert.deepEqual(summary.breaks, { A: 3, B: 0 });
assert.equal(summary.diff.length, 24);
assert.equal(summary.diff.at(-1), 24);
assert.equal(summarizeRecord({ ...simpleRecord, sets: [{ A: 6, B: 1 }] }), null);
assert.equal(summarizeRecord({ ...simpleRecord, firstServer: "rally" }), null);
assert.equal(summarizeRecord({ ...simpleRecord, log: "" }), null);
assert.equal(summarizeRecord({ ...simpleRecord, log: "A".repeat(2001) }), null);
assert.equal(summarizeRecord({ ...simpleRecord, bestOf: 2 }), null);

const tieLog = `${"A".repeat(24)}${"B".repeat(24)}`;
let finalSetLog = "";
for (let game = 0; game < 12; game += 1) finalSetLog += (game % 2 === 0 ? "A" : "B").repeat(4);
// Con un set iguales, el tercero es directamente un súper tie-break a 10.
const superLog = `${"A".repeat(24)}${"B".repeat(24)}${"AB".repeat(8)}AA`;
const superSets = [{ A: 6, B: 0 }, { A: 0, B: 6 }, { A: 10, B: 8, stb: true }];
const superRecord = { firstServer: "B", bestOf: 3, finalSet: "super10", rule: { deuceRule: "advantage" }, log: superLog, sets: superSets, setsWon: { A: 2, B: 1 } };
assert.ok(summarizeRecord(superRecord));
assert.equal(summarizeRecord({ ...superRecord, sets: [...superSets.slice(0, 2), { A: 10, B: 7, stb: true }] }), null);
assert.equal(summarizeRecord({ ...superRecord, setsWon: { A: 1, B: 2 } }), null);
const singleSuperLog = `${finalSetLog}${"AB".repeat(8)}AA`;
// Un partido a un set no usa súper tie-break.
assert.equal(summarizeRecord({ firstServer: "A", bestOf: 1, finalSet: "super10", log: singleSuperLog, sets: [{ A: 10, B: 8, stb: true }], setsWon: { A: 1, B: 0 } }), null);
// Partido sin terminar: el set en juego también cuadra.
assert.ok(summarizeRecord({ firstServer: "A", bestOf: 3, finalSet: "set", rule: { deuceRule: "golden" }, log: "AAAABB", sets: [{ A: 1, B: 0 }], setsWon: { A: 0, B: 0 } }));
const goldenDeuceLog = "AAABBBA";
const goldenState = replay(goldenDeuceLog, 1, "A", { deuceRule: "golden" });
const goldenSummary = summarizeRecord({ firstServer: "A", bestOf: 1, rule: { deuceRule: "golden" }, log: goldenDeuceLog, sets: [{ A: goldenState.games.A, B: goldenState.games.B }] });
assert.ok(goldenSummary);
assert.ok(goldenSummary.goldenPoints.A + goldenSummary.goldenPoints.B > 0);
console.log("test-summary: ok");
