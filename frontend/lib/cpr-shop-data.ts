import type { CyberwareCategory, CyberwareEntry, FieldValue, SheetField } from "./sheet-template.ts";
import { implantEntry, splitPlacement } from "./cyberware.ts";

// Cyberpunk RED shop: body regions for the implant map, what each implant adds to the sheet, weapons, ammo and
// armor. Copied byte for byte to mobile/src/lib/cpr-shop-data.ts.
// Sources: Manual de Implantes da mesa (livro pp. 358-367) and Arsenal (livro pp. 340-349). Armor is not in
// either and stays "conferir no livro".

export type CprRegionId = "neural" | "olho_esq" | "olho_dir" | "audio" | "braco_esq" | "braco_dir" | "perna_esq" | "perna_dir"
  | "interno" | "externo" | "moda" | "borgware";

export type CprRegion = {
  id: CprRegionId; label: string; side: "left" | "right";
  /** Implant that opens the region and gives its slots; options need it installed there. */
  foundation?: string;
  /** Categories that go here without a foundation. */
  categories: CyberwareCategory[];
  /** Slot limit for regions without a foundation (7 internal, 7 external on the RED sheet). */
  capacity?: number;
  /** Anchor on the body drawing, in percent of the drawing box. */
  x: number; y: number;
};

export const CPR_BODY_REGIONS: CprRegion[] = [
  // Head anchors are spread apart so the markers do not overlap on a phone.
  { id: "neural", label: "Sistema neural", side: "left", foundation: "Conector Neural", categories: ["neural"], x: 50, y: 3 },
  { id: "olho_esq", label: "Olho esquerdo", side: "left", foundation: "Ciberolho", categories: ["optico"], x: 37, y: 7 },
  { id: "olho_dir", label: "Olho direito", side: "right", foundation: "Ciberolho", categories: ["optico"], x: 63, y: 7 },
  { id: "audio", label: "Audição", side: "right", foundation: "Kit de Ciberaudição", categories: ["audio"], x: 70, y: 12 },
  { id: "moda", label: "Moda", side: "right", categories: ["moda"], x: 50, y: 17 },
  { id: "braco_esq", label: "Braço esquerdo", side: "left", foundation: "Ciberbraço", categories: [], x: 30, y: 38 },
  { id: "braco_dir", label: "Braço direito", side: "right", foundation: "Ciberbraço", categories: [], x: 70, y: 38 },
  { id: "interno", label: "Corpo interno", side: "left", categories: ["interno"], capacity: 7, x: 50, y: 33 },
  { id: "externo", label: "Pele e corpo externo", side: "right", categories: ["externo"], capacity: 7, x: 58, y: 44 },
  { id: "borgware", label: "Borgware", side: "left", categories: ["borgware"], x: 42, y: 25 },
  { id: "perna_esq", label: "Perna esquerda", side: "left", foundation: "Ciberperna", categories: [], x: 44, y: 75 },
  { id: "perna_dir", label: "Perna direita", side: "right", foundation: "Ciberperna", categories: [], x: 56, y: 75 },
];

const regionById = new Map(CPR_BODY_REGIONS.map((region) => [region.id, region]));
const key = (name: string) => name.trim().toLowerCase();

/** Regions an implant can go to: its foundation's regions, the region of what it requires, or its category's. */
export function regionsForEntry(entry: CyberwareEntry, catalog: CyberwareEntry[], depth = 0): CprRegionId[] {
  const asFoundation = CPR_BODY_REGIONS.filter((region) => region.foundation && key(region.foundation) === key(entry.name));
  if (asFoundation.length) return asFoundation.map((region) => region.id);
  if (entry.requires && depth < 4) {
    const byFoundation = CPR_BODY_REGIONS.filter((region) => region.foundation && key(region.foundation) === key(entry.requires!));
    if (byFoundation.length) return byFoundation.map((region) => region.id);
    const parent = catalog.find((item) => key(item.name) === key(entry.requires!));
    if (parent) return regionsForEntry(parent, catalog, depth + 1);
  }
  // Limb option without a foundation in the data (Blindagem Reforçada): any cyberlimb.
  if (entry.category === "membros") return ["braco_esq", "braco_dir", "perna_esq", "perna_dir"];
  return CPR_BODY_REGIONS.filter((region) => region.categories.includes(entry.category)).map((region) => region.id);
}

export type PlacedImplant = { item: string; index: number; entry: CyberwareEntry | null; region: CprRegionId | null };

export type RegionStatus = {
  region: CprRegion;
  installed: PlacedImplant[];
  /** The region's foundation is on the list (always true for regions without one). */
  open: boolean;
  used: number;
  capacity: number | null;
};

type CatalogRule = { catalog: CyberwareEntry[]; allow_homebrew?: boolean };

/** Every implant with its region: the "@ região" suffix, or the first region it fits. */
export function placeImplants(rule: CatalogRule, items: string[]): PlacedImplant[] {
  return items.map((item, index) => {
    const { region } = splitPlacement(item);
    const entry = implantEntry({ ...rule, type: "cyberware_picks", id: "x", label: "x", collection: "x", humanity_field: "x", humanity_from: "x", humanity_per_point: 10, fields: [] }, item);
    const fits = entry ? regionsForEntry(entry, rule.catalog) : [];
    const chosen = region && regionById.has(region as CprRegionId) ? region as CprRegionId : fits[0] ?? null;
    return { item, index, entry, region: chosen };
  });
}

export function regionStatus(rule: CatalogRule, items: string[], regionId: CprRegionId): RegionStatus {
  const region = regionById.get(regionId)!;
  const installed = placeImplants(rule, items).filter((placed) => placed.region === regionId);
  const foundations = installed.filter((placed) => region.foundation && placed.entry && key(placed.entry.name) === key(region.foundation));
  const open = !region.foundation || foundations.length > 0;
  const capacity = region.foundation
    ? foundations.reduce((sum, placed) => sum + (placed.entry?.slots ?? 0), 0)
    : region.capacity ?? null;
  const used = installed.filter((placed) => !foundations.includes(placed))
    .reduce((sum, placed) => sum + (placed.entry?.slot_cost ?? 1), 0);
  return { region, installed, open, used, capacity };
}

/** Catalog entries the player may install in a region right now, with the reason when blocked. */
export function availableForRegion(rule: CatalogRule, items: string[], regionId: CprRegionId): Array<{ entry: CyberwareEntry; blocked: string | null }> {
  const status = regionStatus(rule, items, regionId);
  const owned = placeImplants(rule, items);
  const has = (name: string) => owned.some((placed) => placed.entry && key(placed.entry.name) === key(name));
  return rule.catalog.filter((entry) => regionsForEntry(entry, rule.catalog).includes(regionId)).map((entry) => {
    const isFoundation = Boolean(status.region.foundation) && key(entry.name) === key(status.region.foundation!);
    if (isFoundation) return { entry, blocked: status.open ? "Já instalado neste local" : null };
    if (!status.open) return { entry, blocked: `Instale ${status.region.foundation} primeiro` };
    if (entry.requires && !has(entry.requires)) return { entry, blocked: `Pede ${entry.requires}` };
    const cost = entry.slot_cost ?? 1;
    if (status.capacity !== null && status.used + cost > status.capacity) return { entry, blocked: `Sem espaço (${status.used}/${status.capacity})` };
    return { entry, blocked: null };
  });
}

export function placeItem(name: string, regionId: CprRegionId): string {
  return `${name} @ ${regionId}`;
}

// ---------------------------------------------------------------------------------------------------------
// What each implant adds to the sheet.

export type CprBonus =
  /** Added to rolls whose stat, skill or context tags include one of `tags` (a CharacterEffect). */
  | { kind: "roll"; tags: string[]; delta: number; label: string; toggle?: boolean }
  /** COR: "add" raises it up to `cap`; "set" makes it at least `value` (Linear Frames). */
  | { kind: "cor"; mode: "add" | "set"; value: number; cap?: number }
  /** Stopping Power under the skin, head and body. The highest source counts. */
  | { kind: "sp"; value: number }
  | { kind: "note"; text: string };

const TECH_SKILLS = ["tec_basica", "cibertecnologia", "tec_terrestres", "tec_aereos", "tec_maritimos", "eletronica_seguranca", "armeiro"];

export const CPR_IMPLANT_BONUSES: Record<string, CprBonus[]> = {
  "Kerenzikov": [{ kind: "roll", tags: ["iniciativa"], delta: 2, label: "Kerenzikov: +2 na Iniciativa" }],
  "Sandevistan": [{ kind: "roll", tags: ["iniciativa"], delta: 3, label: "Sandevistan ativo: +3 na Iniciativa por 1 minuto", toggle: true },
    { kind: "note", text: "Ativar é uma Ação; reativa só depois de 1 hora. Só um speedware por pessoa." }],
  "Aprimoramento de Imagem": [{ kind: "roll", tags: ["percepcao", "leitura_labial", "ocultar_revelar"], delta: 2, label: "Aprimoramento de Imagem: +2 quando o teste depende da visão" }],
  "Mira Telescópica": [{ kind: "roll", tags: ["tiro_mirado"], delta: 1, label: "Mira Telescópica: +1 em Tiro Mirado" }],
  "TeleÓptica": [{ kind: "roll", tags: ["longa_distancia"], delta: 1, label: "TeleÓptica: +1 em ataques a 51 m ou mais" },
    { kind: "note", text: "Vê detalhes até 800 m. Não acumula com Mira de Precisão." }],
  "Fixadores de Toxinas": [{ kind: "roll", tags: ["resistir_tortura"], delta: 2, label: "Fixadores de Toxinas: +2 em Resistir a Tortura/Drogas" }],
  "Escâner Técnico": [{ kind: "roll", tags: TECH_SKILLS, delta: 2, label: "Escâner Técnico: +2 nas perícias técnicas" }],
  "Músculo Enxertado e Ossos Reforçados": [{ kind: "cor", mode: "add", value: 2, cap: 10 }],
  "Estrutura Linear Sigma": [{ kind: "cor", mode: "set", value: 12 }],
  "Estrutura Linear Beta": [{ kind: "cor", mode: "set", value: 14 }],
  "Trama Cutânea": [{ kind: "sp", value: 7 }, { kind: "note", text: "Recupera 1 SP perdido por dia de cura natural." }],
  "Armadura Subdérmica": [{ kind: "sp", value: 11 }, { kind: "note", text: "Recupera 1 SP perdido por dia de cura natural." }],
  "Chip de Perícia": [{ kind: "note", text: "Uma perícia escolhida passa a valer 3 se estiver abaixo disso. Anote a perícia em Notas." }],
  "Chip de Perícia ×2": [{ kind: "note", text: "Uma perícia ×2 escolhida passa a valer 3 se estiver abaixo disso." }],
  "Editor de Dor": [{ kind: "note", text: "Ignora os efeitos de Ferido Gravemente; não remove dano." }],
  "Reforço Tátil": [{ kind: "note", text: "Detecta movimento até 20 m com a mão apoiada numa superfície." }],
  "Implante de Radar/Sonar": [{ kind: "note", text: "Detecta objetos novos em movimento até 50 m, inclusive submerso; não atravessa cobertura." }],
  "Anticorpos Aprimorados": [{ kind: "note", text: "Depois de estabilizado, cura 2 × COR PV por dia de repouso." }],
  "Filtros Nasais": [{ kind: "note", text: "Imune a gases e fumaças tóxicos inalados." }],
  "Suprimento de Ar Independente": [{ kind: "note", text: "30 minutos de ar; recarga em 1 hora ou troca de tanque por 50eb." }],
  "Guelras": [{ kind: "note", text: "Respira debaixo d'água." }],
  "Antiofuscamento": [{ kind: "note", text: "Imune a clarões. Precisa estar nos dois olhos." }],
  "Virtualidade": [{ kind: "note", text: "Sobrepõe o Ciberespaço à visão. Precisa estar nos dois olhos." }],
  "Chyron": [{ kind: "note", text: "Projeta mensagens e vídeo no campo de visão." }],
  "Agente Interno": [{ kind: "note", text: "Agente por voz; a tela pode ser o Chyron." }],
  "Plugues de Interface": [{ kind: "note", text: "Conexão física com equipamentos; dirige sem as mãos." }],
  "Aderência Subdérmica": [{ kind: "note", text: "Permite usar Smartguns." }],
  "Cibercobra": [{ kind: "note", text: "Arma corpo a corpo muito pesada na garganta: 4d6, ROF 1, oculta." }],
  "Vampiras": [{ kind: "note", text: "Presas: arma leve excelente 1d6, ROF 2, oculta. Veneno à parte." }],
  "Soco Inglês Embutido": [{ kind: "note", text: "Arma média 2d6, ROF 2, oculta." }],
  "Rasgadores": [{ kind: "note", text: "Arma média 2d6, ROF 2, oculta." }],
  "Arranhadores": [{ kind: "note", text: "Arma leve 1d6, ROF 2, oculta." }],
  "Fatiador": [{ kind: "note", text: "Arma média 2d6, ROF 2, oculta." }],
  "Wolvers": [{ kind: "note", text: "Arma pesada 3d6, ROF 2, oculta." }],
  "Pé Garra": [{ kind: "note", text: "Lâmina no pé: arma leve, oculta." }],
  "Escudo Retrátil": [{ kind: "note", text: "Escudo balístico; sacar e recolher sem Ação. O braço fica dedicado ao escudo." }],
  "Blindagem Reforçada": [{ kind: "note", text: "Protege o membro e as opções contra EMP e programas que não sejam Black ICE." }],
};

export function implantBonuses(name: string): CprBonus[] {
  return CPR_IMPLANT_BONUSES[name] ?? [];
}

/** Effect id prefix for bonuses the shop writes; the shop replaces them all on every change. */
export const CPR_IMPLANT_EFFECT_PREFIX = "implante:";

export type CprEffect = {
  id: string; label: string; delta: number; enabled: boolean; applies_to_tags: string[]; exempt_tags: string[];
  remaining_scenes: number | null; source_note: string | null;
};

export type CprSheetBonuses = { cor_implantes: number; sp_cabeca: number; sp_corpo: number; effects: CprEffect[]; notes: string[] };

function numberValue(value: FieldValue | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/**
 * What the implants on the sheet add: the COR adjustment (cor_total = cor + cor_implantes), SP under the skin and
 * roll effects. `previous` keeps the on/off state of toggled effects (Sandevistan) and every effect not from the shop.
 */
export function sheetBonuses(rule: CatalogRule, values: Record<string, FieldValue | undefined>, previous: CprEffect[] = []): CprSheetBonuses {
  const raw = values.implantes;
  const items = Array.isArray(raw) ? raw.filter((item): item is string => typeof item === "string") : [];
  const names = placeImplants(rule, items).map((placed) => placed.entry?.name).filter((name): name is string => Boolean(name));
  const cor = numberValue(values.cor);
  let raised = cor;
  let floor = 0;
  let sp = 0;
  const effects: CprEffect[] = [];
  const notes: string[] = [];
  const seen = new Set<string>();
  for (const name of names) {
    for (const bonus of implantBonuses(name)) {
      // Each install adds its value up to the cap and never lowers a COR already above it.
      if (bonus.kind === "cor" && bonus.mode === "add") raised = Math.max(raised, Math.min(raised + bonus.value, bonus.cap ?? 99));
      if (bonus.kind === "cor" && bonus.mode === "set") floor = Math.max(floor, bonus.value);
      if (bonus.kind === "sp") sp = Math.max(sp, bonus.value);
      if (bonus.kind === "note") notes.push(`${name}: ${bonus.text}`);
      if (bonus.kind === "roll") {
        // Extra installs of the same implant do not stack.
        const id = `${CPR_IMPLANT_EFFECT_PREFIX}${key(name)}:${bonus.tags.join(",")}`;
        if (seen.has(id)) continue;
        seen.add(id);
        const before = previous.find((effect) => effect.id === id);
        effects.push({ id, label: bonus.label, delta: bonus.delta, enabled: before ? before.enabled : !bonus.toggle,
          applies_to_tags: bonus.tags, exempt_tags: [], remaining_scenes: null, source_note: `Implante: ${name}` });
      }
    }
  }
  const total = Math.max(raised, floor);
  return { cor_implantes: total - cor, sp_cabeca: sp, sp_corpo: sp, effects, notes };
}

/** Effects of the sheet with the shop's own replaced by `bonuses.effects`. */
export function mergeImplantEffects<T extends { id: string }>(current: T[], bonuses: CprEffect[]): Array<T | CprEffect> {
  return [...current.filter((effect) => !effect.id.startsWith(CPR_IMPLANT_EFFECT_PREFIX)), ...bonuses];
}

// ---------------------------------------------------------------------------------------------------------
// Humanity loss when installing during play: roll the implant's dice (the book's rule); creation uses the average.

/** "2d6" → { count: 2, sides: 6, half: false }; "1d6/2" → half rounded down; "0" → null. */
export function parseHumanityDice(dice: string | null | undefined): { count: number; sides: number; half: boolean } | null {
  const match = /^(\d{1,2})d(\d{1,3})(\/2)?$/.exec((dice ?? "").replace(/\s/g, ""));
  return match ? { count: Number(match[1]), sides: Number(match[2]), half: Boolean(match[3]) } : null;
}

/** Local roll for offline use; the web asks the API so the roll is recorded. `random` returns [0, 1). */
export function rollHumanityLoss(dice: string | null | undefined, random: () => number = Math.random): { rolls: number[]; total: number } {
  const parsed = parseHumanityDice(dice);
  if (!parsed) return { rolls: [], total: 0 };
  const rolls = Array.from({ length: parsed.count }, () => 1 + Math.floor(random() * parsed.sides));
  const sum = rolls.reduce((total, value) => total + value, 0);
  return { rolls, total: parsed.half ? Math.floor(sum / 2) : sum };
}

// ---------------------------------------------------------------------------------------------------------
// Weapons, ammo and armor (Arsenal, livro pp. 340-349).

export type CprWeapon = {
  name: string; group: "corpo a corpo" | "pistola e SMG" | "arma longa" | "exótica"; skill: string; damage: string;
  magazine: number | null; rof: number; hands: 1 | 2; concealable: boolean; cost: number; note?: string;
};

export const CPR_WEAPONS: CprWeapon[] = [
  { name: "Arma branca leve", group: "corpo a corpo", skill: "armas_brancas", damage: "1d6", magazine: null, rof: 2, hands: 1, concealable: true, cost: 50, note: "Faca, machadinha" },
  { name: "Arma branca média", group: "corpo a corpo", skill: "armas_brancas", damage: "2d6", magazine: null, rof: 2, hands: 1, concealable: false, cost: 50, note: "Taco, pé de cabra, facão" },
  { name: "Arma branca pesada", group: "corpo a corpo", skill: "armas_brancas", damage: "3d6", magazine: null, rof: 2, hands: 1, concealable: false, cost: 100, note: "Cano, espada, katana" },
  { name: "Arma branca muito pesada", group: "corpo a corpo", skill: "armas_brancas", damage: "4d6", magazine: null, rof: 1, hands: 2, concealable: false, cost: 500, note: "Motosserra, marreta" },
  { name: "Pistola média", group: "pistola e SMG", skill: "armas_curtas", damage: "2d6", magazine: 12, rof: 2, hands: 1, concealable: true, cost: 50 },
  { name: "Pistola pesada", group: "pistola e SMG", skill: "armas_curtas", damage: "3d6", magazine: 8, rof: 2, hands: 1, concealable: true, cost: 100 },
  { name: "Pistola muito pesada", group: "pistola e SMG", skill: "armas_curtas", damage: "4d6", magazine: 8, rof: 1, hands: 1, concealable: false, cost: 100 },
  { name: "SMG", group: "pistola e SMG", skill: "armas_curtas", damage: "2d6", magazine: 30, rof: 1, hands: 1, concealable: true, cost: 100, note: "Tiro Automático 3 e fogo de supressão" },
  { name: "SMG pesada", group: "pistola e SMG", skill: "armas_curtas", damage: "3d6", magazine: 40, rof: 1, hands: 1, concealable: false, cost: 100, note: "Tiro Automático 3 e fogo de supressão" },
  { name: "Shotgun", group: "arma longa", skill: "armas_longas", damage: "5d6", magazine: 4, rof: 1, hands: 2, concealable: false, cost: 500, note: "Slug ou cartucho" },
  { name: "Fuzil de assalto", group: "arma longa", skill: "armas_longas", damage: "5d6", magazine: 25, rof: 1, hands: 2, concealable: false, cost: 500, note: "Tiro Automático 4 e supressão" },
  { name: "Rifle de precisão", group: "arma longa", skill: "armas_longas", damage: "5d6", magazine: 4, rof: 1, hands: 2, concealable: false, cost: 500 },
  { name: "Arco ou besta", group: "arma longa", skill: "arquearia", damage: "4d6", magazine: null, rof: 1, hands: 2, concealable: false, cost: 100, note: "Flechas" },
  { name: "Lança-granadas", group: "arma longa", skill: "armas_pesadas", damage: "6d6", magazine: 2, rof: 1, hands: 2, concealable: false, cost: 500, note: "Explosivo" },
  { name: "Lança-foguetes", group: "arma longa", skill: "armas_pesadas", damage: "8d6", magazine: 1, rof: 1, hands: 2, concealable: false, cost: 500, note: "Explosivo" },
  { name: "Air Pistol", group: "exótica", skill: "armas_curtas", damage: "—", magazine: null, rof: 1, hands: 1, concealable: true, cost: 100, note: "Projéteis preenchidos; ácido reduz SP" },
  { name: "Battleglove", group: "exótica", skill: "briga", damage: "—", magazine: null, rof: 1, hands: 1, concealable: false, cost: 1000, note: "3 espaços para opções de Ciberbraço" },
  { name: "Constitution Arms Hurricane", group: "exótica", skill: "armas_longas", damage: "5d6", magazine: 16, rof: 2, hands: 2, concealable: false, cost: 5000, note: "COR 11 sem montagem; recarga em 2 ações" },
  { name: "Dartgun", group: "exótica", skill: "armas_curtas", damage: "4d6", magazine: 8, rof: 1, hands: 1, concealable: false, cost: 100, note: "Munição especial de flecha" },
  { name: "Lança-chamas", group: "exótica", skill: "armas_pesadas", damage: "—", magazine: null, rof: 1, hands: 2, concealable: false, cost: 500, note: "Fogo: 4 PV por turno" },
  { name: "Kendachi Mono-Three", group: "exótica", skill: "armas_brancas", damage: "4d6", magazine: null, rof: 1, hands: 2, concealable: false, cost: 5000, note: "Excelente; ignora SP abaixo de 11 com chave biométrica" },
  { name: "Malorian Arms 3516", group: "exótica", skill: "armas_curtas", damage: "5d6", magazine: 8, rof: 1, hands: 1, concealable: false, cost: 10000, note: "Excelente; exige Smartgun Link" },
  { name: "Microwaver", group: "exótica", skill: "armas_curtas", damage: "—", magazine: null, rof: 1, hands: 1, concealable: true, cost: 500, note: "Desativa implantes e eletrônicos por 1 minuto" },
  { name: "Militech Cowboy U-56", group: "exótica", skill: "armas_pesadas", damage: "6d6", magazine: 4, rof: 2, hands: 2, concealable: false, cost: 5000, note: "COR 11 sem montagem" },
  { name: "Rhinemetall EMG-86 Railgun", group: "exótica", skill: "armas_pesadas", damage: "5d6", magazine: null, rof: 1, hands: 2, concealable: false, cost: 5000, note: "Ignora SP abaixo de 11; COR 11 sem montagem" },
  { name: "Shrieker", group: "exótica", skill: "armas_curtas", damage: "—", magazine: null, rof: 1, hands: 1, concealable: false, cost: 500, note: "Sônica; pode causar Ouvido Danificado" },
  { name: "Stun Baton", group: "exótica", skill: "armas_brancas", damage: "—", magazine: null, rof: 2, hands: 1, concealable: false, cost: 100, note: "Incapacita; sem lesão crítica" },
  { name: "Stun Gun", group: "exótica", skill: "armas_curtas", damage: "—", magazine: null, rof: 1, hands: 1, concealable: true, cost: 100, note: "Incapacita; sem lesão crítica" },
  { name: "Tsunami Arms Helix", group: "exótica", skill: "tiro_automatico", damage: "—", magazine: null, rof: 1, hands: 2, concealable: false, cost: 5000, note: "Só Tiro Automático (até 5); 20 balas por ataque" },
];

/** Price of a weapon by quality (Arsenal, tabela de qualidade): poor, standard, excellent. */
export const CPR_QUALITY_PRICES: Record<number, { ruim: number; excelente: number }> = {
  50: { ruim: 20, excelente: 100 }, 100: { ruim: 50, excelente: 500 }, 500: { ruim: 100, excelente: 1000 },
};
export const CPR_QUALITIES = ["Ruim", "Padrão", "Excelente"] as const;

export function weaponPrice(weapon: CprWeapon, quality: (typeof CPR_QUALITIES)[number]): number {
  if (weapon.group === "exótica" || quality === "Padrão") return weapon.cost;
  const table = CPR_QUALITY_PRICES[weapon.cost];
  return table ? (quality === "Ruim" ? table.ruim : table.excelente) : weapon.cost;
}

/** Ammo: per 10 rounds, grenades and rockets per unit. */
export const CPR_AMMO: Array<{ name: string; cost: number; per: string; note: string }> = [
  { name: "Munição básica", cost: 10, per: "10", note: "Exceto granadas e foguetes" },
  { name: "Munição perfurante", cost: 100, per: "10", note: "Ablação de 2 SP" },
  { name: "Munição de borracha", cost: 10, per: "10", note: "Sem lesão crítica nem ablação" },
  { name: "Munição expansiva", cost: 100, per: "10", note: "Flechas, balas e slugs" },
  { name: "Munição incendiária", cost: 100, per: "10", note: "Fogo: 2 PV por turno" },
  { name: "Munição inteligente", cost: 500, per: "10", note: "Exige Mira Telescópica" },
  { name: "Granada de fumaça", cost: 50, per: "1", note: "Área de 10 m por 1 minuto" },
  { name: "Granada de gás lacrimogêneo", cost: 50, per: "1", note: "Olho Danificado por 1 minuto" },
  { name: "Granada flashbang", cost: 100, per: "1", note: "Olho e Ouvido Danificados" },
  { name: "Granada EMP", cost: 500, per: "1", note: "Desativa 2 implantes por 1 minuto" },
  { name: "Granada de veneno", cost: 100, per: "1", note: "2d6 direto nos PV" },
  { name: "Granada biotóxica", cost: 500, per: "1", note: "3d6 direto nos PV" },
  { name: "Granada de sono", cost: 500, per: "1", note: "Inconsciente por até 1 minuto" },
];

/** Armor. Not in the Arsenal or the manuals: numbers from the core book, conferir no livro. */
export const CPR_ARMOR: Array<{ name: string; sp: number; penalty: number; cost: number }> = [
  { name: "Couro", sp: 4, penalty: 0, cost: 20 },
  { name: "Kevlar", sp: 7, penalty: 0, cost: 50 },
  { name: "Armorjack leve", sp: 11, penalty: 0, cost: 100 },
  { name: "Traje corporal (Bodyweight Suit)", sp: 11, penalty: 0, cost: 1000 },
  { name: "Armorjack médio", sp: 12, penalty: -2, cost: 100 },
  { name: "Armorjack pesado", sp: 13, penalty: -2, cost: 500 },
  { name: "Flak", sp: 15, penalty: -4, cost: 500 },
  { name: "Metalgear", sp: 18, penalty: -4, cost: 5000 },
];

/** Inventory fields for weapons and armor (custom_values); each shows only on its category. */
export const CPR_WEAPON_ARMOR_SCHEMA: SheetField[] = [
  { id: "cp_dano", label: "Dano", kind: "text", required: false, options: [], expression: null, max_length: 20 },
  { id: "cp_rof", label: "ROF", kind: "number", required: false, options: [], expression: null, min: 0, max: 5 },
  { id: "cp_pente", label: "Pente", kind: "number", required: false, options: [], expression: null, min: 0, max: 200 },
  { id: "cp_pericia", label: "Perícia", kind: "text", required: false, options: [], expression: null, max_length: 60 },
  { id: "cp_qualidade", label: "Qualidade", kind: "select", required: false, options: [...CPR_QUALITIES], expression: null },
  { id: "cp_sp", label: "SP", kind: "number", required: false, options: [], expression: null, min: 0, max: 30 },
  { id: "cp_penalidade", label: "Penalidade (REF, DES, MOV)", kind: "number", required: false, options: [], expression: null, min: -10, max: 0 },
];

/** Which inventory category each Cyberpunk RED custom field belongs to. */
export const CPR_FIELD_CATEGORIES: Record<string, string> = {
  cp_dano: "weapon", cp_rof: "weapon", cp_pente: "weapon", cp_pericia: "weapon", cp_qualidade: "weapon",
  cp_sp: "armor", cp_penalidade: "armor",
  cp_sdp: "vehicle", cp_sdp_max: "vehicle", cp_assentos: "vehicle", cp_vel_combate: "vehicle", cp_vel_narrativa: "vehicle", cp_melhorias: "vehicle",
  // cp_custo_eb (price) shows on every item.
};

/** True when a custom inventory field should show for an item of `category`. Fields of other systems always show. */
export function inventoryFieldFor(fieldId: string, category: string): boolean {
  const owner = CPR_FIELD_CATEGORIES[fieldId];
  return !owner || owner === category;
}

export function weaponItem(weapon: CprWeapon, quality: (typeof CPR_QUALITIES)[number]) {
  return {
    name: quality === "Padrão" ? weapon.name : `${weapon.name} (${quality.toLowerCase()})`,
    category: "weapon" as const,
    notes: [weapon.group, weapon.note].filter(Boolean).join(" · "),
    custom_values: {
      cp_dano: weapon.damage, cp_rof: weapon.rof, ...(weapon.magazine !== null ? { cp_pente: weapon.magazine } : {}),
      cp_pericia: weapon.skill, cp_qualidade: quality, cp_custo_eb: weaponPrice(weapon, quality),
    } as Record<string, FieldValue>,
  };
}

export function armorItem(armor: (typeof CPR_ARMOR)[number]) {
  return {
    name: armor.name, category: "armor" as const, notes: `SP ${armor.sp}${armor.penalty ? `, penalidade ${armor.penalty}` : ""}`,
    custom_values: { cp_sp: armor.sp, cp_penalidade: armor.penalty, cp_custo_eb: armor.cost } as Record<string, FieldValue>,
  };
}
