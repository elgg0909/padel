import assert from "node:assert/strict";
import {
  applySettings,
  copyMatch,
  createInitialState,
  getServingTeam,
  isGoldenPointActive,
  isTieBreak,
  isValidMatchState,
  migrateMatchState,
  normalizeSettings,
  sanitizePlayerName,
  scorePoint,
  shortPointScore
} from "./score.js";
import { formatResultText } from "./export.js";

function point(state, side, count = 1) {
  let current = state;
  for (let i = 0; i < count; i += 1) current = scorePoint(current, side);
  return current;
}

function winGame(state, side) {
  return point(state, side, 4);
}

function playGameSequence(state, sequence) {
  let current = state;
  for (const side of sequence) {
    current = winGame(current, side);
    if (current.matchWinner !== null) break;
  }
  return current;
}

function gamesForSet(first, second, firstGames, secondGames) {
  const pattern = [];
  for (let i = 0; i < secondGames; i += 1) pattern.push(first, second);
  while (pattern.filter((side) => side === first).length < firstGames) pattern.push(first);
  return pattern;
}

function finishSet(state, winner, loserGames) {
  const loser = winner === "A" ? "B" : "A";
  if (loserGames <= 4) return playGameSequence(state, gamesForSet(winner, loser, 6, loserGames));
  if (loserGames === 5) {
    return playGameSequence(state, [winner, loser, winner, loser, winner, loser, winner, loser, winner, loser, winner, winner]);
  }
  throw new Error("Marcador de set no contemplado en esta ayuda de pruebas.");
}

function toTieBreak(state) {
  return playGameSequence(state, ["A", "B", "A", "B", "A", "B", "A", "B", "A", "B", "A", "B"]);
}

function scoreTieBreak(state, sequence) {
  let current = state;
  for (const side of sequence) current = scorePoint(current, side);
  return current;
}

function reachFirstDeuce(state) {
  return point(point(state, "A", 3), "B", 3);
}

function makeV1(state, goldenPoint) {
  return {
    ...state,
    version: 1,
    settings: {
      goldenPoint,
      bestOf: state.settings.bestOf,
      firstServer: state.settings.firstServer,
      names: { ...state.settings.names }
    },
    sets: state.sets.map((set) => ({ A: set.A, B: set.B }))
  };
}

{
  const settings = normalizeSettings();
  assert.equal(settings.deuceRule, "goldenAfter");
  assert.equal(settings.goldenAfterDeuce, 4);
  assert.equal(normalizeSettings({ goldenPoint: true }).deuceRule, "golden");
  assert.equal(normalizeSettings({ goldenPoint: false }).deuceRule, "advantage");
  assert.equal(normalizeSettings({ deuceRule: "advantage", goldenPoint: true }).deuceRule, "advantage");
}

{
  let state = createInitialState({ deuceRule: "goldenAfter", goldenAfterDeuce: 4 });
  state = reachFirstDeuce(state);
  assert.equal(state.deuceCount, 1);
  assert.equal(shortPointScore(state), "40-40");
  assert.equal(isGoldenPointActive(state), false);

  state = point(state, "A");
  assert.deepEqual(state.points, { A: 4, B: 3 });
  state = point(state, "B");
  assert.deepEqual(state.points, { A: 3, B: 3 });
  assert.equal(state.deuceCount, 2);

  state = point(state, "B");
  assert.deepEqual(state.points, { A: 3, B: 4 });
  state = point(state, "A");
  assert.deepEqual(state.points, { A: 3, B: 3 });
  assert.equal(state.deuceCount, 3);

  state = point(state, "A");
  state = point(state, "B");
  assert.deepEqual(state.points, { A: 3, B: 3 });
  assert.equal(state.deuceCount, 4);
  assert.equal(isGoldenPointActive(state), true);
  assert.equal(shortPointScore(state), "40-40 ORO");
  state = point(state, "B");
  assert.equal(state.games.B, 1);
  assert.equal(state.deuceCount, 0);
  assert.deepEqual(state.points, { A: 0, B: 0 });
}

{
  let state = reachFirstDeuce(createInitialState({ deuceRule: "goldenAfter", goldenAfterDeuce: 2 }));
  assert.equal(shortPointScore(state), "40-40");
  state = point(state, "A");
  state = point(state, "B");
  assert.equal(state.deuceCount, 2);
  assert.equal(isGoldenPointActive(state), true);
  assert.equal(shortPointScore(state), "40-40 ORO");
}

{
  let state = reachFirstDeuce(createInitialState({ deuceRule: "golden", goldenAfterDeuce: 4 }));
  assert.equal(state.deuceCount, 1);
  assert.equal(isGoldenPointActive(state), true);
  assert.equal(shortPointScore(state), "40-40 ORO");
  state = point(state, "A");
  assert.equal(state.games.A, 1);
  assert.equal(state.deuceCount, 0);
}

{
  let state = reachFirstDeuce(createInitialState({ deuceRule: "advantage" }));
  assert.equal(isGoldenPointActive(state), false);
  state = point(state, "A");
  assert.equal(state.points.A, 4);
  state = point(state, "B");
  assert.equal(state.deuceCount, 2);
  assert.equal(shortPointScore(state), "40-40");
  for (let i = 0; i < 12; i += 1) {
    state = point(state, "A");
    state = point(state, "B");
  }
  assert.equal(state.games.A, 0);
  assert.equal(state.games.B, 0);
  assert.equal(isGoldenPointActive(state), false);
}

{
  let state = reachFirstDeuce(createInitialState({ deuceRule: "goldenAfter", goldenAfterDeuce: 4 }));
  const snapshot = copyMatch(state);
  state = point(state, "A");
  assert.deepEqual(state.points, { A: 4, B: 3 });
  state = point(state, "B");
  assert.equal(state.deuceCount, 2);
  state = copyMatch(snapshot);
  assert.equal(state.deuceCount, 1);
  assert.deepEqual(state.points, { A: 3, B: 3 });
}

{
  let state = createInitialState({ goldenPoint: true });
  assert.equal(state.points.A, 0);
  state = point(state, "A");
  assert.equal(state.points.A, 1);
  state = point(state, "A");
  assert.equal(state.points.A, 2);
  state = point(state, "A");
  assert.equal(state.points.A, 3);
  state = point(state, "A");
  assert.equal(state.games.A, 1);
  assert.equal(state.points.A, 0);
}

{
  let state = createInitialState({ deuceRule: "advantage" });
  state = reachFirstDeuce(state);
  state = point(state, "A");
  assert.deepEqual(state.points, { A: 4, B: 3 });
  state = point(state, "B");
  assert.deepEqual(state.points, { A: 3, B: 3 });
  state = point(state, "B");
  assert.deepEqual(state.points, { A: 3, B: 4 });
  state = point(state, "A");
  assert.deepEqual(state.points, { A: 3, B: 3 });
  state = point(state, "A");
  assert.deepEqual(state.points, { A: 4, B: 3 });
  state = point(state, "A");
  assert.equal(state.games.A, 1);
  assert.equal(state.deuceCount, 0);
}

{
  let state = createInitialState({ bestOf: 3 });
  state = finishSet(state, "A", 4);
  assert.deepEqual(state.sets.at(-1), { A: 6, B: 4 });
  assert.deepEqual(state.setsWon, { A: 1, B: 0 });
  assert.equal(state.matchWinner, null);
}

{
  let state = createInitialState({ bestOf: 3 });
  state = finishSet(state, "B", 5);
  assert.deepEqual(state.sets.at(-1), { A: 5, B: 7 });
  assert.deepEqual(state.setsWon, { A: 0, B: 1 });
}

{
  let state = toTieBreak(createInitialState({ bestOf: 3 }));
  assert.equal(isTieBreak(state), true);
  state = scoreTieBreak(state, ["A", "B", "A", "B", "A", "B", "A", "B", "A", "B", "A", "A"]);
  assert.deepEqual(state.sets.at(-1), { A: 7, B: 6, tb: { A: 7, B: 5 } });
  assert.deepEqual(state.setsWon, { A: 1, B: 0 });
  assert.equal(isTieBreak(state), false);
  assert.equal(state.deuceCount, 0);
}

{
  let state = toTieBreak(createInitialState({ bestOf: 3 }));
  state = scoreTieBreak(state, ["A", "B", "A", "B", "A", "B", "A", "B", "A", "B", "A", "B", "A", "A"]);
  assert.deepEqual(state.sets.at(-1), { A: 7, B: 6, tb: { A: 8, B: 6 } });
  assert.deepEqual(state.setsWon, { A: 1, B: 0 });
}

{
  let state = finishSet(createInitialState({ bestOf: 3 }), "A", 0);
  state = finishSet(state, "A", 0);
  assert.deepEqual(state.setsWon, { A: 2, B: 0 });
  assert.equal(state.matchWinner, "A");
  assert.equal(scorePoint(state, "B").matchWinner, "A");
}

{
  let state = createInitialState({ firstServer: "A", bestOf: 3 });
  assert.equal(getServingTeam(state), "A");
  state = winGame(state, "A");
  assert.equal(getServingTeam(state), "B");
  state = playGameSequence(state, ["B", "A", "B", "A", "B", "A", "B", "A", "B", "A", "B"]);
  assert.equal(isTieBreak(state), true);
  assert.equal(state.server, "A");
  assert.equal(getServingTeam(state), "A");
  state = point(state, "A");
  assert.equal(getServingTeam(state), "B");
  state = point(state, "B");
  assert.equal(getServingTeam(state), "B");
  state = point(state, "A");
  assert.equal(getServingTeam(state), "A");
}

{
  let state = createInitialState();
  assert.equal(isValidMatchState(state), true);
  assert.equal(isValidMatchState({ ...state, points: { A: 999, B: 0 } }), false);
  assert.equal(isValidMatchState({ ...state, deuceCount: 51 }), false);
  assert.equal(isValidMatchState({ ...state, settings: { ...state.settings, goldenAfterDeuce: 10 } }), false);

  const golden = createInitialState({ deuceRule: "golden" });
  assert.equal(isValidMatchState({ ...golden, points: { A: 4, B: 3 } }), false);
  assert.equal(isValidMatchState({ ...state, points: { A: 4, B: 4 } }), false);

  const after = reachFirstDeuce(createInitialState({ deuceRule: "goldenAfter", goldenAfterDeuce: 2 }));
  const afterAtThreshold = { ...after, deuceCount: 2, points: { A: 4, B: 3 } };
  assert.equal(isValidMatchState(afterAtThreshold), false);
  assert.equal(isValidMatchState({ ...after, deuceCount: 51 }), false);
  assert.equal(isValidMatchState(applySettings(state, { names: { A: "<script>", B: "Rivales" } })), true);
}

{
  const oldDeuce = makeV1(reachFirstDeuce(createInitialState()), true);
  const migratedDeuce = migrateMatchState(oldDeuce);
  assert.equal(migratedDeuce.version, 2);
  assert.equal(migratedDeuce.settings.deuceRule, "golden");
  assert.equal(migratedDeuce.deuceCount, 1);

  const oldAdvantage = makeV1(createInitialState(), false);
  const migratedAdvantage = migrateMatchState(oldAdvantage);
  assert.equal(migratedAdvantage.settings.deuceRule, "advantage");
  assert.equal(migratedAdvantage.deuceCount, 0);
  assert.equal(migrateMatchState({ ...oldAdvantage, points: { A: 999, B: 0 } }), null);
}

{
  assert.equal(sanitizePlayerName("  Lu\u0000is  "), "Luis");
  assert.equal(sanitizePlayerName("abcdefghijklmnopqrstuvwxyz"), "abcdefghijklmnopqrst");
  assert.equal(sanitizePlayerName("   "), "");
}

{
  const date = new Date(2026, 11, 16, 12, 0, 0).toISOString();
  const finishedWithTieBreak = {
    id: "record-1",
    date,
    teams: { A: { name: "Marco / Juan" }, B: { name: "Luis / Pedro" } },
    rule: { deuceRule: "goldenAfter", goldenAfterDeuce: 4 },
    sets: [{ A: 6, B: 4 }, { A: 3, B: 6 }, { A: 7, B: 6, tb: { A: 7, B: 5 } }],
    setsWon: { A: 2, B: 1 },
    winner: "A",
    finished: true
  };
  const text = formatResultText(finishedWithTieBreak);
  assert.match(text, /🎾 Partido de pádel · 16\/12\/2026/);
  assert.match(text, /Marco \/ Juan  vs  Luis \/ Pedro/);
  assert.match(text, /6-4 · 3-6 · 7-6 \(7-5\)/);
  assert.match(text, /🏆 Ganan Marco \/ Juan/);

  const unfinished = {
    ...finishedWithTieBreak,
    teams: { A: { name: "Nosotros" }, B: { name: "Rivales" } },
    sets: [{ A: 2, B: 1 }],
    setsWon: { A: 0, B: 0 },
    winner: null,
    finished: false
  };
  const incompleteText = formatResultText(unfinished);
  assert.match(incompleteText, /Nosotros  vs  Rivales/);
  assert.match(incompleteText, /2-1/);
  assert.match(incompleteText, /⏸ Partido sin terminar/);
}

console.log("Todos los tests de puntuación y exportación han pasado.");
