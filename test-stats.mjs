import assert from "node:assert/strict";
import { computeStats } from "./stats.js";

function match(id, date, playersA, playersB, winner, setsWon = { A: winner === "A" ? 2 : 0, B: winner === "B" ? 2 : 0 }) {
  return {
    id,
    date,
    teams: {
      A: { teamName: "Azul", players: playersA },
      B: { teamName: "Rojo", players: playersB }
    },
    setsWon,
    winner,
    finished: true
  };
}

const records = [
  match("3", "2026-03-03", ["Ana", "Bruno"], ["Carla", "Diego"], "A"),
  match("2", "2026-03-02", ["Ána", "BRUNO"], ["Carla", "Diego"], "B"),
  match("1", "2026-03-01", ["Ana", "Bruno"], ["Carla", "Diego"], "B")
];
const stats = computeStats(records);
const ana = stats.find((entry) => entry.name.toLocaleLowerCase("es") === "ana");
assert.ok(ana);
assert.equal(ana.played, 3);
assert.equal(ana.won, 1);
assert.equal(ana.lost, 2);
assert.equal(ana.winRate, 1 / 3);
assert.equal(ana.setsWon, 2);
assert.equal(ana.setsLost, 4);
assert.deepEqual(ana.bestPartner, { name: "Bruno", played: 3, won: 1 });
assert.deepEqual(ana.toughestRival, { name: "Carla", played: 3, lost: 2 });
assert.equal(ana.streak, 1);
assert.equal(stats.find((entry) => entry.name === "Carla").streak, -1);
assert.deepEqual(computeStats(null), []);
assert.deepEqual(computeStats([{ finished: false, teams: { A: { players: ["Fantasma"] } } }]), []);
assert.equal(computeStats([match("x", "2026-01-01", ["<img src=x>", ""], [], "A")])[0].name, "<img src=x>");
assert.equal(computeStats([match("x", "2026-01-01", ["<img src=x>", ""], [], "A")]).length, 1);
assert.equal(computeStats([match("x", "2026-01-01", ["N".repeat(5000), ""], [], "A")])[0].name.length, 20);
assert.equal(computeStats([match("x", "2026-01-01", ["Ana", "Ana"], [], "A")])[0].played, 1);
console.log("test-stats: ok");
