import { createInitialState, isGoldenPointActive, isSuperTieBreak, isTieBreak, scorePoint } from "./score.js";

const SIDES = ["A", "B"];

function sameSets(left, right) {
  if (!Array.isArray(left) || left.length !== right.length) return false;
  return left.every((set, index) => {
    const expected = right[index];
    if (!set || typeof set !== "object" || !expected || typeof expected !== "object") return false;
    const keys = Object.keys(set).sort();
    const expectedKeys = Object.keys(expected).sort();
    if (keys.length !== expectedKeys.length || keys.some((key, keyIndex) => key !== expectedKeys[keyIndex])) return false;
    return keys.every((key) => {
      if (key === "tb") return set.tb && expected.tb && set.tb.A === expected.tb.A && set.tb.B === expected.tb.B;
      return set[key] === expected[key];
    });
  });
}

// Igual que al guardar un partido sin terminar: el set en juego va al final.
function setsWithCurrent(state) {
  const sets = [...state.sets];
  if (state.matchWinner !== null) return sets;
  const tb = { A: state.tieBreakPoints.A, B: state.tieBreakPoints.B };
  if (isSuperTieBreak(state)) sets.push({ ...tb, stb: true });
  else if (isTieBreak(state)) sets.push({ A: state.games.A, B: state.games.B, tb });
  else if (state.games.A > 0 || state.games.B > 0) sets.push({ A: state.games.A, B: state.games.B });
  return sets;
}

export function summarizeRecord(record) {
  if (!record || typeof record !== "object" || typeof record.log !== "string" ||
      !/^[AB]{1,2000}$/.test(record.log) || !SIDES.includes(record.firstServer)) return null;
  const bestOf = record.bestOf === undefined ? 3 : record.bestOf;
  const finalSet = record.finalSet === undefined ? "set" : record.finalSet;
  if (![1, 3].includes(bestOf) || !["set", "super10"].includes(finalSet)) return null;
  const rule = record.rule && typeof record.rule === "object" ? record.rule : {};
  const deuceRule = ["golden", "advantage", "goldenAfter"].includes(rule.deuceRule) ? rule.deuceRule : "goldenAfter";
  const goldenAfterDeuce = Number.isInteger(rule.goldenAfterDeuce) && rule.goldenAfterDeuce >= 2 && rule.goldenAfterDeuce <= 9
    ? rule.goldenAfterDeuce
    : 4;
  let state = createInitialState({ deuceRule, goldenAfterDeuce, bestOf, finalSet, firstServer: record.firstServer });
  const totalPoints = { A: 0, B: 0 };
  const goldenPoints = { A: 0, B: 0 };
  const breaks = { A: 0, B: 0 };
  const diff = [];
  let runningDiff = 0;
  let longestStreak = { side: null, length: 0 };
  let lastSide = null;
  let streakLength = 0;

  for (const side of record.log) {
    totalPoints[side] += 1;
    runningDiff += side === "A" ? 1 : -1;
    diff.push(runningDiff);
    if (side === lastSide) streakLength += 1;
    else {
      lastSide = side;
      streakLength = 1;
    }
    if (streakLength > longestStreak.length) longestStreak = { side, length: streakLength };

    if (state.matchWinner !== null) return null;
    const serving = state.server;
    if (isGoldenPointActive(state)) goldenPoints[side] += 1;
    const wasTieBreak = isTieBreak(state);
    const previousSetCount = state.sets.length;
    const next = scorePoint(state, side);
    if (!wasTieBreak) {
      let gameWinner = null;
      if (next.sets.length > previousSetCount) {
        const completed = next.sets[next.sets.length - 1];
        gameWinner = completed.A > completed.B ? "A" : "B";
      } else if (next.games.A !== state.games.A || next.games.B !== state.games.B) {
        gameWinner = next.games.A > state.games.A ? "A" : "B";
      }
      if (gameWinner && serving && serving !== gameWinner) breaks[gameWinner] += 1;
    }
    state = next;
  }

  if (!sameSets(record.sets, setsWithCurrent(state))) return null;
  if (record.setsWon && (record.setsWon.A !== state.setsWon.A || record.setsWon.B !== state.setsWon.B)) return null;
  return { totalPoints, goldenPoints, longestStreak, breaks, diff };
}
