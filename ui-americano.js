import { createTournament, setResult, standings, validateTournament } from "./americano.js";

export const TOURNAMENT_STORAGE_KEY = "padel-reloj-americano-v1";
const MAX_STORAGE_CHARS = 131072;

function readTournament() {
  try {
    const raw = localStorage.getItem(TOURNAMENT_STORAGE_KEY);
    if (!raw || raw.length > MAX_STORAGE_CHARS) return null;
    const value = JSON.parse(raw);
    return validateTournament(value) ? value : null;
  } catch {
    return null;
  }
}

function setText(node, value) {
  node.textContent = typeof value === "string" ? value : "";
}

export function initAmericanoUI({ savedPlayers, copyText, onPlayersUsed }) {
  const setup = document.querySelector("#americanoSetup");
  const playerFields = document.querySelector("#americanoPlayers");
  const options = document.querySelector("#americanoPlayerOptions");
  const addPlayerButton = document.querySelector("#addAmericanoPlayerButton");
  const pointsSelect = document.querySelector("#americanoPointsSelect");
  const courtsSelect = document.querySelector("#americanoCourtsSelect");
  const createButton = document.querySelector("#createAmericanoButton");
  const status = document.querySelector("#americanoStatus");
  const tournamentView = document.querySelector("#americanoTournament");
  const roundsView = document.querySelector("#americanoRounds");
  const standingsView = document.querySelector("#americanoStandings");
  const finishButton = document.querySelector("#finishAmericanoButton");
  const shareButton = document.querySelector("#shareAmericanoButton");
  let tournament = readTournament();

  function showMessage(message) {
    setText(status, message);
  }

  function persist() {
    try {
      if (tournament) localStorage.setItem(TOURNAMENT_STORAGE_KEY, JSON.stringify(tournament));
      else localStorage.removeItem(TOURNAMENT_STORAGE_KEY);
      return true;
    } catch {
      showMessage("No se pudo guardar el americano en este dispositivo.");
      return false;
    }
  }

  function refreshPlayers() {
    while (options.firstChild) options.removeChild(options.firstChild);
    for (const name of savedPlayers()) {
      const option = document.createElement("option");
      option.value = name;
      options.append(option);
    }
  }

  function addPlayerField(value = "") {
    const count = playerFields.querySelectorAll("input").length;
    if (count >= 16) return;
    const label = document.createElement("label");
    label.className = "americano-player-label";
    const title = document.createElement("span");
    title.textContent = `Jugador ${count + 1}`;
    const input = document.createElement("input");
    input.type = "text";
    input.maxLength = 20;
    input.autocomplete = "off";
    input.spellcheck = false;
    input.setAttribute("list", "americanoPlayerOptions");
    input.setAttribute("aria-label", `Nombre de jugador ${count + 1}`);
    input.value = value;
    label.append(title, input);
    playerFields.append(label);
    addPlayerButton.disabled = playerFields.querySelectorAll("input").length >= 16;
  }

  function updateStandings() {
    while (standingsView.firstChild) standingsView.removeChild(standingsView.firstChild);
    const rows = standings(tournament);
    rows.forEach((row, index) => {
      const item = document.createElement("div");
      item.className = "standing-row";
      const rank = document.createElement("strong");
      rank.textContent = `${index + 1}. ${row.name}`;
      const detail = document.createElement("span");
      detail.textContent = `${row.pointsFor} puntos · ${row.played} partidos · ${row.won} victorias · diferencia ${row.difference}`;
      item.append(rank, detail);
      standingsView.append(item);
    });
  }

function resultInput(label, result, side) {
    const input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.max = String(tournament.pointsPerMatch);
    input.step = "1";
    input.inputMode = "numeric";
    input.value = result ? String(result[side]) : "";
    input.setAttribute("aria-label", `${label}: puntos pareja ${side}`);
    return input;
  }

  function renderRounds() {
    while (roundsView.firstChild) roundsView.removeChild(roundsView.firstChild);
    tournament.rounds.forEach((round, roundIndex) => {
      const card = document.createElement("article");
      card.className = "round-card";
      const heading = document.createElement("h4");
      heading.textContent = `Ronda ${roundIndex + 1}`;
      card.append(heading);
      const active = new Set();
      round.matches.forEach((match, matchIndex) => {
        for (const name of [...match.A, ...match.B]) active.add(name);
        const row = document.createElement("div");
        row.className = "americano-match";
        const teams = document.createElement("p");
        teams.className = "americano-match-teams";
        teams.textContent = `${match.A.join(" / ")} vs ${match.B.join(" / ")}`;
        const score = document.createElement("div");
        score.className = "americano-score-fields";
        const update = (side, ownInput, otherInput) => () => {
          if (ownInput.value.trim() === "") {
            tournament = setResult(tournament, roundIndex, matchIndex, null, null);
            otherInput.value = "";
          } else {
            const own = Number(ownInput.value);
            if (!Number.isInteger(own) || own < 0 || own > tournament.pointsPerMatch) {
              showMessage(`Cada resultado debe estar entre 0 y ${tournament.pointsPerMatch}.`);
              return;
            }
            const other = tournament.pointsPerMatch - own;
            otherInput.value = String(other);
            tournament = side === "A"
              ? setResult(tournament, roundIndex, matchIndex, own, other)
              : setResult(tournament, roundIndex, matchIndex, other, own);
            showMessage("");
          }
          persist();
          updateStandings();
        };
        const inputA = resultInput("Resultado", match.result, "A");
        const inputB = resultInput("Resultado", match.result, "B");
        inputA.addEventListener("input", update("A", inputA, inputB));
        inputB.addEventListener("input", update("B", inputB, inputA));
        score.append(inputA, document.createTextNode("–"), inputB);
        row.append(teams, score);
        card.append(row);
      });
      const resting = tournament.players.filter((name) => !active.has(name));
      const rest = document.createElement("p");
      rest.className = "round-rest";
      rest.textContent = resting.length ? `Descansan: ${resting.join(", ")}` : "Descansan: nadie";
      card.append(rest);
      roundsView.append(card);
    });
  }

  function render() {
    refreshPlayers();
    tournamentView.hidden = !tournament;
    setup.hidden = Boolean(tournament);
    if (tournament) {
      renderRounds();
      updateStandings();
    } else {
      while (roundsView.firstChild) roundsView.removeChild(roundsView.firstChild);
      while (standingsView.firstChild) standingsView.removeChild(standingsView.firstChild);
    }
    addPlayerButton.disabled = playerFields.querySelectorAll("input").length >= 16;
  }

  function setTournament(value, save = true) {
    if (value !== null && !validateTournament(value)) return false;
    tournament = value;
    if (save) persist();
    render();
    return true;
  }

  function formatStandings() {
    return ["Clasificación del americano", ...standings(tournament).map((row, index) =>
      `${index + 1}. ${row.name}: ${row.pointsFor} puntos, ${row.won} victorias, diferencia ${row.difference}`)].join("\n");
  }

  addPlayerButton.addEventListener("click", () => addPlayerField());
  createButton.addEventListener("click", () => {
    const players = [...playerFields.querySelectorAll("input")].map((input) => input.value);
    try {
      const next = createTournament({ players, pointsPerMatch: Number(pointsSelect.value), courts: Number(courtsSelect.value) });
      tournament = next;
      const saved = persist();
      onPlayersUsed(players);
      if (saved) showMessage("");
      render();
    } catch {
      showMessage("No se pudo crear. Añade entre 4 y 16 nombres válidos y distintos; comprueba puntos y pistas.");
    }
  });
  finishButton.addEventListener("click", () => {
    if (!tournament || !window.confirm("¿Terminar el americano y borrar sus rondas de este dispositivo?")) return;
    const previous = tournament;
    tournament = null;
    if (!persist()) {
      tournament = previous;
      render();
      return;
    }
    showMessage("Americano terminado.");
    render();
  });
  shareButton.addEventListener("click", async () => {
    if (!tournament) return;
    const text = formatStandings();
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text });
        return;
      } catch (error) {
        if (error && error.name === "AbortError") return;
      }
    }
    await copyText(text);
  });

  for (let index = 0; index < 4; index += 1) addPlayerField();
  render();
  return {
    getTournament: () => tournament,
    setTournament,
    refreshPlayers,
    render,
    isActive: () => tournament !== null
  };
}
