import assert from "node:assert/strict";
import {
  addPlayer,
  deletePlayer,
  MAX_SAVED_PLAYERS,
  normalizePlayers,
  validatePlayerData
} from "./players.js";

{
  assert.deepEqual(normalizePlayers([" Luis ", "marco", "MÁRCO", "", "Ana\u0000"]), ["Ana", "Luis", "marco"]);
  assert.deepEqual(addPlayer(["Álvaro"], "alvaro"), ["Álvaro"]);
  assert.deepEqual(addPlayer(["Luis"], " Marta "), ["Luis", "Marta"]);
  assert.deepEqual(deletePlayer(["Álvaro", "Luis", "MARCO"], "marco"), ["Álvaro", "Luis"]);
}

{
  const valid = validatePlayerData({ version: 1, players: ["Marcos", "Luis"] });
  assert.deepEqual(valid, { version: 1, players: ["Luis", "Marcos"] });
  assert.equal(validatePlayerData(null), null);
  assert.equal(validatePlayerData({ version: 2, players: [] }), null);
  assert.equal(validatePlayerData({ version: 1, players: ["Luis", 7] }), null);
  assert.equal(validatePlayerData({ version: 1, players: ["Álvaro", "alvaro"] }), null);
  assert.equal(validatePlayerData({ version: 1, players: [], extra: true }), null);
  assert.equal(validatePlayerData({ version: 1, players: Array(MAX_SAVED_PLAYERS + 1).fill("Jugador") }), null);
}

{
  const names = Array.from({ length: MAX_SAVED_PLAYERS + 3 }, (_, index) => "Jugador " + String(index).padStart(2, "0"));
  assert.equal(normalizePlayers(names).length, MAX_SAVED_PLAYERS);
  assert.equal(addPlayer(names, "Jugador 49").length, MAX_SAVED_PLAYERS);
}

console.log("Todos los tests de jugadores han pasado.");
