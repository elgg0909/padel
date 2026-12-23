import { sanitizePlayerName } from "./score.js";

function normalizedKey(value) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
}

function validDate(value) {
  if (typeof value !== "string") return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function getPlayers(record, side) {
  const team = record?.teams?.[side];
  if (!team || !Array.isArray(team.players)) return [];
  const unique = new Map();
  for (const raw of team.players.slice(0, 2)) {
    const name = sanitizePlayerName(raw);
    if (name) unique.set(normalizedKey(name), name);
  }
  return [...unique.values()];
}

function getWinner(record) {
  if (record.winner === "A" || record.winner === "B") return record.winner;
  const setsWon = record.setsWon;
  if (setsWon && Number.isFinite(setsWon.A) && Number.isFinite(setsWon.B) && setsWon.A !== setsWon.B) {
    return setsWon.A > setsWon.B ? "A" : "B";
  }
  return null;
}

function compareNames(left, right) {
  return left.localeCompare(right, "es", { sensitivity: "base" }) || left.localeCompare(right, "es");
}

export function computeStats(records) {
  if (!Array.isArray(records)) return [];
  const ordered = records.map((record, index) => ({ record, index }))
    .filter(({ record }) => record && typeof record === "object" && record.finished === true)
    .sort((left, right) => validDate(left.record.date) - validDate(right.record.date) || right.index - left.index);
  const players = new Map();

  function ensurePlayer(name) {
    const key = normalizedKey(name);
    if (!players.has(key)) {
      players.set(key, {
        name,
        played: 0,
        won: 0,
        lost: 0,
        setsWon: 0,
        setsLost: 0,
        partnerCounts: new Map(),
        rivalCounts: new Map(),
        outcomes: []
      });
    }
    return players.get(key);
  }

  for (const { record } of ordered) {
    const sides = { A: getPlayers(record, "A"), B: getPlayers(record, "B") };
    const winner = getWinner(record);
    if (!winner) continue;
    const setScore = record.setsWon && Number.isFinite(record.setsWon.A) && Number.isFinite(record.setsWon.B)
      ? record.setsWon
      : (Array.isArray(record.sets) ? record.sets.reduce((sum, set) => {
        if (set && Number.isFinite(set.A) && Number.isFinite(set.B) && set.A !== set.B) {
          sum[set.A > set.B ? "A" : "B"] += 1;
        }
        return sum;
      }, { A: 0, B: 0 }) : { A: 0, B: 0 });

    for (const side of ["A", "B"]) {
      const opponent = side === "A" ? "B" : "A";
      const group = sides[side];
      const rivalGroup = sides[opponent];
      for (const name of group) {
        const stat = ensurePlayer(name);
        stat.played += 1;
        const didWin = side === winner;
        stat[didWin ? "won" : "lost"] += 1;
        stat.outcomes.push(didWin);
        stat.setsWon += setScore[side] || 0;
        stat.setsLost += setScore[opponent] || 0;
        for (const rival of rivalGroup) {
          const rivalStat = ensurePlayer(rival);
          const key = normalizedKey(rival);
          let entry = stat.rivalCounts.get(key);
          if (!entry) {
            entry = { name: rivalStat.name, played: 0, lost: 0 };
            stat.rivalCounts.set(key, entry);
          }
          entry.played += 1;
          if (!didWin) entry.lost += 1;
        }
      }
      if (group.length === 2) {
        const [first, second] = group;
        const firstStat = ensurePlayer(first);
        const secondStat = ensurePlayer(second);
        for (const [stat, partner] of [[firstStat, secondStat], [secondStat, firstStat]]) {
          const key = normalizedKey(partner.name);
          let entry = stat.partnerCounts.get(key);
          if (!entry) {
            entry = { name: partner.name, played: 0, won: 0 };
            stat.partnerCounts.set(key, entry);
          }
          entry.played += 1;
          if (side === winner) entry.won += 1;
        }
      }
    }
  }

  const result = [...players.values()].map((stat) => {
    let bestPartner = null;
    for (const candidate of stat.partnerCounts.values()) {
      if (candidate.played < 2) continue;
      if (!bestPartner || candidate.won > bestPartner.won ||
          (candidate.won === bestPartner.won && candidate.played > bestPartner.played) ||
          (candidate.won === bestPartner.won && candidate.played === bestPartner.played && compareNames(candidate.name, bestPartner.name) < 0)) {
        bestPartner = { ...candidate };
      }
    }
    let toughestRival = null;
    for (const candidate of stat.rivalCounts.values()) {
      if (candidate.lost < 2) continue;
      if (!toughestRival || candidate.lost > toughestRival.lost ||
          (candidate.lost === toughestRival.lost && candidate.played > toughestRival.played) ||
          (candidate.lost === toughestRival.lost && candidate.played === toughestRival.played && compareNames(candidate.name, toughestRival.name) < 0)) {
        toughestRival = { ...candidate };
      }
    }
    let streak = 0;
    if (stat.outcomes.length) {
      const currentOutcome = stat.outcomes[stat.outcomes.length - 1];
      for (let index = stat.outcomes.length - 1; index >= 0 && stat.outcomes[index] === currentOutcome; index -= 1) streak += 1;
      if (!currentOutcome) streak *= -1;
    }
    return {
      name: stat.name,
      played: stat.played,
      won: stat.won,
      lost: stat.lost,
      winRate: stat.played ? stat.won / stat.played : 0,
      setsWon: stat.setsWon,
      setsLost: stat.setsLost,
      bestPartner,
      toughestRival,
      streak
    };
  });
  return result.sort((left, right) => right.won - left.won || right.winRate - left.winRate || compareNames(left.name, right.name));
}
