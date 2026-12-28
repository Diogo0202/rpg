/** Armas, armaduras e loja (p. 20 a 25). Só nomes e números do livro. */
import type { ArmorData, ArmorTier, DiceSpec, GearData, WeaponData } from "./contracts.ts";

function weapon(
  id: string,
  name: string,
  page: number,
  sides: number,
  price: number | null,
  more: Partial<Pick<WeaponData, "attack" | "hands" | "ammoBase">> = {},
): WeaponData {
  // Mãos [nossa]: o livro não lista; só montante, arcos e besta usam duas.
  return { id, name, page, damage: { count: 1, sides }, attack: "corpo", hands: 1, price, ...more };
}

const longRange = { attack: "distancia", hands: 2 } as const;

/** Tabela d10 da criação: a posição é o número rolado menos 1 (p. 20 a 23). */
export const STARTING_WEAPONS: readonly WeaponData[] = [
  weapon("femur", "Fêmur", 20, 4, null),
  weapon("bastao", "Bastão", 21, 4, 5),
  weapon("espada-curta", "Espada curta", 21, 4, 20),
  weapon("faca", "Faca", 21, 4, 10),
  weapon("martelo-de-guerra", "Martelo de guerra", 21, 6, 30),
  weapon("espada", "Espada", 21, 6, 30),
  weapon("arco", "Arco", 21, 6, 25, { ...longRange, ammoBase: 10 }),
  weapon("mangual", "Mangual", 22, 8, 35),
  weapon("besta", "Besta", 23, 8, 40, { ...longRange, ammoBase: 10 }),
  weapon("montante", "Montante", 22, 10, 60, { hands: 2 }),
];

export const WEAPONS: readonly WeaponData[] = [
  ...STARTING_WEAPONS,
  weapon("machado-de-batalha", "Machado de batalha", 25, 8, 35),
  weapon("tacape", "Tacape", 25, 6, 10),
  weapon("machado", "Machado", 25, 6, 15),
  weapon("maca", "Maça", 25, 6, 25),
  weapon("arco-curto", "Arco curto", 25, 4, 13, longRange),
  weapon("funda", "Funda", 25, 4, 8, { attack: "distancia" }),
  weapon("chicote", "Chicote", 25, 2, 5),
];

export const UNARMED: WeaponData = weapon("desarmado", "Desarmado", 21, 2, null);
export const IMPROVISED: WeaponData = weapon("improvisada", "Arma improvisada", 25, 4, null);

export function weaponById(id: string): WeaponData | null {
  return [...WEAPONS, UNARMED, IMPROVISED].find((item) => item.id === id) ?? null;
}

/** Índice = grau (p. 24). */
export const ARMORS: readonly ArmorData[] = [
  { tier: 0, name: "Sem armadura", page: 24, reductionDie: 0, agilityDc: 0, defenseDc: 0, price: null },
  { tier: 1, name: "Armadura leve", page: 24, reductionDie: 2, agilityDc: 0, defenseDc: 0, price: 20 },
  { tier: 2, name: "Armadura média", page: 24, reductionDie: 4, agilityDc: 2, defenseDc: 2, price: 100 },
  { tier: 3, name: "Armadura pesada", page: 24, reductionDie: 6, agilityDc: 4, defenseDc: 2, price: 200 },
];

export const SHIELD = { price: 20, reduction: 1 } as const;

/** A chave é o grau de onde a armadura sai: 1 vai a 2, 2 vai a 3 (p. 25). */
export const REPAIR_COST: Record<Exclude<ArmorTier, 0 | 3>, number> = { 1: 25, 2: 40 };

function gear(
  id: string,
  name: string,
  price: number | null,
  more: Partial<Pick<GearData, "uses" | "damage" | "check">> = {},
): GearData {
  return { id, name, page: 25, price, ...more };
}

export const SHOP: readonly GearData[] = [
  gear("mochila", "Mochila (7 itens)", 6),
  gear("armadilha-de-urso", "Armadilha de urso", 20, { damage: { count: 1, sides: 8 }, check: { ability: "presenca", dc: 14 } }),
  gear("cobertor", "Cobertor", 4),
  gear("estrepe", "Estrepe", 7, { damage: { count: 1, sides: 4 } }),
  gear("giz", "Giz", 1),
  gear("tabaco-de-mascar", "Tabaco de mascar", 1),
  gear("pe-de-cabra", "Pé de cabra", 8),
  gear("crucifixo-de-prata", "Crucifixo de prata", 60),
  gear("crucifixo-de-madeira", "Crucifixo de madeira", 8),
  gear("comida-seca", "Comida seca (1 dia)", 1, { uses: 1 }),
  gear("perfume-exotico", "Perfume exótico", 25),
  gear("pederneira", "Pederneira", 4),
  gear("gancho-de-escalar", "Gancho de escalar", 12),
  gear("martelo", "Martelo", 8),
  gear("corrente-pesada", "Corrente pesada (5 metros)", 10),
  gear("pregos-de-ferro", "Pregos de ferro (10)", 5, { uses: 10 }),
  gear("escada", "Escada", 7),
  gear("oleo-de-candeia", "Óleo de candeia (horas)", 5, { uses: { presencePlus: 6 } }),
  gear("banha", "Banha (5 refeições)", 5, { uses: 5 }),
  gear("grande-gancho-de-ferro", "Grande gancho de ferro", 9),
  gear("gazuas", "Gazuas", 5),
  gear("tira-de-magnesio", "Tira de magnésio", 4),
  gear("algemas", "Algemas", 10),
  gear("colchao", "Colchão", 3),
  gear("cutelo", "Cutelo", 15),
  gear("caixa-de-remedios", "Caixa de remédios", 15, { uses: { presencePlus: 4 } }),
  gear("lixa-de-metal", "Lixa de metal", 10),
  gear("espelho", "Espelho", 15),
  gear("focinheira", "Focinheira", 6),
  gear("laco", "Laço", 5),
  gear("lamparina-a-oleo", "Lamparina a óleo", 10),
  gear("veneno-negro", "Veneno negro", 20, { uses: 3, damage: { count: 1, sides: 6 }, check: { ability: "resistencia", dc: 14 } }),
  gear("veneno-vermelho", "Veneno vermelho", 20, { uses: 3, damage: { count: 1, sides: 10 }, check: { ability: "resistencia", dc: 12 } }),
  gear("corda", "Corda (10 metros)", 4),
  gear("pequeno-vagao", "Pequeno vagão", 25),
  gear("tenda", "Tenda", 12),
  gear("caixa-de-ferramentas", "Caixa de ferramentas", 20),
  gear("tocha", "Tocha", 2),
  gear("saco", "Saco (10 itens)", 3),
  gear("sal", "Sal", 4),
  gear("tesoura", "Tesoura", 9),
  // O livro só dá o valor de revenda (cerca de 50p), sem preço de compra.
  gear("pergaminho", "Pergaminho", null),
  gear("agulha-afiada", "Agulha afiada", 3),
  gear("odre", "Odre (4 dias de água)", 4, { uses: 4 }),
  gear("flechas", "Flechas (20)", 10, { uses: 20 }),
  gear("virotes", "Virotes (10)", 10, { uses: 10 }),
  gear("noite-no-hospicio", "Noite no hospício", 3),
  gear("bebida", "Bebida", 1),
  gear("refeicao-decente", "Refeição decente", 2),
  gear("cao-treinado", "Cão treinado", 25),
  gear("cao-selvagem", "Cão selvagem", 10),
  gear("cavalo", "Cavalo", 80),
  gear("mula", "Mula", 10),
  gear("rato-adestrado", "Rato adestrado", 8),
];

/** Preço que não cabe em um número só: faixa fechada; `roll` quando o livro manda rolar. */
export type ShopRange = { id: string; name: string; page: number; min: number; max: number; roll?: DiceSpec };

export const SHOP_RANGES: readonly ShopRange[] = [
  { id: "suborno-guarda", name: "Suborno de guarda", page: 25, min: 20, max: 40 },
  { id: "suborno-funcionario", name: "Suborno de funcionário", page: 25, min: 30, max: 60 },
  { id: "suborno-rale", name: "Suborno da ralé", page: 25, min: 5, max: 15 },
  { id: "corpo-preservado", name: "Corpo preservado", page: 25, min: 67, max: 72, roll: { count: 1, sides: 6, plus: 66 } },
];
