const MAX_BACKUP_BYTES = 2 * 1024 * 1024;
const MAX_MATCHES = 100;

function plainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function dangerousTree(value, seen = new Set()) {
  if (!value || typeof value !== "object") return false;
  if (seen.has(value)) return true;
  seen.add(value);
  if (!Array.isArray(value) && Object.keys(value).some((key) => key === "__proto__" || key === "constructor")) return true;
  for (const key of Object.keys(value)) if (dangerousTree(value[key], seen)) return true;
  seen.delete(value);
  return false;
}

function byteLength(text) {
  if (typeof TextEncoder === "function") return new TextEncoder().encode(text).length;
  return unescape(encodeURIComponent(text)).length;
}

function applyValidator(value, validator) {
  if (typeof validator !== "function") return { valid: false };
  try {
    const checked = validator(value);
    if (checked === false || checked === null || checked === undefined) return { valid: false };
    return { valid: true, value: checked === true ? value : checked };
  } catch {
    return { valid: false };
  }
}

export function createBackup(input = {}) {
  if (!plainObject(input)) throw new TypeError("No se puede crear la copia.");
  const { matches = [], players, prefs, tournament } = input;
  if (!Array.isArray(matches)) throw new TypeError("No se puede crear la copia.");
  const backup = {
    app: "padel-reloj",
    version: 1,
    exportedAt: new Date().toISOString(),
    data: { matches, players, prefs, tournament }
  };
  if (dangerousTree(backup)) throw new TypeError("No se puede crear la copia.");
  let text;
  try {
    text = JSON.stringify(backup);
  } catch {
    throw new TypeError("No se puede crear la copia.");
  }
  if (typeof text !== "string" || byteLength(text) > MAX_BACKUP_BYTES) throw new RangeError("La copia supera el límite de tamaño.");
  return text;
}

export function parseBackup(text, validators = {}) {
  const checks = plainObject(validators) ? validators : {};
  if (typeof text !== "string" || byteLength(text) > MAX_BACKUP_BYTES) return { ok: false, error: "El archivo de copia supera el tamaño permitido o no es texto." };
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: "El archivo de copia no es un JSON válido." };
  }
  if (!plainObject(parsed) || dangerousTree(parsed) || Object.keys(parsed).some((key) => !["app", "version", "exportedAt", "data"].includes(key)) ||
      !["app", "version", "exportedAt", "data"].every((key) => Object.hasOwn(parsed, key)) ||
      typeof parsed.exportedAt !== "string" || parsed.exportedAt.length > 32 ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(parsed.exportedAt) || !Number.isFinite(Date.parse(parsed.exportedAt)) ||
      parsed.app !== "padel-reloj" || parsed.version !== 1 ||
      !plainObject(parsed.data) || !Array.isArray(parsed.data.matches)) {
    return { ok: false, error: "El archivo de copia no tiene un formato compatible." };
  }
  const allowedDataKeys = ["matches", "players", "prefs", "tournament"];
  if (Object.keys(parsed.data).some((key) => !allowedDataKeys.includes(key))) return { ok: false, error: "El archivo de copia no tiene un formato compatible." };
  const output = { matches: [] };
  let skipped = Math.max(0, parsed.data.matches.length - MAX_MATCHES);
  for (const candidate of parsed.data.matches.slice(0, MAX_MATCHES)) {
    const checked = applyValidator(candidate, checks.match);
    if (!checked.valid || !plainObject(checked.value) || dangerousTree(checked.value)) skipped += 1;
    else output.matches.push(checked.value);
  }
  for (const key of ["players", "prefs", "tournament"]) {
    if (!Object.hasOwn(parsed.data, key)) continue;
    const checked = applyValidator(parsed.data[key], checks[key]);
    if (!checked.valid || dangerousTree(checked.value)) return { ok: false, error: `Los datos de ${key} no son válidos.` };
    output[key] = checked.value;
  }
  return { ok: true, data: output, skipped };
}

function validId(record) {
  return plainObject(record) && typeof record.id === "string" && record.id.length > 0 && record.id.length <= 128 && !dangerousTree(record);
}

function dateValue(value) {
  if (typeof value !== "string") return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function mergeMatches(current, imported) {
  const byId = new Map();
  for (const record of [...(Array.isArray(current) ? current : []), ...(Array.isArray(imported) ? imported : [])]) {
    if (!validId(record) || byId.has(record.id)) continue;
    byId.set(record.id, record);
  }
  return [...byId.values()].sort((left, right) => {
    const a = dateValue(left.date);
    const b = dateValue(right.date);
    return b - a;
  }).slice(0, MAX_MATCHES);
}
