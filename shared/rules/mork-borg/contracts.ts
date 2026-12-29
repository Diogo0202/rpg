/**
 * Contratos do MÖRK BORG. Só tipos: cada módulo desta pasta implementa um grupo daqui.
 * As funções são puras. Quem chama fornece o dado (`Dice`) e guarda o resultado.
 * Páginas citadas são as impressas no livro. "[nossa]" marca interpretação do projeto
 * (ver docs/superpowers/specs/2026-12-28-mork-borg-design.md).
 */

export type AbilityId = "agilidade" | "presenca" | "forca" | "resistencia";
/** Só o modificador, de -3 a +6 (p. 26 e 33). */
export type Abilities = Record<AbilityId, number>;
export type ClassId = "desertor" | "escoria" | "eremita" | "realeza" | "sacerdote" | "herbalista";
/** 0 nenhuma, 1 leve, 2 média, 3 pesada (p. 24). */
export type ArmorTier = 0 | 1 | 2 | 3;

export type DieRoll = { sides: number; value: number; label: string };
/** Fonte de dados. `roll` devolve um inteiro de 1 a `sides` e registra a rolagem em `log`. */
export type Dice = { roll(sides: number, label: string): number; readonly log: readonly DieRoll[] };

/** Quantidade de dados, lados, multiplicador e soma: 2d6x10 é { count: 2, sides: 6, times: 10 }. */
export type DiceSpec = { count: number; sides: number; times?: number; plus?: number };

// ---------------------------------------------------------------- catálogos

export type ClassData = {
  id: ClassId;
  /** Número na tabela d6 de classes (p. 46 a 56). */
  number: number;
  name: string;
  page: number;
  /** Soma aplicada ao total de 3d6 antes da conversão. Ausente = 0. */
  abilityRoll: Partial<Record<AbilityId, number>>;
  hpDie: number;
  silver: DiceSpec;
  omenDie: number;
  weaponDie: number;
  armorDie: number;
  /** Realeza rerrola armadura pesada (p. 53). */
  rerollsHeavyArmor: boolean;
  /** Desertor não lê pergaminhos (p. 47). */
  illiterate: boolean;
  /** Eremita começa com um pergaminho a mais (p. 51). */
  extraScroll: boolean;
  /** Sacerdote usa Poderes com armadura média (p. 55). */
  powersInMediumArmor: boolean;
  /** Quantas especialidades recebe na criação (Realeza: 2). */
  startingSpecialties: number;
  /** Somado à CD. `agilidade` vale para testes comuns, `defesa` só para defesa. */
  dc: { agilidade: number; defesa: number; presenca: number };
  specialties: readonly SpecialtyData[];
  /** Quantas origens a tabela tem e o dado dela. Os textos não entram no projeto. */
  origins: { die: number; page: number };
  /** Itens que a classe sempre recebe, fora da tabela (crucifixo do Sacerdote [nossa]). */
  alwaysGets: readonly string[];
  /** Ataque do próprio corpo: não ocupa carga nem quebra (mordida do Desertor, p. 46). */
  naturalWeapon?: WeaponData;
  /** Regras que o projeto decidiu porque o livro cala. */
  notes: readonly string[];
};

/** Nome e números que afetam rolagens; nunca a descrição do livro. */
export type SpecialtyData = {
  /** Slug único no sistema: "desertor-mascara-de-monstro". */
  id: string;
  number: number;
  name: string;
  page: number;
  /** Arma concedida, quando a especialidade é uma arma. */
  weapon?: WeaponData;
  /** Item comum que vem junto (gazuas da Escória, p. 48). */
  item?: string;
  /** Usos por dia ou por combate, quando o livro limita. */
  uses?: { per: "dia" | "combate"; count: number | DiceSpec };
  /** CD fixa de um teste ligado à especialidade. */
  check?: { ability: AbilityId; dc: number };
  /** Modificadores numéricos que o jogador aplica à mão, com rótulo curto redigido pelo projeto. */
  modifiers?: readonly { label: string; value: number }[];
};

export type DecoctionData = { number: number; name: string; page: number; check?: { ability: AbilityId; dc: number } };

export type WeaponData = {
  id: string;
  name: string;
  page: number;
  damage: DiceSpec;
  attack: "corpo" | "distancia";
  /** O livro não lista mãos: [nossa] montante, arcos e besta usam duas. */
  hands: 1 | 2;
  /** Preço em prata (p. 25); null = sem valor ou fora da loja. */
  price: number | null;
  /** Munição inicial somada à Presença (arco e besta: 10). */
  ammoBase?: number;
  /** CD fixa de ataque ou defesa com esta arma; entra no lugar de 12. */
  fixedDc?: { attack?: number; defense?: number };
};

export type ArmorData = {
  tier: ArmorTier;
  name: string;
  page: number;
  /** Lados do dado que reduz dano; 0 = nenhum. */
  reductionDie: 0 | 2 | 4 | 6;
  agilityDc: number;
  defenseDc: number;
  price: number | null;
};

export type GearData = {
  id: string;
  name: string;
  page: number;
  price: number | null;
  /** Doses ou usos: fixo, por dado, ou Presença + base. */
  uses?: number | DiceSpec | { presencePlus: number };
  damage?: DiceSpec;
  check?: { ability: AbilityId; dc: number };
  /** Quantidade sorteada (macacos d4, por exemplo). */
  quantity?: DiceSpec;
};

export type ScrollData = { id: string; kind: "sujo" | "sagrado"; number: number; name: string; page: number };

// ---------------------------------------------------------------- personagem

export type Item = {
  id: string;
  name: string;
  quantity: number;
  /** Doses, cargas ou munição restantes. */
  uses?: number;
  weapon?: WeaponData;
  /** Arma quebrada por Vexame não ataca. */
  broken?: boolean;
};

export type Character = {
  name: string;
  classId: ClassId | null;
  abilities: Abilities;
  hpMax: number;
  /** Pode ser negativo: 0 = Caído, negativo = morte (p. 28). */
  hp: number;
  omens: number;
  powersLeft: number;
  /** Grau comprado ou sorteado: manda na penalidade de CD e no teto do reparo. */
  armorOriginal: ArmorTier;
  /** Grau depois da avaria: manda na redução de dano. */
  armorCurrent: ArmorTier;
  shield: boolean;
  silver: number;
  foodDays: number;
  infected: boolean;
  /** Dias completos sem comida ou água. */
  hungryDays: number;
  /** Uma hora após falhar um Poder (p. 34). */
  dazed: boolean;
  scrolls: string[];
  specialties: string[];
  /** Número da origem na tabela da classe, sem o texto. */
  origin: number | null;
  items: Item[];
};

// ---------------------------------------------------------------- testes (checks.ts)

export type CheckKind = "agilidade" | "presenca" | "forca" | "resistencia" | "corpo" | "distancia" | "defesa" | "poder";
export type DcPart = { label: string; value: number };
export type DcBreakdown = { total: number; parts: DcPart[] };
export type CheckOptions = {
  /** CD base trocada pelo mestre ou por um item. Padrão: 12. */
  baseDc?: number;
  /** Presságio gasto antes da rolagem: CD -4. */
  omenLowersDc?: boolean;
  /** Outros ajustes, com rótulo. */
  extra?: readonly DcPart[];
};
export type CheckResult = {
  kind: CheckKind; natural: number; modifier: number; total: number; dc: DcBreakdown;
  success: boolean;
  /** 20 natural = Crítico; 1 natural = Vexame. */
  crit: boolean; fumble: boolean;
};

// ---------------------------------------------------------------- combate (combat.ts)

export type AttackOutcome = {
  check: CheckResult;
  /** Já dobrado no Crítico; 0 se errou. Antes da armadura do alvo. */
  damage: number;
  /** Crítico: a armadura do alvo cai um grau. */
  targetArmorDrops: boolean;
  /** Vexame: a arma quebra ou se perde. */
  weaponBreaks: boolean;
};
export type DefenseOutcome = {
  check: CheckResult;
  /** Dano que passou pela armadura e pelo escudo; 0 se defendeu. */
  damageTaken: number;
  reduction: { armor: number; shield: number };
  /** Crítico: um ataque extra. */
  extraAttack: boolean;
  character: Character;
};
export type BrokenResult = 
  | { die: 1; kind: "inconsciente"; turns: number; hpBack: number }
  | { die: 2; kind: "membro" | "olho"; turns: number; hpBack: number }
  | { die: 3; kind: "hemorragia"; hours: number; firstHourDc: 16; lastHourDc: 18 }
  | { die: 4; kind: "morte" };
export type HealthState = "vivo" | "caido" | "morto";

// ---------------------------------------------------------------- recursos (resources.ts)

export type PowerOutcome = {
  check: CheckResult | null;
  /** Por que nem rolou: sem usos, impedido por arma ou armadura, analfabeto. */
  blocked: "sem-usos" | "arma-de-duas-maos" | "armadura" | "analfabeto" | "sem-pergaminho" | null;
  success: boolean;
  hpLost: number;
  character: Character;
};
export type RestKind = "folego" | "noite";
export type RestOutcome = { healed: number; lost: number; omensRestored: number; character: Character };

// ---------------------------------------------------------------- evolução e mesa

export type AdvanceOutcome = {
  hp: { rolled: number; increased: number };
  loot: { die: number; kind: "nada" | "prata" | "sujo" | "sagrado"; silver: number; scrollId: string | null };
  abilities: Record<AbilityId, { die: number; before: number; after: number }>;
  character: Character;
};
export type CalendarDie = 100 | 20 | 10 | 6 | 2;
/** Estado da campanha, não da ficha. `active` guarda "3:5"; a sétima é sempre "7:7". */
export type MiseryCalendar = { die: CalendarDie; day: number; active: string[]; ended: boolean };
