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
    finalSet: ["set", "super10"].includes(source.finalSet) ? source.finalSet : "set",
    firstServer: ["A", "B", "rally"].includes(source.firstServer) ? source.firstServer : "rally",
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
    finalSet: settings.finalSet || "set",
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
  if (set.stb) result.stb = true;
  return result;
}

export function copyMatch(state) {
  const result = {
    version: 2,
    settings: copySettings(state.settings),
    sets: state.sets.map(copySet),
    setsWon: { A: state.setsWon.A, B: state.setsWon.B },
    games: { A: state.games.A, B: state.games.B },
    points: { A: state.points.A, B: state.points.B },
    tieBreakPoints: { A: state.tieBreakPoints.A, B: state.tieBreakPoints.B },
    deuceCount: state.deuceCount,
    server: state.server,
    matchWinner: state.matchWinner,
    serverOrder: state.serverOrder ? { A: state.serverOrder.A, B: state.serverOrder.B } : { A: 0, B: 0 }
  };
  if (state.firstServer === "A" || state.firstServer === "B") result.firstServer = state.firstServer;
  if (state.startedAt !== undefined) result.startedAt = state.startedAt;
  if (Array.isArray(state.setEndedAt)) result.setEndedAt = [...state.setEndedAt];
  if (state.log !== undefined) result.log = state.log;
  if (state.logComplete !== undefined) result.logComplete = state.logComplete;
  if (state.timeWarnings) {
    result.timeWarnings = {
      tenMinutes: state.timeWarnings.tenMinutes,
      expired: state.timeWarnings.expired
    };
  }
  return result;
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
    server: normalized.firstServer === "rally" ? null : normalized.firstServer,
    matchWinner: null,
    serverOrder: { A: 0, B: 0 },
    log: "",
    logComplete: true,
    timeWarnings: { tenMinutes: false, expired: false },
    ...(normalized.firstServer === "rally" ? {} : { firstServer: normalized.firstServer })
  };
}

export function isSuperTieBreak(state) {
  return state.matchWinner === null && state.settings.bestOf === 3 &&
    state.settings.finalSet === "super10" && state.setsWon.A === 1 && state.setsWon.B === 1;
}

export function isTieBreak(state) {
  return state.matchWinner === null && ((state.games.A === 6 && state.games.B === 6) || isSuperTieBreak(state));
}

export function isServeDraw(state) {
  return state.server === null && state.matchWinner === null;
}

export function isGoldenPointActive(state) {
  if (isTieBreak(state) || state.points.A !== 3 || state.points.B !== 3) return false;
  if (state.settings.deuceRule === "golden") return true;
  return state.settings.deuceRule === "goldenAfter" &&
    state.deuceCount >= state.settings.goldenAfterDeuce;
}

export function getServingTeam(state) {
  if (isServeDraw(state)) return null;
  if (!isTieBreak(state)) return state.server;
  const totalPlayed = state.tieBreakPoints.A + state.tieBreakPoints.B;
  if (totalPlayed === 0) return state.server;
  const sequenceBlock = Math.floor((totalPlayed - 1) / 2);
  return sequenceBlock % 2 === 0 ? otherSide(state.server) : state.server;
}

export function getServingPlayer(state) {
  const side = getServingTeam(state);
  if (side === null || state.matchWinner !== null) return null;
  const order = state.serverOrder && (state.serverOrder.A === 0 || state.serverOrder.A === 1) &&
    (state.serverOrder.B === 0 || state.serverOrder.B === 1)
    ? state.serverOrder
    : { A: 0, B: 0 };
  const completedGames = state.sets.reduce((sum, set) => sum + set.A + set.B, 0) + state.games.A + state.games.B;
  let turn = completedGames;
  if (isTieBreak(state)) {
    turn += Math.ceil((state.tieBreakPoints.A + state.tieBreakPoints.B) / 2);
  }
  return (order[side] + Math.floor(turn / 2)) % 2;
}

export function shouldChangeEnds(prev, next) {
  if (!prev || !next || prev.matchWinner !== null || next.matchWinner !== null ||
      isServeDraw(prev) || isServeDraw(next)) return false;

  if (isTieBreak(prev)) {
    const previousPoints = prev.tieBreakPoints.A + prev.tieBreakPoints.B;
    if (next.sets.length > prev.sets.length) return true;
    if (!isTieBreak(next)) return false;
    const nextPoints = next.tieBreakPoints.A + next.tieBreakPoints.B;
    return nextPoints > previousPoints && nextPoints % 6 === 0;
  }

  if (next.sets.length > prev.sets.length) {
    const completedSet = next.sets[next.sets.length - 1];
    return Boolean(completedSet && (completedSet.A + completedSet.B) % 2 === 1);
  }
  if (next.sets.length !== prev.sets.length) return false;
  const previousGames = prev.games.A + prev.games.B;
  const nextGames = next.games.A + next.games.B;
  return nextGames === previousGames + 1 && nextGames % 2 === 1;
}

function otherSide(side) {
  return side === "A" ? "B" : "A";
}

function hasSetWon(games) {
  return (games.A >= 6 || games.B >= 6) && Math.abs(games.A - games.B) >= 2;
}

function registerSet(state, nextServer, tieBreakScore = null, now = undefined, superTieBreak = false) {
  const completed = superTieBreak
    ? { A: tieBreakScore.A, B: tieBreakScore.B, stb: true }
    : { A: state.games.A, B: state.games.B };
  if (tieBreakScore && !superTieBreak) completed.tb = { A: tieBreakScore.A, B: tieBreakScore.B };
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
  if (Number.isSafeInteger(now) && now >= 0) {
    if (!Array.isArray(state.setEndedAt)) state.setEndedAt = [];
    const previousEnd = state.setEndedAt.length ? state.setEndedAt[state.setEndedAt.length - 1] : 0;
    state.setEndedAt.push(Math.max(now, state.startedAt || 0, previousEnd));
  }
}

function winGame(state, winner, now = undefined) {
  state.games[winner] += 1;
  state.points = { A: 0, B: 0 };
  state.tieBreakPoints = { A: 0, B: 0 };
  state.deuceCount = 0;
  state.server = otherSide(state.server);
  if (hasSetWon(state.games)) registerSet(state, state.server, null, now);
}

function winTieBreak(state, winner, now = undefined) {
  const finalTieBreakScore = { A: state.tieBreakPoints.A, B: state.tieBreakPoints.B };
  if (isSuperTieBreak(state)) {
    registerSet(state, otherSide(state.server), finalTieBreakScore, now, true);
    return;
  }
  state.games[winner] = 7;
  registerSet(state, otherSide(state.server), finalTieBreakScore, now);
}

function returnToDeuce(state) {
  state.points = { A: 3, B: 3 };
  state.deuceCount += 1;
}

export function scorePoint(state, side, now = undefined) {
  if (!SIDES.includes(side)) throw new TypeError("El equipo debe ser A o B.");
  if (now !== undefined && (!Number.isSafeInteger(now) || now < 0)) throw new TypeError("La hora del punto no es válida.");
  if (state.matchWinner !== null) return copyMatch(state);

  const next = copyMatch(state);
  const opponent = otherSide(side);

  if (isServeDraw(next)) {
    next.server = side;
    next.firstServer = side;
    if (now !== undefined && next.startedAt === undefined) {
      next.startedAt = now;
      if (next.sets.length > 0) next.setEndedAt = Array(next.sets.length).fill(now);
    }
    return next;
  }

  if (now !== undefined && next.startedAt === undefined) {
    next.startedAt = now;
    if (next.sets.length > 0) next.setEndedAt = Array(next.sets.length).fill(now);
  }
  if (typeof next.log === "string" && next.logComplete !== false) {
    if (next.log.length < 2000) next.log += side;
    else next.logComplete = false;
  }

  if (isTieBreak(next)) {
    next.tieBreakPoints[side] += 1;
    const scored = next.tieBreakPoints[side];
    const conceded = next.tieBreakPoints[opponent];
    const target = isSuperTieBreak(next) ? 10 : 7;
    if (scored >= target && scored - conceded >= 2) winTieBreak(next, side, now);
    return next;
  }

  const own = next.points[side];
  const other = next.points[opponent];

  if (isGoldenPointActive(next)) {
    winGame(next, side, now);
    return next;
  }

  if (own === 4 && other === 3) {
    winGame(next, side, now);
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
    winGame(next, side, now);
    return next;
  }

  next.points[side] += 1;
  if (next.points[side] === 3 && next.points[opponent] === 3) next.deuceCount += 1;
  return next;
}

export function applySettings(state, settings) {
  const next = copyMatch(state);
  const previousFirstServer = next.settings.firstServer;
  next.settings = normalizeSettings(settings);
  const setsNeeded = (next.settings.bestOf + 1) / 2;
  if (next.setsWon.A >= setsNeeded) next.matchWinner = "A";
  else if (next.setsWon.B >= setsNeeded) next.matchWinner = "B";
  else next.matchWinner = null;
  if (next.matchWinner === null && previousFirstServer !== next.settings.firstServer &&
      next.sets.length === 0 && next.setsWon.A === 0 && next.setsWon.B === 0 &&
      next.games.A === 0 && next.games.B === 0 &&
      next.points.A === 0 && next.points.B === 0 &&
      next.tieBreakPoints.A === 0 && next.tieBreakPoints.B === 0 && next.deuceCount === 0) {
    next.server = next.settings.firstServer === "rally" ? null : next.settings.firstServer;
    if (next.settings.firstServer === "rally") delete next.firstServer;
    else next.firstServer = next.settings.firstServer;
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
  if (isSuperTieBreak(state)) return "STB " + state.tieBreakPoints.A + "-" + state.tieBreakPoints.B;
  if (isTieBreak(state)) return "TB " + state.tieBreakPoints.A + "-" + state.tieBreakPoints.B;
  if (isGoldenPointActive(state)) return "40-40 ORO";
  return pointLabel(state.points.A) + "-" + pointLabel(state.points.B);
}

export function shortMatchScore(state) {
  if (isServeDraw(state)) return "SORTEO SAQUE";
  if (isSuperTieBreak(state)) {
    return shortPointScore(state) + " · " + state.setsWon.A + "-" + state.setsWon.B;
  }
  return shortPointScore(state) + " · " + state.games.A + "-" + state.games.B;
}

function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hasOnlyKeys(value, allowed, required = []) {
  if (!isPlainObject(value)) return false;
  const keys = Object.keys(value);
  return keys.every((key) => allowed.includes(key)) &&
    required.every((key) => Object.prototype.hasOwnProperty.call(value, key));
}

function isNonNegativeInteger(value, max) {
  return Number.isInteger(value) && value >= 0 && value <= max;
}

function validTieBreakScore(score) {
  if (!hasOnlyKeys(score, SIDES, SIDES) || !SIDES.every((side) => isNonNegativeInteger(score[side], 10000))) return false;
  const high = Math.max(score.A, score.B);
  const low = Math.min(score.A, score.B);
  return high >= 7 && high - low >= 2;
}

function validSetScore(set) {
  if (!hasOnlyKeys(set, ["A", "B", "tb", "stb"], ["A", "B"]) ||
      !Number.isInteger(set.A) || !Number.isInteger(set.B) || set.A < 0 || set.B < 0) return false;
  if (set.stb !== undefined) {
    if (set.stb !== true || set.tb !== undefined || !isNonNegativeInteger(set.A, 10000) || !isNonNegativeInteger(set.B, 10000)) return false;
    const high = Math.max(set.A, set.B);
    return high >= 10 && high - Math.min(set.A, set.B) >= 2;
  }
  if (!isNonNegativeInteger(set.A, 7) || !isNonNegativeInteger(set.B, 7)) return false;
  const high = Math.max(set.A, set.B);
  const low = Math.min(set.A, set.B);
  const validGames = (high === 6 && low <= 4) || (high === 7 && (low === 5 || low === 6));
  if (!validGames) return false;
  if (set.tb !== undefined) return high === 7 && low === 6 && validTieBreakScore(set.tb);
  return true;
}

function validPlayerNames(players) {
  return hasOnlyKeys(players, SIDES, SIDES) && SIDES.every((side) => Array.isArray(players[side]) && players[side].length === 2 &&
    players[side].every((name) => typeof name === "string" && name.length <= 20 &&
      name === sanitizePlayerName(name)));
}

function validSettings(settings) {
  return hasOnlyKeys(settings, ["deuceRule", "goldenAfterDeuce", "bestOf", "finalSet", "firstServer", "names", "players"],
    ["deuceRule", "goldenAfterDeuce", "bestOf", "firstServer", "names", "players"]) &&
    ["golden", "advantage", "goldenAfter"].includes(settings.deuceRule) &&
    isNonNegativeInteger(settings.goldenAfterDeuce, 9) && settings.goldenAfterDeuce >= 2 &&
    (settings.bestOf === 1 || settings.bestOf === 3) &&
    (settings.finalSet === undefined || ["set", "super10"].includes(settings.finalSet)) &&
    (settings.firstServer === "A" || settings.firstServer === "B" || settings.firstServer === "rally") &&
    hasOnlyKeys(settings.names, SIDES, SIDES) &&
    SIDES.every((side) => typeof settings.names[side] === "string" && settings.names[side].length > 0 &&
      settings.names[side].length <= 20 && settings.names[side] === sanitizeTeamName(settings.names[side], side === "A" ? "Nosotros" : "Rivales")) &&
    validPlayerNames(settings.players);
}

function validStateBody(state) {
  if (!hasOnlyKeys(state, ["version", "settings", "sets", "setsWon", "games", "points", "tieBreakPoints", "deuceCount", "server", "matchWinner",
    "serverOrder", "firstServer", "startedAt", "setEndedAt", "log", "logComplete", "timeWarnings"],
  ["version", "settings", "sets", "setsWon", "games", "points", "tieBreakPoints", "deuceCount", "server", "matchWinner"])) return false;
  if (!isPlainObject(state.settings) || !validSettings(state.settings)) return false;
  if (!Array.isArray(state.sets) || state.sets.length > state.settings.bestOf || !state.sets.every(validSetScore)) return false;
  if (!hasOnlyKeys(state.setsWon, SIDES, SIDES) || !hasOnlyKeys(state.games, SIDES, SIDES) ||
      !hasOnlyKeys(state.points, SIDES, SIDES) || !hasOnlyKeys(state.tieBreakPoints, SIDES, SIDES)) return false;
  if (!SIDES.every((side) => isNonNegativeInteger(state.setsWon[side], 3))) return false;
  if (!SIDES.every((side) => isNonNegativeInteger(state.games[side], 6))) return false;
  if (!SIDES.every((side) => isNonNegativeInteger(state.points[side], 4))) return false;
  if (!SIDES.every((side) => isNonNegativeInteger(state.tieBreakPoints[side], 10000))) return false;
  if (!isNonNegativeInteger(state.deuceCount, 50)) return false;
  if (state.serverOrder !== undefined && (!hasOnlyKeys(state.serverOrder, SIDES, SIDES) ||
      !SIDES.every((side) => state.serverOrder[side] === 0 || state.serverOrder[side] === 1))) return false;
  if (state.firstServer !== undefined && state.firstServer !== "A" && state.firstServer !== "B") return false;
  if (state.startedAt !== undefined && !isNonNegativeInteger(state.startedAt, Number.MAX_SAFE_INTEGER)) return false;
  if (state.setEndedAt !== undefined && (!Array.isArray(state.setEndedAt) || state.setEndedAt.length > 3 ||
      !Array.isArray(state.sets) || state.setEndedAt.length > state.sets.length || state.startedAt === undefined ||
      !state.setEndedAt.every((time, index) => isNonNegativeInteger(time, Number.MAX_SAFE_INTEGER) &&
        time >= state.startedAt && (index === 0 || time >= state.setEndedAt[index - 1])))) return false;
  if (state.log !== undefined && (typeof state.log !== "string" || state.log.length > 2000 || !/^[AB]{0,2000}$/.test(state.log))) return false;
  if (state.logComplete !== undefined && (typeof state.logComplete !== "boolean" || state.log === undefined ||
      (state.logComplete === false && state.log.length !== 2000))) return false;
  if (state.timeWarnings !== undefined && (!hasOnlyKeys(state.timeWarnings, ["tenMinutes", "expired"], ["tenMinutes", "expired"]) ||
      typeof state.timeWarnings.tenMinutes !== "boolean" || typeof state.timeWarnings.expired !== "boolean")) return false;
  if (state.server === null) {
    if (state.settings.firstServer !== "rally" || state.sets.length !== 0 || state.setsWon.A !== 0 ||
        state.setsWon.B !== 0 || state.games.A !== 0 || state.games.B !== 0 || state.points.A !== 0 ||
        state.points.B !== 0 || state.tieBreakPoints.A !== 0 || state.tieBreakPoints.B !== 0 ||
        state.deuceCount !== 0 || state.matchWinner !== null) return false;
  } else if (state.server !== "A" && state.server !== "B") return false;
  if (state.matchWinner !== null && state.matchWinner !== "A" && state.matchWinner !== "B") return false;

  const counted = {
    A: state.sets.filter((set) => set.A > set.B).length,
    B: state.sets.filter((set) => set.B > set.A).length
  };
  if (counted.A !== state.setsWon.A || counted.B !== state.setsWon.B) return false;

  const superTieBreak = state.settings.bestOf === 3 && state.settings.finalSet === "super10" &&
    state.setsWon.A === 1 && state.setsWon.B === 1 && state.matchWinner === null;
  const tieBreak = state.games.A === 6 && state.games.B === 6;
  if (state.sets.some((set, index) => set.stb && (index !== 2 || state.settings.bestOf !== 3 ||
      state.settings.finalSet !== "super10" || state.setsWon.A + state.setsWon.B !== 3))) return false;
  if (!tieBreak && ((state.games.A === 6 && state.games.B <= 4) ||
      (state.games.B === 6 && state.games.A <= 4))) return false;
  if (tieBreak || superTieBreak) {
    if (superTieBreak && (state.games.A !== 0 || state.games.B !== 0)) return false;
    if (state.points.A !== 0 || state.points.B !== 0 || state.deuceCount !== 0) return false;
    const total = state.tieBreakPoints.A + state.tieBreakPoints.B;
    const lead = Math.abs(state.tieBreakPoints.A - state.tieBreakPoints.B);
    const target = superTieBreak ? 10 : 7;
    if (total > 0 && Math.max(state.tieBreakPoints.A, state.tieBreakPoints.B) >= target && lead >= 2) return false;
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
  return hasOnlyKeys(settings, ["goldenPoint", "bestOf", "firstServer", "names"], ["goldenPoint", "bestOf", "firstServer", "names"]) &&
    typeof settings.goldenPoint === "boolean" &&
    (settings.bestOf === 1 || settings.bestOf === 3) &&
    (settings.firstServer === "A" || settings.firstServer === "B") &&
    hasOnlyKeys(settings.names, SIDES, SIDES) && SIDES.every((side) => typeof settings.names[side] === "string" &&
      settings.names[side].length > 0 && settings.names[side].length <= 20 &&
      settings.names[side] === sanitizeTeamName(settings.names[side], side === "A" ? "Nosotros" : "Rivales"));
}

function validV1MatchState(state) {
  if (!hasOnlyKeys(state, ["version", "settings", "sets", "setsWon", "games", "points", "tieBreakPoints", "server", "matchWinner",
    "deuceCount", "serverOrder", "firstServer", "startedAt", "setEndedAt", "log", "logComplete", "timeWarnings"],
      ["version", "settings", "sets", "setsWon", "games", "points", "tieBreakPoints", "server", "matchWinner"]) ||
      state.version !== 1 || !validV1Settings(state.settings)) return false;
  if (state.deuceCount !== undefined && !isNonNegativeInteger(state.deuceCount, 50)) return false;
  if (state.serverOrder !== undefined && (!hasOnlyKeys(state.serverOrder, SIDES, SIDES) ||
      !SIDES.every((side) => state.serverOrder[side] === 0 || state.serverOrder[side] === 1))) return false;
  if (state.firstServer !== undefined && state.firstServer !== "A" && state.firstServer !== "B") return false;
  if (state.startedAt !== undefined && !isNonNegativeInteger(state.startedAt, Number.MAX_SAFE_INTEGER)) return false;
  if (state.setEndedAt !== undefined && (!Array.isArray(state.setEndedAt) || state.setEndedAt.length > 3 ||
      !Array.isArray(state.sets) || state.setEndedAt.length > state.sets.length || state.startedAt === undefined ||
      !state.setEndedAt.every((time, index) => isNonNegativeInteger(time, Number.MAX_SAFE_INTEGER) &&
        time >= state.startedAt && (index === 0 || time >= state.setEndedAt[index - 1])))) return false;
  if (state.log !== undefined && (typeof state.log !== "string" || state.log.length > 2000 || !/^[AB]{0,2000}$/.test(state.log))) return false;
  if (state.logComplete !== undefined && (typeof state.logComplete !== "boolean" || state.log === undefined ||
      (state.logComplete === false && state.log.length !== 2000))) return false;
  if (state.timeWarnings !== undefined && (!hasOnlyKeys(state.timeWarnings, ["tenMinutes", "expired"], ["tenMinutes", "expired"]) ||
      typeof state.timeWarnings.tenMinutes !== "boolean" || typeof state.timeWarnings.expired !== "boolean")) return false;
  if (!Array.isArray(state.sets) || state.sets.length > 3 || !state.sets.every((set) => {
    if (!hasOnlyKeys(set, SIDES, SIDES) || !isNonNegativeInteger(set.A, 7) || !isNonNegativeInteger(set.B, 7)) return false;
    const high = Math.max(set.A, set.B);
    const low = Math.min(set.A, set.B);
    return (high === 6 && low <= 4) || (high === 7 && (low === 5 || low === 6));
  })) return false;
  if (!hasOnlyKeys(state.setsWon, SIDES, SIDES) || !hasOnlyKeys(state.games, SIDES, SIDES) ||
      !hasOnlyKeys(state.points, SIDES, SIDES) || !hasOnlyKeys(state.tieBreakPoints, SIDES, SIDES)) return false;
  if (!SIDES.every((side) => isNonNegativeInteger(state.setsWon[side], 3)) ||
      !SIDES.every((side) => isNonNegativeInteger(state.games[side], 6)) ||
      !SIDES.every((side) => isNonNegativeInteger(state.points[side], 4)) ||
      !SIDES.every((side) => isNonNegativeInteger(state.tieBreakPoints[side], 10000))) return false;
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
