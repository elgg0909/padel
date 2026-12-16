import {
  applySettings,
  copyMatch,
  createInitialState,
  currentSetNumber,
  getServingTeam,
  isGoldenPointActive,
  isTieBreak,
  migrateMatchState,
  normalizeSettings,
  pointLabel,
  sanitizePlayerName,
  sanitizeTeamName,
  scorePoint,
  shortMatchScore
} from "./score.js";
import { formatResultText } from "./export.js";

const STORAGE_KEY = "padel-reloj-state-v2";
const LEGACY_STORAGE_KEY = "padel-reloj-state-v1";
const MATCHES_KEY = "padel-reloj-matches-v1";
const MAX_SAVED_MATCHES = 100;
const elements = {
  matchTab: document.querySelector("#matchTab"),
  historyTab: document.querySelector("#historyTab"),
  matchView: document.querySelector("#matchView"),
  historyView: document.querySelector("#historyView"),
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
  setHistory: document.querySelector("#setHistory"),
  matchStatus: document.querySelector("#matchStatus"),
  serverStatus: document.querySelector("#serverStatus"),
  goldenNotice: document.querySelector("#goldenNotice"),
  pointA: document.querySelector("#pointAButton"),
  pointB: document.querySelector("#pointBButton"),
  undo: document.querySelector("#undoButton"),
  saveMatch: document.querySelector("#saveMatchButton"),
  resultActions: document.querySelector("#resultActions"),
  finalShare: document.querySelector("#finalShareButton"),
  finalCopy: document.querySelector("#finalCopyButton"),
  finalPdf: document.querySelector("#finalPdfButton"),
  newMatch: document.querySelector("#newMatchButton"),
  rule: document.querySelector("#ruleSelect"),
  goldenAfterWrap: document.querySelector("#goldenAfterWrap"),
  goldenAfter: document.querySelector("#goldenAfterInput"),
  sets: document.querySelector("#setsSelect"),
  server: document.querySelector("#serverSelect"),
  nameA: document.querySelector("#nameAInput"),
  nameB: document.querySelector("#nameBInput"),
  playerA1: document.querySelector("#playerA1Input"),
  playerA2: document.querySelector("#playerA2Input"),
  playerB1: document.querySelector("#playerB1Input"),
  playerB2: document.querySelector("#playerB2Input"),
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
  detailShare: document.querySelector("#detailShareButton"),
  detailCopy: document.querySelector("#detailCopyButton"),
  detailPdf: document.querySelector("#detailPdfButton"),
  detailDelete: document.querySelector("#detailDeleteButton"),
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

function cleanSavedMatch(candidate) {
  return migrateMatchState(candidate);
}

function readSavedData() {
  const keys = [STORAGE_KEY, LEGACY_STORAGE_KEY];
  for (const key of keys) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) continue;
      const parsed = JSON.parse(raw);
      if (!isObject(parsed) || ![1, 2].includes(parsed.version) || !Array.isArray(parsed.history)) {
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

function validFinalSet(set) {
  if (!isObject(set) || !Number.isInteger(set.A) || !Number.isInteger(set.B) || set.A < 0 || set.B < 0 || set.A > 7 || set.B > 7) return false;
  const high = Math.max(set.A, set.B);
  const low = Math.min(set.A, set.B);
  if (!((high === 6 && low <= 4) || (high === 7 && (low === 5 || low === 6)))) return false;
  if (set.tb === undefined) return true;
  if (high !== 7 || low !== 6 || !isObject(set.tb)) return false;
  if (![set.tb.A, set.tb.B].every((value) => Number.isSafeInteger(value) && value >= 0)) return false;
  const tbHigh = Math.max(set.tb.A, set.tb.B);
  const tbLow = Math.min(set.tb.A, set.tb.B);
  return tbHigh >= 7 && tbHigh - tbLow >= 2;
}

function validPartialSet(set, isLast) {
  if (!isLast || !isObject(set) || !Number.isInteger(set.A) || !Number.isInteger(set.B) || set.A < 0 || set.B < 0 || set.A > 6 || set.B > 6) return false;
  if (set.tb !== undefined) {
    if (set.A !== 6 || set.B !== 6 || !isObject(set.tb) ||
        ![set.tb.A, set.tb.B].every((value) => Number.isSafeInteger(value) && value >= 0)) return false;
    const high = Math.max(set.tb.A, set.tb.B);
    const low = Math.min(set.tb.A, set.tb.B);
    return !(high >= 7 && high - low >= 2);
  }
  if ((set.A === 6 && set.B <= 4) || (set.B === 6 && set.A <= 4)) return false;
  return true;
}

function cleanPair(candidate, fallback) {
  if (!isObject(candidate) || typeof candidate.teamName !== "string" || !Array.isArray(candidate.players) || candidate.players.length !== 2) return null;
  const teamName = sanitizeTeamName(candidate.teamName, fallback);
  const players = candidate.players.map(sanitizePlayerName);
  const enteredPlayers = players.filter(Boolean);
  return {
    teamName,
    players,
    name: enteredPlayers.length ? enteredPlayers.join(" / ") : teamName
  };
}

function cleanHistoryRecord(candidate) {
  if (!isObject(candidate) || typeof candidate.id !== "string" || !/^[a-zA-Z0-9-]{1,80}$/.test(candidate.id)) return null;
  if (typeof candidate.date !== "string" || !Number.isFinite(Date.parse(candidate.date))) return null;
  if (!isObject(candidate.teams) || !isObject(candidate.rule) || !Array.isArray(candidate.sets) || candidate.sets.length > 3) return null;
  const teams = {
    A: cleanPair(candidate.teams.A, "Nosotros"),
    B: cleanPair(candidate.teams.B, "Rivales")
  };
  if (!teams.A || !teams.B) return null;
  const ruleName = candidate.rule.deuceRule;
  const goldenAfterDeuce = candidate.rule.goldenAfterDeuce;
  if (!["golden", "advantage", "goldenAfter"].includes(ruleName) ||
      !Number.isInteger(goldenAfterDeuce) || goldenAfterDeuce < 2 || goldenAfterDeuce > 9) return null;
  if (!isObject(candidate.setsWon) || ![candidate.setsWon.A, candidate.setsWon.B].every((value) => Number.isInteger(value) && value >= 0 && value <= 3)) return null;
  if (typeof candidate.finished !== "boolean" ||
      (candidate.winner !== null && candidate.winner !== "A" && candidate.winner !== "B")) return null;
  if (candidate.finished !== (candidate.winner !== null)) return null;

  const sets = [];
  let completedA = 0;
  let completedB = 0;
  for (let index = 0; index < candidate.sets.length; index += 1) {
    const sourceSet = candidate.sets[index];
    const finalSet = validFinalSet(sourceSet);
    if (!finalSet && !validPartialSet(sourceSet, index === candidate.sets.length - 1)) return null;
    if (finalSet) {
      if (sourceSet.A > sourceSet.B) completedA += 1;
      else completedB += 1;
      const result = { A: sourceSet.A, B: sourceSet.B };
      if (sourceSet.tb !== undefined) result.tb = { A: sourceSet.tb.A, B: sourceSet.tb.B };
      sets.push(result);
    } else {
      const result = { A: sourceSet.A, B: sourceSet.B };
      if (sourceSet.tb !== undefined) result.tb = { A: sourceSet.tb.A, B: sourceSet.tb.B };
      sets.push(result);
    }
  }
  if (candidate.setsWon.A !== completedA || candidate.setsWon.B !== completedB) return null;
  if (candidate.finished && (sets.some((set) => !validFinalSet(set)) || candidate.winner !== (completedA > completedB ? "A" : "B"))) return null;

  return {
    id: candidate.id,
    date: new Date(candidate.date).toISOString(),
    teams,
    rule: { deuceRule: ruleName, goldenAfterDeuce },
    sets,
    setsWon: { A: candidate.setsWon.A, B: candidate.setsWon.B },
    winner: candidate.winner,
    finished: candidate.finished
  };
}

function readMatchHistory() {
  try {
    const raw = localStorage.getItem(MATCHES_KEY);
    if (raw === null) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      localStorage.removeItem(MATCHES_KEY);
      return [];
    }
    return parsed.map(cleanHistoryRecord).filter(Boolean).slice(0, MAX_SAVED_MATCHES);
  } catch {
    return [];
  }
}

const saved = readSavedData();
let state = saved.value ? saved.value.state : createInitialState();
let undoHistory = saved.value ? saved.value.history : [];
let savedMatches = readMatchHistory();
let finalRecordId = saved.value ? saved.value.finalRecordId : null;
let selectedRecordId = null;
let audio = null;
let audioUrl = null;
let mediaHandlersMissing = [];
let lastWatchCommand = "";
let lastWatchCommandAt = 0;
let toastTimer = 0;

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

function showSystemMessage(message) {
  elements.systemMessage.textContent = message;
  elements.systemMessage.hidden = false;
}

function clearSystemMessage() {
  elements.systemMessage.textContent = "";
  elements.systemMessage.hidden = true;
}

function displayedTeamName(side, settings = state.settings) {
  const players = settings.players[side].filter(Boolean);
  return players.length ? players.join(" / ") : settings.names[side];
}

function formatLocalDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Fecha desconocida";
  return new Intl.DateTimeFormat("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
}

function formatRecordedSet(set) {
  return set.A + "-" + set.B + (set.tb ? " (" + set.tb.A + "-" + set.tb.B + ")" : "");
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
  if (document.activeElement !== elements.server) elements.server.value = settings.firstServer;
  if (document.activeElement !== elements.nameA) elements.nameA.value = settings.names.A;
  if (document.activeElement !== elements.nameB) elements.nameB.value = settings.names.B;
  if (document.activeElement !== elements.playerA1) elements.playerA1.value = settings.players.A[0];
  if (document.activeElement !== elements.playerA2) elements.playerA2.value = settings.players.A[1];
  if (document.activeElement !== elements.playerB1) elements.playerB1.value = settings.players.B[0];
  if (document.activeElement !== elements.playerB2) elements.playerB2.value = settings.players.B[1];
  elements.goldenAfterWrap.hidden = settings.deuceRule !== "goldenAfter";
  elements.server.options[0].textContent = displayedTeamName("A", settings);
  elements.server.options[1].textContent = displayedTeamName("B", settings);
}

function drawSetHistory() {
  while (elements.setHistory.firstChild) elements.setHistory.removeChild(elements.setHistory.firstChild);
  state.sets.forEach((set, index) => {
    const chip = document.createElement("span");
    chip.className = "set-chip";
    chip.textContent = "Set " + (index + 1) + ": " + formatRecordedSet(set);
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
    : "Set " + currentSetNumber(state) + " · Sets " + state.setsWon.A + "-" +
      state.setsWon.B + " · Saca " + names[servingSide];

  try {
    mediaSession.metadata = new window.MediaMetadata({
      title,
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
    state.points.A > 0 || state.points.B > 0 || state.tieBreakPoints.A > 0 || state.tieBreakPoints.B > 0;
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
    elements.setLabel.textContent = "Tie-break";
  } else {
    elements.pointsA.textContent = pointLabel(state.points.A);
    elements.pointsB.textContent = pointLabel(state.points.B);
    elements.setLabel.textContent = state.matchWinner ? "Final" : "Set " + currentSetNumber(state);
  }

  if (isTieBreak(state)) {
    elements.goldenNotice.textContent = "TIE-BREAK";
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

  const servingSide = getServingTeam(state);
  elements.serveA.hidden = servingSide !== "A" || state.matchWinner !== null;
  elements.serveB.hidden = servingSide !== "B" || state.matchWinner !== null;
  elements.serverStatus.textContent = state.matchWinner ? "Partido terminado" : "Saca: " + names[servingSide];

  if (state.matchWinner) {
    elements.matchStatus.textContent = "Ganador: " + names[state.matchWinner];
  } else if (isTieBreak(state)) {
    elements.matchStatus.textContent = "Tie-break a 7, con diferencia de 2";
  } else {
    elements.matchStatus.textContent = "Mejor de " + state.settings.bestOf + " set" +
      (state.settings.bestOf === 1 ? "" : "s") + " · Sets " + state.setsWon.A + "-" + state.setsWon.B;
  }

  elements.pointA.textContent = "＋ " + names.A;
  elements.pointB.textContent = "＋ " + names.B;
  elements.pointA.disabled = state.matchWinner !== null;
  elements.pointB.disabled = state.matchWinner !== null;
  elements.undo.disabled = undoHistory.length === 0;
  elements.saveMatch.hidden = state.matchWinner !== null;
  elements.resultActions.hidden = state.matchWinner === null;

  const locked = matchHasStarted();
  [elements.rule, elements.goldenAfter, elements.sets, elements.server, elements.nameA, elements.nameB,
    elements.playerA1, elements.playerA2, elements.playerB1, elements.playerB2].forEach((control) => {
    control.disabled = locked;
  });
  syncSettingsForm();
  drawSetHistory();
  updateMediaMetadata();
  persist();
}

function currentFormSettings() {
  const after = Number(elements.goldenAfter.value);
  return normalizeSettings({
    deuceRule: elements.rule.value,
    goldenAfterDeuce: Number.isInteger(after) && after >= 2 && after <= 9 ? after : state.settings.goldenAfterDeuce,
    bestOf: Number(elements.sets.value),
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
    return copy;
  });
  const hasCurrentSet = state.matchWinner === null &&
    (state.games.A > 0 || state.games.B > 0 || isTieBreak(state) || state.tieBreakPoints.A > 0 || state.tieBreakPoints.B > 0);
  if (hasCurrentSet) {
    const currentSet = { A: state.games.A, B: state.games.B };
    if (isTieBreak(state)) currentSet.tb = { A: state.tieBreakPoints.A, B: state.tieBreakPoints.B };
    sets.push(currentSet);
  }
  return cleanHistoryRecord({
    id: makeRecordId(),
    date: new Date().toISOString(),
    teams,
    rule: { deuceRule: state.settings.deuceRule, goldenAfterDeuce: state.settings.goldenAfterDeuce },
    sets,
    setsWon: { A: state.setsWon.A, B: state.setsWon.B },
    winner: state.matchWinner,
    finished: state.matchWinner !== null
  });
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

function openMatchView() {
  elements.matchView.hidden = false;
  elements.historyView.hidden = true;
  elements.matchTab.classList.add("is-selected");
  elements.historyTab.classList.remove("is-selected");
  elements.matchTab.setAttribute("aria-pressed", "true");
  elements.historyTab.setAttribute("aria-pressed", "false");
}

function showHistoryList() {
  selectedRecordId = null;
  elements.historyDetail.hidden = true;
  elements.historyList.hidden = false;
}

function openHistoryView() {
  elements.matchView.hidden = true;
  elements.historyView.hidden = false;
  elements.matchTab.classList.remove("is-selected");
  elements.historyTab.classList.add("is-selected");
  elements.matchTab.setAttribute("aria-pressed", "false");
  elements.historyTab.setAttribute("aria-pressed", "true");
  showHistoryList();
  drawHistoryList();
}

function drawHistoryList() {
  while (elements.historyList.firstChild) elements.historyList.removeChild(elements.historyList.firstChild);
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

function makeNoiseWav() {
  const sampleRate = 12000;
  const durationSeconds = 10;
  const sampleCount = sampleRate * durationSeconds;
  const dataSize = sampleCount * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  function writeText(offset, value) {
    for (let i = 0; i < value.length; i += 1) view.setUint8(offset + i, value.charCodeAt(i));
  }

  writeText(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, dataSize, true);

  for (let sample = 0; sample < sampleCount; sample += 1) {
    const noise = Math.round((Math.random() * 2 - 1) * 180);
    view.setInt16(44 + sample * 2, noise === 0 ? 1 : noise, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

function resumeAudio() {
  if (!audio) return;
  try {
    const playback = audio.play();
    if (playback && typeof playback.catch === "function") {
      playback.catch(() => {
        elements.sessionStatus.textContent = "Chrome pausó el audio. Toca el botón para reanudarlo.";
      });
    }
  } catch {
    elements.sessionStatus.textContent = "No se pudo reanudar el audio. Toca el botón para intentarlo.";
  }
  if (navigator.mediaSession) {
    try {
      navigator.mediaSession.playbackState = "playing";
    } catch {
      // El navegador puede exponer Media Session con capacidades parciales.
    }
  }
}

function handleWatchCommand(command) {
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
        if (handleWatchCommand(command)) resumeAudio();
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
    audio.volume = 0.015;
    audio.muted = false;
    audio.setAttribute("aria-hidden", "true");
    audio.hidden = true;
    audio.src = URL.createObjectURL(makeNoiseWav());
    audioUrl = audio.src;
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

  let playback;
  try {
    playback = audio.play();
  } catch {
    elements.sessionStatus.textContent = "Chrome no inició el audio. Vuelve a tocar para reintentar.";
    showSystemMessage("Chrome bloqueó el inicio de audio. Comprueba el volumen y vuelve a tocar Empezar partido.");
    return;
  }
  if (playback && typeof playback.then === "function") {
    playback.then(() => {
      if (navigator.mediaSession) navigator.mediaSession.playbackState = "playing";
      elements.sessionStatus.textContent = "Sesión activa. En el reloj, abre Música.";
      elements.start.textContent = "▶ Reanudar sesión del reloj";
    }).catch(() => {
      elements.sessionStatus.textContent = "Chrome no inició el audio. Vuelve a tocar para reintentar.";
      showSystemMessage("Chrome bloqueó el inicio de audio. Comprueba el volumen y vuelve a tocar Empezar partido.");
    });
  } else {
    if (navigator.mediaSession) navigator.mediaSession.playbackState = "playing";
    elements.sessionStatus.textContent = "Sesión activa. En el reloj, abre Música.";
    elements.start.textContent = "▶ Reanudar sesión del reloj";
  }
  updateMediaMetadata();
}

function awardPoint(side, fromWatch = false) {
  if (state.matchWinner !== null) return false;
  undoHistory.push(copyMatch(state));
  if (undoHistory.length > 100) undoHistory = undoHistory.slice(-100);
  const previousWinner = state.matchWinner;
  state = scorePoint(state, side);
  if (previousWinner === null && state.matchWinner !== null) saveCurrentMatch(true);
  render();
  showToast("Punto " + displayedTeamName(side));
  if (fromWatch && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(25);
    } catch {
      // La vibración es opcional.
    }
  }
  return true;
}

function undoPoint() {
  if (undoHistory.length === 0) return false;
  state = undoHistory.pop();
  if (state.matchWinner === null) finalRecordId = null;
  render();
  showToast("Deshecho");
  return true;
}

elements.matchTab.addEventListener("click", openMatchView);
elements.historyTab.addEventListener("click", openHistoryView);
elements.start.addEventListener("click", startMediaSession);
elements.pointA.addEventListener("click", () => awardPoint("A"));
elements.pointB.addEventListener("click", () => awardPoint("B"));
elements.undo.addEventListener("click", undoPoint);
elements.saveMatch.addEventListener("click", () => saveCurrentMatch(false));

[elements.rule, elements.goldenAfter, elements.sets, elements.server].forEach((control) => {
  control.addEventListener("change", applyFormSettings);
});
[elements.nameA, elements.nameB, elements.playerA1, elements.playerA2, elements.playerB1, elements.playerB2].forEach((control) => {
  control.addEventListener("input", applyFormSettings);
});

elements.newMatch.addEventListener("click", () => {
  const confirmed = window.confirm("¿Empezar un partido nuevo? Se borrará el marcador actual y se conservarán los ajustes.");
  if (!confirmed) return;
  state = createInitialState(state.settings);
  undoHistory = [];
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

window.addEventListener("pagehide", () => {
  if (audioUrl) URL.revokeObjectURL(audioUrl);
});

render();
drawHistoryList();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register(new URL("./sw.js", import.meta.url)).catch(() => {
    // La app sigue disponible aunque no se pueda instalar el service worker.
  });
}
