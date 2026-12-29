import type { Dice, DiceSpec, DieRoll } from "./contracts.ts";

/** Dados sorteados pelo aparelho. `random` devolve [0, 1); o padrão usa a fonte criptográfica. */
export function randomDice(random: () => number = secureRandom): Dice {
  const log: DieRoll[] = [];
  return { log, roll: (sides, label) => record(log, sides, Math.floor(random() * sides) + 1, label) };
}

/** Dados informados pela mesa ou por um teste, na ordem em que as regras pedem. */
export function fixedDice(values: readonly number[]): Dice {
  const log: DieRoll[] = [];
  let next = 0;
  return {
    log,
    roll(sides, label) {
      if (next >= values.length) throw new Error(`falta um valor para d${sides} (${label})`);
      return record(log, sides, values[next++], label);
    },
  };
}

function record(log: DieRoll[], sides: number, value: number, label: string): number {
  if (!Number.isInteger(value) || value < 1 || value > sides) throw new Error(`${value} não é face de d${sides} (${label})`);
  log.push({ sides, value, label });
  return value;
}

/** Soma os dados um a um, na ordem, e aplica multiplicador e soma. */
export function rollSpec(dice: Dice, spec: DiceSpec, label: string): number {
  let sum = 0;
  for (let index = 0; index < spec.count; index++) sum += dice.roll(spec.sides, label);
  return sum * (spec.times ?? 1) + (spec.plus ?? 0);
}

export function specText({ count, sides, times, plus }: DiceSpec): string {
  return `${count > 1 ? count : ""}d${sides}${times ? `×${times}` : ""}${plus ? (plus > 0 ? `+${plus}` : `−${-plus}`) : ""}`;
}

function secureRandom(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
}
