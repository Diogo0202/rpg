import type { Dice, ScrollData } from "./contracts.ts";

function table(kind: ScrollData["kind"], names: readonly string[]): ScrollData[] {
  return names.map((name, index) => ({ id: `${kind}-${index + 1}`, kind, number: index + 1, name, page: 35 }));
}

/** Os dez sujos e depois os dez sagrados, cada grupo na ordem do d10 (p. 35). */
export const SCROLLS: readonly ScrollData[] = [
  ...table("sujo", [
    "Palmeiras Abrem o Portão do Sul",
    "Língua de Eris",
    "Te-le-ci-ne-se",
    "Levitação de Fogo-Luzia",
    "Demônio de Capilares",
    "Nove Signos Violeta Desatam a Tempestade",
    "Metzhuotl Cega Teu Olho",
    "Psicopompo Pútrido",
    "Pálpebras Cegam a Mente",
    "Morte",
  ]),
  ...table("sagrado", [
    "Graça de um Santo Morto",
    "Graça para um Pecador",
    "Sussurros Pelo Portão",
    "Égide do Pesar",
    "Destino Falho",
    "Fala Bestial",
    "Falsa Manhã / Carruagem da Noite",
    "Passo Hermético",
    "Lampejo Devorador de Roskoe",
    "Sintaxe Enoquiana",
  ]),
];

export function scrollById(id: string): ScrollData | null {
  return SCROLLS.find((scroll) => scroll.id === id) ?? null;
}

/** Ordem dos dados: d2 só quando `kind` falta (1 = sujo, 2 = sagrado), depois d10. */
export function rollScroll(dice: Dice, kind?: ScrollData["kind"]): ScrollData {
  const chosen = kind ?? (dice.roll(2, "tipo de pergaminho") === 1 ? "sujo" : "sagrado");
  const number = dice.roll(10, `pergaminho ${chosen}`);
  return SCROLLS[(chosen === "sujo" ? 0 : 10) + number - 1];
}
