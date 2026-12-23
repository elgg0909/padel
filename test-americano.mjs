import assert from "node:assert/strict";
import { createTournament, setResult, standings, validateTournament } from "./americano.js";

function partnersAcross(tournament) {
  const pairs = new Map();
  for (const round of tournament.rounds) for (const match of round.matches) for (const team of [match.A, match.B]) {
    const key = [...team].sort().join("|");
    pairs.set(key, (pairs.get(key) || 0) + 1);
  }
  return pairs;
}

const four = createTournament({ players: ["Uno", "Dos", "Tres", "Cuatro"], pointsPerMatch: 16, courts: 1 });
assert.equal(four.rounds.length, 3);
assert.equal(partnersAcross(four).size, 6);
assert.ok([...partnersAcross(four).values()].every((count) => count === 1));
const eight = createTournament({ players: ["A", "B", "C", "D", "E", "F", "G", "H"], courts: 2 });
assert.equal(eight.rounds.length, 7);
assert.equal(partnersAcross(eight).size, 28);
assert.ok([...partnersAcross(eight).values()].every((count) => count === 1));
for (let count = 4; count <= 16; count += 1) {
  const tournament = createTournament({ players: Array.from({ length: count }, (_, index) => `P${index + 1}`), courts: 4 });
  assert.ok(validateTournament(tournament));
  const appearances = new Map(tournament.players.map((name) => [name, 0]));
  for (const round of tournament.rounds) {
    const roundPlayers = round.matches.flatMap((match) => [...match.A, ...match.B]);
    assert.equal(new Set(roundPlayers).size, roundPlayers.length);
    for (const name of roundPlayers) appearances.set(name, appearances.get(name) + 1);
  }
  assert.ok(Math.max(...appearances.values()) - Math.min(...appearances.values()) <= 1, `desequilibrio con ${count} jugadores`);
}
const original = eight;
const scored = setResult(eight, 0, 0, 12, 12);
assert.equal(eight.rounds[0].matches[0].result, null);
assert.deepEqual(scored.rounds[0].matches[0].result, { A: 12, B: 12 });
assert.equal(setResult(scored, 0, 0, null, null).rounds[0].matches[0].result, null);
assert.throws(() => setResult(eight, 0, 0, 10, 5));
assert.throws(() => createTournament({ players: ["A", "a", "B", "C"] }));
assert.throws(() => createTournament({ players: ["<script>", "B", "C"] }));
const bad = JSON.parse(JSON.stringify(original));
bad.__proto__ = { polluted: true };
assert.equal(validateTournament(bad), false);
const resultTournament = setResult(eight, 0, 0, 16, 8);
const table = standings(resultTournament);
assert.equal(table.length, 8);
assert.equal(table[0].pointsFor, 16);
assert.equal(table[0].won, 1);
console.log("test-americano: ok");

// Todas las combinaciones de jugadores y pistas deben generar un torneo equilibrado.
for (let count = 4; count <= 16; count += 1) {
  for (let courts = 1; courts <= 4; courts += 1) {
    const names = Array.from({ length: count }, (_, index) => "Jugador " + (index + 1));
    const generated = createTournament({ players: names, pointsPerMatch: 24, courts });
    const total = new Map(names.map((name) => [name, 0]));
    for (const round of generated.rounds) for (const match of round.matches) for (const name of [...match.A, ...match.B]) total.set(name, total.get(name) + 1);
    if (count % 4 !== 0) assert.equal(new Set(total.values()).size, 1, "Todos deben jugar los mismos partidos");
    assert.equal(validateTournament(generated), true, count + " jugadores, " + courts + " pistas");
  }
}
