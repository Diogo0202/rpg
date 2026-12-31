import type { SyncCapabilities } from "@/lib/mobile-sync/index.ts";
import { jsonbBytes } from "../mobile-sync/merge.ts";
import { validateEffects, type BackupEffect } from "../sheet-backup.ts";

/** Condições da ficha no aplicativo. A lista viaja inteira numa operação só. */
export const MAX_CONDITIONS = 30;
/** Uma edição leva a lista anterior e a nova em 32 KB, medidos no texto do banco; metade para cada, com folga para o resto da operação. */
const MAX_EFFECTS_BYTES = 15_000;

export function assertEffectsFit(effects: readonly BackupEffect[]): void {
  if (jsonbBytes(effects) > MAX_EFFECTS_BYTES) {
    throw new Error("As condições desta ficha passam do tamanho que o aplicativo envia. Encurte as observações ou edite pela versão web.");
  }
}

/** Fora de uma campanha conectada a lista fica no aparelho; conectada, depende de o servidor aceitar o campo. */
export function syncsEffects(mode: "local" | "connected", capabilities: Pick<SyncCapabilities, "entity_fields"> | null | undefined): boolean {
  return mode === "local" || capabilities?.entity_fields?.character_sheets?.includes("effects") === true;
}

/** O banco aceita condição sem os campos opcionais; aqui eles ganham o mesmo padrão da versão web. */
export function readConditions(stored: unknown): BackupEffect[] {
  const list = Array.isArray(stored) ? stored : [];
  return validateEffects(list.map((effect) => effect === null || typeof effect !== "object" ? effect
    : { enabled: true, applies_to_tags: [], exempt_tags: [], remaining_scenes: null, source_note: null, ...effect }));
}

export type NewCondition = { label: string; delta: number; scenes: string; source: string };

export function addCondition(effects: readonly BackupEffect[], input: NewCondition, id: string): BackupEffect[] {
  const label = input.label.trim();
  if (!label) throw new Error("Escreva o nome da condição.");
  if (effects.length >= MAX_CONDITIONS) throw new Error(`Uma ficha aceita até ${MAX_CONDITIONS} condições.`);
  if (!Number.isInteger(input.delta) || input.delta < -10 || input.delta > 10) throw new Error("O modificador vai de -10 a 10, sem casas decimais.");
  const scenes = input.scenes.trim() === "" ? null : Number(input.scenes);
  if (scenes !== null && (!Number.isInteger(scenes) || scenes < 1 || scenes > 1000)) throw new Error("Informe de 1 a 1000 cenas, ou deixe a duração em branco.");
  return validateEffects([...effects, {
    id, label, delta: input.delta, enabled: true, applies_to_tags: [], exempt_tags: [],
    remaining_scenes: scenes, source_note: input.source.trim() || null,
  }]);
}

const timed = (effect: BackupEffect) => effect.enabled && effect.remaining_scenes !== null && effect.remaining_scenes > 0;

export const hasTimedCondition = (effects: readonly BackupEffect[]) => effects.some(timed);

export function endScene(effects: readonly BackupEffect[]): BackupEffect[] {
  return effects.map((effect) => timed(effect) ? { ...effect, remaining_scenes: effect.remaining_scenes! - 1 } : effect);
}
