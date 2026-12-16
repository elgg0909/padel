const SIDES = Object.freeze(["A", "B"]);

export function sanitizeTeamName(value, fallback) {
  if (typeof value !== "string") return fallback;
  const cleaned = value.replace(/[\u0000-\u001f\u007f-\u009f]/g, "").trim().slice(0, 20);
  return cleaned || fallback;
}

export function sanitizePlayerName(value) {
  return sanitizeTeamName(value, "");
}

function normalizePlayers(input) {
  const source = isPlainObject(input) ? input : {};
  return {
    A: [0, 1].map((index) => sanitizePlayerName(Array.isArray(source.A) ? source.A[index] : "")),
    B: [0, 1].map((index) => sanitizePlayerName(Array.isArray(source.B) ? source.B[index] : ""))
  };
}

export function normalizeSettings(input = {}) {
  const source = input && typeof input === "object" ? input : {};
  const rawNames = source.names && typeof source.names === "object" ? source.names : {};
  let deuceRule = source.deuceRule;
  if (!["golden", "advantage", "goldenAfter"].includes(deuceRule)) {
    deuceRule = typeof source.goldenPoint === "boolean"
      ? (source.goldenPoint ? "golden" : "advantage")
      : "goldenAfter";
  }
  return {
    deuceRule,
    goldenAfterDeuce: Number.isInteger(source.goldenAfterDeuce) && source.goldenAfterDeuce >= 2 && source.goldenAfterDeuce <= 9
      ? source.goldenAfterDeuce
      : 4,
    bestOf: source.bestOf === 1 ? 1 : 3,
    firstServer: source.firstServer === "B" ? "B" : "A",
    names: {
      A: sanitizeTeamName(rawNames.A, "Nosotros"),
      B: sanitizeTeamName(rawNames.B, "Rivales")
    },
    players: normalizePlayers(source.players)
  };
}

function copySettings(settings) {
  return {
    deuceRule: settings.deuceRule,
    goldenAfterDeuce: settings.goldenAfterDeuce,
    bestOf: settings.bestOf,
    firstServer: settings.firstServer,
    names: { A: settings.names.A, B: settings.names.B },
    players: {
      A: [settings.players.A[0], settings.players.A[1]],
      B: [settings.players.B[0], settings.players.B[1]]
    }
  };
}

function copySet(set) {
  const result = { A: set.A, B: set.B };
  if (set.tb) result.tb = { A: set.tb.A, B: set.tb.B };
  return result;
}

export function copyMatch(state) {
  return {
    version: 2,
    settings: copySettings(state.settings),
    sets: state.sets.map(copySet),
    setsWon: { A: state.setsWon.A, B: state.setsWon.B },
    games: { A: state.games.A, B: state.games.B },
    points: { A: state.points.A, B: state.points.B },
    tieBreakPoints: { A: state.tieBreakPoints.A, B: state.tieBreakPoints.B },
    deuceCount: state.deuceCount,
    server: state.server,
    matchWinner: state.matchWinner
  };
}

export function createInitialState(settings = {}) {
  const normalized = normalizeSettings(settings);
  return {
    version: 2,
    settings: normalized,
    sets: [],
    setsWon: { A: 0, B: 0 },
    games: { A: 0, B: 0 },
    points: { A: 0, B: 0 },
    tieBreakPoints: { A: 0, B: 0 },
    deuceCount: 0,
    server: normalized.firstServer,
    matchWinner: null
  };
}

export function isTieBreak(state) {
  return state.matchWinner === null && state.games.A === 6 && state.games.B === 6;
}

export function isGoldenPointActive(state) {
  if (isTieBreak(state) || state.points.A !== 3 || state.points.B !== 3) return false;
  if (state.settings.deuceRule === "golden") return true;
  return state.settings.deuceRule === "goldenAfter" &&
    state.deuceCount >= state.settings.goldenAfterDeuce;
}

export function getServingTeam(state) {
  if (!isTieBreak(state)) return state.server;
  const totalPlayed = state.tieBreakPoints.A + state.tieBreakPoints.B;
  if (totalPlayed === 0) return state.server;
  const sequenceBlock = Math.floor((totalPlayed - 1) / 2);
  return sequenceBlock % 2 === 0 ? otherSide(state.server) : state.server;
}

function otherSide(side) {
  return side === "A" ? "B" : "A";
}

function hasSetWon(games) {
  return (games.A >= 6 || games.B >= 6) && Math.abs(games.A - games.B) >= 2;
}

function registerSet(state, nextServer, tieBreakScore = null) {
  const completed = { A: state.games.A, B: state.games.B };
  if (tieBreakScore) completed.tb = { A: tieBreakScore.A, B: tieBreakScore.B };
  state.sets.push(completed);
  const winner = completed.A > completed.B ? "A" : "B";
  state.setsWon[winner] += 1;

  const setsNeeded = (state.settings.bestOf + 1) / 2;
  if (state.setsWon[winner] >= setsNeeded) state.matchWinner = winner;

  state.games = { A: 0, B: 0 };
  state.points = { A: 0, B: 0 };
  state.tieBreakPoints = { A: 0, B: 0 };
  state.deuceCount = 0;
  state.server = nextServer;
}

function winGame(state, winner) {
  state.games[winner] += 1;
  state.points = { A: 0, B: 0 };
  state.tieBreakPoints = { A: 0, B: 0 };
  state.deuceCount = 0;
  state.server = otherSide(state.server);
  if (hasSetWon(state.games)) registerSet(state, state.server);
}

function winTieBreak(state, winner) {
  const finalTieBreakScore = { A: state.tieBreakPoints.A, B: state.tieBreakPoints.B };
  state.games[winner] = 7;
  registerSet(state, otherSide(state.server), finalTieBreakScore);
}

function returnToDeuce(state) {
  state.points = { A: 3, B: 3 };
  state.deuceCount += 1;
}

export function scorePoint(state, side) {
  if (!SIDES.includes(side)) throw new TypeError("El equipo debe ser A o B.");
  if (state.matchWinner !== null) return copyMatch(state);

  const next = copyMatch(state);
  const opponent = otherSide(side);

  if (isTieBreak(next)) {
    next.tieBreakPoints[side] += 1;
    const scored = next.tieBreakPoints[side];
    const conceded = next.tieBreakPoints[opponent];
    if (scored >= 7 && scored - conceded >= 2) winTieBreak(next, side);
    return next;
  }

  const own = next.points[side];
  const other = next.points[opponent];

  if (isGoldenPointActive(next)) {
    winGame(next, side);
    return next;
  }

  if (own === 4 && other === 3) {
    winGame(next, side);
    return next;
  }

  if (own === 3 && other === 4) {
    returnToDeuce(next);
    return next;
  }

  if (own === 3 && other === 3) {
    next.points[side] = 4;
    return next;
  }

  if (own === 3 && other < 3) {
    winGame(next, side);
    return next;
  }

  next.points[side] += 1;
  if (next.points[side] === 3 && next.points[opponent] === 3) next.deuceCount += 1;
  return next;
}

export function applySettings(state, settings) {
  const next = copyMatch(state);
  next.settings = normalizeSettings(settings);
  const setsNeeded = (next.settings.bestOf + 1) / 2;
  if (next.setsWon.A >= setsNeeded) next.matchWinner = "A";
  else if (next.setsWon.B >= setsNeeded) next.matchWinner = "B";
  else next.matchWinner = null;
  if (next.sets.length === 0 && next.games.A === 0 && next.games.B === 0 &&
      next.points.A === 0 && next.points.B === 0 &&
      next.tieBreakPoints.A === 0 && next.tieBreakPoints.B === 0) {
    next.server = next.settings.firstServer;
  }
  return next;
}

export function currentSetNumber(state) {
  return state.sets.length + 1;
}

export function pointLabel(value) {
  return ["0", "15", "30", "40", "AD"][value] || "0";
}

export function shortPointScore(state) {
  if (isTieBreak(state)) return "TB " + state.tieBreakPoints.A + "-" + state.tieBreakPoints.B;
  if (isGoldenPointActive(state)) return "40-40 ORO";
  return pointLabel(state.points.A) + "-" + pointLabel(state.points.B);
}

export function shortMatchScore(state) {
  return shortPointScore(state) + " · " + state.games.A + "-" + state.games.B;
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonNegativeInteger(value, max) {
  return Number.isInteger(value) && value >= 0 && value <= max;
}

function validTieBreakScore(score) {
  if (!isPlainObject(score) || !SIDES.every((side) => Number.isSafeInteger(score[side]) && score[side] >= 0)) return false;
  const high = Math.max(score.A, score.B);
  const low = Math.min(score.A, score.B);
  return high >= 7 && high - low >= 2;
}

function validSetScore(set) {
  if (!isPlainObject(set) || !isNonNegativeInteger(set.A, 7) || !isNonNegativeInteger(set.B, 7)) return false;
  const high = Math.max(set.A, set.B);
  const low = Math.min(set.A, set.B);
  const validGames = (high === 6 && low <= 4) || (high === 7 && (low === 5 || low === 6));
  if (!validGames) return false;
  if (set.tb !== undefined) return high === 7 && low === 6 && validTieBreakScore(set.tb);
  return true;
}

function validPlayerNames(players) {
  return isPlainObject(players) && SIDES.every((side) => Array.isArray(players[side]) && players[side].length === 2 &&
    players[side].every((name) => typeof name === "string" && name.length <= 20 &&
      name === sanitizePlayerName(name)));
}

function validSettings(settings) {
  return isPlainObject(settings) &&
    ["golden", "advantage", "goldenAfter"].includes(settings.deuceRule) &&
    isNonNegativeInteger(settings.goldenAfterDeuce, 9) && settings.goldenAfterDeuce >= 2 &&
    (settings.bestOf === 1 || settings.bestOf === 3) &&
    (settings.firstServer === "A" || settings.firstServer === "B") &&
    isPlainObject(settings.names) &&
    SIDES.every((side) => typeof settings.names[side] === "string" && settings.names[side].length > 0 &&
      settings.names[side].length <= 20 && settings.names[side] === sanitizeTeamName(settings.names[side], side === "A" ? "Nosotros" : "Rivales")) &&
    validPlayerNames(settings.players);
}

function validStateBody(state) {
  if (!isPlainObject(state.settings) || !validSettings(state.settings)) return false;
  if (!Array.isArray(state.sets) || state.sets.length > 3 || !state.sets.every(validSetScore)) return false;
  if (!isPlainObject(state.setsWon) || !isPlainObject(state.games) ||
      !isPlainObject(state.points) || !isPlainObject(state.tieBreakPoints)) return false;
  if (!SIDES.every((side) => isNonNegativeInteger(state.setsWon[side], 3))) return false;
  if (!SIDES.every((side) => isNonNegativeInteger(state.games[side], 6))) return false;
  if (!SIDES.every((side) => isNonNegativeInteger(state.points[side], 4))) return false;
  if (!SIDES.every((side) => Number.isSafeInteger(state.tieBreakPoints[side]) && state.tieBreakPoints[side] >= 0)) return false;
  if (!isNonNegativeInteger(state.deuceCount, 50)) return false;
  if (state.server !== "A" && state.server !== "B") return false;
  if (state.matchWinner !== null && state.matchWinner !== "A" && state.matchWinner !== "B") return false;

  const counted = {
    A: state.sets.filter((set) => set.A > set.B).length,
    B: state.sets.filter((set) => set.B > set.A).length
  };
  if (counted.A !== state.setsWon.A || counted.B !== state.setsWon.B) return false;

  const tieBreak = state.games.A === 6 && state.games.B === 6;
  if (!tieBreak && ((state.games.A === 6 && state.games.B <= 4) ||
      (state.games.B === 6 && state.games.A <= 4))) return false;
  if (tieBreak) {
    if (state.points.A !== 0 || state.points.B !== 0 || state.deuceCount !== 0) return false;
    const total = state.tieBreakPoints.A + state.tieBreakPoints.B;
    const lead = Math.abs(state.tieBreakPoints.A - state.tieBreakPoints.B);
    if (total > 0 && Math.max(state.tieBreakPoints.A, state.tieBreakPoints.B) >= 7 && lead >= 2) return false;
  } else if (state.tieBreakPoints.A !== 0 || state.tieBreakPoints.B !== 0) {
    return false;
  }

  const hasAdvantage = state.points.A === 4 || state.points.B === 4;
  if (state.settings.deuceRule === "golden" && hasAdvantage) return false;
  if (hasAdvantage && !((state.points.A === 4 && state.points.B === 3) ||
      (state.points.B === 4 && state.points.A === 3))) return false;
  if (state.settings.deuceRule === "goldenAfter" && state.deuceCount >= state.settings.goldenAfterDeuce && hasAdvantage) return false;

  const setsNeeded = (state.settings.bestOf + 1) / 2;
  if (state.matchWinner === null) {
    return state.setsWon.A < setsNeeded && state.setsWon.B < setsNeeded;
  }
  const winnerHasEnough = state.setsWon[state.matchWinner] >= setsNeeded;
  return winnerHasEnough && state.games.A === 0 && state.games.B === 0 &&
    state.points.A === 0 && state.points.B === 0 && state.tieBreakPoints.A === 0 &&
    state.tieBreakPoints.B === 0 && state.deuceCount === 0;
}

function validV1Settings(settings) {
  return isPlainObject(settings) && typeof settings.goldenPoint === "boolean" &&
    (settings.bestOf === 1 || settings.bestOf === 3) &&
    (settings.firstServer === "A" || settings.firstServer === "B") &&
    isPlainObject(settings.names) && SIDES.every((side) => typeof settings.names[side] === "string" &&
      settings.names[side].length > 0 && settings.names[side].length <= 20 &&
      settings.names[side] === sanitizeTeamName(settings.names[side], side === "A" ? "Nosotros" : "Rivales"));
}

function validV1MatchState(state) {
  if (!isPlainObject(state) || state.version !== 1 || !validV1Settings(state.settings)) return false;
  if (!Array.isArray(state.sets) || state.sets.length > 3 || !state.sets.every((set) => {
    if (!isPlainObject(set) || !isNonNegativeInteger(set.A, 7) || !isNonNegativeInteger(set.B, 7)) return false;
    const high = Math.max(set.A, set.B);
    const low = Math.min(set.A, set.B);
    return (high === 6 && low <= 4) || (high === 7 && (low === 5 || low === 6));
  })) return false;
  if (!isPlainObject(state.setsWon) || !isPlainObject(state.games) || !isPlainObject(state.points) || !isPlainObject(state.tieBreakPoints)) return false;
  if (!SIDES.every((side) => isNonNegativeInteger(state.setsWon[side], 3)) ||
      !SIDES.every((side) => isNonNegativeInteger(state.games[side], 6)) ||
      !SIDES.every((side) => isNonNegativeInteger(state.points[side], 4)) ||
      !SIDES.every((side) => Number.isSafeInteger(state.tieBreakPoints[side]) && state.tieBreakPoints[side] >= 0)) return false;
  if (state.server !== "A" && state.server !== "B") return false;
  if (state.matchWinner !== null && state.matchWinner !== "A" && state.matchWinner !== "B") return false;
  const countedA = state.sets.filter((set) => set.A > set.B).length;
  const countedB = state.sets.filter((set) => set.B > set.A).length;
  if (countedA !== state.setsWon.A || countedB !== state.setsWon.B) return false;
  const tieBreak = state.games.A === 6 && state.games.B === 6;
  if (!tieBreak && ((state.games.A === 6 && state.games.B <= 4) || (state.games.B === 6 && state.games.A <= 4))) return false;
  if (tieBreak) {
    if (state.points.A !== 0 || state.points.B !== 0) return false;
    const total = state.tieBreakPoints.A + state.tieBreakPoints.B;
    const lead = Math.abs(state.tieBreakPoints.A - state.tieBreakPoints.B);
    if (total > 0 && Math.max(state.tieBreakPoints.A, state.tieBreakPoints.B) >= 7 && lead >= 2) return false;
  } else if (state.tieBreakPoints.A !== 0 || state.tieBreakPoints.B !== 0) return false;
  if (state.settings.goldenPoint && (state.points.A > 3 || state.points.B > 3)) return false;
  if (!state.settings.goldenPoint) {
    const hasAdvantage = state.points.A === 4 || state.points.B === 4;
    if (hasAdvantage && !((state.points.A === 4 && state.points.B === 3) || (state.points.B === 4 && state.points.A === 3))) return false;
  }
  const setsNeeded = (state.settings.bestOf + 1) / 2;
  if (state.matchWinner === null) return state.setsWon.A < setsNeeded && state.setsWon.B < setsNeeded;
  return state.setsWon[state.matchWinner] >= setsNeeded && state.games.A === 0 && state.games.B === 0 &&
    state.points.A === 0 && state.points.B === 0 && state.tieBreakPoints.A === 0 && state.tieBreakPoints.B === 0;
}

export function isValidMatchState(state) {
  return isPlainObject(state) && state.version === 2 && validStateBody(state);
}

export function migrateMatchState(candidate) {
  if (isValidMatchState(candidate)) return copyMatch(candidate);
  if (!validV1MatchState(candidate)) return null;
  const migrated = {
    ...candidate,
    version: 2,
    settings: normalizeSettings(candidate.settings),
    sets: candidate.sets.map((set) => ({ A: set.A, B: set.B })),
    deuceCount: candidate.points.A === 3 && candidate.points.B === 3 ? 1 : 0
  };
  return isValidMatchState(migrated) ? copyMatch(migrated) : null;
}
