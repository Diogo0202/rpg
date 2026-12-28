/**
 * Custo, texto e releitura de poderes de M&M 3e (páginas do PDF do Módulo Básico).
 * O texto gravado na coleção é `Nome: Efeito 5 [Extra +1; Falha -1 em 3; Acurado fixo +1 x2] + Outro 2 (12)`.
 */
import { MM_EFFECTS, MM_MODIFIERS } from "./mm-power-data.ts";
import type { MmComponent, MmPickedModifier, MmPower, MmPowerResult } from "./mm-types.ts";

const ALTERNATE = { static: "Efeito Alternativo", dynamic: "Efeito Alternativo dinâmico" } as const;
const REMOVABLE = { removable: "Removível", easily: "Facilmente Removível" } as const;

const effectByName = (name: string) => MM_EFFECTS.find((effect) => effect.name === name);
const positive = (value: number) => Number.isInteger(value) && value >= 1;
const signed = (modifier: MmPickedModifier) => (modifier.kind === "flaw" ? -modifier.value : modifier.value);

export function emptyPower(): MmPower {
  return { name: "", components: [{ effect: "", ranks: 1, baseCost: 0, modifiers: [] }], alternate: null, removable: null };
}

/** p. 130: abaixo de 1 PP por graduação, 1 PP compra 2 graduações, depois 3; modificador parcial vale nas primeiras `ranks`. */
function componentCost({ ranks, baseCost, modifiers }: MmComponent): number {
  if (!positive(ranks)) return 0;
  const perRank = modifiers.filter((modifier) => modifier.mode === "perRank");
  const reach = (modifier: MmPickedModifier) => Math.max(0, Math.min(modifier.ranks ?? ranks, ranks));
  const edges = [...new Set([ranks, ...perRank.map(reach)])].filter((edge) => edge > 0).sort((a, b) => a - b);
  let total = 0;
  let from = 0;
  for (const edge of edges) {
    const net = perRank.filter((modifier) => reach(modifier) >= edge).reduce((sum, modifier) => sum + signed(modifier), baseCost);
    total += (edge - from) * (net >= 1 ? net : 1 / (2 - net));
    from = edge;
  }
  // A folga absorve o erro de ponto flutuante de somas como três terços.
  return Math.ceil(total - 1e-9);
}

function price(power: MmPower): { cost: number; fullCost: number } {
  const flats = power.components.flatMap((component) => component.modifiers).filter((modifier) => modifier.mode === "flat");
  const sum = power.components.reduce((total, component) => total + componentCost(component), 0)
    + flats.reduce((total, modifier) => total + signed(modifier) * (modifier.ranks ?? 1), 0);
  // p. 131: valores fixos entram depois e não baixam o poder de 1 PP.
  let fullCost = Math.max(1, sum);
  // p. 145: Removível incide sobre o custo já com extras e falhas. Contam só os blocos completos de 5,
  // como nas fichas prontas (p. 41 e 43); o exemplo da p. 146 arredonda para cima e diverge delas.
  if (power.removable) fullCost -= Math.floor(fullCost / 5) * (power.removable === "easily" ? 2 : 1);
  // p. 135: Efeito Alternativo paga 1 PP, ou 2 se dinâmico.
  const cost = power.alternate ? (power.alternate === "dynamic" ? 2 : 1) : fullCost;
  return { cost, fullCost };
}

function formatModifier(modifier: MmPickedModifier): string {
  const sign = modifier.kind === "flaw" ? "-" : "+";
  const flat = modifier.mode === "flat";
  const ranks = modifier.ranks === undefined ? "" : flat ? ` x${modifier.ranks}` : ` em ${modifier.ranks}`;
  return `${modifier.name}${flat ? " fixo" : ""} ${sign}${modifier.value}${ranks}`;
}

function formatComponent({ effect, ranks, baseCost, modifiers }: MmComponent): string {
  const costs = effectByName(effect)?.costs;
  // O custo base só aparece quando o nome do efeito não basta para recuperá-lo.
  const base = costs?.length === 1 && costs[0] === baseCost ? "" : ` base ${baseCost}`;
  const list = modifiers.length ? ` [${modifiers.map(formatModifier).join("; ")}]` : "";
  return `${effect} ${ranks}${base}${list}`;
}

export function formatPower(power: MmPower): string {
  const flags = [power.alternate && ALTERNATE[power.alternate], power.removable && REMOVABLE[power.removable]]
    .filter(Boolean).map((flag) => ` | ${flag}`).join("");
  // "•" mudaria a contagem de itemPoints.
  return `${power.name.replaceAll("•", "·")}: ${power.components.map(formatComponent).join(" + ")}${flags} (${price(power).cost})`;
}

function parseModifier(text: string): MmPickedModifier | null {
  const match = /^(.+?)( fixo)? ([+-])(\d+)(?: em (\d+)| x(\d+))?$/.exec(text);
  if (!match) return null;
  const [, name, flat, sign, value, partial, own] = match;
  const ranks = flat ? own : partial;
  return { name, kind: sign === "-" ? "flaw" : "extra", mode: flat ? "flat" : "perRank", value: Number(value), ...(ranks === undefined ? {} : { ranks: Number(ranks) }) };
}

function parseComponent(text: string): MmComponent | null {
  const match = /^(.*?) (\d+)(?: base (\d+))?(?: \[(.*)\])?$/.exec(text);
  if (!match) return null;
  const [, effect, ranks, base, list] = match;
  const baseCost = base === undefined ? effectByName(effect)?.costs[0] : Number(base);
  const modifiers = list === undefined ? [] : list.split("; ").map(parseModifier);
  if (baseCost === undefined || modifiers.includes(null)) return null;
  return { effect, ranks: Number(ranks), baseCost, modifiers: modifiers as MmPickedModifier[] };
}

/** Inverso de formatPower; qualquer outro texto devolve null. */
export function parsePower(item: string): MmPower | null {
  // O nome é livre, então o corte é no último ": " (o resto do texto não o contém).
  const match = /^([\s\S]*): (.*) \(\d+\)$/.exec(item);
  if (!match) return null;
  const [body, ...flags] = match[2].split(" | ");
  const components = body.split(" + ").map(parseComponent);
  if (components.includes(null)) return null;
  const power: MmPower = {
    name: match[1],
    components: components as MmComponent[],
    alternate: flags.includes(ALTERNATE.dynamic) ? "dynamic" : flags.includes(ALTERNATE.static) ? "static" : null,
    removable: flags.includes(REMOVABLE.easily) ? "easily" : flags.includes(REMOVABLE.removable) ? "removable" : null,
  };
  return formatPower(power) === item ? power : null;
}

export function powerCost(power: MmPower): MmPowerResult {
  const problems: string[] = [];
  if (!power.name.trim()) problems.push("Dê um nome ao poder.");
  if (power.name.includes("•")) problems.push("O nome não pode ter o caractere •.");
  if (!power.components.length) problems.push("Escolha pelo menos um efeito.");
  for (const component of power.components) {
    const effect = effectByName(component.effect);
    const label = component.effect || "sem nome";
    if (!effect) problems.push(`Efeito desconhecido: ${label}.`);
    else if (!effect.costs.includes(component.baseCost)) problems.push(`Custo base fora da tabela em ${label}.`);
    if (!positive(component.ranks) || (effect?.maxRank !== undefined && component.ranks > effect.maxRank)) problems.push(`Graduação inválida em ${label}.`);
    for (const modifier of component.modifiers) {
      const entry = MM_MODIFIERS.find((item) => item.name === modifier.name && item.kind === modifier.kind);
      const values = modifier.mode === "flat" ? entry?.flat : entry?.perRank;
      if (!values?.includes(modifier.value)) problems.push(`Valor de modificador fora da tabela: ${modifier.name}.`);
      if (modifier.ranks === undefined) continue;
      if (!positive(modifier.ranks) || (modifier.mode === "flat" && modifier.ranks > 1 && entry && !entry.ranked)) problems.push(`Graduação inválida em ${modifier.name}.`);
      // p. 130 e 140: o parcial e a falha fixa não passam da graduação do efeito.
      else if (modifier.ranks > component.ranks && (modifier.mode === "perRank" || modifier.kind === "flaw")) {
        problems.push(`${modifier.name} passa da graduação de ${label}.`);
      }
    }
  }
  const result = price(power);
  if (result.cost > 99) problems.push("O custo passa de 99 PP; divida o poder.");
  if (formatPower(power).length > 300) problems.push("O texto do poder passa de 300 caracteres.");
  return { ...result, problems };
}
