/** Formulário do painel Mundo: só grava o que o narrador escreveu ou escolheu. */
import { publicGeneratedEntry } from "./generated-content.ts";
import { buildSystemFields, fieldsToRows, validateSystemFields, type SystemFieldRow } from "./generation-fields.ts";

export type WorldEntity = { id: string; kind: string; name: string; body: Record<string, unknown>; version: number };
export type WorldForm = {
  name: string; kind: string; description: string; creature: string; threat: string; system: string; hook: string; source: string;
  rows: SystemFieldRow[];
};

const TEXT_KEYS = ["description", "creature", "threat", "system", "hook", "source"] as const;

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

/** Conteúdo gerado guardado na entidade, quando ela veio do gerador. */
export function generatedOf(entity: WorldEntity | null): Record<string, unknown> | null {
  return record(entity?.body.generated);
}

function storedFields(entity: WorldEntity | null): Record<string, unknown> {
  return record(record(generatedOf(entity)?.system)?.fields) ?? {};
}

function storedRows(entity: WorldEntity | null): SystemFieldRow[] {
  return fieldsToRows(storedFields(entity));
}

/**
 * Só a linha alterada passa pela conversão de texto. As outras mantêm o valor
 * guardado, inclusive objeto, lista e texto como "007".
 */
function editedFields(entity: WorldEntity, rows: readonly SystemFieldRow[]) {
  const stored = storedFields(entity);
  const before = new Map(storedRows(entity).map((row) => [row.key, row.value]));
  const untouched = (row: SystemFieldRow) => before.get(row.key) === row.value;
  // Linha intacta vira linha em branco: é ignorada, e a numeração dos erros não muda.
  const built = buildSystemFields(rows.map((row) => untouched(row) ? { key: "", value: "" } : row));
  if (built.errors.length) return { fields: stored, error: built.errors[0] };
  const entries = new Map<string, unknown>();
  for (const [index, row] of rows.entries()) {
    const key = untouched(row) ? row.key : row.key.trim();
    if (!key) continue;
    if (entries.has(key)) return { fields: stored, error: `Campo ${index + 1}: o nome "${key}" está repetido.` };
    entries.set(key, untouched(row) ? stored[key] : built.fields[key]);
  }
  const fields = Object.fromEntries(entries);
  const limit = validateSystemFields(fields);
  return { fields, error: limit ? `Campos do sistema: ${limit}.` : null };
}

export function emptyWorldForm(): WorldForm {
  return { name: "", kind: "npc", description: "", creature: "", threat: "", system: "", hook: "", source: "", rows: [] };
}

export function worldFormOf(entity: WorldEntity): WorldForm {
  const form = emptyWorldForm();
  for (const key of TEXT_KEYS) form[key] = String(entity.body[key] ?? "");
  return { ...form, name: entity.name, kind: entity.kind, rows: storedRows(entity) };
}

export function buildWorldPatch(entity: WorldEntity | null, form: WorldForm) {
  const body: Record<string, unknown> = { ...(entity?.body ?? {}) };
  for (const key of TEXT_KEYS) {
    if (form[key]) body[key] = form[key];
    // Campo esvaziado sai do corpo; o que já era vazio fica como estava.
    else if (body[key]) delete body[key];
  }
  const name = form.name.trim();
  let error: string | null = null;
  const generated = generatedOf(entity);
  if (generated) {
    const next: Record<string, unknown> = { ...generated, name, summary: form.description };
    // Registros antigos podem trazer detalhe do narrador; ele não volta para a biblioteca.
    const details = record(generated.details);
    if (details) next.details = publicGeneratedEntry({ details }).details;
    if (entity && JSON.stringify(form.rows) !== JSON.stringify(storedRows(entity))) {
      const edited = editedFields(entity, form.rows);
      error = edited.error;
      next.system = { name: record(generated.system)?.name ?? "Personalizado", fields: edited.fields };
    }
    body.generated = next;
  }
  return { patch: { name, kind: form.kind, body }, error };
}
