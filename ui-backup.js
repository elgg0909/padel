import { createBackup, mergeMatches, parseBackup } from "./backup.js";
import { normalizePlayers } from "./players.js";

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const DEFAULT_FILENAME = "padel-reloj-copia";

function validPreferences(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const keys = Object.keys(value);
  if (keys.some((key) => key === "__proto__" || key === "constructor") ||
      keys.some((key) => !["version", "voice", "changeEnds", "courtMinutes"].includes(key)) ||
      value.version !== 1 || !["all", "key", "off"].includes(value.voice) || typeof value.changeEnds !== "boolean" ||
      (value.courtMinutes !== undefined && ![0, 60, 90, 120].includes(value.courtMinutes))) return null;
  return { version: 1, voice: value.voice, changeEnds: value.changeEnds, courtMinutes: value.courtMinutes ?? 0 };
}

function filenameDate() {
  const date = new Date();
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${DEFAULT_FILENAME}-${year}-${month}-${day}.json`;
}

function downloadBackup(text, filename, report) {
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.setAttribute("aria-label", "Descargar copia de seguridad");
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  report("Copia descargada. Guárdala en un sitio privado.");
}

async function offerBackup(text, filename, report) {
  const blob = new Blob([text], { type: "application/json" });
  if (typeof File !== "function") {
    downloadBackup(text, filename, report);
    return;
  }
  const file = new File([blob], filename, { type: "application/json" });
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
      report("Copia compartida. Guárdala en un sitio privado.");
      return;
    } catch (error) {
      if (error && error.name === "AbortError") return;
    }
  }
  downloadBackup(text, filename, report);
}

export function initBackupUI({ elements, getMatches, getPlayers, getPreferences, getTournament, applyImport, cleanRecord, validatePlayers, validateTournament }) {
  const { saveButton, fileInput, status } = elements;
  const report = (message) => {
    status.textContent = message;
  };

  saveButton.addEventListener("click", async () => {
    try {
      const tournament = getTournament();
      const data = {
        matches: getMatches(),
        players: { version: 1, players: getPlayers() },
        prefs: getPreferences()
      };
      if (tournament) data.tournament = tournament;
      await offerBackup(createBackup(data), filenameDate(), report);
    } catch {
      report("No se pudo crear la copia de seguridad.");
    }
  });

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files && fileInput.files[0];
    fileInput.value = "";
    if (!file) return;
    if (!Number.isFinite(file.size) || file.size < 1 || file.size > MAX_FILE_BYTES) {
      report("El archivo está vacío o supera el límite de 2 MB.");
      return;
    }
    try {
      const contents = await file.text();
      const parsed = parseBackup(contents, {
        match: cleanRecord,
        players: validatePlayers,
        prefs: validPreferences,
        tournament: validateTournament
      });
      if (!parsed.ok) {
        report("No se pudo recuperar esa copia. Comprueba que sea un JSON de Pádel Reloj válido.");
        return;
      }
      const active = getTournament() !== null;
      const hasPreferences = Object.hasOwn(parsed.data, "prefs");
      const hasTournament = Object.hasOwn(parsed.data, "tournament");
      const applyPreferences = !active && hasPreferences;
      const applyTournament = !active && hasTournament;
      const extrasMessage = active
        ? "Hay un americano en curso; se conservarán el torneo y las preferencias actuales."
        : "No hay un americano en curso; se sustituirán las preferencias y el americano si la copia los incluye.";
      const skipped = parsed.skipped;
      const prompt = `La copia trae ${parsed.data.matches.length} partidos válidos${skipped ? ` y ${skipped} descartables` : ""}. Los partidos se mezclarán con el historial actual y los jugadores se unirán. ${extrasMessage} ¿Recuperar copia?`;
      if (!window.confirm(prompt)) return;

      const current = getMatches();
      const merged = mergeMatches(current, parsed.data.matches);
      const currentIds = new Set(current.map((record) => record.id));
      const mergedIds = new Set(merged.map((record) => record.id));
      const importedIds = new Set();
      for (const record of parsed.data.matches) {
        if (!currentIds.has(record.id) && mergedIds.has(record.id)) importedIds.add(record.id);
      }
      const discarded = skipped + parsed.data.matches.length - importedIds.size;
      const players = validatePlayers({ version: 1, players: normalizePlayers([...getPlayers(), ...(parsed.data.players?.players || [])]) });
      try {
        applyImport({
          matches: merged,
          players: players.players,
          preferences: applyPreferences ? parsed.data.prefs : null,
          replacePreferences: applyPreferences,
          tournament: applyTournament ? parsed.data.tournament : null,
          replaceTournament: applyTournament
        });
      } catch {
        report("No se pudo guardar la copia recuperada. Los datos no se aplicaron.");
        return;
      }
      report(`Copia recuperada: ${importedIds.size} partidos importados y ${discarded} descartados.`);
    } catch {
      report("No se pudo leer el archivo de copia.");
    }
  });
}
