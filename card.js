export const CARD_SIZE = 1080;

const COLORS = Object.freeze({ background: "#101820", panel: "#18232b", lime: "#c7f464", text: "#f4f7f8", muted: "#a9b5bb" });

function safeText(value) {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f-\u009f]/g, "").trim().slice(0, 200) : "";
}

function safeScore(value, maximum = 99) {
  return Number.isInteger(value) && value >= 0 && value <= maximum ? value : 0;
}

function fitText(ctx, value, maxWidth, startSize = 34, minSize = 20) {
  const text = safeText(value);
  let size = startSize;
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size -= 1;
    ctx.font = `600 ${size}px system-ui, sans-serif`;
  }
  if (ctx.measureText(text).width <= maxWidth) return { text, size };
  let shortened = text;
  while (shortened.length > 1 && ctx.measureText(`${shortened}…`).width > maxWidth) shortened = shortened.slice(0, -1);
  return { text: `${shortened}…`, size };
}

function drawFit(ctx, value, x, y, maxWidth, startSize = 34, minSize = 20, color = COLORS.text, align = "left") {
  const fitted = fitText(ctx, value, maxWidth, startSize, minSize);
  ctx.font = `600 ${fitted.size}px system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(fitted.text, x, y, maxWidth);
}

function formatDuration(durationMs) {
  const seconds = Math.floor(durationMs / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return hours ? `${hours} h ${minutes} min` : `${minutes} min ${remainder} s`;
}

function setLabel(set) {
  if (!set || typeof set !== "object") return "–";
  return `${safeScore(set.A, 100)}–${safeScore(set.B, 100)}`;
}

export function drawResultCard(ctx, record, formatDate) {
  if (!ctx || typeof ctx.fillRect !== "function" || typeof ctx.fillText !== "function" || typeof ctx.measureText !== "function") {
    throw new TypeError("Se necesita un contexto de canvas válido.");
  }
  const match = record && typeof record === "object" ? record : {};
  ctx.fillStyle = COLORS.background;
  ctx.fillRect(0, 0, CARD_SIZE, CARD_SIZE);
  ctx.fillStyle = COLORS.lime;
  ctx.fillRect(80, 74, 10, 78);
  ctx.font = "700 58px system-ui, sans-serif";
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = "left";
  ctx.fillText("Pádel", 118, 130, 500);
  let date = "";
  try {
    date = typeof formatDate === "function" ? safeText(formatDate(match.date)) : safeText(match.date);
  } catch {
    date = "";
  }
  drawFit(ctx, date, 1000, 190, 900, 25, 18, COLORS.muted, "right");

  const teams = match.teams && typeof match.teams === "object" ? match.teams : {};
  const sideXs = { A: 80, B: 570 };
  for (const side of ["A", "B"]) {
    const team = teams[side] && typeof teams[side] === "object" ? teams[side] : {};
    const x = sideXs[side];
    ctx.fillStyle = COLORS.panel;
    ctx.fillRect(x, 245, 430, 225);
    ctx.fillStyle = COLORS.lime;
    ctx.fillRect(x, 245, 430, 5);
    drawFit(ctx, safeText(team.teamName || team.name || `Pareja ${side}`), x + 24, 305, 380, 32, 19, COLORS.lime);
    const players = Array.isArray(team.players) ? team.players : [];
    drawFit(ctx, players[0] || "Jugador 1", x + 24, 370, 380, 30, 18);
    drawFit(ctx, players[1] || "Jugador 2", x + 24, 420, 380, 30, 18);
  }

  ctx.font = "600 24px system-ui, sans-serif";
  ctx.fillStyle = COLORS.muted;
  ctx.textAlign = "center";
  ctx.fillText("RESULTADO", 540, 535, 300);
  const sets = Array.isArray(match.sets) ? match.sets.slice(0, 3) : [];
  const tileWidth = 112;
  const gap = 18;
  const totalWidth = sets.length ? sets.length * tileWidth + (sets.length - 1) * gap : tileWidth;
  const startX = (CARD_SIZE - totalWidth) / 2;
  for (let index = 0; index < Math.max(sets.length, 1); index += 1) {
    const set = sets[index];
    const x = startX + index * (tileWidth + gap);
    ctx.fillStyle = COLORS.panel;
    ctx.fillRect(x, 570, tileWidth, 142);
    ctx.font = "500 18px system-ui, sans-serif";
    ctx.fillStyle = COLORS.muted;
    ctx.textAlign = "center";
    ctx.fillText(`SET ${index + 1}`, x + tileWidth / 2, 600, tileWidth - 8);
    drawFit(ctx, set ? setLabel(set) : "–", x + tileWidth / 2, 650, tileWidth - 12, 31, 20, COLORS.text, "center");
    if (set && set.stb === true) {
      ctx.font = "500 15px system-ui, sans-serif";
      ctx.fillStyle = COLORS.lime;
      ctx.textAlign = "center";
      ctx.fillText("SÚPER TB", x + tileWidth / 2, 685, tileWidth - 8);
    } else if (set?.tb && typeof set.tb === "object") {
      ctx.font = "500 15px system-ui, sans-serif";
      ctx.fillStyle = COLORS.muted;
      ctx.textAlign = "center";
      ctx.fillText(`TB ${safeScore(set.tb.A, 100)}–${safeScore(set.tb.B, 100)}`, x + tileWidth / 2, 685, tileWidth - 8);
    }
  }

  const finished = match.finished === true;
  const winner = finished && (match.winner === "A" || match.winner === "B") ? match.winner : null;
  let resultText = "Sin terminar";
  if (winner) {
    const team = teams[winner] || {};
    const winnerName = safeText(team.name || team.teamName || `Pareja ${winner}`);
    resultText = `🏆 ${winnerName}`;
  }
  drawFit(ctx, resultText, 540, 810, 920, 38, 21, winner ? COLORS.lime : COLORS.muted, "center");
  if (Number.isInteger(match.durationMs) && match.durationMs >= 0 && match.durationMs <= 86400000) {
    ctx.font = "500 24px system-ui, sans-serif";
    ctx.fillStyle = COLORS.muted;
    ctx.textAlign = "center";
    ctx.fillText(`Duración ${formatDuration(match.durationMs)}`, 540, 900, 800);
  }
  return ctx;
}
