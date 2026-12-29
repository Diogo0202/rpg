/** Contratos de Mutantes & Malfeitores 3ª edição, comuns à web, ao celular e aos testes. */
export const MM_SYSTEM_KEY = "mutantes-malfeitores";
export const MM_LABEL = "Mutantes & Malfeitores";

/** Custo por graduação de um efeito, extra ou falha; `flat` é valor fixo em PP, cobrado uma vez (ou por graduação própria). */
export type MmEffect = {
  name: string;
  /** PP por graduação. Efeitos de custo variável listam as opções. */
  costs: number[];
  action: string; range: string; duration: string; resistance?: string;
  /** Página do PDF do Módulo Básico. */
  page: number;
  /** Teto de graduações, quando o livro fixa um. */
  maxRank?: number;
};
export type MmModifier = {
  name: string;
  kind: "extra" | "flaw";
  /** Valores aceitos, sempre positivos; o sinal vem de `kind`. */
  perRank?: number[];
  flat?: number[];
  /** O valor fixo é cobrado por graduação do próprio modificador (Acurado 4). */
  ranked?: boolean;
  page: number;
};

export type MmPickedModifier = {
  name: string;
  kind: "extra" | "flaw";
  mode: "perRank" | "flat";
  value: number;
  /** Graduações do modificador fixo, ou graduações do efeito a que um modificador por graduação se aplica (parcial). */
  ranks?: number;
};
export type MmComponent = { effect: string; ranks: number; baseCost: number; modifiers: MmPickedModifier[] };
/** Um poder: um ou mais efeitos ligados. */
export type MmPower = {
  name: string;
  components: MmComponent[];
  /** Efeito Alternativo: custa 1 PP (estático) ou 2 PP (dinâmico) em vez do próprio custo. */
  alternate?: "static" | "dynamic" | null;
  /** Reduz 1 ou 2 PP a cada 5 PP do total. */
  removable?: "removable" | "easily" | null;
};
export type MmPowerResult = { cost: number; fullCost: number; problems: string[] };

/** Respostas de /api/v1/system-rolls/mutantes-malfeitores/*, iguais no cálculo local do celular. */
export type MmDegree = { success: boolean; degrees: number };
export type MmCheckResult = MmDegree & {
  kind: "check"; d20: number; routine: boolean; hero_point: boolean; bonus: number; circumstance: number;
  total: number; dc: number; natural_20: boolean; verdict: string;
};
export type MmAttackResult = {
  kind: "attack"; d20: number; routine: boolean; bonus: number; circumstance: number; total: number; defense: number;
  hit: boolean; critical: boolean; rank: number; resistance_dc: number | null; verdict: string;
};
export type MmResistanceResult = MmDegree & {
  kind: "resistance"; effect: "damage" | "affliction" | "other"; d20: number; hero_point: boolean; bonus: number; penalty: number;
  total: number; dc: number; natural_20: boolean; minion: boolean; toughness_penalty_added: number; conditions: string[]; verdict: string;
};
export type MmRollResult = MmCheckResult | MmAttackResult | MmResistanceResult;
