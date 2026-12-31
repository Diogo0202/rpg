/**
 * Formato universal (docs/FORMATO_UNIVERSAL_D20.md): envelope comum e um bloco por sistema,
 * sem converter números. Puro e sem rede; a entrada é arquivo não confiável.
 */
import { SYSTEM_STARTERS } from "../../shared/rules/system-starters.ts";
import { validateCompanion } from "../../shared/rules/companion.ts";
import {
  assertSafeObjectTree, backupLimitKeys, boundedString, createSheetBackup, exactKeys, isPlainObject,
  MAX_SHEET_BACKUP_BYTES, MAX_VAULT_DOCUMENTS, mechanicallyEquivalentFields, toBackupFields,
  validateCustomItemValues, validateEffects, validateItemBasics, type BackupEffect, type SheetBackup,
} from "./sheet-backup.ts";

const FORMAT = "rpg-nexus-universal";
const VAULT_FORMAT = "rpg-nexus-universal-vault";
const DND_EDITION = "srd-5.2.1";
const DND_DEFAULT_HANDS = 2;
const BODY_ARMOR = ["light", "medium", "heavy"];
const NEXUS_ITEM_DATA = ["resource_cost", "damage_bonus", "damage_type", "protection", "custom_values", "companion"];
const ITEM_KEYS = ["name", "category", "quantity", "notes", "acquired", "equipped", "sort_order", "data"];

export type UniversalSystem = { id: string; rulesProfileVersion?: number };
export type UniversalDocument = {
  format: typeof FORMAT;
  format_version: 1;
  name: string;
  system: { id: string; block_version: number };
  inventory: (Record<string, unknown> & { data: Record<string, unknown> })[];
  effects: BackupEffect[];
  block: Record<string, unknown>;
};
export type UniversalResult =
  | { kind: "sheet"; backup: SheetBackup; system: UniversalSystem }
  /** Guardado sem alteração: o Nexus não abre este bloco como ficha. */
  | { kind: "preserved"; document: UniversalDocument; reason: string; warnings: string[] };

const starterBySystem = new Map(SYSTEM_STARTERS.map((starter) => [starter.template.system_key as string, starter]));
export const isNexusSystem = (id: string): boolean => id === "nexus-custom" || starterBySystem.has(id);

/** O backup v1 não guarda system_key: compara os campos com os starters, sem os limites. */
export function startersMatching(backup: SheetBackup) {
  const mechanics = (fields: readonly object[]) => toBackupFields(fields).map((field) =>
    Object.fromEntries(Object.entries(field).filter(([key]) => !(backupLimitKeys as readonly string[]).includes(key))));
  const fields = mechanics(backup.template.fields);
  return SYSTEM_STARTERS.filter((starter) => mechanicallyEquivalentFields(mechanics(starter.template.fields), fields));
}

function detectSystem(backup: SheetBackup): UniversalSystem {
  const [match] = startersMatching(backup);
  if (!match) return { id: "nexus-custom" };
  const profile = match.template.rules_profile_version;
  return { id: match.template.system_key as string, ...(profile ? { rulesProfileVersion: profile } : {}) };
}

/** `origin` é o que se sabe da ficha (modelo da campanha ou arquivo importado). */
export function toUniversal(backup: SheetBackup, origin?: UniversalSystem): UniversalDocument {
  const system = origin && isNexusSystem(origin.id) ? origin : detectSystem(backup);
  // Passa pelo mesmo leitor da importação: o app não gera arquivo que ele recusaria.
  return readEnvelope({
    format: FORMAT,
    format_version: 1,
    name: backup.name,
    system: { id: system.id, block_version: 1 },
    inventory: (backup.inventory ?? []).map(({ name, category, quantity, notes, acquired, equipped, sort_order, ...data }) =>
      ({ name, category, quantity, notes, acquired, equipped, sort_order, data })),
    effects: backup.effects,
    block: {
      template: { ...backup.template, ...(system.rulesProfileVersion ? { rules_profile_version: system.rulesProfileVersion } : {}) },
      values: { ...backup.values },
    },
  });
}

/** Números que o JSON.parse não devolve iguais impedem guardar o arquivo sem alteração. */
function assertExactNumbers(value: unknown): void {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || (Number.isInteger(value) && !Number.isSafeInteger(value))) throw new Error("O arquivo tem um número que não pode ser guardado sem alteração.");
  } else if (value && typeof value === "object") Object.values(value).forEach(assertExactNumbers);
}

/** Envelope, itens e efeitos: iguais para todos os sistemas. */
function readEnvelope(input: unknown): UniversalDocument {
  if (!isPlainObject(input) || input.format !== FORMAT) throw new Error("O documento não está no formato universal.");
  if (input.format_version !== 1) throw new Error(`Versão ${String(input.format_version).slice(0, 20)} do formato universal não é conhecida. O arquivo não foi alterado.`);
  assertSafeObjectTree(input);
  assertExactNumbers(input);
  if (new TextEncoder().encode(JSON.stringify(input)).byteLength > MAX_SHEET_BACKUP_BYTES) throw new Error("O arquivo da ficha ultrapassa 1 MB.");
  exactKeys(input, ["format", "format_version", "name", "system", "inventory", "effects", "block"], "Documento");
  boundedString(input.name, "Nome da ficha", 120, 1);
  const system = input.system;
  if (!isPlainObject(system)) throw new Error("system inválido.");
  exactKeys(system, ["id", "block_version"], "system");
  if (typeof system.id !== "string" || !/^[a-z][a-z0-9-]{1,63}$/.test(system.id)) throw new Error("system.id inválido.");
  if (!Number.isSafeInteger(system.block_version) || (system.block_version as number) < 1) throw new Error("system.block_version inválido.");
  if (!isPlainObject(input.block)) throw new Error("block inválido.");
  validateEffects(input.effects);
  if (!Array.isArray(input.inventory) || input.inventory.length > 500) throw new Error("A lista de equipamento excede 500 itens.");
  input.inventory.forEach((item, index) => {
    const label = `Item ${index + 1}`;
    if (!isPlainObject(item)) throw new Error(`${label} deve ser um objeto.`);
    exactKeys(item, ITEM_KEYS, label);
    validateItemBasics(item, label);
    if (!isPlainObject(item.data)) throw new Error(`${label}: data deve ser um objeto.`);
    const { custom_values: custom, ...flat } = item.data;
    // Objeto em `companion` é o perfil tipado; texto, número, booleano e lista seguem a regra comum da versão 1.
    if (isPlainObject(flat.companion)) {
      validateCompanion(flat.companion, `${label}: perfil`);
      delete flat.companion;
    }
    validateCustomItemValues(flat);
    if (custom !== undefined) validateCustomItemValues(custom);
  });
  return input as UniversalDocument;
}

/** Regra de mãos do bloco dnd5e: só avisa; nada é desequipado nem adivinhado. */
export function dndHandWarnings(document: Pick<UniversalDocument, "inventory" | "block">): string[] {
  const warnings: string[] = [];
  const whole = (value: unknown) => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 20;
  const hands = document.block.hands ?? DND_DEFAULT_HANDS;
  let used = 0;
  let bodyArmor = 0;
  for (const item of document.inventory) {
    if (!item.equipped) continue;
    const label = String(item.name);
    if (whole(item.data.hands_used)) used += item.data.hands_used as number;
    else warnings.push(`${label}: equipado sem hands_used válido; fica fora da conta de mãos.`);
    if (item.category !== "armor") continue;
    if (BODY_ARMOR.includes(item.data.armor_kind as string)) bodyArmor += 1;
    else if (item.data.armor_kind !== "shield") warnings.push(`${label}: armadura equipada sem armor_kind (light, medium, heavy ou shield).`);
  }
  if (!whole(hands)) warnings.push("hands fora da faixa de 0 a 20; a soma de mãos não foi conferida.");
  else if (used > (hands as number)) warnings.push(`Os itens equipados ocupam ${used} mãos e a ficha declara ${String(hands)}. Os dados foram mantidos.`);
  if (bodyArmor > 1) warnings.push(`Há ${bodyArmor} peças de armadura corporal equipadas; o formato prevê uma.`);
  return warnings;
}

function preserve(document: UniversalDocument, reason: string, warnings: string[] = []): UniversalResult {
  return { kind: "preserved", document, reason, warnings };
}

export function readDocument(input: unknown): UniversalResult {
  const document = readEnvelope(input);
  const { id, block_version: version } = document.system;
  if (id !== "dnd5e" && !isNexusSystem(id)) return preserve(document, `O sistema “${id}” não é conhecido. O bloco fica guardado sem alteração.`);
  if (version !== 1) return preserve(document, `O bloco de ${id} está na versão ${version} e este aplicativo lê a versão 1. Fica guardado sem alteração.`);
  if (id === "dnd5e") {
    const edition = document.block.edition;
    if (edition !== DND_EDITION) return preserve(document, `A edição “${String(edition).slice(0, 40)}” não é a ${DND_EDITION}. O bloco fica guardado sem alteração.`);
    return preserve(document, "O Nexus não tem modelo de D&D. A ficha fica guardada para consulta e exportação.", dndHandWarnings(document));
  }

  exactKeys(document.block, ["template", "values"], "block");
  const { template, values } = document.block;
  if (!isPlainObject(template) || !isPlainObject(values)) throw new Error("O bloco precisa de template e values.");
  const { rules_profile_version: profile, ...backupTemplate } = template;
  if (profile !== undefined && (!Number.isSafeInteger(profile) || (profile as number) < 1)) throw new Error("rules_profile_version inválido.");
  const inventory = document.inventory.map((item, index) => {
    const { data, ...common } = item;
    exactKeys(data, NEXUS_ITEM_DATA, `Item ${index + 1}: data`);
    return { ...common, ...data };
  });
  const backup = createSheetBackup({
    name: document.name,
    template: backupTemplate as { name: string; version: number; fields: unknown },
    values,
    effects: document.effects,
    ...(inventory.length ? { inventory } : {}),
  });
  // O validador remove valores de opções dependentes que não valem; aqui isso seria perda calada.
  const lost = Object.keys(values).filter((key) => JSON.stringify(backup.values[key]) !== JSON.stringify(values[key]));
  if (lost.length) throw new Error(`O modelo não aceita os valores de: ${lost.slice(0, 10).join(", ")}. Nada foi importado.`);
  return { kind: "sheet", backup, system: { id, ...(profile === undefined ? {} : { rulesProfileVersion: profile as number }) } };
}

/** null: o texto não é do formato universal (o fluxo do backup Nexus segue). */
export function fromUniversalText(text: string): UniversalResult[] | null {
  if (new TextEncoder().encode(text).byteLength > MAX_SHEET_BACKUP_BYTES * MAX_VAULT_DOCUMENTS) throw new Error("O arquivo ultrapassa o limite de 50 MB.");
  let input: unknown;
  try { input = JSON.parse(text) as unknown; } catch { return null; }
  if (!isPlainObject(input) || (input.format !== FORMAT && input.format !== VAULT_FORMAT)) return null;
  if (input.format === FORMAT) return [readDocument(input)];
  if (input.format_version !== 1) throw new Error(`Versão ${String(input.format_version).slice(0, 20)} do cofre universal não é conhecida. O arquivo não foi alterado.`);
  exactKeys(input, ["format", "format_version", "documents"], "Cofre");
  if (!Array.isArray(input.documents) || input.documents.length < 1 || input.documents.length > MAX_VAULT_DOCUMENTS) throw new Error("O cofre deve ter de 1 a 50 documentos.");
  return input.documents.map(readDocument);
}

export function toUniversalVault(documents: UniversalDocument[]) {
  if (documents.length > MAX_VAULT_DOCUMENTS) throw new Error("O cofre pode conter até 50 fichas.");
  documents.forEach(readEnvelope);
  return { format: VAULT_FORMAT, format_version: 1, documents };
}
