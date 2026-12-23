import {
  applySettings,
  copyMatch,
  createInitialState,
  currentSetNumber,
  getServingPlayer,
  getServingTeam,
  isGoldenPointActive,
  isServeDraw,
  isSuperTieBreak,
  isTieBreak,
  migrateMatchState,
  normalizeSettings,
  pointLabel,
  sanitizePlayerName,
  sanitizeTeamName,
  scorePoint,
  shouldChangeEnds,
  shortMatchScore
} from "./score.js";
import { formatResultText } from "./export.js";
import { cleanHistoryRecord as cleanRecord } from "./record.js";
import { longestGap, makeKeepAliveWav, RETRY_DELAYS_MS } from "./keepalive.js";
import { announcement, scoreText } from "./voice.js";
import { addPlayer, deletePlayer, normalizePlayers, validatePlayerData } from "./players.js";
import { shareResultImage } from "./ui-card.js";
import { renderRecordSummary as renderSummary } from "./ui-summary.js";
import { renderStats } from "./ui-stats.js";
import { initAmericanoUI, TOURNAMENT_STORAGE_KEY } from "./ui-americano.js";
import { initBackupUI } from "./ui-backup.js";
import { validateTournament } from "./americano.js";

const STORAGE_KEY = "padel-reloj-state-v2";
const LEGACY_STORAGE_KEY = "padel-reloj-state-v1";
const MATCHES_KEY = "padel-reloj-matches-v1";
const PLAYERS_KEY = "padel-reloj-players-v1";
const PREFERENCES_KEY = "padel-reloj-prefs-v1";
const MAX_SAVED_MATCHES = 100;
const DEFAULT_PREFERENCES = Object.freeze({ version: 1, voice: "all", changeEnds: true, courtMinutes: 0 });
const elements = {
  matchTab: document.querySelector("#matchTab"),
  historyTab: document.querySelector("#historyTab"),
  statsTab: document.querySelector("#statsTab"),
  americanoTab: document.querySelector("#americanoTab"),
  matchView: document.querySelector("#matchView"),
  historyView: document.querySelector("#historyView"),
  statsView: document.querySelector("#statsView"),
  americanoView: document.querySelector("#americanoView"),
  start: document.querySelector("#startButton"),
  sessionStatus: document.querySelector("#sessionStatus"),
  systemMessage: document.querySelector("#systemMessage"),
  toast: document.querySelector("#toast"),
  teamAName: document.querySelector("#teamAName"),
  teamBName: document.querySelector("#teamBName"),
  helpNameA: document.querySelector("#helpNameA"),
  helpNameB: document.querySelector("#helpNameB"),
  setsA: document.querySelector("#setsA"),
  setsB: document.querySelector("#setsB"),
  gamesA: document.querySelector("#gamesA"),
  gamesB: document.querySelector("#gamesB"),
  pointsA: document.querySelector("#pointsA"),
  pointsB: document.querySelector("#pointsB"),
  serveA: document.querySelector("#serveA"),
  serveB: document.querySelector("#serveB"),
  setLabel: document.querySelector("#setLabel"),
  matchTime: document.querySelector("#matchTime"),
  setHistory: document.querySelector("#setHistory"),
  matchStatus: document.querySelector("#matchStatus"),
  serverStatus: document.querySelector("#serverStatus"),
  changeServer: document.querySelector("#changeServerButton"),
  goldenNotice: document.querySelector("#goldenNotice"),
  sideChangeNotice: document.querySelector("#sideChangeNotice"),
  pointA: document.querySelector("#pointAButton"),
  pointB: document.querySelector("#pointBButton"),
  undo: document.querySelector("#undoButton"),
  saveMatch: document.querySelector("#saveMatchButton"),
  resultActions: document.querySelector("#resultActions"),
  finalShare: document.querySelector("#finalShareButton"),
  finalCopy: document.querySelector("#finalCopyButton"),
  finalImage: document.querySelector("#finalImageButton"),
  finalPdf: document.querySelector("#finalPdfButton"),
  newMatch: document.querySelector("#newMatchButton"),
  rule: document.querySelector("#ruleSelect"),
  goldenAfterWrap: document.querySelector("#goldenAfterWrap"),
  goldenAfter: document.querySelector("#goldenAfterInput"),
  sets: document.querySelector("#setsSelect"),
  finalSet: document.querySelector("#finalSetSelect"),
  courtMinutes: document.querySelector("#courtMinutesSelect"),
  server: document.querySelector("#serverSelect"),
  nameA: document.querySelector("#nameAInput"),
  nameB: document.querySelector("#nameBInput"),
  playerA1: document.querySelector("#playerA1Input"),
  playerA2: document.querySelector("#playerA2Input"),
  playerB1: document.querySelector("#playerB1Input"),
  playerB2: document.querySelector("#playerB2Input"),
  savedPlayerOptions: document.querySelector("#savedPlayerOptions"),
  savedPlayers: document.querySelector("#savedPlayersList"),
  voiceMode: document.querySelector("#voiceModeSelect"),
  voiceTest: document.querySelector("#voiceTestButton"),
  voiceNotice: document.querySelector("#voiceNotice"),
  announceEnds: document.querySelector("#announceEndsInput"),
  clearHistory: document.querySelector("#clearHistoryButton"),
  historyList: document.querySelector("#historyList"),
  historyDetail: document.querySelector("#historyDetail"),
  backToHistory: document.querySelector("#backToHistoryButton"),
  detailTitle: document.querySelector("#detailTitle"),
  detailDate: document.querySelector("#detailDate"),
  detailTeams: document.querySelector("#detailTeams"),
  detailSets: document.querySelector("#detailSets"),
  detailWinner: document.querySelector("#detailWinner"),
  detailRule: document.querySelector("#detailRule"),
  detailDuration: document.querySelector("#detailDuration"),
  detailSummary: document.querySelector("#detailSummary"),
  detailSummaryText: document.querySelector("#detailSummaryText"),
  detailChart: document.querySelector("#detailChart"),
  detailShare: document.querySelector("#detailShareButton"),
  detailCopy: document.querySelector("#detailCopyButton"),
  detailImage: document.querySelector("#detailImageButton"),
  detailPdf: document.querySelector("#detailPdfButton"),
  detailDelete: document.querySelector("#detailDeleteButton"),
  statsList: document.querySelector("#statsList"),
  saveBackup: document.querySelector("#saveBackupButton"),
  backupFile: document.querySelector("#backupFileInput"),
  backupStatus: document.querySelector("#backupStatus"),
  printSheet: document.querySelector("#printSheet"),
  printTitle: document.querySelector("#printTitle"),
  printDate: document.querySelector("#printDate"),
  printTeams: document.querySelector("#printTeams"),
  printSets: document.querySelector("#printSets"),
  printWinner: document.querySelector("#printWinner"),
  printRule: document.querySelector("#printRule")
};

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function normalizePreferences(value) {
  if (!isObject(value) || value.version !== 1 ||
      Object.keys(value).some((key) => !["version", "voice", "changeEnds", "courtMinutes"].includes(key)) ||
      Object.keys(value).some((key) => key === "__proto__" || key === "constructor") ||
      !["all", "key", "off"].includes(value.voice) || typeof value.changeEnds !== "boolean" ||
      (value.courtMinutes !== undefined && ![0, 60, 90, 120].includes(value.courtMinutes))) {
    return { ...DEFAULT_PREFERENCES };
  }
  return { version: 1, voice: value.voice, changeEnds: value.changeEnds,
    courtMinutes: value.courtMinutes === undefined ? 0 : value.courtMinutes };
}

function readPreferences() {
  try {
    const raw = localStorage.getItem(PREFERENCES_KEY);
    if (raw === null) return { ...DEFAULT_PREFERENCES };
    if (raw.length > 4096) return { ...DEFAULT_PREFERENCES };
    return normalizePreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

function persistPreferences() {
  try {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
  } catch {
    showSystemMessage("No se pudieron guardar las preferencias en este dispositivo.");
  }
}

function readSavedPlayers() {
  try {
    const raw = localStorage.getItem(PLAYERS_KEY);
    if (raw === null) return { found: false, value: null };
    if (raw.length > 65536) return { found: true, value: null };
    return { found: true, value: validatePlayerData(JSON.parse(raw)) };
  } catch {
    return { found: true, value: null };
  }
}

function cleanSavedMatch(candidate) {
  return migrateMatchState(candidate);
}

function readSavedData() {
  const keys = [STORAGE_KEY, LEGACY_STORAGE_KEY];
  for (const key of keys) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) continue;
      if (raw.length > 1048576) return { found: true, sourceKey: key, value: null };
      const parsed = JSON.parse(raw);
      if (!isObject(parsed) || Object.keys(parsed).some((item) => !["version", "state", "history", "finalRecordId"].includes(item)) ||
          ![1, 2].includes(parsed.version) || !Array.isArray(parsed.history) || parsed.history.length > 100) {
        return { found: true, sourceKey: key, value: null };
      }
      const restoredState = cleanSavedMatch(parsed.state);
      if (!restoredState) return { found: true, sourceKey: key, value: null };
      const restoredHistory = [];
      for (const snapshot of parsed.history.slice(-100)) {
        const restored = cleanSavedMatch(snapshot);
        if (restored) restoredHistory.push(restored);
      }
      const finalRecordId = typeof parsed.finalRecordId === "string" && /^[a-zA-Z0-9-]{1,80}$/.test(parsed.finalRecordId)
        ? parsed.finalRecordId
        : null;
      return {
        found: true,
        sourceKey: key,
        value: { state: restoredState, history: restoredHistory, finalRecordId }
      };
    } catch {
      return { found: true, sourceKey: key, value: null };
    }
  }
  return { found: false, sourceKey: null, value: null };
}

function readMatchHistory() {
  try {
    const raw = localStorage.getItem(MATCHES_KEY);
    if (raw === null) return [];
    if (raw.length > 2097152) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      localStorage.removeItem(MATCHES_KEY);
      return [];
    }
    return parsed.slice(0, MAX_SAVED_MATCHES).map(cleanRecord).filter(Boolean);
  } catch {
    return [];
  }
}

const saved = readSavedData();
let state = saved.value ? saved.value.state : createInitialState();
let undoHistory = saved.value ? saved.value.history : [];
let savedMatches = readMatchHistory();
let preferences = readPreferences();
let finalRecordId = saved.value ? saved.value.finalRecordId : null;
let selectedRecordId = null;
let sideChangePending = false;
let audio = null;
let audioUrl = null;
let sessionActive = false;
let startVoicePlayed = false;
let playerNamesSavedForMatch = false;
let startAttempt = 0;
let retryTimer = null;
let retryIndex = 0;
let heartbeatTimer = null;
let lastBeatAt = 0;
let hiddenSince = null;
let largestHiddenGap = 0;
let mediaHandlersMissing = [];
let lastWatchCommand = "";
let lastWatchCommandAt = 0;
let toastTimer = 0;
let clockTimer = null;
let lastClockSuffix = "";
const storedPlayers = readSavedPlayers();
let savedPlayers = storedPlayers.value
  ? storedPlayers.value.players
  : normalizePlayers(savedMatches.flatMap((record) => [
      ...record.teams.A.players,
      ...record.teams.B.players
    ]));

function persistSavedPlayers() {
  try {
    localStorage.setItem(PLAYERS_KEY, JSON.stringify({ version: 1, players: savedPlayers }));
  } catch {
    showSystemMessage("No se pudieron guardar los jugadores en este dispositivo.");
  }
}

if (!storedPlayers.found || !storedPlayers.value) persistSavedPlayers();

if (saved.found && !saved.value) {
  try {
    localStorage.removeItem(saved.sourceKey);
  } catch {
    // El almacenamiento puede estar bloqueado por el navegador.
  }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      version: 2,
      state,
      history: undoHistory.slice(-100),
      finalRecordId
    }));
  } catch {
    elements.systemMessage.textContent = "No se pudo guardar el marcador en este dispositivo.";
    elements.systemMessage.hidden = false;
  }
}

function persistMatches() {
  try {
    localStorage.setItem(MATCHES_KEY, JSON.stringify(savedMatches.slice(0, MAX_SAVED_MATCHES)));
  } catch {
    showSystemMessage("No se pudo guardar el historial en este dispositivo.");
  }
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    elements.toast.hidden = true;
  }, 1500);
}

function courtTimeLimitMs() {
  return preferences.courtMinutes * 60000;
}

function checkCourtTime(at = Date.now()) {
  const limit = courtTimeLimitMs();
  if (limit === 0 || !Number.isSafeInteger(state.startedAt)) return;
  const remaining = limit - matchDurationMs(at);
  const announceTenMinutes = remaining <= 600000 && !state.timeWarnings?.tenMinutes;
  const announceExpired = remaining <= 0 && !state.timeWarnings?.expired;
  if (!announceTenMinutes && !announceExpired) return;

  state = copyMatch(state);
  if (!state.timeWarnings) state.timeWarnings = { tenMinutes: false, expired: false };
  if (announceTenMinutes) state.timeWarnings.tenMinutes = true;
  if (announceExpired) state.timeWarnings.expired = true;
  persist();
  if (announceTenMinutes) {
    showSystemMessage("Quedan 10 minutos de pista.");
    showToast("Quedan 10 minutos de pista");
    if (preferences.voice !== "off") speakText("Quedan 10 minutos de pista");
  }
  if (announceExpired) {
    showSystemMessage("Se acabó el tiempo de pista.");
    showToast("Se acabó el tiempo de pista");
    if (preferences.voice !== "off") speakText("Se acabó el tiempo de pista");
  }
  updateMediaMetadata();
}

function updateClockDisplay() {
  const hasStarted = Number.isSafeInteger(state.startedAt);
  elements.matchTime.hidden = !hasStarted;
  elements.matchTime.textContent = hasStarted ? "Tiempo " + formatDuration(matchDurationMs()) : "";
  const limit = courtTimeLimitMs();
  const remaining = limit > 0 ? limit - matchDurationMs() : Infinity;
  const suffix = remaining > 540000 && remaining <= 600000 ? "10 MIN" : "";
  if (suffix !== lastClockSuffix) {
    lastClockSuffix = suffix;
    updateMediaMetadata();
  }
  checkCourtTime();
}

function showSystemMessage(message) {
  elements.systemMessage.textContent = message;
  elements.systemMessage.hidden = false;
}

function clearSystemMessage() {
  elements.systemMessage.textContent = "";
  elements.systemMessage.hidden = true;
}

function playerKey(value) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
}

function playerInputs() {
  return [elements.playerA1, elements.playerA2, elements.playerB1, elements.playerB2];
}

function refreshPlayerDatalist(activeInput = null) {
  const inputs = playerInputs();
  const chosenElsewhere = new Set(inputs
    .filter((input) => input !== activeInput)
    .map((input) => sanitizePlayerName(input.value))
    .filter(Boolean)
    .map(playerKey));
  while (elements.savedPlayerOptions.firstChild) elements.savedPlayerOptions.removeChild(elements.savedPlayerOptions.firstChild);
  for (const name of savedPlayers) {
    if (chosenElsewhere.has(playerKey(name))) continue;
    const option = document.createElement("option");
    option.value = name;
    elements.savedPlayerOptions.append(option);
  }
}

function renderSavedPlayers() {
  while (elements.savedPlayers.firstChild) elements.savedPlayers.removeChild(elements.savedPlayers.firstChild);
  if (savedPlayers.length === 0) {
    const empty = document.createElement("li");
    empty.className = "saved-player-empty";
    empty.textContent = "Todavía no hay jugadores guardados.";
    elements.savedPlayers.append(empty);
    refreshPlayerDatalist();
    return;
  }
  for (const name of savedPlayers) {
    const row = document.createElement("li");
    row.className = "saved-player-row";
    const label = document.createElement("span");
    label.textContent = name;
    const remove = document.createElement("button");
    remove.className = "button button-danger saved-player-remove";
    remove.type = "button";
    remove.textContent = "Borrar";
    remove.setAttribute("aria-label", "Borrar jugador " + name);
    remove.addEventListener("click", () => {
      if (!window.confirm("¿Borrar a " + name + " de los jugadores guardados?")) return;
      savedPlayers = deletePlayer(savedPlayers, name);
      persistSavedPlayers();
      renderSavedPlayers();
    });
    row.append(label, remove);
    elements.savedPlayers.append(row);
  }
  refreshPlayerDatalist();
}

function rememberCurrentPlayers(force = false) {
  if (playerNamesSavedForMatch && !force) return;
  for (const input of playerInputs()) savedPlayers = addPlayer(savedPlayers, input.value);
  persistSavedPlayers();
  renderSavedPlayers();
  playerNamesSavedForMatch = true;
}

function availableSpeechVoices() {
  try {
    const engine = window.speechSynthesis;
    return engine && typeof engine.getVoices === "function" ? engine.getVoices() : [];
  } catch {
    return [];
  }
}

function updateVoiceNotice() {
  try {
    if (!window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== "function") {
      elements.voiceNotice.textContent = "La voz no está disponible en este navegador.";
      return;
    }
    const voices = availableSpeechVoices();
    if (voices.length === 0) {
      elements.voiceNotice.textContent = "Todavía no hay voces del sistema disponibles.";
    } else if (!voices.some((voice) => typeof voice.lang === "string" && /^es(?:-|$)/i.test(voice.lang))) {
      elements.voiceNotice.textContent = "El sistema no ofrece una voz española disponible.";
    } else {
      elements.voiceNotice.textContent = "";
    }
  } catch {
    elements.voiceNotice.textContent = "La voz no está disponible en este navegador.";
  }
}

function cancelSpeech() {
  try {
    if (window.speechSynthesis && typeof window.speechSynthesis.cancel === "function") {
      window.speechSynthesis.cancel();
    }
  } catch {
    // La locución es opcional; no afecta al marcador.
  }
}

function speakText(text) {
  if (typeof text !== "string" || !text.trim()) return false;
  try {
    const engine = window.speechSynthesis;
    if (!engine || typeof engine.speak !== "function" || typeof window.SpeechSynthesisUtterance !== "function") return false;
    const utterance = new window.SpeechSynthesisUtterance(text);
    utterance.lang = "es-ES";
    const voices = availableSpeechVoices();
    const spanishVoices = voices.filter((voice) => typeof voice.lang === "string" && /^es(?:-|$)/i.test(voice.lang));
    const voice = spanishVoices.find((candidate) => candidate.localService === true) || spanishVoices[0];
    if (voice) utterance.voice = voice;
    engine.speak(utterance);
    return true;
  } catch {
    updateVoiceNotice();
    return false;
  }
}

function announceTransition(previous, next) {
  cancelSpeech();
  if (preferences.voice === "off") return;
  const names = {
    A: state.settings.players.A.filter(Boolean).join(" y ") || state.settings.names.A,
    B: state.settings.players.B.filter(Boolean).join(" y ") || state.settings.names.B
  };
  speakText(announcement(previous, next, names, preferences.voice, { changeEnds: preferences.changeEnds }));
}

function announceCorrection() {
  cancelSpeech();
  if (preferences.voice === "off") return;
  const names = {
    A: state.settings.players.A.filter(Boolean).join(" y ") || state.settings.names.A,
    B: state.settings.players.B.filter(Boolean).join(" y ") || state.settings.names.B
  };
  const correction = preferences.voice === "all"
    ? "Corregido. " + scoreText(state, names)
    : "Corregido";
  speakText(correction);
}

function displayedTeamName(side, settings = state.settings) {
  const players = settings.players[side].filter(Boolean);
  return players.length ? players.join(" / ") : settings.names[side];
}

function servingLabel(side) {
  const players = state.settings.players[side];
  if (players[0] && players[1]) return players[getServingPlayer(state)] || displayedTeamName(side);
  return state.settings.names[side];
}

function formatLocalDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Fecha desconocida";
  return new Intl.DateTimeFormat("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
}

function formatRecordedSet(set) {
  if (set.stb) {
    const finished = Math.max(set.A, set.B) >= 10 && Math.abs(set.A - set.B) >= 2;
    return finished ? set.A + "-" + set.B + " (súper TB)" : "STB " + set.A + "-" + set.B;
  }
  return set.A + "-" + set.B + (set.tb ? " (" + set.tb.A + "-" + set.tb.B + ")" : "");
}

function formatDuration(milliseconds) {
  const totalSeconds = Math.floor(Math.max(0, milliseconds) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  return minutes + ":" + String(totalSeconds % 60).padStart(2, "0");
}

function matchDurationMs(at = Date.now()) {
  if (!Number.isSafeInteger(state.startedAt)) return 0;
  const end = state.matchWinner !== null
    ? (state.setEndedAt && state.setEndedAt.length ? state.setEndedAt[state.setEndedAt.length - 1] : state.startedAt)
    : at;
  return Math.min(86400000, Math.max(0, end - state.startedAt));
}

function setDurationMs(index, at = Date.now()) {
  if (!Number.isSafeInteger(state.startedAt)) return 0;
  const start = index === 0 ? state.startedAt : state.setEndedAt && state.setEndedAt[index - 1];
  if (!Number.isSafeInteger(start)) return 0;
  const end = state.setEndedAt && state.setEndedAt[index] !== undefined
    ? state.setEndedAt[index]
    : state.matchWinner === null ? at : null;
  return Number.isSafeInteger(end) ? Math.min(86400000, Math.max(0, end - start)) : 0;
}

function ruleDescription(rule) {
  if (rule.deuceRule === "golden") return "Punto de oro";
  if (rule.deuceRule === "advantage") return "Ventaja ilimitada";
  return "Oro tras igualadas · oro en la igualada nº " + rule.goldenAfterDeuce;
}

function syncSettingsForm() {
  const settings = state.settings;
  if (document.activeElement !== elements.rule) elements.rule.value = settings.deuceRule;
  if (document.activeElement !== elements.goldenAfter) elements.goldenAfter.value = String(settings.goldenAfterDeuce);
  if (document.activeElement !== elements.sets) elements.sets.value = String(settings.bestOf);
  if (document.activeElement !== elements.finalSet) elements.finalSet.value = settings.finalSet;
  if (document.activeElement !== elements.courtMinutes) elements.courtMinutes.value = String(preferences.courtMinutes);
  if (document.activeElement !== elements.server) elements.server.value = settings.firstServer;
  if (document.activeElement !== elements.nameA) elements.nameA.value = settings.names.A;
  if (document.activeElement !== elements.nameB) elements.nameB.value = settings.names.B;
  if (document.activeElement !== elements.playerA1) elements.playerA1.value = settings.players.A[0];
  if (document.activeElement !== elements.playerA2) elements.playerA2.value = settings.players.A[1];
  if (document.activeElement !== elements.playerB1) elements.playerB1.value = settings.players.B[0];
  if (document.activeElement !== elements.playerB2) elements.playerB2.value = settings.players.B[1];
  if (document.activeElement !== elements.voiceMode) elements.voiceMode.value = preferences.voice;
  elements.announceEnds.checked = preferences.changeEnds;
  elements.goldenAfterWrap.hidden = settings.deuceRule !== "goldenAfter";
  elements.server.querySelector('option[value="A"]').textContent = displayedTeamName("A", settings);
  elements.server.querySelector('option[value="B"]').textContent = displayedTeamName("B", settings);
  refreshPlayerDatalist(playerInputs().includes(document.activeElement) ? document.activeElement : null);
}

function drawSetHistory() {
  while (elements.setHistory.firstChild) elements.setHistory.removeChild(elements.setHistory.firstChild);
  state.sets.forEach((set, index) => {
    const chip = document.createElement("span");
    chip.className = "set-chip";
    const duration = state.setEndedAt && state.setEndedAt[index] !== undefined
      ? " · " + formatDuration(setDurationMs(index))
      : "";
    chip.textContent = "Set " + (index + 1) + ": " + formatRecordedSet(set) + duration;
    elements.setHistory.append(chip);
  });
}

function updateMediaMetadata() {
  const mediaSession = navigator.mediaSession;
  if (!mediaSession || typeof window.MediaMetadata !== "function") return;

  const names = { A: displayedTeamName("A"), B: displayedTeamName("B") };
  const servingSide = getServingTeam(state);
  const title = state.matchWinner
    ? "Final · " + state.setsWon.A + "-" + state.setsWon.B
    : shortMatchScore(state);
  const artist = state.matchWinner
    ? "Ganador " + names[state.matchWinner] + " · Pádel Reloj"
    : isServeDraw(state)
      ? "⏭ " + names.A + " · ⏮ " + names.B
      : "Set " + currentSetNumber(state) + " · Sets " + state.setsWon.A + "-" +
      state.setsWon.B + " · Saca " + (servingSide ? servingLabel(servingSide) : "");
  const limitMs = preferences.courtMinutes * 60000;
  const elapsedMs = matchDurationMs();
  const remainingMs = limitMs > 0 ? limitMs - elapsedMs : Infinity;
  const timeSuffix = remainingMs > 540000 && remainingMs <= 600000 ? " · 10 MIN" : "";

  try {
    mediaSession.metadata = new window.MediaMetadata({
      title: title + (sideChangePending && preferences.changeEnds ? " · CAMBIO" : "") + timeSuffix,
      artist,
      album: "Pádel Reloj",
      artwork: [{
        src: new URL("./icon.svg", import.meta.url).href,
        sizes: "any",
        type: "image/svg+xml"
      }]
    });
  } catch {
    // Algunos navegadores exponen Media Session sin aceptar todos los metadatos.
  }
}

function matchHasStarted() {
  return state.sets.length > 0 || state.games.A > 0 || state.games.B > 0 ||
    state.points.A > 0 || state.points.B > 0 || state.tieBreakPoints.A > 0 || state.tieBreakPoints.B > 0 ||
    (state.settings.firstServer === "rally" && state.server !== null);
}

function render() {
  const names = { A: displayedTeamName("A"), B: displayedTeamName("B") };
  elements.teamAName.textContent = names.A;
  elements.teamBName.textContent = names.B;
  elements.helpNameA.textContent = names.A;
  elements.helpNameB.textContent = names.B;
  elements.setsA.textContent = String(state.setsWon.A);
  elements.setsB.textContent = String(state.setsWon.B);
  elements.gamesA.textContent = String(state.games.A);
  elements.gamesB.textContent = String(state.games.B);

  if (isTieBreak(state)) {
    elements.pointsA.textContent = String(state.tieBreakPoints.A);
    elements.pointsB.textContent = String(state.tieBreakPoints.B);
    elements.setLabel.textContent = isSuperTieBreak(state) ? "Súper tie-break" : "Tie-break";
  } else {
    elements.pointsA.textContent = pointLabel(state.points.A);
    elements.pointsB.textContent = pointLabel(state.points.B);
    elements.setLabel.textContent = state.matchWinner ? "Final" : "Set " + currentSetNumber(state);
  }

  if (isServeDraw(state)) {
    elements.goldenNotice.textContent = "SORTEO DEL SAQUE";
    elements.goldenNotice.className = "golden-notice is-golden";
    elements.goldenNotice.hidden = false;
  } else if (isTieBreak(state)) {
    elements.goldenNotice.textContent = isSuperTieBreak(state) ? "SÚPER TIE-BREAK" : "TIE-BREAK";
    elements.goldenNotice.className = "golden-notice is-tiebreak";
    elements.goldenNotice.hidden = false;
  } else if (isGoldenPointActive(state)) {
    elements.goldenNotice.textContent = "PUNTO DE ORO";
    elements.goldenNotice.className = "golden-notice is-golden";
    elements.goldenNotice.hidden = false;
  } else if (state.settings.deuceRule === "goldenAfter" && state.points.A === 3 && state.points.B === 3) {
    elements.goldenNotice.textContent = "Igualada " + state.deuceCount + " de " + state.settings.goldenAfterDeuce;
    elements.goldenNotice.className = "golden-notice is-deuce";
    elements.goldenNotice.hidden = false;
  } else {
    elements.goldenNotice.textContent = "";
    elements.goldenNotice.hidden = true;
  }
  elements.sideChangeNotice.hidden = !sideChangePending || !preferences.changeEnds;

  const servingSide = getServingTeam(state);
  elements.serveA.hidden = servingSide !== "A" || state.matchWinner !== null;
  elements.serveB.hidden = servingSide !== "B" || state.matchWinner !== null;
  elements.serverStatus.textContent = state.matchWinner
    ? "Partido terminado"
    : isServeDraw(state) ? "Saque por decidir" : "Saca: " + servingLabel(servingSide);
  const twoServerNames = servingSide !== null && state.settings.players[servingSide].every(Boolean);
  elements.changeServer.hidden = state.matchWinner !== null || isServeDraw(state) || !twoServerNames;

  if (state.matchWinner) {
    elements.matchStatus.textContent = "Ganador: " + names[state.matchWinner];
  } else if (isServeDraw(state)) {
    elements.matchStatus.textContent = "Jugad el peloteo y marca quién lo gana: esa pareja saca";
  } else if (isTieBreak(state)) {
    elements.matchStatus.textContent = isSuperTieBreak(state)
      ? "Súper tie-break a 10, con diferencia de 2 · Sets " + state.setsWon.A + "-" + state.setsWon.B
      : "Tie-break a 7, con diferencia de 2";
  } else {
    elements.matchStatus.textContent = "Mejor de " + state.settings.bestOf + " set" +
      (state.settings.bestOf === 1 ? "" : "s") + " · Sets " + state.setsWon.A + "-" + state.setsWon.B;
  }

  elements.pointA.textContent = isServeDraw(state) ? "Saca " + names.A : "\uFF0B " + names.A;
  elements.pointB.textContent = isServeDraw(state) ? "Saca " + names.B : "\uFF0B " + names.B;
  elements.pointA.disabled = state.matchWinner !== null;
  elements.pointB.disabled = state.matchWinner !== null;
  elements.undo.disabled = undoHistory.length === 0;
  elements.saveMatch.hidden = state.matchWinner !== null || isServeDraw(state);
  elements.resultActions.hidden = state.matchWinner === null;

  const locked = matchHasStarted();
  [elements.rule, elements.goldenAfter, elements.sets, elements.finalSet, elements.server, elements.nameA, elements.nameB,
    elements.playerA1, elements.playerA2, elements.playerB1, elements.playerB2].forEach((control) => {
    control.disabled = locked;
  });
  syncSettingsForm();
  drawSetHistory();
  updateClockDisplay();
  updateMediaMetadata();
  persist();
}

function currentFormSettings() {
  const after = Number(elements.goldenAfter.value);
  return normalizeSettings({
    deuceRule: elements.rule.value,
    goldenAfterDeuce: Number.isInteger(after) && after >= 2 && after <= 9 ? after : state.settings.goldenAfterDeuce,
    bestOf: Number(elements.sets.value),
    finalSet: elements.finalSet.value,
    firstServer: elements.server.value,
    names: {
      A: sanitizeTeamName(elements.nameA.value, "Nosotros"),
      B: sanitizeTeamName(elements.nameB.value, "Rivales")
    },
    players: {
      A: [sanitizePlayerName(elements.playerA1.value), sanitizePlayerName(elements.playerA2.value)],
      B: [sanitizePlayerName(elements.playerB1.value), sanitizePlayerName(elements.playerB2.value)]
    }
  });
}

function applyFormSettings() {
  state = applySettings(state, currentFormSettings());
  undoHistory = undoHistory.map((snapshot) => applySettings(snapshot, state.settings));
  render();
}

function makeRecordId() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
  return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 14);
}

function makeCurrentRecord() {
  const teams = {
    A: {
      teamName: state.settings.names.A,
      players: [...state.settings.players.A],
      name: displayedTeamName("A")
    },
    B: {
      teamName: state.settings.names.B,
      players: [...state.settings.players.B],
      name: displayedTeamName("B")
    }
  };
  const sets = state.sets.map((set) => {
    const copy = { A: set.A, B: set.B };
    if (set.tb) copy.tb = { A: set.tb.A, B: set.tb.B };
    if (set.stb) copy.stb = true;
    return copy;
  });
  const hasCurrentSet = state.matchWinner === null &&
    (state.games.A > 0 || state.games.B > 0 || isTieBreak(state) || state.tieBreakPoints.A > 0 || state.tieBreakPoints.B > 0);
  if (hasCurrentSet) {
    const currentSet = isSuperTieBreak(state)
      ? { A: state.tieBreakPoints.A, B: state.tieBreakPoints.B, stb: true }
      : { A: state.games.A, B: state.games.B };
    if (isTieBreak(state) && !isSuperTieBreak(state)) currentSet.tb = { A: state.tieBreakPoints.A, B: state.tieBreakPoints.B };
    sets.push(currentSet);
  }
  const record = {
    id: makeRecordId(),
    date: new Date().toISOString(),
    teams,
    rule: { deuceRule: state.settings.deuceRule, goldenAfterDeuce: state.settings.goldenAfterDeuce },
    sets,
    setsWon: { A: state.setsWon.A, B: state.setsWon.B },
    winner: state.matchWinner,
    finished: state.matchWinner !== null,
    bestOf: state.settings.bestOf,
    finalSet: state.settings.finalSet
  };
  if (state.firstServer === "A" || state.firstServer === "B") record.firstServer = state.firstServer;
  if (state.logComplete === true && typeof state.log === "string") record.log = state.log;
  if (Number.isSafeInteger(state.startedAt)) {
    const at = Date.now();
    record.durationMs = matchDurationMs(at);
    record.setDurationsMs = sets.map((set, index) => setDurationMs(index, at));
  }
  return cleanRecord(record);
}

function saveCurrentMatch(automatic = false) {
  const record = makeCurrentRecord();
  if (!record) {
    showSystemMessage("No se pudo preparar un registro válido del partido.");
    return null;
  }
  savedMatches = [record, ...savedMatches].slice(0, MAX_SAVED_MATCHES);
  persistMatches();
  if (automatic) finalRecordId = record.id;
  drawHistoryList();
  if (!automatic) showToast("Partido guardado");
  return record;
}

function addSetRow(container, set, index) {
  const row = document.createElement("tr");
  const label = document.createElement("td");
  const score = document.createElement("td");
  label.textContent = "Set " + (index + 1);
  score.textContent = formatRecordedSet(set);
  row.append(label, score);
  container.append(row);
}

function setTeamNamesText(record) {
  return record.teams.A.name + "  vs  " + record.teams.B.name;
}

function showView(name) {
  const views = {
    match: [elements.matchView, elements.matchTab],
    history: [elements.historyView, elements.historyTab],
    stats: [elements.statsView, elements.statsTab],
    americano: [elements.americanoView, elements.americanoTab]
  };
  for (const [viewName, [view, tab]] of Object.entries(views)) {
    const selected = viewName === name;
    view.hidden = !selected;
    tab.classList.toggle("is-selected", selected);
    tab.setAttribute("aria-pressed", String(selected));
  }
}

function openMatchView() {
  showView("match");
}

function showHistoryList() {
  selectedRecordId = null;
  elements.historyDetail.hidden = true;
  elements.historyList.hidden = false;
}

function openHistoryView() {
  showView("history");
  showHistoryList();
  drawHistoryList();
}

function openStatsView() {
  showView("stats");
  renderStats(elements.statsList, savedMatches);
}

function openAmericanoView() {
  showView("americano");
  if (americanoUI) americanoUI.render();
}

function drawHistoryList() {
  while (elements.historyList.firstChild) elements.historyList.removeChild(elements.historyList.firstChild);
  renderStats(elements.statsList, savedMatches);
  elements.clearHistory.disabled = savedMatches.length === 0;
  if (savedMatches.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-history";
    empty.textContent = "Todavía no hay partidos guardados.";
    elements.historyList.append(empty);
    return;
  }
  savedMatches.forEach((record) => {
    const card = document.createElement("article");
    card.className = "history-card";
    const open = document.createElement("button");
    open.className = "history-open";
    open.type = "button";
    const date = document.createElement("span");
    date.className = "history-date";
    date.textContent = formatLocalDate(record.date) + (record.finished ? "" : " · Sin terminar");
    const teams = document.createElement("strong");
    teams.className = "history-teams";
    teams.textContent = setTeamNamesText(record);
    const result = document.createElement("span");
    result.className = "history-result";
    result.textContent = record.sets.length ? record.sets.map(formatRecordedSet).join(" · ") : "Sin sets anotados";
    open.append(date, teams, result);
    open.addEventListener("click", () => openRecordDetail(record.id));
    const remove = document.createElement("button");
    remove.className = "button button-danger history-remove";
    remove.type = "button";
    remove.textContent = "Borrar";
    remove.addEventListener("click", () => deleteOneRecord(record.id));
    card.append(open, remove);
    elements.historyList.append(card);
  });
}

function openRecordDetail(id) {
  const record = savedMatches.find((item) => item.id === id);
  if (!record) return;
  selectedRecordId = record.id;
  elements.historyList.hidden = true;
  elements.historyDetail.hidden = false;
  elements.detailTitle.textContent = record.finished ? "Partido terminado" : "Partido sin terminar";
  elements.detailDate.textContent = formatLocalDate(record.date);
  elements.detailTeams.textContent = setTeamNamesText(record);
  while (elements.detailSets.firstChild) elements.detailSets.removeChild(elements.detailSets.firstChild);
  record.sets.forEach((set, index) => addSetRow(elements.detailSets, set, index));
  if (record.sets.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 2;
    cell.textContent = "Sin sets anotados";
    row.append(cell);
    elements.detailSets.append(row);
  }
  elements.detailWinner.textContent = record.winner ? "Ganador: " + record.teams[record.winner].name : "Partido sin terminar";
  elements.detailRule.textContent = "Regla: " + ruleDescription(record.rule);
  const durations = [];
  if (Number.isInteger(record.durationMs)) durations.push("Total: " + formatDuration(record.durationMs));
  if (Array.isArray(record.setDurationsMs)) {
    record.setDurationsMs.forEach((duration, index) => durations.push(`Set ${index + 1}: ${formatDuration(duration)}`));
  }
  elements.detailDuration.hidden = durations.length === 0;
  elements.detailDuration.textContent = durations.length ? "Duración · " + durations.join(" · ") : "";
  renderRecordSummary(record);
}

function renderRecordSummary(record) {
  renderSummary(record, {
    container: elements.detailSummary,
    text: elements.detailSummaryText,
    chart: elements.detailChart
  });
}

function deleteOneRecord(id) {
  const record = savedMatches.find((item) => item.id === id);
  if (!record || !window.confirm("¿Borrar este partido del historial?")) return;
  savedMatches = savedMatches.filter((item) => item.id !== id);
  persistMatches();
  if (selectedRecordId === id) showHistoryList();
  if (finalRecordId === id) finalRecordId = null;
  persist();
  drawHistoryList();
}

function currentSelectedRecord() {
  return savedMatches.find((record) => record.id === selectedRecordId) || null;
}

function finalRecord() {
  return savedMatches.find((record) => record.id === finalRecordId) || null;
}

function applyImportedData(update) {
  const nextPreferences = update.replacePreferences ? normalizePreferences(update.preferences) : preferences;
  const nextPlayers = normalizePlayers(update.players);
  const writes = [
    [MATCHES_KEY, JSON.stringify(update.matches.slice(0, MAX_SAVED_MATCHES))],
    [PLAYERS_KEY, JSON.stringify({ version: 1, players: nextPlayers })]
  ];
  if (update.replacePreferences) writes.push([PREFERENCES_KEY, JSON.stringify(nextPreferences)]);
  if (update.replaceTournament) {
    writes.push([TOURNAMENT_STORAGE_KEY, update.tournament ? JSON.stringify(update.tournament) : null]);
  }
  const previous = writes.map(([key]) => [key, localStorage.getItem(key)]);
  try {
    for (const [key, value] of writes) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    }
  } catch {
    for (const [key, value] of previous) {
      try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      } catch {
        // El almacenamiento puede quedar bloqueado por el navegador.
      }
    }
    throw new Error("No se pudo guardar la copia.");
  }
  savedMatches = update.matches.slice(0, MAX_SAVED_MATCHES);
  savedPlayers = nextPlayers;
  if (update.replacePreferences) preferences = nextPreferences;
  if (update.replaceTournament) americanoUI.setTournament(update.tournament || null, false);
  renderSavedPlayers();
  if (americanoUI) americanoUI.refreshPlayers();
  render();
  drawHistoryList();
}

async function copyText(text) {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
      showToast("Copiado");
      return true;
    }
  } catch {
    // El permiso del portapapeles puede faltar; se prueba el método compatible.
  }
  const field = document.createElement("textarea");
  field.className = "copy-buffer";
  field.setAttribute("aria-hidden", "true");
  field.value = text;
  document.body.append(field);
  field.focus();
  field.select();
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }
  field.remove();
  if (copied) showToast("Copiado");
  else showSystemMessage("No se pudo copiar. Comprueba los permisos del portapapeles.");
  return copied;
}

async function shareRecord(record) {
  const text = formatResultText(record);
  if (typeof navigator.share !== "function") {
    await copyText(text);
    return;
  }
  try {
    await navigator.share({ text });
  } catch (error) {
    if (error && error.name === "AbortError") return;
    await copyText(text);
  }
}

function preparePrint(record) {
  elements.printTitle.textContent = record.finished ? "Resultado del partido" : "Partido sin terminar";
  elements.printDate.textContent = "Fecha: " + formatLocalDate(record.date);
  elements.printTeams.textContent = setTeamNamesText(record);
  while (elements.printSets.firstChild) elements.printSets.removeChild(elements.printSets.firstChild);
  record.sets.forEach((set, index) => addSetRow(elements.printSets, set, index));
  if (record.sets.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 2;
    cell.textContent = "Sin sets anotados";
    row.append(cell);
    elements.printSets.append(row);
  }
  elements.printWinner.textContent = record.winner ? "Ganador: " + record.teams[record.winner].name : "Partido sin terminar";
  elements.printRule.textContent = "Regla usada: " + ruleDescription(record.rule);
}

function printRecord(record) {
  preparePrint(record);
  elements.printSheet.hidden = false;
  window.print();
  elements.printSheet.hidden = true;
}

function resetAudioRetries() {
  if (retryTimer !== null) window.clearTimeout(retryTimer);
  retryTimer = null;
  retryIndex = 0;
}

function scheduleAudioRetry() {
  if (!sessionActive || !audio || !audio.paused || retryTimer !== null || retryIndex >= RETRY_DELAYS_MS.length) return;
  const delay = RETRY_DELAYS_MS[retryIndex];
  retryIndex += 1;
  retryTimer = window.setTimeout(() => {
    retryTimer = null;
    resumeAudio();
  }, delay);
}

function markAudioPlaying() {
  resetAudioRetries();
  if (navigator.mediaSession) {
    try {
      navigator.mediaSession.playbackState = "playing";
    } catch {
      // El navegador puede exponer Media Session con capacidades parciales.
    }
  }
  elements.sessionStatus.textContent = "Sesión activa. En el reloj, abre Música.";
}

function startHeartbeat() {
  if (heartbeatTimer !== null) return;
  lastBeatAt = Date.now();
  if (document.hidden) {
    hiddenSince = lastBeatAt;
    largestHiddenGap = 0;
  }
  heartbeatTimer = window.setInterval(() => {
    const now = Date.now();
    if (hiddenSince !== null) largestHiddenGap = Math.max(largestHiddenGap, longestGap(lastBeatAt, now));
    lastBeatAt = now;
  }, 5000);
}

function resumeAudio() {
  if (!audio || !sessionActive) return;
  try {
    const playback = audio.play();
    if (playback && typeof playback.catch === "function") {
      playback.catch(() => scheduleAudioRetry());
    } else if (audio.paused) {
      scheduleAudioRetry();
    }
  } catch {
    scheduleAudioRetry();
  }
}

function resumeIfPaused() {
  if (!sessionActive || !audio || !audio.paused) return;
  resetAudioRetries();
  resumeAudio();
}

function handleVisibilityChange() {
  updateClockDisplay();
  if (!sessionActive) return;
  if (document.hidden) {
    hiddenSince = Date.now();
    largestHiddenGap = 0;
    lastBeatAt = hiddenSince;
    return;
  }

  if (hiddenSince !== null) {
    const now = Date.now();
    largestHiddenGap = Math.max(largestHiddenGap, longestGap(lastBeatAt, now));
    if (longestGap(hiddenSince, now) >= 30000) {
      if (largestHiddenGap > 90000) {
        const minutes = Math.max(1, Math.round(largestHiddenGap / 60000));
        showSystemMessage("El móvil durmió la app durante " + minutes + " min. Pon la batería de Chrome en «Sin restricciones» (mira la ayuda).");
      } else {
        elements.sessionStatus.textContent = "Sesión activa. Ha seguido funcionando con el móvil bloqueado.";
      }
    }
    hiddenSince = null;
    largestHiddenGap = 0;
    lastBeatAt = now;
  }
  resumeIfPaused();
}

function handleWatchCommand(command) {
  const wasInterrupted = sessionActive && audio !== null && audio.paused;
  resumeAudio();
  // Tras una llamada u otra app, reproducir solo reanuda la sesión: no borra un punto.
  if (command === "undo" && wasInterrupted) return false;
  const now = Date.now();
  if (command === lastWatchCommand && now - lastWatchCommandAt < 400) return false;
  lastWatchCommand = command;
  lastWatchCommandAt = now;

  if (command === "A") awardPoint("A", true);
  else if (command === "B") awardPoint("B", true);
  else undoPoint();
  return true;
}

function configureMediaSession() {
  const mediaSession = navigator.mediaSession;
  if (!mediaSession) return false;

  const handlers = [
    ["nexttrack", "A"],
    ["seekforward", "A"],
    ["previoustrack", "B"],
    ["seekbackward", "B"],
    ["play", "undo"],
    ["pause", "undo"]
  ];

  mediaHandlersMissing = [];
  handlers.forEach(([action, command]) => {
    try {
      mediaSession.setActionHandler(action, () => {
        handleWatchCommand(command);
      });
    } catch {
      mediaHandlersMissing.push(action);
    }
  });
  updateMediaMetadata();
  return true;
}

function startMediaSession() {
  if (!audio) {
    audio = document.createElement("audio");
    audio.loop = true;
    audio.preload = "auto";
    // No bajes el volumen: Chrome puede clasificar la señal como silencio y congelar la página.
    audio.volume = 1;
    audio.muted = false;
    audio.setAttribute("aria-hidden", "true");
    audio.hidden = true;
    audio.src = URL.createObjectURL(new Blob([makeKeepAliveWav()], { type: "audio/wav" }));
    audioUrl = audio.src;
    audio.addEventListener("pause", () => {
      if (sessionActive) scheduleAudioRetry();
    });
    audio.addEventListener("playing", () => {
      if (sessionActive) markAudioPlaying();
    });
    document.body.append(audio);
  }

  const hasMediaSession = configureMediaSession();
  if (!hasMediaSession) {
    showSystemMessage("Este navegador no ofrece Media Session. El marcador funciona con sus botones, pero el reloj no podrá controlarlo.");
  } else if (mediaHandlersMissing.length > 0) {
    showSystemMessage("Media Session está disponible, pero este navegador no admite todos los controles del reloj: " +
      mediaHandlersMissing.join(", ") + ".");
  } else {
    clearSystemMessage();
  }

  const attempt = ++startAttempt;
  let playback;
  try {
    playback = audio.play();
  } catch {
    if (attempt !== startAttempt || sessionActive) return;
    elements.sessionStatus.textContent = "Chrome no inició el audio. Vuelve a tocar para reintentar.";
    showSystemMessage("Chrome bloqueó el inicio de audio. Comprueba el volumen y vuelve a tocar Empezar partido.");
    return;
  }
  const started = () => {
    if (attempt !== startAttempt) return;
    sessionActive = true;
    resetAudioRetries();
    startHeartbeat();
    markAudioPlaying();
    elements.start.textContent = "▶ Reanudar sesión del reloj";
  };
  const failed = () => {
    if (attempt !== startAttempt) return;
    if (sessionActive) {
      scheduleAudioRetry();
      return;
    }
    elements.sessionStatus.textContent = "Chrome no inició el audio. Vuelve a tocar para reintentar.";
    showSystemMessage("Chrome bloqueó el inicio de audio. Comprueba el volumen y vuelve a tocar Empezar partido.");
  };
  if (playback && typeof playback.then === "function") {
    playback.then(started).catch(failed);
  } else {
    started();
  }
  updateMediaMetadata();
}

function awardPoint(side, fromWatch = false) {
  if (state.matchWinner !== null) return false;
  const choosingFirstServer = isServeDraw(state);
  rememberCurrentPlayers();
  const previousState = state;
  undoHistory.push(copyMatch(state));
  if (undoHistory.length > 100) undoHistory = undoHistory.slice(-100);
  const previousWinner = state.matchWinner;
  state = scorePoint(state, side, Date.now());
  sideChangePending = preferences.changeEnds && shouldChangeEnds(previousState, state);
  if (previousWinner === null && state.matchWinner !== null) saveCurrentMatch(true);
  render();
  showToast(choosingFirstServer
    ? "Saca " + displayedTeamName(side) + ". ¡Empieza el partido!"
    : "Punto " + displayedTeamName(side));
  announceTransition(previousState, state);
  if (fromWatch && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(25);
    } catch {
      // La vibración es opcional.
    }
  }
  return true;
}

function changeServingPlayerOrder() {
  const side = getServingTeam(state);
  if (side === null || state.matchWinner !== null || !state.settings.players[side].every(Boolean)) return;
  state = copyMatch(state);
  state.serverOrder[side] = 1 - state.serverOrder[side];
  undoHistory = undoHistory.map((snapshot) => {
    const restored = copyMatch(snapshot);
    restored.serverOrder = { ...state.serverOrder };
    return restored;
  });
  render();
  showToast("Orden de saque cambiado");
}

function undoPoint() {
  if (undoHistory.length === 0) return false;
  const serverOrder = state.serverOrder ? { ...state.serverOrder } : { A: 0, B: 0 };
  const timeWarnings = state.timeWarnings ? { ...state.timeWarnings } : { tenMinutes: false, expired: false };
  state = undoHistory.pop();
  state.serverOrder = serverOrder;
  state.timeWarnings = timeWarnings;
  sideChangePending = false;
  if (state.matchWinner === null) finalRecordId = null;
  render();
  showToast("Deshecho");
  announceCorrection();
  return true;
}

const americanoUI = initAmericanoUI({
  savedPlayers: () => savedPlayers,
  copyText,
  onPlayersUsed(names) {
    savedPlayers = normalizePlayers([...savedPlayers, ...names]);
    persistSavedPlayers();
    renderSavedPlayers();
    americanoUI.refreshPlayers();
  }
});

initBackupUI({
  elements: {
    saveButton: elements.saveBackup,
    fileInput: elements.backupFile,
    status: elements.backupStatus
  },
  getMatches: () => savedMatches,
  getPlayers: () => savedPlayers,
  getPreferences: () => preferences,
  getTournament: () => americanoUI.getTournament(),
  applyImport: applyImportedData,
  cleanRecord,
  validatePlayers: validatePlayerData,
  validateTournament
});

elements.matchTab.addEventListener("click", openMatchView);
elements.historyTab.addEventListener("click", openHistoryView);
elements.statsTab.addEventListener("click", openStatsView);
elements.americanoTab.addEventListener("click", openAmericanoView);
elements.start.addEventListener("click", () => {
  rememberCurrentPlayers(true);
  startMediaSession();
  if (!startVoicePlayed && preferences.voice !== "off") {
    cancelSpeech();
    startVoicePlayed = speakText("Marcador listo");
  }
});
elements.pointA.addEventListener("click", () => awardPoint("A"));
elements.pointB.addEventListener("click", () => awardPoint("B"));
elements.undo.addEventListener("click", undoPoint);
elements.changeServer.addEventListener("click", changeServingPlayerOrder);
elements.saveMatch.addEventListener("click", () => saveCurrentMatch(false));

[elements.rule, elements.goldenAfter, elements.sets, elements.finalSet, elements.server].forEach((control) => {
  control.addEventListener("change", applyFormSettings);
});
[elements.nameA, elements.nameB, elements.playerA1, elements.playerA2, elements.playerB1, elements.playerB2].forEach((control) => {
  control.addEventListener("input", () => {
    if (playerInputs().includes(control)) playerNamesSavedForMatch = false;
    applyFormSettings();
  });
});
playerInputs().forEach((control) => {
  control.addEventListener("focus", () => refreshPlayerDatalist(control));
});

elements.voiceMode.addEventListener("change", () => {
  cancelSpeech();
  preferences = normalizePreferences({ ...preferences, voice: elements.voiceMode.value });
  persistPreferences();
  render();
});
elements.announceEnds.addEventListener("change", () => {
  preferences = normalizePreferences({ ...preferences, changeEnds: elements.announceEnds.checked });
  if (!preferences.changeEnds) sideChangePending = false;
  persistPreferences();
  render();
});
elements.courtMinutes.addEventListener("change", () => {
  preferences = normalizePreferences({ ...preferences, courtMinutes: Number(elements.courtMinutes.value) });
  persistPreferences();
  render();
});
elements.voiceTest.addEventListener("click", () => {
  cancelSpeech();
  if (!speakText("La voz del marcador funciona")) showToast("Voz no disponible");
});

elements.newMatch.addEventListener("click", () => {
  const confirmed = window.confirm("¿Empezar un partido nuevo? Se borrará el marcador actual y se conservarán los ajustes.");
  if (!confirmed) return;
  state = createInitialState(state.settings);
  undoHistory = [];
  sideChangePending = false;
  playerNamesSavedForMatch = false;
  finalRecordId = null;
  render();
  showToast("Partido nuevo");
});

elements.clearHistory.addEventListener("click", () => {
  if (savedMatches.length === 0 || !window.confirm("¿Borrar todos los partidos del historial?")) return;
  savedMatches = [];
  selectedRecordId = null;
  finalRecordId = null;
  persistMatches();
  persist();
  showHistoryList();
  drawHistoryList();
});
elements.backToHistory.addEventListener("click", showHistoryList);
elements.detailDelete.addEventListener("click", () => {
  if (selectedRecordId) deleteOneRecord(selectedRecordId);
});

elements.detailShare.addEventListener("click", () => {
  const record = currentSelectedRecord();
  if (record) shareRecord(record);
});
elements.detailCopy.addEventListener("click", () => {
  const record = currentSelectedRecord();
  if (record) copyText(formatResultText(record));
});
elements.detailPdf.addEventListener("click", () => {
  const record = currentSelectedRecord();
  if (record) printRecord(record);
});
elements.detailImage.addEventListener("click", () => {
  const record = currentSelectedRecord();
  if (record) shareResultImage(record, formatLocalDate, showSystemMessage);
});
elements.finalShare.addEventListener("click", () => {
  const record = finalRecord();
  if (record) shareRecord(record);
});
elements.finalCopy.addEventListener("click", () => {
  const record = finalRecord();
  if (record) copyText(formatResultText(record));
});
elements.finalPdf.addEventListener("click", () => {
  const record = finalRecord();
  if (record) printRecord(record);
});
elements.finalImage.addEventListener("click", () => {
  const record = finalRecord();
  if (record) shareResultImage(record, formatLocalDate, showSystemMessage);
});

document.addEventListener("visibilitychange", handleVisibilityChange);
document.addEventListener("resume", resumeIfPaused);
window.addEventListener("pageshow", resumeIfPaused);

window.addEventListener("pagehide", (event) => {
  if (!event.persisted && audioUrl) {
    URL.revokeObjectURL(audioUrl);
    audioUrl = null;
  }
});

render();
drawHistoryList();
renderSavedPlayers();
updateVoiceNotice();
if (clockTimer === null) clockTimer = window.setInterval(updateClockDisplay, 1000);

try {
  if (window.speechSynthesis && typeof window.speechSynthesis.addEventListener === "function") {
    window.speechSynthesis.addEventListener("voiceschanged", updateVoiceNotice);
  }
} catch {
  updateVoiceNotice();
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register(new URL("./sw.js", import.meta.url)).catch(() => {
    // La app sigue disponible aunque no se pueda instalar el service worker.
  });
}
