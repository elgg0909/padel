import { sanitizePlayerName } from "./score.js";

export const TOURNAMENT_VERSION = 1;

function normalizedKey(value) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
}

function plainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hasDangerousKeys(value, seen = new Set()) {
  if (!value || typeof value !== "object") return false;
  if (seen.has(value)) return true;
  seen.add(value);
  if (!Array.isArray(value) && Object.keys(value).some((key) => key === "__proto__" || key === "constructor")) return true;
  for (const key of Object.keys(value)) if (hasDangerousKeys(value[key], seen)) return true;
  seen.delete(value);
  return false;
}

function exactKeys(value, allowed, required = allowed) {
  if (!plainObject(value)) return false;
  const keys = Object.keys(value);
  return keys.every((key) => allowed.includes(key)) && required.every((key) => Object.hasOwn(value, key));
}

function circlePairings(players) {
  const ring = [...players];
  if (ring.length % 2) ring.push(null);
  const rounds = ring.length - 1;
  const output = [];
  for (let round = 0; round < rounds; round += 1) {
    const pairs = [];
    for (let index = 0; index < ring.length / 2; index += 1) {
      const first = ring[index];
      const second = ring[ring.length - 1 - index];
      if (first !== null && second !== null) pairs.push([first, second]);
    }
    output.push(pairs);
    ring.splice(1, 0, ring.pop());
  }
  return output;
}

function combinations(items, count) {
  const output = [];
  function visit(start, chosen) {
    if (chosen.length === count) {
      output.push([...chosen]);
      return;
    }
    for (let index = start; index <= items.length - (count - chosen.length); index += 1) {
      chosen.push(items[index]);
      visit(index + 1, chosen);
      chosen.pop();
    }
  }
  visit(0, []);
  return output;
}

function choosePairs(pairs, count, played) {
  if (pairs.length === count) return pairs;
  let best = null;
  let bestScore = null;
  for (const candidate of combinations(pairs, count)) {
    const next = new Map(played);
    const selected = new Set(candidate.flat());
    for (const player of selected) next.set(player, (next.get(player) || 0) + 1);
    const values = [...played.keys()].map((player) => next.get(player) || 0);
    const spread = Math.max(...values) - Math.min(...values);
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0);
    const missed = [...played.keys()].filter((player) => !selected.has(player)).reduce((sum, player) => sum + (played.get(player) || 0), 0);
    const score = [spread, variance, -missed];
    if (!bestScore || score.some((value, index) => value < bestScore[index] && score.slice(0, index).every((prior, p) => prior === bestScore[p]))) {
      best = candidate;
      bestScore = score;
    }
  }
  return best || [];
}

function pairKey(first, second) {
  return [first, second].sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" })).join("\u0000");
}

function partnershipCost(pairs, partnerCounts) {
  return pairs.reduce((sum, pair) => sum + (partnerCounts.get(pairKey(pair[0], pair[1])) || 0), 0);
}

function bestPairing(active, courtCount, partnerCounts, opponentCounts) {
  let best = null;
  let bestPartnerCost = Infinity;
  let bestRivalCost = Infinity;
  for (const pairs of circlePairings(active)) {
    const partnerCost = partnershipCost(pairs, partnerCounts);
    if (partnerCost > bestPartnerCost) continue;
    const grouped = courtPairings(pairs, courtCount, opponentCounts);
    const rivalCost = grouped.reduce((sum, [first, second]) => sum + opponentCost(first, second, opponentCounts), 0);
    if (partnerCost < bestPartnerCost || rivalCost < bestRivalCost) {
      best = grouped;
      bestPartnerCost = partnerCost;
      bestRivalCost = rivalCost;
    }
  }
  return best || [];
}

function chooseParticipants(players, count, played) {
  let best = null;
  let bestScore = null;
  for (const candidate of combinations(players, count)) {
    const active = new Set(candidate);
    const values = players.map((name) => (played.get(name) || 0) + (active.has(name) ? 1 : 0));
    const spread = Math.max(...values) - Math.min(...values);
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0);
    const score = [spread, variance];
    const isBetter = !bestScore || score[0] < bestScore[0] || (score[0] === bestScore[0] && score[1] < bestScore[1]);
    if (isBetter) {
      best = candidate;
      bestScore = score;
    }
  }
  return best || [];
}

function opponentCost(pairOne, pairTwo, opponentCounts) {
  let cost = 0;
  for (const first of pairOne) for (const second of pairTwo) cost += opponentCounts.get(pairKey(first, second)) || 0;
  return cost;
}

function courtPairings(pairs, courts, opponentCounts) {
  const matchPairCount = Math.min(courts, Math.floor(pairs.length / 2));
  const selected = pairs.slice(0, matchPairCount * 2);
  let best = null;
  let bestCost = Infinity;
  function visit(remaining, matches, cost) {
    if (!remaining.length) {
      if (cost < bestCost) {
        bestCost = cost;
        best = matches;
      }
      return;
    }
    const first = remaining[0];
    for (let index = 1; index < remaining.length; index += 1) {
      const second = remaining[index];
      const next = remaining.filter((_, itemIndex) => itemIndex !== 0 && itemIndex !== index);
      visit(next, [...matches, [first, second]], cost + opponentCost(first, second, opponentCounts));
    }
  }
  visit(selected, [], 0);
  return best || [];
}

function buildSchedule(players, courts) {
  const courtCount = Math.min(courts, Math.floor(players.length / 4));
  if (courtCount * 4 !== players.length) {
    const played = new Map(players.map((name) => [name, 0]));
    const partnerships = new Map();
    const opponents = new Map();
    const rounds = [];
    for (let roundIndex = 0; roundIndex < players.length; roundIndex += 1) {
      const active = chooseParticipants(players, courtCount * 4, played);
      const grouped = bestPairing(active, courtCount, partnerships, opponents);
      const matches = grouped.map(([teamA, teamB]) => {
        for (const nameA of teamA) for (const nameB of teamB) {
          const key = pairKey(nameA, nameB);
          opponents.set(key, (opponents.get(key) || 0) + 1);
        }
        return { A: [...teamA], B: [...teamB], result: null };
      });
      for (let index = 0; index < active.length; index += 1) played.set(active[index], played.get(active[index]) + 1);
      const teams = grouped.flat();
      for (const team of teams) {
        const key = pairKey(team[0], team[1]);
        partnerships.set(key, (partnerships.get(key) || 0) + 1);
      }
      rounds.push({ matches });
      const values = [...played.values()];
      if (roundIndex + 1 >= players.length - 1 && Math.max(...values) === Math.min(...values)) break;
    }
    return rounds;
  }
  const pairings = circlePairings(players);
  const played = new Map(players.map((name) => [name, 0]));
  const opponents = new Map();
  const rounds = [];
  for (let roundIndex = 0; roundIndex < players.length; roundIndex += 1) {
    const allPairs = pairings[roundIndex % pairings.length];
    const chosen = choosePairs(allPairs, courtCount * 2, played);
    const grouped = courtPairings(chosen, courtCount, opponents);
    const matches = grouped.map(([teamA, teamB]) => {
      for (const first of teamA) for (const second of teamB) {
        const key = pairKey(first, second);
        opponents.set(key, (opponents.get(key) || 0) + 1);
      }
      return { A: [...teamA], B: [...teamB], result: null };
    });
    for (const name of chosen.flat()) played.set(name, played.get(name) + 1);
    rounds.push({ matches });
    const values = [...played.values()];
    if (roundIndex + 1 >= players.length - 1 && Math.max(...values) - Math.min(...values) <= 1) break;
  }
  return rounds;
}

export function createTournament({ players, pointsPerMatch = 24, courts = 1 } = {}) {
  if (!Array.isArray(players) || players.length < 4 || players.length > 16) {
    throw new TypeError("El torneo necesita entre 4 y 16 jugadores.");
  }
  if (![16, 24, 32].includes(pointsPerMatch)) throw new TypeError("Puntos por partido no válidos.");
  if (!Number.isInteger(courts) || courts < 1 || courts > 4) throw new TypeError("El número de pistas debe estar entre 1 y 4.");
  const cleanPlayers = players.map((candidate) => sanitizePlayerName(candidate));
  if (cleanPlayers.some((name) => !name)) throw new TypeError("Todos los jugadores deben tener un nombre válido.");
  const keys = cleanPlayers.map(normalizedKey);
  if (new Set(keys).size !== cleanPlayers.length) throw new TypeError("Los nombres de jugador deben ser únicos.");
  const tournament = {
    version: TOURNAMENT_VERSION,
    players: cleanPlayers,
    pointsPerMatch,
    courts,
    rounds: buildSchedule(cleanPlayers, courts)
  };
  if (!validateTournament(tournament)) throw new Error("No se pudo generar un torneo válido.");
  return tournament;
}

export function validateTournament(value) {
  if (hasDangerousKeys(value) || !exactKeys(value, ["version", "players", "pointsPerMatch", "courts", "rounds"]) ||
      value.version !== TOURNAMENT_VERSION || !Array.isArray(value.players) || value.players.length < 4 || value.players.length > 16 ||
      ![16, 24, 32].includes(value.pointsPerMatch) || !Number.isInteger(value.courts) || value.courts < 1 || value.courts > 4 ||
      !Array.isArray(value.rounds) || ![value.players.length - 1, value.players.length].includes(value.rounds.length)) return false;
  const clean = value.players.map((name) => typeof name === "string" ? sanitizePlayerName(name) : "");
  if (clean.some((name, index) => name !== value.players[index] || !name) || new Set(clean.map(normalizedKey)).size !== clean.length) return false;
  const names = new Set(clean);
  const played = new Map(clean.map((name) => [name, 0]));
  const matchCount = Math.min(value.courts, Math.floor(clean.length / 4));
  for (const round of value.rounds) {
    if (!exactKeys(round, ["matches"]) || !Array.isArray(round.matches) || round.matches.length !== matchCount) return false;
    const thisRound = new Set();
    for (const match of round.matches) {
      if (!exactKeys(match, ["A", "B", "result"]) || !Array.isArray(match.A) || !Array.isArray(match.B) ||
          match.A.length !== 2 || match.B.length !== 2) return false;
      for (const name of [...match.A, ...match.B]) {
        if (typeof name !== "string" || !names.has(name) || thisRound.has(name)) return false;
        thisRound.add(name);
        played.set(name, played.get(name) + 1);
      }
      if (match.result !== null && (!exactKeys(match.result, ["A", "B"]) ||
          !Number.isInteger(match.result.A) || !Number.isInteger(match.result.B) || match.result.A < 0 || match.result.B < 0 ||
          match.result.A + match.result.B !== value.pointsPerMatch)) return false;
    }
  }
  const appearances = [...played.values()];
  return Math.max(...appearances) - Math.min(...appearances) <= 1;
}

function cloneTournament(tournament) {
  return {
    version: tournament.version,
    players: [...tournament.players],
    pointsPerMatch: tournament.pointsPerMatch,
    courts: tournament.courts,
    rounds: tournament.rounds.map((round) => ({
      matches: round.matches.map((match) => ({ A: [...match.A], B: [...match.B], result: match.result ? { ...match.result } : null }))
    }))
  };
}

export function setResult(tournament, round, match, a, b) {
  if (!validateTournament(tournament)) throw new TypeError("Torneo no válido.");
  if (!Number.isInteger(round) || round < 0 || round >= tournament.rounds.length ||
      !Number.isInteger(match) || match < 0 || match >= tournament.rounds[round].matches.length) {
    throw new RangeError("Ronda o partido no válido.");
  }
  if (a !== null || b !== null) {
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a + b !== tournament.pointsPerMatch) {
      throw new RangeError("El resultado debe sumar los puntos del partido.");
    }
  }
  const next = cloneTournament(tournament);
  next.rounds[round].matches[match].result = a === null && b === null ? null : { A: a, B: b };
  return next;
}

export function standings(tournament) {
  if (!validateTournament(tournament)) throw new TypeError("Torneo no válido.");
  const table = new Map(tournament.players.map((name) => [name, { name, pointsFor: 0, played: 0, won: 0, difference: 0 }]));
  for (const round of tournament.rounds) for (const match of round.matches) {
    if (!match.result) continue;
    for (const side of ["A", "B"]) {
      const own = match.result[side];
      const opposition = match.result[side === "A" ? "B" : "A"];
      for (const name of match[side]) {
        const player = table.get(name);
        player.pointsFor += own;
        player.played += 1;
        player.difference += own - opposition;
        if (own > opposition) player.won += 1;
      }
    }
  }
  return [...table.values()].sort((left, right) => right.pointsFor - left.pointsFor || right.difference - left.difference ||
    right.won - left.won || left.name.localeCompare(right.name, "es", { sensitivity: "base" }) || left.name.localeCompare(right.name, "es"));
}
