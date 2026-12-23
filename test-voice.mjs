import assert from "node:assert/strict";
import { createInitialState, scorePoint } from "./score.js";
import { announcement, scoreText } from "./voice.js";

const names = { A: "Marcos y Luis", B: "Juan y Pedro" };

function point(state, side, count = 1) {
  let current = state;
  for (let index = 0; index < count; index += 1) current = scorePoint(current, side);
  return current;
}

function winGame(state, side) {
  return point(state, side, 4);
}

function finishSet(state, winner, loserGames) {
  const loser = winner === "A" ? "B" : "A";
  const sequence = [];
  for (let index = 0; index < loserGames; index += 1) sequence.push(winner, loser);
  while (sequence.filter((side) => side === winner).length < 6) sequence.push(winner);
  let current = state;
  let previous = current;
  for (const side of sequence) {
    previous = current;
    current = winGame(current, side);
  }
  return { previous, next: current };
}

{
  const zero = createInitialState({ firstServer: "A" });
  assert.equal(scoreText(zero, names), "Cero iguales");
  const fifteenZero = point(zero, "A");
  assert.equal(announcement(zero, fifteenZero, names), "quince, nada");
  assert.equal(announcement(zero, fifteenZero, names, "key"), "");
  assert.equal(announcement(zero, fifteenZero, names, "off"), "");
  assert.equal(scoreText(fifteenZero, names), "quince, nada");
  const firstServerB = createInitialState({ firstServer: "B" });
  assert.equal(announcement(firstServerB, point(firstServerB, "A"), names), "nada, quince");

  const thirtyZero = point(zero, "A", 2);
  const thirtyFifteen = point(thirtyZero, "B");
  assert.equal(announcement(thirtyZero, thirtyFifteen, names), "treinta, quince");

  const fifteenAll = point(point(zero, "A"), "B");
  assert.equal(announcement(point(zero, "A"), fifteenAll, names), "quince iguales");
  const thirtyAll = point(point(point(zero, "A", 2), "B"), "B");
  assert.equal(scoreText(thirtyAll, names), "treinta iguales");

  const deuce = point(point(zero, "A", 3), "B", 3);
  assert.equal(scoreText(deuce, names), "Iguales");
  const advantageState = point(deuce, "A");
  assert.equal(scoreText(advantageState, names), "Ventaja Marcos y Luis");
}

{
  let state = createInitialState({ firstServer: "A" });
  const previous = state;
  state = winGame(state, "A");
  assert.equal(announcement(previous, state, names), "Juego para Marcos y Luis. 1 a 0. Cambio de lado");
  assert.equal(announcement(previous, state, names, "key", { changeEnds: false }), "Juego para Marcos y Luis. 1 a 0");

  const sixFour = finishSet(createInitialState({ firstServer: "A", bestOf: 3 }), "A", 4);
  assert.equal(announcement(sixFour.previous, sixFour.next, names), "Set para Marcos y Luis. 6 a 4");

  const sixThree = finishSet(createInitialState({ firstServer: "A", bestOf: 3 }), "A", 3);
  assert.equal(announcement(sixThree.previous, sixThree.next, names), "Set para Marcos y Luis. 6 a 3. Cambio de lado");

  const finalSet = finishSet(createInitialState({ firstServer: "A", bestOf: 1 }), "A", 4);
  assert.equal(announcement(finalSet.previous, finalSet.next, names), "Partido para Marcos y Luis");
}

{
  const draw = createInitialState({ firstServer: "rally" });
  assert.equal(announcement(draw, scorePoint(draw, "B"), names), "Saca Juan y Pedro. Empieza el partido");

  const goldenBefore = point(point(createInitialState({ firstServer: "A", deuceRule: "goldenAfter", goldenAfterDeuce: 2 }), "A", 3), "B", 3);
  const goldenMid = point(goldenBefore, "A");
  const goldenAfter = point(goldenMid, "B");
  assert.equal(announcement(goldenMid, goldenAfter, names), "Punto de oro");

  let atSixFive = createInitialState({ firstServer: "A", bestOf: 3 });
  const sequence = ["A", "B", "A", "B", "A", "B", "A", "B", "A", "B", "A"];
  for (const side of sequence) atSixFive = winGame(atSixFive, side);
  const tieBreak = winGame(atSixFive, "B");
  assert.equal(announcement(atSixFive, tieBreak, names), "Tie-break");
  const afterFirstTieBreakPoint = point(tieBreak, "A");
  assert.equal(announcement(tieBreak, afterFirstTieBreakPoint, names), "0 a 1");
  assert.equal(announcement(atSixFive, tieBreak, names, "key"), "Tie-break");
}

{
  const players = { A: ["Ana", "Alba"], B: ["Luis", "Lola"] };
  let state = createInitialState({ firstServer: "A", players });
  const previous = state;
  state = winGame(state, "A");
  assert.equal(announcement(previous, state, names), "Juego para Marcos y Luis. 1 a 0. Saca Luis. Cambio de lado");

  let firstSet = finishSet(createInitialState({ firstServer: "A", bestOf: 3, finalSet: "super10" }), "A", 0).next;
  const secondSet = finishSet(firstSet, "B", 0);
  assert.equal(announcement(secondSet.previous, secondSet.next, names), "Súper tie-break");
}

console.log("Todos los tests de voz han pasado.");
