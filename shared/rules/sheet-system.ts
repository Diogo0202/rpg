/** O campo `sistema` da ficha: o modelo salvo na campanha não guarda o valor inicial do starter. */
import type { FieldValue, SheetTemplate } from "./sheet-template.ts";
import { SYSTEM_STARTERS } from "./system-starters.ts";

/**
 * O que o rascunho de uma ficha nova precisa receber do starter: `sistema` e os números opcionais que
 * alguma fórmula lê (sem eles a prévia e a gravação recusam o campo vazio).
 */
export function starterDefaults(template: Pick<SheetTemplate, "system_key" | "fields">): Record<string, FieldValue> {
  const starter = SYSTEM_STARTERS.find((item) => item.id === template.system_key);
  if (!starter) return {};
  const read = new Set(template.fields.flatMap((field) => field.kind === "formula" ? field.expression?.match(/[a-z_][a-z0-9_]*/gi) ?? [] : []));
  return Object.fromEntries(template.fields.flatMap((field) => {
    const initial = starter.values[field.id];
    const wanted = field.id === "sistema" ? field.kind === "text" : field.kind === "number" && !field.required && read.has(field.id);
    return wanted && initial !== undefined ? [[field.id, initial]] : [];
  }));
}

/** Completa a ficha nova sem trocar o que já veio preenchido. */
export function withStarterDefaults<T extends Record<string, unknown>>(template: Pick<SheetTemplate, "system_key" | "fields">, values: T): T & Record<string, FieldValue> {
  const output: Record<string, unknown> = { ...values };
  for (const [id, value] of Object.entries(starterDefaults(template))) {
    if (output[id] === undefined || output[id] === "") output[id] = value;
  }
  return output as T & Record<string, FieldValue>;
}

/** Fichas Shadowlords gravadas sem `sistema` são reconhecidas pelo campo `pv_dado`. */
export function isShadowlordsValues(values: Record<string, unknown>): boolean {
  return values.sistema === "Shadowlords" || (!values.sistema && "pv_dado" in values);
}
