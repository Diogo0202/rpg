// Calendário de Nechrubel (p. 16 e 17). Só número de salmo e versículo, nunca o texto.
import type { CalendarDie, Dice, MiseryCalendar } from "./contracts.ts";

export const MISERY_LIMIT = 7;
const LAST_MISERY = "7:7";

export function newCalendar(die: CalendarDie): MiseryCalendar {
  return { die, day: 0, active: [], ended: false };
}

/**
 * Um amanhecer. Dados: o do calendário; com 1, d6 (salmo) e d6 (versículo),
 * repetindo o par enquanto sair Miséria já ativa. A sétima não rola o par.
 */
export function dawn(dice: Dice, calendar: MiseryCalendar): { calendar: MiseryCalendar; roll: number; misery: string | null } {
  if (calendar.ended) throw new Error("o calendário terminou: a sétima Miséria já ocorreu");
  const roll = dice.roll(calendar.die, "calendário");
  let misery: string | null = null;
  if (roll === 1) misery = calendar.active.length === MISERY_LIMIT - 1 ? LAST_MISERY : rollMisery(dice, calendar.active);
  const active = misery ? [...calendar.active, misery] : [...calendar.active];
  return {
    calendar: { ...calendar, day: calendar.day + 1, active, ended: active.length >= MISERY_LIMIT },
    roll,
    misery,
  };
}

/** Correção do mestre: retira a última Miséria e mantém o dia. */
export function undoLastMisery(calendar: MiseryCalendar): MiseryCalendar {
  return { ...calendar, active: calendar.active.slice(0, -1), ended: false };
}

function rollMisery(dice: Dice, active: readonly string[]): string {
  let misery: string;
  do misery = `${dice.roll(6, "salmo")}:${dice.roll(6, "versículo")}`;
  while (active.includes(misery));
  return misery;
}

/** Lê um calendário guardado como JSON; texto ausente ou estragado vira `null`. */
export function readCalendar(text: string | null): MiseryCalendar | null {
  try {
    const value = JSON.parse(text ?? "null") as Partial<MiseryCalendar> | null;
    if (!value || ![100, 20, 10, 6, 2].includes(value.die as number) || !Number.isInteger(value.day) || value.day! < 0) return null;
    if (!Array.isArray(value.active) || value.active.length > MISERY_LIMIT || !value.active.every((item) => /^[1-7]:[1-7]$/.test(item))) return null;
    return { die: value.die as CalendarDie, day: value.day!, active: [...value.active], ended: value.active.length === MISERY_LIMIT };
  } catch { return null; }
}
