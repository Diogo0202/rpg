/**
 * Botões "Rolar" da criação guiada: um mapa por sistema, como em step-help.ts.
 * `random` devolve [0, 1); quem chama grava `values` pelo mesmo caminho da digitação manual.
 */

import { SHADOWLORDS_ATTRIBUTES, SHADOWLORDS_NAMES, SHADOWLORDS_OCCUPATIONS, SHADOWLORDS_ORIGINS } from "./shadowlords-creation-data.ts";
import { MORK_BORG_ROLLS } from "./mork-borg/creation-rolls.ts";
import type { CreationStep, FieldValue } from "./sheet-template.ts";

export type CreationRoll = {
  id: string;
  label: string;
  step: CreationStep;
  fields: string[];
  /** `values` é o rascunho da ficha: alguns sistemas rolam conforme a classe já escolhida. */
  roll(random: () => number, values?: Record<string, unknown>): { values: Record<string, FieldValue>; detail: string };
};

/** [0, 1) a partir do gerador criptográfico do navegador. */
export function cryptoRandom(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]! / 0x100000000;
}

const d6 = (random: () => number) => Math.floor(random() * 6) + 1;
const threeD6 = (random: () => number) => {
  const dice = [d6(random), d6(random), d6(random)];
  return { dice: dice.join("+"), total: dice[0]! + dice[1]! + dice[2]! };
};

/** d66 sobre uma lista de 36 nomes, ou de 18 entradas em pares (11-12, 13-14...). */
function d66<T>(random: () => number, list: readonly T[]): { code: string; item: T } {
  const tens = d6(random);
  const units = d6(random);
  return { code: `${tens}${units}`, item: list[Math.floor(((tens - 1) * 6 + units - 1) / (36 / list.length))]! };
}

function tableRoll(id: string, label: string, step: CreationStep, field: string, list: readonly string[]): CreationRoll {
  return {
    id, label, step, fields: [field],
    roll(random) {
      const { code, item } = d66(random, list);
      return { values: { [field]: item }, detail: `d66 ${code}: ${item}` };
    },
  };
}

const SHADOWLORDS_ROLLS: CreationRoll[] = [
  tableRoll("nome", "Rolar nome", "identity", "nome", SHADOWLORDS_NAMES),
  {
    id: "atributos", label: "Rolar atributos (3d6)", step: "attributes", fields: SHADOWLORDS_ATTRIBUTES.map(([id]) => id),
    roll(random) {
      const values: Record<string, FieldValue> = {};
      const lines = SHADOWLORDS_ATTRIBUTES.map(([id, label]) => {
        const { dice, total } = threeD6(random);
        values[id] = Math.max(9, total);
        return `${label} ${dice} = ${total}${total < 9 ? ", vira 9" : ""}`;
      });
      return { values, detail: lines.join("; ") };
    },
  },
  tableRoll("ocupacao", "Rolar ocupação", "skills", "ocupacao", SHADOWLORDS_OCCUPATIONS.map((item) => item.name)),
  tableRoll("origem", "Rolar origem", "skills", "origem", SHADOWLORDS_ORIGINS.map((item) => item.name)),
  {
    id: "moedas", label: "Rolar moedas (3d6)", step: "traits", fields: ["moedas"],
    roll(random) {
      const { dice, total } = threeD6(random);
      return { values: { moedas: total }, detail: `3d6: ${dice} = ${total} moedas` };
    },
  },
  {
    id: "pv", label: "Rolar PV (1d6+6)", step: "resources", fields: ["pv_dado"],
    roll(random) {
      const die = d6(random);
      return { values: { pv_dado: die + 6 }, detail: `1d6+6: ${die}+6 = ${die + 6}` };
    },
  },
];

export const CREATION_ROLLS_BY_SYSTEM: Record<string, CreationRoll[]> = {
  shadowlords: SHADOWLORDS_ROLLS,
  "mork-borg": MORK_BORG_ROLLS,
};

export function creationRolls(systemKey: string | null | undefined, step: string): CreationRoll[] {
  return (systemKey ? CREATION_ROLLS_BY_SYSTEM[systemKey] ?? [] : []).filter((item) => item.step === step);
}
