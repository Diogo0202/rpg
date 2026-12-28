/** Condições básicas e combinadas do Módulo Básico (3ª edição), páginas 18 a 20 do PDF, sem "Normal". */
export type MmCondition = {
  id: string;
  name: string;
  /** Condições básicas que formam esta. */
  includes: string[];
  /** Condições que esta sobrepõe. */
  replaces: string[];
  /** Id da animação em shared/condition-fx/catalog.ts, ou em MM_FX_PENDING até ser desenhada. */
  fx: string | null;
  page: number;
};

// Só estas têm desenho pronto; o id da condição coincide com o da animação.
const ANIMATED = new Set(["blinded", "dazed", "deafened", "paralyzed", "prone", "restrained"]);

const condition = (id: string, name: string, page: number, includes: string[] = [], replaces: string[] = []): MmCondition =>
  ({ id, name, includes, replaces, fx: id, page });

export const MM_CONDITIONS: readonly MmCondition[] = [
  condition("stunned", "Atordoado", 18, [], ["dazed"]),
  condition("compelled", "Compelido", 18),
  condition("controlled", "Controlado", 18, [], ["compelled"]),
  condition("debilitated", "Debilitado", 18, [], ["disabled", "weakened"]),
  condition("disabled", "Desabilitado", 18, [], ["impaired"]),
  condition("unaware", "Desatento", 18),
  condition("weakened", "Enfraquecido", 18),
  // Básica no livro, mas quem está Fatigado também está Impedido.
  condition("fatigued", "Fatigado", 18, ["hindered"]),
  condition("immobile", "Imóvel", 18, [], ["hindered"]),
  condition("hindered", "Impedido", 18),
  condition("defenseless", "Indefeso", 18, [], ["vulnerable"]),
  condition("impaired", "Prejudicado", 19),
  condition("dazed", "Tonto", 19),
  condition("transformed", "Transformado", 19),
  condition("vulnerable", "Vulnerável", 19),

  condition("staggered", "Abatido", 19, ["dazed", "hindered"]),
  condition("asleep", "Adormecido", 19, ["defenseless", "stunned", "unaware"]),
  condition("bound", "Amarrado", 19, ["defenseless", "immobile", "impaired"]),
  condition("prone", "Caído", 19, ["hindered"]),
  condition("blinded", "Cego", 19, ["hindered", "unaware", "vulnerable"]),
  condition("exhausted", "Exausto", 19, ["impaired", "hindered"]),
  condition("incapacitated", "Incapacitado", 19, ["defenseless", "stunned", "unaware"]),
  condition("dying", "Moribundo", 19, ["defenseless", "stunned", "unaware"]),
  condition("paralyzed", "Paralisado", 19, ["defenseless", "immobile", "stunned"]),
  condition("restrained", "Restrito", 19, ["hindered", "vulnerable"]),
  condition("deafened", "Surdo", 19),
  condition("surprised", "Surpreso", 20, ["stunned", "vulnerable"]),
  condition("entranced", "Transe", 20, ["stunned"]),
];

export const MM_FX_PENDING: readonly string[] = MM_CONDITIONS.map(({ id }) => id).filter((id) => !ANIMATED.has(id));
