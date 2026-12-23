import assert from "node:assert/strict";
import {
  applySettings,
  copyMatch,
  createInitialState as createBaseState,
  getServingPlayer,
  getServingTeam,
  isGoldenPointActive,
  isServeDraw,
  isSuperTieBreak,
  isTieBreak,
  isValidMatchState,
  migrateMatchState,
  normalizeSettings,
  sanitizePlayerName,
  scorePoint,
  shouldChangeEnds,
  shortMatchScore,
  shortPointScore
} from "./score.js";
import { formatResultText } from "./export.js";
import { cleanHistoryRecord } from "./record.js";

function createInitialState(settings = {}) {
  return createBaseState({ firstServer: "A", ...settings });
}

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

function finalGameOfSet(winner, loserGames, bestOf = 3) {
  const loser = winner === "A" ? "B" : "A";
  const sequence = loserGames <= 4
    ? gamesForSet(winner, loser, 6, loserGames)
    : [winner, loser, winner, loser, winner, loser, winner, loser, winner, loser, winner, winner];
  let state = createInitialState({ bestOf });
  let previous = state;
  for (const side of sequence) {
    previous = state;
    state = winGame(state, side);
  }
  return { previous, next: state };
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
  assert.equal(settings.firstServer, "rally");
  assert.equal(normalizeSettings({ firstServer: "invalid" }).firstServer, "rally");
  assert.equal(normalizeSettings({ firstServer: "A" }).firstServer, "A");
  assert.equal(normalizeSettings({ firstServer: "B" }).firstServer, "B");
  assert.equal(settings.deuceRule, "goldenAfter");
  assert.equal(settings.goldenAfterDeuce, 4);
  assert.equal(normalizeSettings({ goldenPoint: true }).deuceRule, "golden");
  assert.equal(normalizeSettings({ goldenPoint: false }).deuceRule, "advantage");
  assert.equal(normalizeSettings({ deuceRule: "advantage", goldenPoint: true }).deuceRule, "advantage");
}

{
  const defaultState = createBaseState();
  assert.equal(defaultState.settings.firstServer, "rally");
  assert.equal(isServeDraw(defaultState), true);
  assert.equal(getServingTeam(defaultState), null);
  assert.equal(shortMatchScore(defaultState), "SORTEO SAQUE");
  assert.equal(isValidMatchState(defaultState), true);
  assert.equal(isValidMatchState(createInitialState({ firstServer: "A" })), true);

  for (const side of ["A", "B"]) {
    let state = createBaseState({ firstServer: "rally" });
    assert.equal(isServeDraw(state), true);
    state = scorePoint(state, side);
    assert.equal(isServeDraw(state), false);
    assert.equal(state.server, side);
    assert.deepEqual(state.sets, []);
    assert.deepEqual(state.setsWon, { A: 0, B: 0 });
    assert.deepEqual(state.games, { A: 0, B: 0 });
    assert.deepEqual(state.points, { A: 0, B: 0 });
    assert.deepEqual(state.tieBreakPoints, { A: 0, B: 0 });
    assert.equal(getServingTeam(state), side);
    state = scorePoint(state, "A");
    assert.deepEqual(state.points, { A: 1, B: 0 });
    assert.equal(shortPointScore(state), "15-0");
  }

  let state = scorePoint(createBaseState({ firstServer: "rally" }), "A");
  state = point(state, "A", 4);
  assert.deepEqual(state.games, { A: 1, B: 0 });
  assert.equal(getServingTeam(state), "B");

  state = scorePoint(createBaseState({ firstServer: "rally" }), "B");
  const renamed = applySettings(state, {
    ...state.settings,
    names: { A: "Pareja Uno", B: "Pareja Dos" }
  });
  assert.equal(renamed.server, "B");

  const initialA = createBaseState({ firstServer: "A" });
  const changedToB = applySettings(initialA, { ...initialA.settings, firstServer: "B" });
  assert.equal(changedToB.server, "B");
  const changedToRally = applySettings(changedToB, { ...changedToB.settings, firstServer: "rally" });
  assert.equal(isServeDraw(changedToRally), true);
  const changedAfterDraw = applySettings(state, { ...state.settings, firstServer: "A" });
  assert.equal(changedAfterDraw.server, "A");

  const pending = createBaseState({ firstServer: "rally" });
  assert.equal(isValidMatchState({ ...pending, points: { A: 1, B: 0 } }), false);
  assert.equal(isValidMatchState({ ...pending, server: null, games: { A: 1, B: 0 } }), false);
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
  const zeroGames = createInitialState();
  assert.equal(shouldChangeEnds(zeroGames, winGame(zeroGames, "A")), true);

  let evenGames = createInitialState();
  evenGames = winGame(evenGames, "A");
  const oneToOne = { previous: evenGames, next: winGame(evenGames, "B") };
  assert.equal(shouldChangeEnds(oneToOne.previous, oneToOne.next), false);

  let twoToOne = createInitialState();
  twoToOne = winGame(twoToOne, "A");
  twoToOne = winGame(twoToOne, "B");
  assert.equal(shouldChangeEnds(twoToOne, winGame(twoToOne, "A")), true);

  const sixFour = finalGameOfSet("A", 4);
  const sixThree = finalGameOfSet("A", 3);
  assert.equal(shouldChangeEnds(sixFour.previous, sixFour.next), false);
  assert.equal(shouldChangeEnds(sixThree.previous, sixThree.next), true);

  const tieBreak = toTieBreak(createInitialState({ bestOf: 3 }));
  const afterSix = scoreTieBreak(tieBreak, ["A", "B", "A", "B", "A", "B"]);
  const afterTwelve = scoreTieBreak(afterSix, ["A", "B", "A", "B", "A", "B"]);
  assert.equal(shouldChangeEnds(tieBreak, afterSix), true);
  assert.equal(shouldChangeEnds(afterSix, afterTwelve), true);
  assert.equal(shouldChangeEnds(afterSix, tieBreak), false);

  const tieBreakSet = toTieBreak(createInitialState({ bestOf: 3 }));
  let beforeFinalTieBreakPoint = scoreTieBreak(tieBreakSet, ["A", "B", "A", "B", "A", "B", "A", "B", "A", "B", "A"]);
  const finalTieBreakPoint = scorePoint(beforeFinalTieBreakPoint, "A");
  assert.deepEqual(finalTieBreakPoint.sets.at(-1), { A: 7, B: 6, tb: { A: 7, B: 5 } });
  assert.equal(shouldChangeEnds(beforeFinalTieBreakPoint, finalTieBreakPoint), true);

  const lastSet = finalGameOfSet("A", 0, 1);
  assert.equal(lastSet.next.matchWinner, "A");
  assert.equal(shouldChangeEnds(lastSet.previous, lastSet.next), false);

  const draw = createInitialState({ firstServer: "rally" });
  assert.equal(shouldChangeEnds(draw, scorePoint(draw, "A")), false);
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
  assert.equal(isValidMatchState(applySettings(state, {
    ...state.settings,
    firstServer: "A",
    names: { A: "<script>", B: "Rivales" }
  })), true);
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

{
  let state = createInitialState({
    players: { A: ["A1", "A2"], B: ["B1", "B2"] }
  });
  const servingPlayers = [];
  for (let game = 0; game < 8; game += 1) {
    const side = getServingTeam(state);
    servingPlayers.push(side + getServingPlayer(state));
    state = point(state, game % 2 === 0 ? "A" : "B", 4);
  }
  assert.deepEqual(servingPlayers, ["A0", "B0", "A1", "B1", "A0", "B0", "A1", "B1"]);

  let tieBreak = toTieBreak(createInitialState({ players: { A: ["A1", "A2"], B: ["B1", "B2"] } }));
  const tieBreakRotation = [];
  let changedSidesAtSix = false;
  for (let index = 0; index < 12; index += 1) {
    tieBreakRotation.push(getServingTeam(tieBreak) + getServingPlayer(tieBreak));
    const previous = tieBreak;
    tieBreak = scorePoint(tieBreak, index % 2 === 0 ? "A" : "B");
    if (index === 5) changedSidesAtSix = shouldChangeEnds(previous, tieBreak);
  }
  assert.deepEqual(tieBreakRotation, ["A0", "B0", "B0", "A1", "A1", "B1", "B1", "A0", "A0", "B0", "B0", "A1"]);
  assert.equal(changedSidesAtSix, true);

  let sevenSix = toTieBreak(createInitialState({ players: { A: ["A1", "A2"], B: ["B1", "B2"] } }));
  sevenSix = scoreTieBreak(sevenSix, ["A", "B", "A", "B", "A", "B", "A", "B", "A", "B", "A", "A"]);
  assert.deepEqual(sevenSix.sets.at(-1), { A: 7, B: 6, tb: { A: 7, B: 5 } });
  assert.equal(getServingPlayer(sevenSix), 0);
}

{
  const base = createInitialState({ bestOf: 3, finalSet: "super10" });
  let state = finishSet(base, "A", 0);
  state = finishSet(state, "B", 0);
  assert.equal(isSuperTieBreak(state), true);
  assert.equal(isTieBreak(state), true);
  assert.equal(shortMatchScore(state), "STB 0-0 · 1-1");
  const start = state;
  const sixPoints = scoreTieBreak(state, ["A", "B", "A", "B", "A", "B"]);
  assert.equal(shouldChangeEnds(start, sixPoints), true);
  state = scoreTieBreak(sixPoints, ["A", "B", "A", "B", "A", "B", "A", "B", "A", "B", "A", "A"]);
  assert.deepEqual(state.sets.at(-1), { A: 10, B: 8, stb: true });
  assert.equal(state.matchWinner, "A");
  assert.equal(isValidMatchState(state), true);

  let twelveTen = finishSet(createInitialState({ bestOf: 3, finalSet: "super10" }), "A", 0);
  twelveTen = finishSet(twelveTen, "B", 0);
  twelveTen = scoreTieBreak(twelveTen, ["A", "B", "A", "B", "A", "B", "A", "B", "A", "B", "A", "B", "A", "B", "A", "B", "A", "B", "A", "B", "A", "A"]);
  assert.deepEqual(twelveTen.sets.at(-1), { A: 12, B: 10, stb: true });
  const record = cleanHistoryRecord({
    id: "super-final",
    date: new Date(2026, 11, 23).toISOString(),
    teams: {
      A: { teamName: "Nosotros", players: ["A1", "A2"], name: "A1 / A2" },
      B: { teamName: "Rivales", players: ["B1", "B2"], name: "B1 / B2" }
    },
    rule: { deuceRule: "goldenAfter", goldenAfterDeuce: 4 },
    sets: [{ A: 6, B: 0 }, { A: 0, B: 6 }, { A: 10, B: 8, stb: true }],
    setsWon: { A: 2, B: 1 }, winner: "A", finished: true,
    firstServer: "A", bestOf: 3, finalSet: "super10", durationMs: 86400000,
    setDurationsMs: [1000, 2000, 3000], log: "ABAB"
  });
  assert.ok(record);
  assert.match(formatResultText(record), /10-8 \(súper TB\)/);
  const activeSuper = cleanHistoryRecord({
    ...record,
    sets: [{ A: 6, B: 0 }, { A: 0, B: 6 }, { A: 3, B: 3, stb: true }],
    setsWon: { A: 1, B: 1 }, winner: null, finished: false,
    setDurationsMs: [1000, 2000, 3000]
  });
  assert.ok(activeSuper);
  assert.match(formatResultText(activeSuper), /STB 3-3/);
  assert.equal(cleanHistoryRecord({ ...record, log: "AX" }), null);
  assert.equal(cleanHistoryRecord({ ...record, firstServer: "C" }), null);
  assert.equal(cleanHistoryRecord({ ...record, durationMs: 86400001 }), null);
  assert.equal(cleanHistoryRecord({ ...record, bestOf: 5 }), null);
  assert.equal(cleanHistoryRecord({ ...record, setDurationsMs: [1, 2] }), null);
  const unsafe = JSON.parse(JSON.stringify(record));
  unsafe.constructor = true;
  assert.equal(cleanHistoryRecord(unsafe), null);
}

{
  let state = createInitialState();
  state = scorePoint(state, "A", 1000);
  assert.equal(state.startedAt, 1000);
  const snapshot = copyMatch(state);
  state = scorePoint(state, "B", 2000);
  assert.equal(state.log, "AB");
  assert.equal(copyMatch(snapshot).log, "A");

  let finished = createInitialState({ bestOf: 1, deuceRule: "golden" });
  for (let pointIndex = 0; pointIndex < 24; pointIndex += 1) {
    finished = scorePoint(finished, "A", 1000 + pointIndex * 1000);
  }
  assert.equal(finished.startedAt, 1000);
  assert.deepEqual(finished.setEndedAt, [24000]);
  assert.equal(finished.log.length, 24);
  assert.equal(isValidMatchState(finished), true);

  const old = createInitialState();
  delete old.serverOrder;
  delete old.log;
  delete old.logComplete;
  delete old.timeWarnings;
  delete old.settings.finalSet;
  const restored = migrateMatchState(old);
  assert.deepEqual(restored.serverOrder, { A: 0, B: 0 });
  assert.equal(restored.settings.finalSet, "set");
  assert.equal(restored.log, undefined);
  assert.equal(isValidMatchState({ ...restored, serverOrder: { A: 2, B: 0 } }), false);
  assert.equal(isValidMatchState({ ...restored, startedAt: -1 }), false);
  assert.equal(isValidMatchState({ ...restored, log: "A!" }), false);
  assert.equal(isValidMatchState({ ...restored, settings: { ...restored.settings, finalSet: "invalid" } }), false);
  assert.equal(isValidMatchState({ ...restored, startedAt: 100, setEndedAt: [99] }), false);
  assert.equal(isValidMatchState({ ...restored, log: "A", logComplete: false }), false);
  assert.equal(isValidMatchState({ ...restored, timeWarnings: { tenMinutes: 1, expired: false } }), false);
  assert.equal(isValidMatchState({ ...restored, constructor: true }), false);

  let draw = scorePoint(createInitialState({ firstServer: "rally" }), "B", 9000);
  assert.equal(draw.startedAt, 9000);
  assert.equal(draw.firstServer, "B");
  assert.equal(draw.log, "");
  draw = scorePoint(draw, "A", 9100);
  assert.equal(draw.log, "A");
}

console.log("Todos los tests de puntuación y exportación han pasado.");
