import { summarizeRecord } from "./summary.js";

export function renderRecordSummary(record, elements) {
  const summary = summarizeRecord(record);
  elements.container.hidden = summary === null;
  while (elements.chart.firstChild) elements.chart.removeChild(elements.chart.firstChild);
  if (!summary) {
    elements.text.textContent = "";
    return;
  }
  const names = { A: record.teams.A.name, B: record.teams.B.name };
  const streakName = summary.longestStreak.side ? names[summary.longestStreak.side] : "Sin racha";
  elements.text.textContent =
    `Puntos: ${summary.totalPoints.A}–${summary.totalPoints.B} · Puntos de oro: ${summary.goldenPoints.A}–${summary.goldenPoints.B} · Mejor racha: ${streakName} (${summary.longestStreak.length}) · Breaks: ${summary.breaks.A}–${summary.breaks.B}`;

  const svg = elements.chart;
  const width = 640;
  const height = 240;
  const left = 44;
  const right = 612;
  const top = 36;
  const bottom = 198;
  const minimum = Math.min(0, ...summary.diff);
  const maximum = Math.max(0, ...summary.diff);
  const span = Math.max(1, maximum - minimum);
  const yFor = (value) => bottom - ((value - minimum) / span) * (bottom - top);
  const zero = document.createElementNS("http://www.w3.org/2000/svg", "line");
  zero.setAttribute("class", "chart-zero-line");
  zero.setAttribute("x1", String(left));
  zero.setAttribute("x2", String(right));
  zero.setAttribute("y1", String(yFor(0)));
  zero.setAttribute("y2", String(yFor(0)));
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  const lastIndex = Math.max(1, summary.diff.length - 1);
  const points = summary.diff.map((value, index) => {
    const x = summary.diff.length === 1 ? (left + right) / 2 : left + ((right - left) * index) / lastIndex;
    return `${index === 0 ? "M" : "L"}${x.toFixed(2)} ${yFor(value).toFixed(2)}`;
  });
  path.setAttribute("class", "chart-difference-line");
  path.setAttribute("d", points.join(" "));
  const labelA = document.createElementNS("http://www.w3.org/2000/svg", "text");
  labelA.setAttribute("class", "chart-label chart-label-a");
  labelA.setAttribute("x", String(left));
  labelA.setAttribute("y", "20");
  labelA.textContent = names.A;
  const labelB = document.createElementNS("http://www.w3.org/2000/svg", "text");
  labelB.setAttribute("class", "chart-label chart-label-b");
  labelB.setAttribute("x", String(left));
  labelB.setAttribute("y", "230");
  labelB.setAttribute("text-anchor", "start");
  labelB.textContent = names.B;
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("aria-label", `Diferencia de puntos entre ${names.A} y ${names.B} durante ${summary.diff.length} puntos. La línea del cero separa la ventaja de cada pareja.`);
  svg.append(zero, path, labelA, labelB);
}
