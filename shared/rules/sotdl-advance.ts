// Aplica os números do nível ganho numa ficha de Shadow of the Demon Lord.
// Espelho: backend/app/domain/sotdl_paths.py (mesmos casos em backend/tests/fixtures/sotdl_paths.json).
import { SOTDL_PATH_BOOK, SOTDL_PATH_ROWS, type SotdlPathRow } from "./sotdl-paths-data.ts";

export const SOTDL_SYSTEM_KEY = "shadow-demon-lord";

const TIER_FIELDS = { especialista: "trilha_especialista", mestre: "trilha_mestre" } as const;
const NUMERIC_FIELDS = [
  ["health", "bonus_saude", "Bônus de Saúde"], ["power", "poder", "Poder"],
  ["perception", "bonus_percepcao", "Bônus de Percepção"], ["speed", "deslocamento", "Deslocamento"],
  ["corruption", "corrupcao", "Corrupção"],
] as const;

const key = (name: string) => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(/\s+/).filter(Boolean).join(" ");
const integer = (value: unknown) => typeof value === "number" && Number.isInteger(value) ? value : null;

function rowReminders(row: SotdlPathRow): string[] {
  const source = `${row.path}, ${SOTDL_PATH_BOOK} p. ${row.page}`;
  const notes: string[] = [];
  if (row.attributes) notes.push(`Escolha ${row.attributes} atributos e aumente cada um em 1 (${source}).`);
  if (row.languages && row.professions) notes.push(`Acrescente um idioma e uma profissão (${source}).`);
  else if (row.languages) notes.push(`Acrescente um idioma ou uma profissão (${source}).`);
  if (row.magic) notes.push(`Registre a magia do nível: tradição ou feitiço (${source}).`);
  if (row.talents === null) notes.push(`Anote os talentos do nível: os nomes ainda não foram conferidos (${source}).`);
  return notes;
}

/**
 * Só muda o campo que chegou igual ao gravado; o que a pessoa mexeu fica como ela deixou. Por isso
 * aplicar de novo sobre o resultado não soma duas vezes. Escolhas viram aviso.
 */
export function sotdlAdvance<T extends Record<string, unknown>>(before: Record<string, unknown>, after: T): { values: T; reminders: string[] } {
  const previous = integer(before.nivel ?? 0);
  const level = integer(after.nivel ?? 0);
  if (previous !== null && level !== null && level < previous) return { values: after, reminders: ["O nível desceu: o que os níveis somaram continua na ficha; ajuste à mão."] };
  if (previous === null || level === null || level !== previous + 1) return { values: after, reminders: [] };
  const result: Record<string, unknown> = { ...after };
  const reminders: string[] = [];
  let matched = false;
  for (const [tier, field] of Object.entries(TIER_FIELDS)) {
    const chosen = result[field];
    if (typeof chosen !== "string" || !chosen.trim()) continue;
    const row = SOTDL_PATH_ROWS.find((item) => item.tier === tier && item.level === level && key(item.path) === key(chosen));
    if (!row) continue;
    matched = true;
    for (const [attribute, target, label] of NUMERIC_FIELDS) {
      const amount = row[attribute];
      if (!amount) continue;
      const stored = integer(before[target]);
      if (stored === null) reminders.push(`${label}: some ${amount} à mão (${row.path}, ${SOTDL_PATH_BOOK} p. ${row.page}).`);
      else if (result[target] === stored) result[target] = stored + amount;
      else if (result[target] !== stored + amount) reminders.push(`${label} foi editado à mão; confira o +${amount} (${row.path}, ${SOTDL_PATH_BOOK} p. ${row.page}).`);
    }
    const talents = result.talentos ?? [];
    if (row.talents && Array.isArray(talents)) result.talentos = [...talents, ...row.talents.filter((name) => !talents.includes(name))];
    reminders.push(...rowReminders(row));
  }
  if (level === 4) reminders.push("Nível 4: o benefício de ancestralidade não tem página conferida; aplique à mão.");
  else if (!matched) reminders.push(`Nível ${level}: não há página conferida para os benefícios da sua trilha; aplique à mão.`);
  return { values: result as T, reminders };
}
