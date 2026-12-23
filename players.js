import { sanitizePlayerName } from "./score.js";

export const PLAYERS_VERSION = 1;
export const MAX_SAVED_PLAYERS = 50;

function normalizedKey(value) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
}

function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

export function normalizePlayers(value) {
  if (!Array.isArray(value)) return [];
  const byKey = new Map();
  for (const candidate of value) {
    const name = sanitizePlayerName(candidate);
    if (!name) continue;
    const key = normalizedKey(name);
    if (!byKey.has(key)) byKey.set(key, name);
  }
  return [...byKey.values()]
    .sort((left, right) => left.localeCompare(right, "es", { sensitivity: "base" }))
    .slice(0, MAX_SAVED_PLAYERS);
}

export function addPlayer(players, candidate) {
  const name = sanitizePlayerName(candidate);
  if (!name) return normalizePlayers(players);
  return normalizePlayers([...(Array.isArray(players) ? players : []), name]);
}

export function deletePlayer(players, candidate) {
  const name = sanitizePlayerName(candidate);
  if (!name) return normalizePlayers(players);
  const key = normalizedKey(name);
  return normalizePlayers((Array.isArray(players) ? players : [])
    .filter((entry) => typeof entry !== "string" || normalizedKey(sanitizePlayerName(entry)) !== key));
}

export function validatePlayerData(value) {
  if (!isPlainObject(value) || value.version !== PLAYERS_VERSION ||
      !Array.isArray(value.players) || value.players.length > MAX_SAVED_PLAYERS ||
      Object.keys(value).some((key) => key !== "version" && key !== "players")) return null;
  if (value.players.some((name) => typeof name !== "string" || !sanitizePlayerName(name))) return null;
  const players = normalizePlayers(value.players);
  if (players.length !== value.players.length) return null;
  return { version: PLAYERS_VERSION, players };
}
