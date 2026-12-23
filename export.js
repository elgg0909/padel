function formatLocalDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Fecha desconocida";
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).format(date);
}

function formatSet(set) {
  const score = set.A + "-" + set.B;
  if (set.stb) {
    return Math.max(set.A, set.B) >= 10 && Math.abs(set.A - set.B) >= 2
      ? score + " (súper TB)"
      : "STB " + score;
  }
  return set.tb ? score + " (" + set.tb.A + "-" + set.tb.B + ")" : score;
}

export function formatResultText(record) {
  const left = record.teams.A.name;
  const right = record.teams.B.name;
  const lines = [
    "🎾 Partido de pádel · " + formatLocalDate(record.date),
    left + "  vs  " + right,
    record.sets.map(formatSet).join(" · ")
  ];
  if (record.finished && record.winner) {
    lines.push("🏆 Ganan " + record.teams[record.winner].name);
  } else {
    lines.push("⏸ Partido sin terminar");
  }
  return lines.join("\n");
}
