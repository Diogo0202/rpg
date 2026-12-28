/**
 * Equipamento inicial (p. 18 e 19).
 *
 * Ordem dos dados de `rollStartingGear`:
 *   1. d4: dias de comida.
 *   2. d6: tabela de carga (1 e 2 não dão nada).
 *   3. d12: tabela A, seguido dos dados da linha.
 *   4. d12: tabela B, seguido dos dados da linha.
 * Dados de linha: d4 das doses (A 11, B 1), d4 da quantidade (B 4) ou d10 do pergaminho (A 5, B 2).
 * Analfabeto (p. 47): cada linha de pergaminho gasta só o d12 dela, e o próximo d12 é da mesma tabela.
 */
import type { Abilities, Dice, GearData, Item, ScrollData, WeaponData } from "./contracts.ts";
import { rollSpec } from "./dice.ts";
import { rollScroll } from "./scrolls.ts";

export type GearRow = {
  roll: number;
  name: string;
  /** null quando a linha não vira item: nada, pergaminho ou escudo. */
  gear: GearData | null;
  /** d6 5 e 6: o jogador pode trocar por um item de linha anterior. O sorteio mantém o sorteado. */
  canPickAbove?: true;
  scroll?: ScrollData["kind"];
  shield?: true;
  /** Quantidade igual a Presença + base. */
  units?: { presencePlus: number };
  weapon?: WeaponData;
};

type Extra = Omit<GearData, "id" | "name" | "page" | "price"> & { price?: number };

function item(roll: number, id: string, name: string, extra: Extra = {}): GearRow {
  return { roll, name, gear: { id, name, page: 19, price: null, ...extra } };
}

const D4 = { count: 1, sides: 4 };
const WATERSKIN: Item = { id: "odre", name: "Odre", quantity: 1, uses: 4 }; // 4 dias de água (p. 25)

export const CARRY_TABLE: readonly GearRow[] = [
  { roll: 1, name: "Nada", gear: null },
  { roll: 2, name: "Nada", gear: null },
  item(3, "mochila", "Mochila (7 itens)"),
  item(4, "saco", "Saco (10 itens)"),
  { ...item(5, "pequeno-vagao", "Pequeno vagão"), canPickAbove: true },
  { ...item(6, "burro", "Burro"), canPickAbove: true },
];

export const GEAR_TABLE_A: readonly GearRow[] = [
  item(1, "corda", "Corda (10 m)"),
  { ...item(2, "tocha", "Tocha"), units: { presencePlus: 4 } },
  item(3, "lamparina-a-oleo", "Lanterna com óleo (horas)", { uses: { presencePlus: 6 } }),
  item(4, "tira-de-magnesio", "Tira de magnésio"),
  { roll: 5, name: "Pergaminho sujo", gear: null, scroll: "sujo" },
  item(6, "agulha-afiada", "Agulha afiada"),
  item(7, "caixa-de-remedios", "Baú de remédios (cura d6)", { uses: { presencePlus: 4 } }),
  item(8, "lima-e-gazuas", "Lima de metal e gazuas"),
  item(9, "armadilha-de-urso", "Armadilha de urso (CD 14, d8)", {
    damage: { count: 1, sides: 8 },
    check: { ability: "presenca", dc: 14 },
  }),
  item(10, "bomba", "Bomba (d10)", { damage: { count: 1, sides: 10 } }),
  item(11, "veneno-vermelho", "Veneno vermelho (CD 12, d10)", {
    uses: D4,
    damage: { count: 1, sides: 10 },
    check: { ability: "resistencia", dc: 12 },
  }),
  item(12, "crucifixo-de-prata", "Crucifixo de prata"),
];

export const GEAR_TABLE_B: readonly GearRow[] = [
  item(1, "elixir-de-vida", "Elixir de vida (cura d6)", { uses: D4 }),
  { roll: 2, name: "Pergaminho sagrado", gear: null, scroll: "sagrado" },
  item(3, "cao-pequeno", "Cão pequeno (PV d6+2, mordida d4)", { damage: D4 }),
  item(4, "macaco", "Macaco (PV d4+2, dano d4)", { quantity: D4, damage: D4 }),
  item(5, "perfume-exotico", "Perfume exótico", { price: 25 }),
  item(6, "caixa-de-ferramentas", "Caixa de ferramentas"),
  item(7, "corrente-pesada", "Corrente pesada (3 m)"),
  item(8, "gancho-de-escalar", "Gancho de escalar"),
  { roll: 9, name: "Escudo", gear: null, shield: true },
  {
    ...item(10, "pe-de-cabra", "Pé de cabra", { damage: D4 }),
    weapon: { id: "pe-de-cabra", name: "Pé de cabra", page: 19, damage: D4, attack: "corpo", hands: 1, price: null },
  },
  item(11, "banha", "Banha (refeições)", { uses: 5 }),
  item(12, "tenda", "Tenda"),
];

export function rollStartingGear(
  dice: Dice,
  abilities: Abilities,
  opts: { illiterate: boolean },
): { items: Item[]; scrolls: string[]; shield: boolean; foodDays: number } {
  const result = { items: [{ ...WATERSKIN }] as Item[], scrolls: [] as string[], shield: false, foodDays: dice.roll(4, "dias de comida") };
  // [nossa] Presença + N nunca fica abaixo de 0.
  const fromPresence = (base: number) => Math.max(0, abilities.presenca + base);

  function apply(row: GearRow): void {
    if (row.scroll) result.scrolls.push(rollScroll(dice, row.scroll).id);
    if (row.shield) result.shield = true;
    const gear = row.gear;
    if (!gear) return;
    const entry: Item = { id: gear.id, name: gear.name, quantity: 1 };
    if (row.units) entry.quantity = fromPresence(row.units.presencePlus);
    if (gear.quantity) entry.quantity = rollSpec(dice, gear.quantity, gear.name);
    if (typeof gear.uses === "number") entry.uses = gear.uses;
    else if (gear.uses) entry.uses = "presencePlus" in gear.uses ? fromPresence(gear.uses.presencePlus) : rollSpec(dice, gear.uses, gear.name);
    if (row.weapon) entry.weapon = { ...row.weapon, damage: { ...row.weapon.damage } };
    result.items.push(entry);
  }

  apply(CARRY_TABLE[dice.roll(6, "tabela d6") - 1]);
  for (const [table, label] of [[GEAR_TABLE_A, "tabela d12 A"], [GEAR_TABLE_B, "tabela d12 B"]] as const) {
    let row = table[dice.roll(12, label) - 1];
    while (opts.illiterate && row.scroll) row = table[dice.roll(12, label) - 1];
    apply(row);
  }
  return result;
}
