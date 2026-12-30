/**
 * GER-06: montagem dos pedidos e dos registros do conteúdo gerado, sem React nem Supabase.
 * A chave de uma ordem só muda depois que o servidor confirma a anterior.
 */
import { combatBlockOf, publicGeneratedEntry } from "./generated-content.ts";
import { buildSystemFields, type SystemFieldRow, type SystemFieldValue } from "./generation-fields.ts";

export type GeneratedEntry = {
  kind: string; name: string; summary: string; details: Record<string, unknown>; seed: number;
  system?: { name: string; fields: Record<string, unknown> } | null; ai?: boolean;
};
export type ActiveCombat = { id: string; title: string };
export type ApplyRequest = {
  kind: string; seed: number; combat_system: string; difficulty: string; combat_id: string; save_entity: boolean;
  system?: string; system_fields?: Record<string, SystemFieldValue>;
};

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (!value || typeof value !== "object") return JSON.stringify(value) ?? "null";
  return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${stable(item)}`).join(",")}}`;
}

export function createOrderKeys(makeId: () => string = () => crypto.randomUUID()) {
  const pending = new Map<string, string>();
  return {
    keyFor(signature: string): string {
      const key = pending.get(signature) ?? makeId();
      pending.set(signature, key);
      return key;
    },
    confirm(signature: string): void { pending.delete(signature); },
  };
}

export type PendingInsert = { signature: string; body: ApplyRequest & { idempotency_key: string } };

/**
 * O que já foi ao mundo, por conteúdo. Salvo, gravação pendente e inserção pendente
 * ficam juntos porque precisam durar o mesmo tempo.
 */
export function createContentLedger(makeId?: () => string) {
  const ids = createOrderKeys(makeId);
  const saved = new Map<string, string | null>();
  const saving = new Set<string>();
  const inserting = new Map<string, PendingInsert>();
  return {
    /** `undefined`: não salvo. `null`: salvo, sem id conhecido. */
    savedId: (content: string) => saved.get(content),
    saved(content: string, id: string | null): void { saved.set(content, id); saving.delete(content); ids.confirm(content); },
    forget(content: string): void { saved.delete(content); },
    startSave(content: string): string { saving.add(content); return ids.keyFor(content); },
    pendingSave: (content: string) => saving.has(content),
    /** O banco recusou: nada foi gravado. */
    dropSave(content: string): void { saving.delete(content); },
    holdInsert(content: string, order: PendingInsert): void { inserting.set(content, order); },
    pendingInsert: (content: string) => inserting.get(content),
    releaseInsert(content: string): void { inserting.delete(content); },
  };
}

/**
 * Se a ordem continua sem confirmação. Na repetição, só 400, 404, 409 e 422 provam
 * que a anterior não gravou: vêm depois da checagem de repetição no banco.
 */
export function keepsPending(failure: unknown, retry: boolean): boolean {
  const { kind, status = 0 } = (failure ?? {}) as { kind?: string; status?: number };
  if (kind === "http" && status < 500) return retry && ![400, 404, 409, 422].includes(status);
  if (kind === "config") return retry;
  return true;
}

export function orderSignature(campaignId: string, request: unknown): string {
  return stable([campaignId, request]);
}

/** O mesmo conteúdo continua o mesmo registro, ainda que os campos mudem depois de salvo. */
export function savedSignature(campaignId: string, entry: GeneratedEntry): string {
  return stable([campaignId, entry.kind, entry.seed, entry.name, entry.summary, Boolean(entry.ai)]);
}

const DEFAULT_SYSTEM = "Personalizado";

/**
 * Entrada com os campos que o narrador editou, no formato que a entidade guarda.
 * Vale o nome de sistema gerado; na falta dele (ou só o padrão), o do formulário.
 */
export function withSystemFields(entry: GeneratedEntry, rows: readonly SystemFieldRow[], systemName = ""): { entry: GeneratedEntry; error: string | null } {
  const built = buildSystemFields(rows);
  if (built.errors.length) return { entry, error: built.errors[0] };
  const typed = systemName.trim();
  const generated = entry.system?.name;
  const name = generated && generated !== DEFAULT_SYSTEM ? generated : typed || DEFAULT_SYSTEM;
  const changed = Object.keys(built.fields).length > 0 || Boolean(entry.system) || Boolean(typed);
  return { entry: changed ? { ...entry, system: { name, fields: built.fields } } : entry, error: null };
}

/** Pedido de `/content/apply`: o servidor regenera pela seed, sem receber estatísticas. */
export function applyRequest(
  entry: GeneratedEntry, rows: readonly SystemFieldRow[], target: { combatId: string; saveEntity: boolean }, systemName = "",
): { request: ApplyRequest; error: string | null } {
  const block = combatBlockOf(entry.details);
  const edited = withSystemFields(entry, rows, systemName);
  const system = edited.entry.system;
  return {
    error: edited.error,
    request: {
      kind: entry.kind, seed: entry.seed, combat_system: block?.system ?? "", difficulty: block?.tier ?? "",
      combat_id: target.combatId, save_entity: target.saveEntity,
      ...(system ? { system: system.name, system_fields: system.fields as Record<string, SystemFieldValue> } : {}),
    },
  };
}

/** Mesmo formato do corpo que a RPC grava (`generated_entity_body` na API). */
export function generatedEntityBody(entry: GeneratedEntry) {
  const { kind, name, summary, details, seed, system } = publicGeneratedEntry(entry);
  return {
    description: summary,
    generated: { kind, name, summary, details, seed, system: system ?? null },
    role: kind === "enemy" ? "antagonist" : "neutral",
    source: entry.ai ? "Rascunho de IA revisado pelo narrador" : "Gerador original RPG-Atlas",
  };
}

/** Motivo para não inserir sozinho; `null` quando dá para inserir no combate escolhido. */
export function autoInsertBlocker(entry: GeneratedEntry, combats: readonly ActiveCombat[], combatId: string): string | null {
  if (entry.kind === "item" || entry.ai) return "Item e rascunho de IA não entram no combate.";
  if (!combatBlockOf(entry.details)) return "Sem bloco de combate: escolha um sistema em Bloco de combate e gere de novo.";
  if (!combats.length) return "Nenhum combate ativo: abra uma cena em Modo cena e depois use Inserir no combate.";
  if (!combatId) return "Há um combate aberto agora. Confira o combate escolhido e use Inserir no combate.";
  if (!combats.some((combat) => combat.id === combatId)) return "O combate escolhido foi encerrado. Escolha outro e use Inserir no combate.";
  return null;
}
