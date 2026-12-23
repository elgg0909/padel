import { sanitizePlayerName, sanitizeTeamName } from "./score.js";

const SIDES = ["A", "B"];
const MAX_DURATION_MS = 86400000;

function isObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hasOnlyKeys(value, allowed, required = []) {
  if (!isObject(value)) return false;
  const keys = Object.keys(value);
  return keys.every((key) => allowed.includes(key)) &&
    required.every((key) => Object.prototype.hasOwnProperty.call(value, key));
}

function isDuration(value) {
  return Number.isInteger(value) && value >= 0 && value <= MAX_DURATION_MS;
}

function isBoundedScore(value) {
  return Number.isInteger(value) && value >= 0 && value <= 10000;
}

function validTieBreak(score, winnerRequired) {
  if (!hasOnlyKeys(score, SIDES, SIDES) || !SIDES.every((side) => Number.isSafeInteger(score[side]) && score[side] >= 0 && score[side] <= 10000)) return false;
  if (!winnerRequired) return Math.max(score.A, score.B) < 7 || Math.abs(score.A - score.B) < 2;
  return Math.max(score.A, score.B) >= 7 && Math.abs(score.A - score.B) >= 2;
}

function validFinalSet(set, finalSetAllowed) {
  if (!hasOnlyKeys(set, ["A", "B", "tb", "stb"], ["A", "B"]) ||
      !Number.isInteger(set.A) || !Number.isInteger(set.B) || set.A < 0 || set.B < 0) return false;
  if (set.stb !== undefined) {
    if (!finalSetAllowed || set.stb !== true || set.tb !== undefined || !isBoundedScore(set.A) || !isBoundedScore(set.B)) return false;
    return Math.max(set.A, set.B) >= 10 && Math.abs(set.A - set.B) >= 2;
  }
  if (set.A > 7 || set.B > 7) return false;
  const high = Math.max(set.A, set.B);
  const low = Math.min(set.A, set.B);
  if (!((high === 6 && low <= 4) || (high === 7 && (low === 5 || low === 6)))) return false;
  if (set.tb === undefined) return true;
  return high === 7 && low === 6 && validTieBreak(set.tb, true);
}

function validPartialSet(set, isLast, activeSuperTieBreak) {
  if (!isLast || !hasOnlyKeys(set, ["A", "B", "tb", "stb"], ["A", "B"]) ||
      !Number.isInteger(set.A) || !Number.isInteger(set.B) || set.A < 0 || set.B < 0) return false;
  if (set.stb !== undefined) {
    return activeSuperTieBreak && set.stb === true && set.tb === undefined && isBoundedScore(set.A) && isBoundedScore(set.B) &&
      (Math.max(set.A, set.B) < 10 || Math.abs(set.A - set.B) < 2);
  }
  if (set.A > 6 || set.B > 6) return false;
  if (set.tb !== undefined) {
    if (set.A !== 6 || set.B !== 6 || !validTieBreak(set.tb, false)) return false;
    return true;
  }
  if ((set.A === 6 && set.B <= 4) || (set.B === 6 && set.A <= 4)) return false;
  return true;
}

function cleanPair(candidate, fallback) {
  if (!hasOnlyKeys(candidate, ["teamName", "players", "name"], ["teamName", "players"]) ||
      typeof candidate.teamName !== "string" || !Array.isArray(candidate.players) || candidate.players.length !== 2 ||
      !candidate.players.every((player) => typeof player === "string" && player.length <= 20 && player === sanitizePlayerName(player)) ||
      (candidate.name !== undefined && (typeof candidate.name !== "string" || candidate.name.length > 64))) return null;
  const teamName = sanitizeTeamName(candidate.teamName, fallback);
  const players = candidate.players.map(sanitizePlayerName);
  const enteredPlayers = players.filter(Boolean);
  const name = enteredPlayers.length ? enteredPlayers.join(" / ") : teamName;
  if (candidate.name !== undefined && candidate.name !== name) return null;
  return { teamName, players, name };
}

export function cleanHistoryRecord(candidate) {
  if (!hasOnlyKeys(candidate,
      ["id", "date", "teams", "rule", "sets", "setsWon", "winner", "finished", "log", "firstServer", "bestOf", "finalSet", "durationMs", "setDurationsMs"],
      ["id", "date", "teams", "rule", "sets", "setsWon", "winner", "finished"])) return null;
  if (typeof candidate.id !== "string" || !/^[a-zA-Z0-9-]{1,80}$/.test(candidate.id) ||
      typeof candidate.date !== "string" || candidate.date.length > 50 || !Number.isFinite(Date.parse(candidate.date))) return null;
  if (!hasOnlyKeys(candidate.teams, SIDES, SIDES) ||
      !hasOnlyKeys(candidate.rule, ["deuceRule", "goldenAfterDeuce"], ["deuceRule", "goldenAfterDeuce"]) ||
      !Array.isArray(candidate.sets) || candidate.sets.length > 3 || !hasOnlyKeys(candidate.setsWon, SIDES, SIDES)) return null;
  const teams = {
    A: cleanPair(candidate.teams.A, "Nosotros"),
    B: cleanPair(candidate.teams.B, "Rivales")
  };
  if (!teams.A || !teams.B) return null;
  const ruleName = candidate.rule.deuceRule;
  const goldenAfterDeuce = candidate.rule.goldenAfterDeuce;
  if (!["golden", "advantage", "goldenAfter"].includes(ruleName) ||
      !Number.isInteger(goldenAfterDeuce) || goldenAfterDeuce < 2 || goldenAfterDeuce > 9) return null;
  if (![candidate.setsWon.A, candidate.setsWon.B].every((value) => Number.isInteger(value) && value >= 0 && value <= 3)) return null;
  if (typeof candidate.finished !== "boolean" ||
      (candidate.winner !== null && candidate.winner !== "A" && candidate.winner !== "B") ||
      candidate.finished !== (candidate.winner !== null)) return null;

  const bestOf = candidate.bestOf === undefined ? 3 : candidate.bestOf;
  const finalSet = candidate.finalSet === undefined ? "set" : candidate.finalSet;
  const bestOfProvided = candidate.bestOf !== undefined;
  if (![1, 3].includes(bestOf) || !["set", "super10"].includes(finalSet)) return null;
  if (bestOfProvided && candidate.sets.length > bestOf) return null;
  if (candidate.firstServer !== undefined && candidate.firstServer !== "A" && candidate.firstServer !== "B") return null;
  if (candidate.durationMs !== undefined && !isDuration(candidate.durationMs)) return null;
  if (candidate.log !== undefined && (typeof candidate.log !== "string" || candidate.log.length > 2000 || !/^[AB]{0,2000}$/.test(candidate.log))) return null;
  if (candidate.setDurationsMs !== undefined && (!Array.isArray(candidate.setDurationsMs) ||
      candidate.setDurationsMs.length > 3 || candidate.setDurationsMs.length !== candidate.sets.length ||
      !candidate.setDurationsMs.every(isDuration))) return null;

  const sets = [];
  let completedA = 0;
  let completedB = 0;
  const superTieBreakAllowed = bestOf === 3 && finalSet === "super10";
  for (let index = 0; index < candidate.sets.length; index += 1) {
    const sourceSet = candidate.sets[index];
    const isSuperSetSlot = superTieBreakAllowed && index === 2;
    const completed = validFinalSet(sourceSet, isSuperSetSlot);
    const activeSuperTieBreak = isSuperSetSlot && candidate.setsWon.A === 1 && candidate.setsWon.B === 1 && !candidate.finished;
    if (!completed && !validPartialSet(sourceSet, index === candidate.sets.length - 1, activeSuperTieBreak)) return null;
    if (completed) {
      if (sourceSet.A > sourceSet.B) completedA += 1;
      else completedB += 1;
    }
    const cleanSet = { A: sourceSet.A, B: sourceSet.B };
    if (sourceSet.tb !== undefined) cleanSet.tb = { A: sourceSet.tb.A, B: sourceSet.tb.B };
    if (sourceSet.stb === true) cleanSet.stb = true;
    sets.push(cleanSet);
  }
  if (candidate.setsWon.A !== completedA || candidate.setsWon.B !== completedB) return null;
  if (candidate.finished && (sets.some((set, index) => !validFinalSet(set, superTieBreakAllowed && index === 2)) ||
      candidate.winner !== (completedA > completedB ? "A" : "B"))) return null;
  if (bestOfProvided) {
    const setsNeeded = (bestOf + 1) / 2;
    if (candidate.finished) {
      if (candidate.setsWon[candidate.winner] < setsNeeded || candidate.setsWon[candidate.winner === "A" ? "B" : "A"] >= setsNeeded) return null;
    } else if (candidate.setsWon.A >= setsNeeded || candidate.setsWon.B >= setsNeeded) return null;
  }

  const clean = {
    id: candidate.id,
    date: new Date(candidate.date).toISOString(),
    teams,
    rule: { deuceRule: ruleName, goldenAfterDeuce },
    sets,
    setsWon: { A: candidate.setsWon.A, B: candidate.setsWon.B },
    winner: candidate.winner,
    finished: candidate.finished
  };
  for (const key of ["log", "firstServer", "bestOf", "finalSet", "durationMs", "setDurationsMs"]) {
    if (candidate[key] !== undefined) clean[key] = Array.isArray(candidate[key]) ? [...candidate[key]] : candidate[key];
  }
  return clean;
}
