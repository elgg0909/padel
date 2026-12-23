import { computeStats } from "./stats.js";

function item(label, value) {
  const row = document.createElement("p");
  const name = document.createElement("strong");
  name.textContent = label + ": ";
  const detail = document.createElement("span");
  detail.textContent = value;
  row.append(name, detail);
  return row;
}

export function renderStats(container, records) {
  while (container.firstChild) container.removeChild(container.firstChild);
  const stats = computeStats(records);
  if (stats.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-history";
    empty.textContent = "Todavía no hay estadísticas. Guarda partidos terminados con nombres de jugadores para empezar.";
    container.append(empty);
    return;
  }
  for (const player of stats) {
    const card = document.createElement("article");
    card.className = "stat-card";
    const title = document.createElement("h3");
    title.textContent = player.name;
    const streak = player.streak > 0
      ? `${player.streak} ${player.streak === 1 ? "victoria" : "victorias seguidas"}`
      : player.streak < 0 ? `${Math.abs(player.streak)} ${player.streak === -1 ? "derrota" : "derrotas seguidas"}` : "Sin racha";
    const partner = player.bestPartner
      ? `${player.bestPartner.name} (${player.bestPartner.won} victorias en ${player.bestPartner.played} partidos)`
      : "Sin datos suficientes";
    const rival = player.toughestRival
      ? `${player.toughestRival.name} (${player.toughestRival.lost} derrotas en ${player.toughestRival.played} partidos)`
      : "Sin datos suficientes";
    card.append(
      title,
      item("Partidos", String(player.played)),
      item("Victorias", `${player.won} (${Math.round(player.winRate * 100)}%)`),
      item("Sets", `${player.setsWon} ganados · ${player.setsLost} perdidos`),
      item("Racha actual", streak),
      item("Mejor compañero", partner),
      item("Rival más difícil", rival)
    );
    container.append(card);
  }
}
