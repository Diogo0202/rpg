/**
 * GER-04: converts the narrator's key/value rows into the `system_fields` object the generator API accepts.
 * Mesmos limites de backend/app/domain/system_fields.py; os dois lados leem os
 * casos de backend/tests/fixtures/system_fields_cases.json.
 */
export const SYSTEM_FIELD_LIMITS = { maxKeys: 40, maxKeyLength: 60, maxValueLength: 500, maxJsonBytes: 8192 } as const;

export type SystemFieldRow = { key: string; value: string };
export type SystemFieldValue = string | number | boolean;
export type SystemFieldsResult = { fields: Record<string, SystemFieldValue>; errors: string[] };

const KEY_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} _.-]*$/u;
const RESERVED = new Set(["__proto__", "constructor", "prototype"]);

/** Conta caracteres como o Python: um emoji vale 1. */
function characters(text: string): number {
  return [...text].length;
}

function keyError(key: string): string | null {
  if (characters(key) > SYSTEM_FIELD_LIMITS.maxKeyLength) return `o nome do campo passou de ${SYSTEM_FIELD_LIMITS.maxKeyLength} caracteres`;
  if (!KEY_PATTERN.test(key) || RESERVED.has(key)) return "use só letras, números, espaço, ponto, hífen e sublinhado no nome do campo";
  return null;
}

function valueError(value: unknown): string | null {
  const pending: unknown[] = [value];
  while (pending.length) {
    const item = pending.pop();
    if (typeof item === "string") {
      if (characters(item) > SYSTEM_FIELD_LIMITS.maxValueLength) return `um texto dos campos do sistema passou de ${SYSTEM_FIELD_LIMITS.maxValueLength} caracteres`;
      if (/\p{Cs}/u.test(item)) return "os campos do sistema têm texto inválido";
    } else if (typeof item === "number") {
      if (!Number.isFinite(item)) return "número dos campos do sistema precisa ser finito";
    } else if (Array.isArray(item)) pending.push(...item);
    else if (item && typeof item === "object") pending.push(...Object.keys(item), ...Object.values(item));
    else if (item !== null && typeof item !== "boolean") return "cada campo do sistema aceita texto, número finito ou booleano";
  }
  return null;
}

/** Devolve a mensagem do primeiro limite violado, ou null. */
export function validateSystemFields(fields: Record<string, unknown>): string | null {
  const entries = Object.entries(fields);
  if (entries.length > SYSTEM_FIELD_LIMITS.maxKeys) return `use no máximo ${SYSTEM_FIELD_LIMITS.maxKeys} campos do sistema`;
  for (const [key, value] of entries) {
    const error = keyError(key) ?? (value === null ? "cada campo do sistema aceita texto, número finito ou booleano" : valueError(value));
    if (error) return error;
  }
  const bytes = new TextEncoder().encode(JSON.stringify(fields)).length;
  return bytes > SYSTEM_FIELD_LIMITS.maxJsonBytes ? "os campos do sistema passaram de 8 KB" : null;
}

/** "12" becomes 12 and "true"/"false" become booleans; everything else stays text. */
export function coerceFieldValue(raw: string): SystemFieldValue {
  const text = raw.trim();
  if (/^-?\d{1,15}(\.\d{1,6})?$/.test(text)) return Number(text);
  if (text === "true") return true;
  if (text === "false") return false;
  return text;
}

/** Rows with an empty key and value are ignored; a value without key (or the reverse) is an error. */
export function buildSystemFields(rows: readonly SystemFieldRow[]): SystemFieldsResult {
  const fields: Record<string, SystemFieldValue> = {};
  const errors: string[] = [];
  rows.forEach((row, index) => {
    const key = row.key.trim();
    const value = row.value.trim();
    const label = `Campo ${index + 1}`;
    if (!key && !value) return;
    if (!key) { errors.push(`${label}: informe o nome do campo.`); return; }
    if (!value) { errors.push(`${label} (${key}): informe o valor.`); return; }
    if (characters(key) > SYSTEM_FIELD_LIMITS.maxKeyLength) { errors.push(`${label}: o nome passou de ${SYSTEM_FIELD_LIMITS.maxKeyLength} caracteres.`); return; }
    if (!KEY_PATTERN.test(key) || RESERVED.has(key)) { errors.push(`${label}: use só letras, números, espaço, ponto, hífen e sublinhado no nome.`); return; }
    if (characters(value) > SYSTEM_FIELD_LIMITS.maxValueLength) { errors.push(`${label} (${key}): o valor passou de ${SYSTEM_FIELD_LIMITS.maxValueLength} caracteres.`); return; }
    if (Object.prototype.hasOwnProperty.call(fields, key)) { errors.push(`${label}: o nome "${key}" está repetido.`); return; }
    fields[key] = coerceFieldValue(value);
  });
  if (Object.keys(fields).length > SYSTEM_FIELD_LIMITS.maxKeys) errors.push(`Use no máximo ${SYSTEM_FIELD_LIMITS.maxKeys} campos.`);
  else if (!errors.length) {
    const error = validateSystemFields(fields);
    if (error) errors.push(`${error.charAt(0).toUpperCase()}${error.slice(1)}.`);
  }
  return { fields: errors.length ? {} : fields, errors };
}

/** Turns a stored `system.fields` object into editable rows (nested values are kept as JSON text). */
export function fieldsToRows(fields: Record<string, unknown> | null | undefined): SystemFieldRow[] {
  if (!fields || typeof fields !== "object") return [];
  return Object.entries(fields).map(([key, value]) => ({
    key,
    value: typeof value === "string" ? value : JSON.stringify(value) ?? "",
  }));
}

export type ContentForm = {
  kind: string; seed: string; system: string; rows: readonly SystemFieldRow[]; combatSystem: string; difficulty: string;
};
export type ContentRequest = {
  kind: string; seed?: number; system?: string; system_fields?: Record<string, SystemFieldValue>;
  combat_system?: string; difficulty?: string;
};

/** Corpo de POST /content/generate; item nunca leva bloco de combate. */
export function buildContentRequest(form: ContentForm): { request: ContentRequest; error?: undefined } | { request?: undefined; error: string } {
  const request: ContentRequest = { kind: form.kind };
  const built = buildSystemFields(form.rows);
  if (built.errors.length) return { error: built.errors[0] };
  if (form.system.trim()) request.system = form.system.trim();
  if (Object.keys(built.fields).length) request.system_fields = built.fields;
  if (form.kind !== "item" && form.combatSystem) { request.combat_system = form.combatSystem; request.difficulty = form.difficulty; }
  if (form.seed.trim()) {
    const seed = Number(form.seed);
    if (!Number.isSafeInteger(seed) || seed < 0) return { error: "Use uma seed numérica não negativa." };
    request.seed = seed;
  }
  return { request };
}
