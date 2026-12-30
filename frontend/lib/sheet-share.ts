import { resolveFormulas } from "../../shared/rules/formula.ts";
import type { SheetTemplate } from "../../shared/rules/sheet-template.ts";
import { validatePublicSheet, type SheetBackup } from "./sheet-backup.ts";
import { readableFields } from "./sheet-history.ts";

export const SHARE_PATH = "/compartilhar";
export const SHARE_LIFETIMES = [
  { hours: 1, label: "1 hora" },
  { hours: 24, label: "1 dia" },
  { hours: 168, label: "7 dias" },
  { hours: 720, label: "30 dias" },
] as const;

/** O token vai no fragmento, que o navegador não envia ao servidor da página. */
export function shareUrl(origin: string, token: string): string {
  return `${origin}${SHARE_PATH}#${token}`;
}

export function tokenFromHash(hash: string): string | null {
  const token = hash.replace(/^#/, "");
  return /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
}

export const readSharedSheet = validatePublicSheet;

/** Campos da página pública, na ordem do modelo. Fórmula sem cálculo possível fica "pendente". */
export function sharedRows(backup: SheetBackup): Array<{ id: string; label: string; value: string }> {
  const template = backup.template as unknown as SheetTemplate;
  const filled = new Map(readableFields(template, backup.values).map((row) => [row.id, row]));
  const results = resolveFormulas(backup.template.fields, backup.values);
  return backup.template.fields.flatMap((field) => {
    if (field.kind !== "formula") return filled.get(field.id) ?? [];
    const result = results[field.id];
    return { id: field.id, label: field.label, value: result?.ok ? String(result.value) : "pendente" };
  });
}
