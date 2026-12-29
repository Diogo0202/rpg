/** Formulário do painel Mundo: só grava o que o narrador escreveu ou escolheu. */
import { publicGeneratedEntry } from "./generated-content.ts";
import { buildSystemFields, fieldsToRows, type SystemFieldRow } from "./generation-fields.ts";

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

function storedRows(entity: WorldEntity | null): SystemFieldRow[] {
  return fieldsToRows(record(record(generatedOf(entity)?.system)?.fields));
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
    // Linhas intactas não passam pela conversão de tipo ("007" continua texto).
    if (JSON.stringify(form.rows) !== JSON.stringify(storedRows(entity))) {
      const built = buildSystemFields(form.rows);
      error = built.errors[0] ?? null;
      next.system = { name: record(generated.system)?.name ?? "Personalizado", fields: built.fields };
    }
    body.generated = next;
  }
  return { patch: { name, kind: form.kind, body }, error };
}
