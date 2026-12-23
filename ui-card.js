import { CARD_SIZE, drawResultCard } from "./card.js";

const REVOKE_DELAY_MS = 60000;

function download(blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "padel-reloj-resultado.png";
  link.setAttribute("aria-label", "Descargar imagen del resultado");
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}

function canvasBlob(canvas) {
  return new Promise((resolve) => {
    try {
      canvas.toBlob(resolve, "image/png");
    } catch {
      resolve(null);
    }
  });
}

export async function shareResultImage(record, formatDate, onMessage = () => {}) {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = CARD_SIZE;
    canvas.height = CARD_SIZE;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("canvas");
    drawResultCard(context, record, formatDate);
    const blob = await canvasBlob(canvas);
    if (!blob) throw new Error("blob");
    if (typeof File !== "function") {
      download(blob);
      return true;
    }
    const file = new File([blob], "padel-reloj-resultado.png", { type: "image/png" });
    let canShareFile = false;
    try {
      canShareFile = typeof navigator.share === "function" && typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] });
    } catch {
      canShareFile = false;
    }
    if (canShareFile) {
      try {
        await navigator.share({ files: [file] });
      } catch (error) {
        if (error && error.name === "AbortError") return false;
        download(blob);
      }
    } else {
      download(blob);
    }
    return true;
  } catch {
    onMessage("No se pudo crear la imagen del resultado.");
    return false;
  }
}
