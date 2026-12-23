import {
  getServingTeam,
  getServingPlayer,
  isGoldenPointActive,
  isServeDraw,
  isSuperTieBreak,
  isTieBreak,
  shouldChangeEnds
} from "./score.js";

const POINT_WORDS = ["nada", "quince", "treinta", "cuarenta", "ventaja"];

function safeTeamName(names, side) {
  const candidate = names && typeof names[side] === "string" ? names[side].trim() : "";
  return candidate || (side === "A" ? "Pareja 1" : "Pareja 2");
}

function safeNumber(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

function pointWord(value) {
  return POINT_WORDS[safeNumber(value)] || "cero";
}

function pointScore(state, names) {
  const servingSide = getServingTeam(state) || "A";
  const otherSide = servingSide === "A" ? "B" : "A";
  const servingPoints = safeNumber(state.points[servingSide]);
  const otherPoints = safeNumber(state.points[otherSide]);
  if (servingPoints === 3 && otherPoints === 3) return "Iguales";
  if (servingPoints === 4 || otherPoints === 4) {
    const sideWithAdvantage = servingPoints === 4 ? servingSide : otherSide;
    return "Ventaja " + safeTeamName(names, sideWithAdvantage);
  }
  if (servingPoints === otherPoints) {
    return servingPoints === 0 ? "Cero iguales" : pointWord(servingPoints) + " iguales";
  }
  return pointWord(servingPoints) + ", " + pointWord(otherPoints);
}

function tieBreakScore(state) {
  const servingSide = getServingTeam(state) || "A";
  const otherSide = servingSide === "A" ? "B" : "A";
  const servingPoints = safeNumber(state.tieBreakPoints[servingSide]);
  const otherPoints = safeNumber(state.tieBreakPoints[otherSide]);
  if (servingPoints === otherPoints) return servingPoints + " iguales";
  return servingPoints + " a " + otherPoints;
}

function gameWinner(prev, next) {
  if (next.sets.length !== prev.sets.length) return null;
  if (next.games.A + next.games.B !== prev.games.A + prev.games.B + 1) return null;
  return next.games.A > prev.games.A ? "A" : "B";
}

function servingPlayerName(state) {
  const side = getServingTeam(state);
  if (!side) return "";
  const players = state.settings && state.settings.players && state.settings.players[side];
  const playerIndex = getServingPlayer(state);
  if (Array.isArray(players) && players.length === 2 && players[0] && players[1] && playerIndex !== null) {
    return players[playerIndex];
  }
  return "";
}

function servingName(state, names) {
  const side = getServingTeam(state);
  return servingPlayerName(state) || (side ? safeTeamName(names, side) : "");
}

function setAnnouncement(prev, next, names) {
  if (prev.matchWinner === null && next.matchWinner !== null) {
    return "Partido para " + safeTeamName(names, next.matchWinner);
  }
  if (next.sets.length > prev.sets.length) {
    const set = next.sets[next.sets.length - 1];
    if (!set) return "";
    const winner = set.A > set.B ? "A" : "B";
    const winnerGames = safeNumber(set[winner]);
    const loserGames = safeNumber(set[winner === "A" ? "B" : "A"]);
    return "Set para " + safeTeamName(names, winner) + ". " +
      winnerGames + " a " + loserGames;
  }
  return "";
}

export function scoreText(state, names = {}) {
  if (!state) return "";
  if (isServeDraw(state)) return "Sorteo del saque";
  if (state.matchWinner !== null) return "Partido para " + safeTeamName(names, state.matchWinner);
  if (isTieBreak(state)) return tieBreakScore(state);
  return pointScore(state, names);
}

export function announcement(prev, next, names = {}, mode = "all", options = {}) {
  if (!prev || !next) return "";
  const selectedMode = ["all", "key", "off"].includes(mode) ? mode : "all";
  if (selectedMode === "off") return "";

  let text = !isSuperTieBreak(prev) && isSuperTieBreak(next)
    ? "Súper tie-break"
    : setAnnouncement(prev, next, names);
  if (!text && isServeDraw(prev) && !isServeDraw(next)) {
    const server = next.server;
    text = server === "A" || server === "B"
      ? "Saca " + servingName(next, names) + ". Empieza el partido"
      : "Empieza el partido";
  }
  if (!text && !isTieBreak(prev) && isTieBreak(next)) text = "Tie-break";
  if (!text) {
    const winner = gameWinner(prev, next);
    if (winner) {
      const games = next.games;
      const winnerGames = safeNumber(games[winner]);
      const loserGames = safeNumber(games[winner === "A" ? "B" : "A"]);
      text = "Juego para " + safeTeamName(names, winner) + ". " +
        winnerGames + " a " + loserGames + (servingPlayerName(next) ? ". Saca " + servingPlayerName(next) : "");
    }
  }
  if (!text && !isGoldenPointActive(prev) && isGoldenPointActive(next)) text = "Punto de oro";

  const endsChange = (!options || options.changeEnds !== false) && shouldChangeEnds(prev, next);
  if (!text && (selectedMode === "all" || (selectedMode === "key" && isTieBreak(next)))) {
    text = scoreText(next, names);
  }
  if (selectedMode === "key" && !text && !endsChange) return "";
  if (selectedMode === "key" && !text && endsChange) return "Cambio de lado";
  if (endsChange) return text ? text + ". Cambio de lado" : "Cambio de lado";
  return text;
}
