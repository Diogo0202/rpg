/**
 * Adaptador RPG Atlas -> backup Nexus. Puro: sem rede, sem armazenamento.
 *
 * Fonte dos formatos (Diogo0202/rpg-atlas, fb34a5b):
 * - envelope: client/src/lib/sheetJson.ts:4-44 e 60-118;
 * - Vampiro V5: shared/vampire-v5.ts:308-317, gravado em client/src/pages/VampireSheet.tsx;
 * - Caçador: shared/hunter.ts:8-20;
 * - O Um Anel: client/src/pages/OneRingSheet.tsx (tipo OneRingSheetData).
 *
 * A entrada é arquivo não confiável. Toda chave lida vira uma linha do relatório; o que sobra
 * sem leitura também vira, como "sem destino".
 */
import atlasEquipment from "../data/atlas-equipment.json" with { type: "json" };
import { HUNTER_EDGE_NAMES } from "../../shared/rules/hunter-traits.ts";
import { SYSTEM_STARTERS, type SystemStarter } from "../../shared/rules/system-starters.ts";
import type { SheetField } from "../../shared/rules/sheet-template.ts";
import {
  assertSafeObjectTree, createSheetBackup, MAX_VAULT_DOCUMENTS, toBackupFields,
  type BackupEffect, type BackupInventoryItem, type SheetBackup,
} from "./sheet-backup.ts";
import { companionFromProfile, isCompanionCategory } from "../../shared/rules/companion.ts";
import { validatePortraitFile } from "./portraits.ts";
import { validateVaultMetadata, type VaultMetadata } from "./vault-metadata.ts";

const CHARACTER_FORMAT = "rpg-atlas-character-v1";
const VAULT_FORMAT = "rpg-atlas-vault-v1";
const LEGACY_HUNTER_FORMAT = "rpg-atlas-hunter-character-v1";
const MAX_FILE_BYTES = 50 * 1_048_576;
const MAX_ENTRIES = 1_000;

export type AtlasStatus = "converted" | "reshaped" | "dropped";
export type AtlasEntry = { path: string; status: AtlasStatus; detail: string; value: string; /** Valor inteiro, só no que ficou sem destino. */ raw?: unknown };
export type AtlasChoice = { id: string; label: string; reason: string; required: boolean; options: { value: string; label: string }[] };
export type AtlasRecord = {
  name: string;
  system: string;
  entries: AtlasEntry[];
  choices: AtlasChoice[];
  /** Restrições conhecidas do destino, mostradas junto ao relatório. */
  warnings: string[];
  /** Retrato em data URL; o backup Nexus não guarda imagens. */
  portrait: string | null;
  metadata: VaultMetadata;
  /** null enquanto houver escolha obrigatória sem resposta ou erro. */
  backup: SheetBackup | null;
  error: string | null;
  /** O registro como veio no arquivo, só quando a ficha é recusada. */
  source?: unknown;
};
/** Respostas por registro (índice) e id de escolha. */
export type AtlasAnswers = Record<number, Record<string, string>>;

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => value !== null && typeof value === "object" && !Array.isArray(value);
const fold = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
const isEmpty = (value: unknown) => value === undefined || value === null || value === ""
  || (Array.isArray(value) && value.length === 0) || (isRecord(value) && Object.keys(value).length === 0);

function preview(value: unknown): string {
  if (typeof value === "string" && value.startsWith("data:")) return `imagem embutida, ${value.length} caracteres`;
  const text = typeof value === "string" ? value : JSON.stringify(value) ?? "";
  return text.length > 300 ? `${text.slice(0, 300)}… (${text.length} caracteres no arquivo)` : text;
}

class Conversion {
  readonly values: Record<string, string | number | boolean | string[]> = {};
  readonly entries: AtlasEntry[] = [];
  readonly choices: AtlasChoice[] = [];
  readonly warnings: string[] = [];
  readonly inventory: BackupInventoryItem[] = [];
  readonly effects: BackupEffect[] = [];
  readonly notes: string[] = [];
  portrait: string | null = null;
  missing = false;
  private readonly fields: Map<string, SheetField>;
  private readonly answers: Record<string, string>;

  constructor(starter: SystemStarter, answers: Record<string, string>) {
    this.answers = answers;
    this.fields = new Map(starter.template.fields.map((field) => [field.id, field]));
  }

  add(path: string, status: AtlasStatus, detail: string, value: unknown): void {
    if (this.entries.length >= MAX_ENTRIES) throw new Error("O registro tem dados demais para listar no relatório. Nada foi importado.");
    this.entries.push({ path, status, detail, value: preview(value), ...(status === "dropped" ? { raw: value } : {}) });
  }

  drop(path: string, value: unknown, detail: string): void {
    if (!isEmpty(value)) this.add(path, "dropped", detail, value);
  }

  ask(choice: AtlasChoice): string | undefined {
    this.choices.push(choice);
    const answer = this.answers[choice.id];
    const valid = choice.options.some((option) => option.value === answer);
    if (!valid && choice.required) this.missing = true;
    return valid ? answer : undefined;
  }

  field(id: string): SheetField | undefined {
    return this.fields.get(id);
  }

  /** Acrescenta texto ao campo de notas do modelo; devolve false se não houver campo ou espaço. */
  private fitsNotes(line: string): boolean {
    const field = this.field("notas");
    if (!field) return false;
    const limit = Math.min(field.max_length ?? 10_000, 10_000);
    if ([...this.notes, line].join("\n\n").length > limit) return false;
    this.notes.push(line);
    return true;
  }

  toNotes(path: string, heading: string, value: string, why: string): void {
    if (!value.trim()) return;
    if (this.fitsNotes(heading ? `${heading}: ${value}` : value)) this.add(path, "reshaped", `${why} Vai para Notas.`, value);
    else this.drop(path, value, `${why} Não há campo de notas com espaço neste modelo.`);
  }

  text(path: string, id: string, raw: unknown, detail = "Copiado sem mudança."): void {
    if (isEmpty(raw)) return;
    const field = this.field(id);
    if (!field || typeof raw !== "string") return this.drop(path, raw, "Era esperado um texto para um campo do modelo.");
    const limit = Math.min(field.max_length ?? 10_000, 10_000);
    if (raw.length > limit) return this.toNotes(path, field.label, raw, `O campo ${field.label} aceita até ${limit} caracteres.`);
    this.values[id] = raw;
    this.add(path, "converted", `${field.label}. ${detail}`, raw);
  }

  number(path: string, id: string, raw: unknown, detail?: string): void {
    const field = this.field(id)!;
    const min = field.min ?? 0;
    const max = field.max ?? 1_000_000;
    const usable = typeof raw === "number" && Number.isInteger(raw) && raw >= min && raw <= max;
    if (usable) {
      this.values[id] = raw;
      this.add(path, detail ? "reshaped" : "converted", `${field.label}. ${detail ?? "Copiado sem mudança."}`, raw);
      return;
    }
    if (raw !== undefined) this.drop(path, raw, `${field.label} aceita inteiro de ${min} a ${max}. O valor do arquivo não será gravado.`);
    if (!field.required) return;
    const answer = this.ask({
      id: `number:${id}`, label: field.label, required: true,
      reason: raw === undefined ? "O arquivo não traz este campo obrigatório." : "O valor do arquivo está fora do limite do modelo.",
      options: Array.from({ length: max - min + 1 }, (_, index) => ({ value: String(min + index), label: String(min + index) })),
    });
    if (answer !== undefined) this.values[id] = Number(answer);
  }

  /** Texto livre do Atlas contra lista fechada do Nexus. */
  select(path: string, id: string, raw: unknown, aliases: Record<string, string> = {}): void {
    const field = this.field(id)!;
    const text = typeof raw === "string" ? raw.trim() : "";
    const match = text ? field.options.find((option) => fold(option) === fold(Object.hasOwn(aliases, text) ? aliases[text]! : text)) : undefined;
    if (match) {
      this.values[id] = match;
      this.add(path, match === raw ? "converted" : "reshaped", match === raw ? `${field.label}. Copiado sem mudança.` : `${field.label}. Gravado como “${match}”.`, raw);
      return;
    }
    if (!field.required) {
      if (isEmpty(raw)) return;
      if (typeof raw !== "string") return this.drop(path, raw, "Era esperado um texto.");
      return this.toNotes(path, field.label, raw, `O valor não está na lista de ${field.label}.`);
    }
    const answer = this.ask({
      id: `select:${id}`, label: field.label, required: true,
      reason: isEmpty(raw) ? "O arquivo não informa este campo obrigatório." : `“${preview(raw)}” não está na lista do modelo.`,
      options: field.options.map((option) => ({ value: option, label: option })),
    });
    if (answer !== undefined) this.values[id] = answer;
    if (!isEmpty(raw)) {
      if (typeof raw !== "string") this.drop(path, raw, "Era esperado um texto.");
      else this.toNotes(path, `${field.label} no Atlas`, raw, `O valor não está na lista de ${field.label}.`);
    }
  }

  collection(path: string, id: string, items: string[], detail: string): void {
    if (!items.length) return;
    const field = this.field(id)!;
    const maxLength = Math.min(field.max_length ?? 500, 500);
    const maxItems = Math.min(field.max_items ?? 200, 200);
    const kept: string[] = [];
    for (const item of items) {
      if (item.length >= 1 && item.length <= maxLength && (!field.item_options || field.item_options.includes(item)) && kept.length < maxItems) kept.push(item);
      else this.add(path, "dropped", `Item fora dos limites de ${field.label}.`, item);
    }
    if (!kept.length) return;
    this.values[id] = kept;
    this.add(path, "reshaped", `${field.label}. ${detail}`, kept);
  }

  portraitFrom(path: string, raw: unknown): void {
    if (isEmpty(raw)) return;
    const match = typeof raw === "string" ? /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(raw) : null;
    if (!match || match[2]!.length % 4 !== 0) return this.drop(path, raw, "Só aceito retrato embutido em JPG, PNG ou WebP. Endereços externos não são abertos.");
    const [, type, body] = match;
    // Mesma regra do envio na restauração: o que ela recusaria não é prometido aqui.
    const problem = validatePortraitFile({ type: type!, size: body!.length / 4 * 3 - (body!.endsWith("==") ? 2 : body!.endsWith("=") ? 1 : 0) });
    if (problem) return this.drop(path, raw, `${problem} A foto não será guardada.`);
    this.portrait = raw as string;
    this.add(path, "reshaped", "O backup Nexus não guarda imagens. A foto fica na memória desta aba para o envio na restauração; guarde o arquivo do Atlas.", raw);
  }
}

/** Lista as chaves de `source` que nenhuma regra leu. */
function leftovers(c: Conversion, prefix: string, source: Json, read: readonly string[], detail: string): void {
  for (const [key, value] of Object.entries(source)) if (!read.includes(key)) c.drop(`${prefix}${key}`, value, detail);
}

function traits(c: Conversion, path: string, raw: unknown, map: Record<string, string>, fallback: number, details: Record<string, string> = {}): void {
  if (raw !== undefined && !isRecord(raw)) c.drop(path, raw, "Era esperado um objeto de pontuações.");
  const source = isRecord(raw) ? raw : {};
  for (const [atlasKey, id] of Object.entries(map)) {
    const present = Object.hasOwn(source, atlasKey);
    c.number(`${path}.${atlasKey}`, id, present ? source[atlasKey] : fallback,
      present ? details[atlasKey] ?? (atlasKey === id ? undefined : `Chave “${atlasKey}” do Atlas.`) : `Ausente no arquivo; o Atlas abre a ficha com ${fallback}.`);
  }
  leftovers(c, `${path}.`, source, Object.keys(map), "Pontuação desconhecida neste sistema.");
}

function modifiers(c: Conversion, raw: unknown): void {
  if (isEmpty(raw)) return;
  if (!Array.isArray(raw)) return c.drop("sheet.temporaryModifiers", raw, "Era esperada uma lista.");
  const scopes: Record<string, string[]> = { all: [], attributes: ["atributos"], skills: ["habilidades"] };
  const seen = new Set<string>();
  raw.forEach((item, index) => {
    const path = `sheet.temporaryModifiers[${index}]`;
    const row = isRecord(item) ? item : {};
    const tags = typeof row.scope === "string" && Object.hasOwn(scopes, row.scope) ? scopes[row.scope] : undefined;
    const ok = c.effects.length < 30 && tags !== undefined && typeof row.enabled === "boolean"
      && typeof row.label === "string" && row.label.length >= 1 && row.label.length <= 120
      && Number.isInteger(row.value) && Math.abs(row.value as number) <= 10
      && Object.keys(row).every((key) => ["id", "label", "value", "scope", "enabled"].includes(key));
    if (!ok) return c.drop(path, item, "Condição fora do formato ou além do limite de 30 efeitos.");
    let id = typeof row.id === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(row.id) ? row.id : `atlas-${index}`;
    while (seen.has(id)) id = `atlas-${index}-${seen.size}`;
    seen.add(id);
    c.effects.push({ id, label: row.label as string, delta: row.value as number, enabled: row.enabled as boolean, applies_to_tags: [...tags], exempt_tags: [], remaining_scenes: null, source_note: "RPG Atlas" });
    c.add(path, tags.length ? "reshaped" : "converted", tags.length
      ? `Vira efeito restrito à etiqueta “${tags[0]}”: só entra na rolagem que declarar essa etiqueta.`
      : "Vira efeito para todas as ações.", item);
  });
}

// ---------------------------------------------------------------- Vampiro V5

const v5Attributes: Record<string, string> = {
  "Força": "forca", "Destreza": "destreza", "Vigor": "vigor", "Carisma": "carisma", "Manipulação": "manipulacao",
  "Autocontrole": "autocontrole", "Inteligência": "inteligencia", "Raciocínio": "raciocinio", "Determinação": "resolucao",
};
const v5Skills: Record<string, string> = {
  "Atletismo": "atletismo", "Briga": "briga", "Condução": "conducao", "Furtividade": "furtividade", "Ladroagem": "ladroagem",
  "Ofícios": "oficios", "Sobrevivência": "sobrevivencia", "Armas Brancas": "armas_brancas", "Armas de Fogo": "armas_de_fogo",
  "Etiqueta": "etiqueta", "Empatia": "empatia", "Intimidação": "intimidacao", "Liderança": "lideranca", "Manha": "manha",
  "Performance": "performance", "Persuasão": "persuasao", "Subterfúgio": "subterfugio", "Trato com Animais": "trato_com_animais",
  "Acadêmicos": "academicos", "Ciência": "ciencia", "Consciência": "consciencia", "Finanças": "financas",
  "Investigação": "investigacao", "Medicina": "medicina", "Ocultismo": "ocultismo", "Percepção": "percepcao", "Tecnologia": "tecnologia",
};
const v5ClanIds: Record<string, string> = {
  "banu-haqim": "Banu Haqim", brujah: "Brujah", gangrel: "Gangrel", hecata: "Hecata", lasombra: "Lasombra", malkavian: "Malkaviano",
  ministerio: "Ministério", nosferatu: "Nosferatu", ravnos: "Ravnos", salubri: "Salubri", toreador: "Toreador", tremere: "Tremere",
  tzimisce: "Tzimisce", ventrue: "Ventrue", caitiff: "Caitiff", "sangue-ralo": "Sangue-Ralo",
};
/** shared/vampire-v5.ts:88-91 */
const v5PredatorIds: Record<string, string> = {
  alleycat: "Gato de Beco", bagger: "Ensacador", "blood-leech": "Sanguessuga", cleaver: "Talhador", consensualist: "Consensualista",
  farmer: "Criador", osiris: "Osíris", sandman: "Homem-Areia", "scene-queen": "Rainha da Cena", siren: "Sereia",
  "assassino-beira-estrada": "Assassino de Beira de Estrada", extorsionista: "Extorsionista", "ladrao-tumulos": "Ladrão de Túmulos",
};
const itemCategories: Record<string, BackupInventoryItem["category"]> = {
  arma: "weapon", armadura: "armor", equipamento: "equipment", roupa: "clothing", moradia: "dwelling", veiculo: "vehicle", montaria: "mount", animal: "animal",
};
const itemKeys = ["id", "catalogId", "source", "name", "category", "resources", "quantity", "damage", "armor", "specification", "eras", "priceLabel", "animalProfile"];

function companionOf(category: string, profile: unknown) {
  const typed = isCompanionCategory(category) ? companionFromProfile(profile) : null;
  return typed ? { companion: typed.companion } : {};
}

/** shared/vampire-v5.ts:268-304 (V5InventoryEntry; um texto solto é um id do catálogo antigo). */
function v5Inventory(c: Conversion, raw: unknown, weaponId: unknown, armorId: unknown): void {
  if (raw !== undefined && !Array.isArray(raw)) c.drop("sheet.inventory", raw, "Era esperada uma lista.");
  const equipped = new Map<BackupInventoryItem["category"], unknown>([["weapon", weaponId], ["armor", armorId]]);
  const used = new Set<string>();
  (Array.isArray(raw) ? raw : []).forEach((entry, index) => {
    const path = `sheet.inventory[${index}]`;
    if (c.inventory.length >= 500) return c.drop(path, entry, "O limite é de 500 itens.");
    if (typeof entry === "string") {
      const known = atlasEquipment.find((item) => item.id === entry);
      if (!known) return c.drop(path, entry, "Id de catálogo desconhecido.");
      const category = known.category as BackupInventoryItem["category"];
      const isEquipped = !used.has(category) && equipped.get(category) === entry;
      if (isEquipped) used.add(category);
      c.inventory.push({ name: known.name, category, quantity: 1, resource_cost: known.resource_cost, damage_bonus: known.damage_bonus ?? 0, damage_type: "superficial", protection: known.protection, notes: `${known.notes}\nCatálogo Atlas: ${known.id}`, acquired: true, equipped: isEquipped, sort_order: c.inventory.length, ...companionOf(category, known.animal_profile) });
      return c.add(path, "reshaped", "Item antigo, preenchido pelo catálogo do Atlas.", entry);
    }
    if (!isRecord(entry)) return c.drop(path, entry, "Item fora do formato.");
    const category = typeof entry.category === "string" && Object.hasOwn(itemCategories, entry.category) ? itemCategories[entry.category] : undefined;
    const whole = (value: unknown, max: number, fallback: number) => value === undefined ? fallback
      : Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max ? value as number : null;
    const quantity = whole(entry.quantity, 999, 1);
    const cost = whole(entry.resources, 10, 0);
    const damage = whole(entry.damage, 10, 0);
    const armor = whole(entry.armor, 10, 0);
    const name = typeof entry.name === "string" ? entry.name.trim() : "";
    if (!category || !name || name.length > 160 || !quantity || cost === null || damage === null || armor === null) {
      return c.drop(path, entry, "Item sem nome ou categoria válidos, ou com número fora do limite (quantidade 1 a 999; custo, dano e proteção 0 a 10).");
    }
    // Cada chave de texto que não é campo do item vai para as observações ou aparece como sem destino.
    const extras: [string, string][] = [];
    for (const [key, label] of [["specification", ""], ["catalogId", "Catálogo Atlas: "], ["priceLabel", "Preço: "], ["source", "Origem no Atlas: "], ["id", "Id no Atlas: "]] as const) {
      const value = entry[key];
      if (typeof value === "string" && value) extras.push([key, `${label}${value}`]);
      else if (!isEmpty(value)) c.drop(`${path}.${key}`, value, "Era esperado um texto.");
    }
    // Perfil reconhecido de animal, montaria ou veículo vai para os campos próprios.
    const typed = isCompanionCategory(category) ? companionFromProfile(entry.animalProfile) : null;
    if (typed?.priceLabel) extras.push(["animalProfile", `Preço de referência: ${typed.priceLabel}`]);
    for (const [key, label] of [["eras", "Eras: "], ["animalProfile", "Perfil animal: "]] as const) {
      if (!isEmpty(entry[key]) && !(typed && key === "animalProfile")) extras.push([key, `${label}${JSON.stringify(entry[key])}`]);
    }
    let notes = "";
    for (const [key, line] of extras) {
      const next = notes ? `${notes}\n${line}` : line;
      if (next.length <= 4000) notes = next;
      else c.drop(`${path}.${key}`, entry[key], "As observações passariam de 4000 caracteres.");
    }
    const isEquipped = !used.has(category) && typeof entry.id === "string" && equipped.get(category) === entry.id;
    if (isEquipped) used.add(category);
    c.inventory.push({ name, category, quantity, resource_cost: cost, damage_bonus: damage, damage_type: "superficial", protection: armor, notes, acquired: true, equipped: isEquipped, sort_order: c.inventory.length, ...(typed ? { companion: typed.companion } : {}) });
    c.add(path, "reshaped", `Item do inventário. Descrição, catálogo, preço, eras, origem e id vão para as observações.${typed ? " O perfil animal vai para os campos do companheiro." : isEmpty(entry.animalProfile) ? "" : " O perfil também vai para as observações."}${isEquipped ? " Marcado como equipado." : ""}${category === "weapon" ? " O Atlas não informa o tipo de dano; o Nexus grava superficial." : ""}`, entry);
    leftovers(c, `${path}.`, entry, itemKeys, "Dado de item sem campo no Nexus.");
  });
  for (const [category, id] of equipped) {
    if (!isEmpty(id) && !used.has(category)) c.drop(`sheet.equipped${category === "weapon" ? "WeaponId" : "ArmorId"}`, id, "Nenhum item importado corresponde a este equipamento.");
  }
}

function convertV5(c: Conversion, sheet: Json): void {
  const read = ["portraitUrl", "clan", "predator", "generation", "bloodPotency", "humanity", "hunger", "attributes", "skills", "disciplines", "advantages", "flaws", "inventory", "equippedWeaponId", "equippedArmorId", "temporaryModifiers", "damage", "experienceHistory", "history"];
  c.portraitFrom("sheet.portraitUrl", sheet.portraitUrl);
  c.select("sheet.clan", "cla", sheet.clan, v5ClanIds);
  c.select("sheet.predator", "predador", sheet.predator, v5PredatorIds);
  for (const [key, id] of [["generation", "geracao"], ["bloodPotency", "potencia_sangue"], ["humanity", "humanidade"], ["hunger", "fome"]] as const) {
    if (sheet[key] !== undefined) c.number(`sheet.${key}`, id, sheet[key]);
  }
  traits(c, "sheet.attributes", sheet.attributes, v5Attributes, 1);
  traits(c, "sheet.skills", sheet.skills, v5Skills, 0);

  if (!isEmpty(sheet.disciplines)) {
    if (!isRecord(sheet.disciplines)) c.drop("sheet.disciplines", sheet.disciplines, "Era esperado um objeto de Disciplinas.");
    else {
      const powers: string[] = [];
      for (const [discipline, list] of Object.entries(sheet.disciplines)) {
        const path = `sheet.disciplines.${discipline}`;
        if (!Array.isArray(list)) c.add(path, "dropped", "Formato inválido: era esperada uma lista de poderes.", list);
        else if (!list.length) c.add(path, "dropped", "Disciplina sem poderes. O Atlas não guarda os pontos.", discipline);
        else list.forEach((power, index) => {
          if (typeof power === "string" && power) powers.push(power);
          else c.add(`${path}[${index}]`, "dropped", "Poder fora do formato: era esperado um texto.", power);
        });
      }
      c.collection("sheet.disciplines", "disciplinas", powers, "Os poderes viram uma lista única, sem o agrupamento por Disciplina.");
      c.warnings.push("O Atlas não guarda os pontos de cada Disciplina. Preencha os pontos no editor depois de restaurar.");
    }
  }
  for (const [key, id] of [["advantages", "vantagens"], ["flaws", "defeitos"]] as const) {
    const raw = sheet[key];
    if (isEmpty(raw)) continue;
    if (!Array.isArray(raw)) { c.drop(`sheet.${key}`, raw, "Era esperada uma lista."); continue; }
    const items: string[] = [];
    raw.forEach((item, index) => {
      if (isRecord(item) && typeof item.name === "string" && item.name && Number.isInteger(item.dots) && (item.dots as number) >= 1 && (item.dots as number) <= 10 && Object.keys(item).length === 2) items.push(`${item.name} ${"•".repeat(item.dots as number)}`);
      else c.drop(`sheet.${key}[${index}]`, item, "Item sem nome ou pontos válidos.");
    });
    c.collection(`sheet.${key}`, id, items, "Cada item vira um texto com os pontos (•).");
  }
  v5Inventory(c, sheet.inventory, sheet.equippedWeaponId, sheet.equippedArmorId);
  modifiers(c, sheet.temporaryModifiers);
  if (!isEmpty(sheet.damage)) {
    if (!isRecord(sheet.damage)) c.drop("sheet.damage", sheet.damage, "Era esperado um objeto.");
    else {
      for (const [key, id] of [["superficial", "saude_superficial"], ["aggravated", "saude_agravada"]] as const) {
        if (sheet.damage[key] !== undefined) c.number(`sheet.damage.${key}`, id, sheet.damage[key], "Dano na Vitalidade.");
      }
      leftovers(c, "sheet.damage.", sheet.damage, ["superficial", "aggravated"], "Dado sem campo no Nexus.");
    }
  }
  c.drop("sheet.experienceHistory", sheet.experienceHistory, "O Nexus não importa o histórico de experiência.");
  c.drop("sheet.history", sheet.history, "O Nexus não importa o histórico de alterações.");
  leftovers(c, "sheet.", sheet, read, "Dado sem campo no modelo do Nexus.");
}

// ---------------------------------------------------------------- Caçador

/** client/src/pages/HunterSheet.tsx grava o id do credo (shared/reference-archive.ts). */
const hunterCreeds: Record<string, string> = { empreendedor: "Empreendedor", devoto: "Devoto", inquisitivo: "Inquisitivo", marcial: "Marcial", clandestino: "Clandestino" };

/** O Atlas guarda um número só; o Nexus calcula o máximo e guarda o dano. */
function hunterTrack(c: Conversion, path: string, raw: unknown, label: string, maximum: number | null, superficial: string, aggravated: string): void {
  if (raw === undefined) return;
  if (!Number.isInteger(raw) || (raw as number) < 0 || (raw as number) > 10) return c.drop(path, raw, "Era esperado um inteiro de 0 a 10.");
  const value = raw as number;
  const options = [{ value: "skip", label: "Não gravar este número" }, { value: "maximum", label: "É o máximo: o Nexus calcula sozinho" }];
  const lost = maximum === null ? null : maximum - value;
  if (lost !== null && lost >= 0) options.push(
    { value: "superficial", label: `É o que resta: gravar ${lost} de dano superficial` },
    { value: "aggravated", label: `É o que resta: gravar ${lost} de dano agravado` },
  );
  const answer = c.ask({
    id: `track:${superficial}`, label, required: true, options,
    reason: `O arquivo diz ${value}. O Atlas não informa se é o máximo ou o que resta${maximum === null ? "" : `; pelos atributos, o máximo no Nexus é ${maximum}`}.`,
  });
  if (answer === "superficial" || answer === "aggravated") {
    c.values[answer === "superficial" ? superficial : aggravated] = lost!;
    c.add(path, "reshaped", `${label}: gravado como ${lost} de dano ${answer === "superficial" ? "superficial" : "agravado"}, por escolha sua.`, raw);
  } else {
    c.add(path, "dropped", answer === "maximum"
      ? `${label}: você indicou que é o máximo. O Nexus calcula ${maximum ?? "o máximo pelos atributos"} e não grava este número.`
      : `${label}: o Nexus separa máximo e dano; este número não será gravado.`, raw);
  }
}

function convertHunter(c: Conversion, sheet: Json): void {
  const read = ["creed", "drive", "cell", "ambition", "attributes", "skills", "health", "willpower", "desperation", "edges", "notes"];
  c.select("sheet.creed", "credo", sheet.creed, hunterCreeds);
  c.select("sheet.drive", "impulso", sheet.drive);
  c.text("sheet.cell", "celula", sheet.cell, "A célula da campanha continua sendo vinculada pelo narrador.");
  c.text("sheet.ambition", "ambicao", sheet.ambition);
  const attributes = Object.fromEntries(Object.entries(v5Attributes).map(([, id]) => [id === "resolucao" ? "determinacao" : id, id]));
  traits(c, "sheet.attributes", sheet.attributes, attributes, 1);
  const skills = ["atletismo", "briga", "furtividade", "persuasao", "subterfugio", "empatia", "investigacao", "ocultismo", "tecnologia"];
  traits(c, "sheet.skills", sheet.skills, Object.fromEntries(skills.map((id) => [id, id])), 0, { empatia: "Aparece como Sagacidade no modelo do Nexus." });
  const sum = (a: string, b: string | number) => {
    const first = c.values[a];
    const second = typeof b === "number" ? b : c.values[b];
    return typeof first === "number" && typeof second === "number" ? first + second : null;
  };
  hunterTrack(c, "sheet.health", sheet.health, "Vitalidade", sum("vigor", 3), "saude_superficial", "saude_agravada");
  hunterTrack(c, "sheet.willpower", sheet.willpower, "Força de Vontade", sum("autocontrole", "resolucao"), "vontade_superficial", "vontade_agravada");
  if (sheet.desperation !== 0) c.drop("sheet.desperation", sheet.desperation, "No Nexus, a Desesperação pertence à célula da campanha.");
  for (const [key, heading] of [["notes", "Notas do Atlas"], ["edges", "Rastros e vantagens do Atlas"]] as const) {
    if (typeof sheet[key] === "string") c.toNotes(`sheet.${key}`, heading, sheet[key] as string, "Texto livre.");
    else c.drop(`sheet.${key}`, sheet[key], "Era esperado um texto.");
  }
  leftovers(c, "sheet.", sheet, read, "Dado sem campo no modelo do Nexus.");

  const picks = [1, 2].map((n) => c.ask({
    id: `edge:${n}`, label: `Triunfo ${n}`, required: false,
    reason: "A campanha só aceita uma ficha nova de Caçador com dois Triunfos. O Atlas não tem esta lista; escolha apenas os que o personagem já tem.",
    options: HUNTER_EDGE_NAMES.map((name) => ({ value: name, label: name })),
  })).filter((name): name is string => Boolean(name));
  if (picks.length) c.values.triunfos = [...new Set(picks)];
  if (new Set(picks).size < 2) c.warnings.push("Sem dois Triunfos diferentes, a restauração desta cópia na campanha é recusada pelo banco.");
}

// ---------------------------------------------------------------- O Um Anel

/** shared/one-ring-magic.ts (somente id e nome). */
const riteNames: Record<string, string> = {
  "bencao-de-abrigo": "Bênção de Abrigo", "nome-verdadeiro": "Nome Verdadeiro", "divida-de-estrada": "Dívida de Estrada",
  "memoria-dos-marcos": "Memória dos Marcos", "selo-de-bronze": "Selo de Bronze", "lanterna-contra-o-pavor": "Lanterna Contra o Pavor",
  "brasa-do-ultimo-rei": "Brasa do Último Rei", "juramento-da-lamina-partida": "Juramento da Lâmina Partida",
  "orvalho-da-arvore-tortuosa": "Orvalho da Árvore Tortuosa", "manto-da-estela-palida": "Manto da Estela Pálida",
  "passos-sobre-o-mar-de-nevoa": "Passos sobre o Mar de Névoa",
};

function convertOneRing(c: Conversion, sheet: Json): void {
  const read = ["portraitUrl", "culture", "calling", "shadowPath", "community", "attributes", "skills", "endurance", "hope", "shadow", "load", "notes", "magicIds", "magicFavoriteIds", "temporaryModifiers"];
  c.portraitFrom("sheet.portraitUrl", sheet.portraitUrl);
  c.select("sheet.culture", "linhagem", sheet.culture);
  c.select("sheet.calling", "vocacao", sheet.calling);
  c.text("sheet.shadowPath", "caminho_sombra", sheet.shadowPath);
  if (typeof sheet.community === "string") c.toNotes("sheet.community", "Comunidade", sheet.community, "O modelo não tem campo de comunidade.");
  else c.drop("sheet.community", sheet.community, "Era esperado um texto.");
  traits(c, "sheet.attributes", sheet.attributes, { strength: "corpo", heart: "coracao", wits: "astucia" }, 2);
  const skills = ["awe", "athletics", "awareness", "hunting", "song", "travel"];
  traits(c, "sheet.skills", sheet.skills, Object.fromEntries(skills.map((id) => [id, id])), 0);
  for (const [key, id] of [["endurance", "vigor_marcha"], ["hope", "esperanca"], ["shadow", "sombra"], ["load", "carga"]] as const) {
    if (sheet[key] !== undefined) c.number(`sheet.${key}`, id, sheet[key], "Valor atual. O máximo é calculado pelo Nexus.");
  }
  if (typeof sheet.notes === "string") c.toNotes("sheet.notes", "", sheet.notes, "Registro da jornada.");
  else c.drop("sheet.notes", sheet.notes, "Era esperado um texto.");
  for (const [key, heading] of [["magicIds", "Ritos de Veyr (Atlas)"], ["magicFavoriteIds", "Ritos favoritos (Atlas)"]] as const) {
    const raw = sheet[key];
    if (isEmpty(raw)) continue;
    if (!Array.isArray(raw)) { c.drop(`sheet.${key}`, raw, "Era esperada uma lista."); continue; }
    const known = raw.filter((id): id is string => typeof id === "string" && Object.hasOwn(riteNames, id));
    if (known.length) c.toNotes(`sheet.${key}`, heading, known.map((id) => riteNames[id]).join(", "), "O Nexus não tem ritos nem favoritos.");
    c.drop(`sheet.${key}`, raw.filter((id) => !known.includes(id as string)), "Rito desconhecido.");
  }
  modifiers(c, sheet.temporaryModifiers);
  leftovers(c, "sheet.", sheet, read, "Dado sem campo no modelo do Nexus.");
  c.warnings.push("Só quem mestra restaura esta cópia na campanha: o Atlas não guarda as escolhas de criação do modelo O Um Anel v3. Para jogadores, ela serve para consulta, exportação e impressão.");
}

// ---------------------------------------------------------------- envelope

const systems: Record<string, { label: string; starter: SystemStarter["id"]; convert: (c: Conversion, sheet: Json) => void }> = {
  "vampiro-v5": { label: "Vampiro V5", starter: "vampire-v5", convert: convertV5 },
  "cacador-a-vinganca": { label: "Caçador", starter: "hunter", convert: convertHunter },
  "o-um-anel": { label: "O Um Anel", starter: "one-ring", convert: convertOneRing },
};

type Raw = { envelope: Json; record: Json; legacy: boolean };

/** Devolve null quando o texto não é um arquivo do Atlas (o fluxo Nexus segue). */
function readEnvelope(text: string): Raw[] | null {
  if (new TextEncoder().encode(text).byteLength > MAX_FILE_BYTES) throw new Error("O arquivo ultrapassa o limite de 50 MB.");
  let input: unknown;
  try { input = JSON.parse(text) as unknown; } catch { return null; }
  if (!isRecord(input) || typeof input.format !== "string" || !input.format.startsWith("rpg-atlas-")) return null;
  assertSafeObjectTree(input);
  const { format, version } = input;
  if (![CHARACTER_FORMAT, VAULT_FORMAT, LEGACY_HUNTER_FORMAT].includes(format as string)) throw new Error("Formato do Atlas não reconhecido.");
  if (version !== 1 && !(format === LEGACY_HUNTER_FORMAT && version === undefined)) throw new Error("Versão do arquivo do Atlas não compatível.");
  if (format === VAULT_FORMAT) {
    const records = input.records;
    if (!Array.isArray(records) || records.length < 1) throw new Error("O cofre do Atlas não traz registros.");
    if (records.length > MAX_VAULT_DOCUMENTS) throw new Error("O cofre Nexus aceita até 50 fichas.");
    if (!records.every(isRecord)) throw new Error("O cofre do Atlas tem um registro inválido.");
    const extra = Object.fromEntries(Object.entries(input).filter(([key]) => !["format", "version", "records"].includes(key)));
    return (records as Json[]).map((record) => ({ envelope: extra, record, legacy: false }));
  }
  const nested = isRecord(input.character);
  const envelopeKeys = nested ? ["format", "version", "character"] : ["format", "version"];
  const rest = Object.fromEntries(Object.entries(input).filter(([key]) => !envelopeKeys.includes(key)));
  const legacy = format === LEGACY_HUNTER_FORMAT;
  if (!nested && !legacy) throw new Error("O arquivo do Atlas não traz o personagem.");
  return [nested ? { envelope: rest, record: input.character as Json, legacy } : { envelope: {}, record: rest, legacy }];
}

function convertRecord({ envelope, record, legacy }: Raw, answers: Record<string, string>): AtlasRecord {
  const name = typeof record.name === "string" ? record.name.trim() : "";
  const systemId = (record.systemId ?? envelope.systemId ?? (legacy ? "cacador-a-vinganca" : undefined)) as unknown;
  const base: AtlasRecord = { name: name || "(sem nome)", system: "", entries: [], choices: [], warnings: [], portrait: null, metadata: { level: null, tags: [], concept: "" }, backup: null, error: null };
  const system = typeof systemId === "string" && Object.hasOwn(systems, systemId) ? systems[systemId]! : undefined;
  if (!system) return { ...base, error: "Sistema não reconhecido." };
  base.system = system.label;
  if (legacy && systemId !== "cacador-a-vinganca") return { ...base, error: "O formato legado é exclusivo do Caçador." };
  if (name.length < 2 || name.length > 120) return { ...base, error: "O nome deve ter de 2 a 120 caracteres." };

  // sheetJson.ts:104 aceita `sheet`, `sheetData` ou, no legado, o próprio registro.
  const envelopeKeys = ["name", "concept", "campaignId", "createdAt", "updatedAt", "level", "tags", "systemId", "sheet", "sheetData", "exportedAt"];
  const sheet = record.sheet ?? record.sheetData ?? (legacy ? Object.fromEntries(Object.entries(record).filter(([key]) => !envelopeKeys.includes(key))) : undefined);
  if (!isRecord(sheet) || (!isRecord(sheet.attributes) && !isRecord(sheet.skills))) return { ...base, error: "O conteúdo da ficha não tem atributos nem habilidades no formato do Atlas." };

  const starter = SYSTEM_STARTERS.find((item) => item.id === system.starter)!;
  const c = new Conversion(starter, answers);
  try {
    c.text("name", "nome", name);
    c.values.nome = name;
    system.convert(c, sheet);
    if (!isEmpty(record.concept)) {
      c.text("concept", "conceito", record.concept);
      if (typeof record.concept === "string" && record.concept.length <= 500) base.metadata.concept = record.concept.trim();
    }
    if (record.level !== undefined) {
      if (Number.isInteger(record.level) && (record.level as number) >= 1 && (record.level as number) <= 100) {
        base.metadata.level = record.level as number;
        c.add("level", "reshaped", "Vai para os metadados locais do cofre, fora do backup.", record.level);
      } else c.drop("level", record.level, "O nível local vai de 1 a 100.");
    }
    if (!isEmpty(record.tags)) {
      try {
        base.metadata.tags = validateVaultMetadata({ level: null, concept: "", tags: record.tags }).tags;
        c.add("tags", "reshaped", "Vão para os metadados locais do cofre, fora do backup.", record.tags);
      } catch { c.drop("tags", record.tags, "O cofre aceita até 20 tags de 32 caracteres."); }
    }
    for (const key of ["campaignId", "createdAt", "updatedAt"]) c.drop(key, record[key], "O Nexus não importa campanha nem datas do Atlas.");
    c.drop("exportedAt", envelope.exportedAt ?? record.exportedAt, "Data de exportação do Atlas.");
    if (record.sheet !== undefined) c.drop("sheetData", record.sheetData, "Há duas fichas no registro; foi lida a de `sheet`.");
    if (!legacy || record.sheet !== undefined || record.sheetData !== undefined) leftovers(c, "", record, envelopeKeys, "Dado do envelope sem destino.");
    leftovers(c, "envelope.", envelope, ["exportedAt", "systemId"], "Dado do envelope sem destino.");

    if (c.notes.length) c.values.notas = c.notes.join("\n\n");
    // Campos que o Atlas não tem recebem o valor inicial do modelo, como numa ficha nova.
    for (const id of ["sistema", "ativo_na_sessao"]) if (c.field(id)) c.values[id] = starter.values[id]!;
    const initial = Object.entries(starter.values).filter(([id, value]) => !(id in c.values) && typeof value === "number" && value !== 0);
    for (const [id, value] of initial) c.values[id] = value;
    if (initial.length) c.warnings.push(`Sem origem no Atlas, com o valor inicial do modelo: ${initial.map(([id, value]) => `${c.field(id)!.label} ${value as number}`).join(", ")}.`);
    for (const [id, value] of Object.entries(starter.values)) if (!(id in c.values) && value === 0 && c.field(id)) c.values[id] = 0;
    c.warnings.push(`A restauração exige na campanha o modelo aprovado “${starter.template.name}”, versão ${starter.template.version}.`);

    const backup = c.missing ? null : createSheetBackup({
      name,
      template: { name: starter.template.name, version: starter.template.version, fields: toBackupFields(starter.template.fields) },
      values: c.values, effects: c.effects, inventory: c.inventory,
    });
    return { ...base, entries: c.entries, choices: c.choices, warnings: c.warnings, portrait: c.portrait, backup };
  } catch (error) {
    return { ...base, entries: c.entries, error: error instanceof Error ? error.message : "Registro recusado." };
  }
}

/**
 * Lê um arquivo do Atlas e devolve o relatório e o backup de cada ficha.
 * null: o texto não é do Atlas. Lança erro quando o arquivo inteiro é recusado.
 */
export function convertAtlasText(text: string, answers: AtlasAnswers = {}): AtlasRecord[] | null {
  return readEnvelope(text)?.map((raw, index) => {
    const record = convertRecord(raw, answers[index] ?? {});
    return record.error ? { ...record, source: raw.record } : record;
  }) ?? null;
}

/** Relatório para baixar: tudo o que foi lido, com o valor inteiro do que ficou sem destino. */
export function atlasReportDocument(records: readonly AtlasRecord[]) {
  return {
    format: "rpg-nexus-atlas-report",
    version: 1,
    records: records.map((record) => ({
      name: record.name,
      system: record.system,
      error: record.error,
      warnings: record.warnings,
      entries: record.entries.map((entry) => ({
        path: entry.path, status: entry.status, detail: entry.detail,
        value: entry.status === "dropped" ? entry.raw : entry.value,
      })),
      ...(record.error ? { source: record.source } : {}),
    })),
  };
}
