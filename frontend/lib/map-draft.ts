/** O que mudou entre duas versões de um mapa, em frases, para a pessoa decidir o que perder. */

import type { MapDocumentV2 } from "./map-document.ts";

export type MapDraftState = {
  document: MapDocumentV2;
  name: string;
  shared: boolean;
  backgroundId: string | null;
};

type Item = { id: string };

function count(total: number, one: string, many: string): string[] {
  return total ? [`${total} ${total === 1 ? one : many}`] : [];
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function compare<T extends Item>(from: readonly T[], to: readonly T[]) {
  const before = new Map(from.map((item) => [item.id, item]));
  const after = new Set(to.map((item) => item.id));
  return {
    added: to.filter((item) => !before.has(item.id)),
    removed: from.filter((item) => !after.has(item.id)),
    changed: to.flatMap((item) => {
      const old = before.get(item.id);
      return old && !same(old, item) ? [{ old, item }] : [];
    }),
  };
}

export function describeMapChanges(from: MapDraftState, to: MapDraftState): string[] {
  const structures = compare(from.document.structures, to.document.structures);
  const pins = compare(from.document.pins, to.document.pins);
  const moved = pins.changed.filter(({ old, item }) => old.x !== item.x || old.y !== item.y).length;
  const a = from.document, b = to.document;
  return [
    ...count(structures.added.length, "estrutura criada", "estruturas criadas"),
    ...count(structures.removed.length, "estrutura apagada", "estruturas apagadas"),
    ...count(structures.changed.length, "estrutura alterada", "estruturas alteradas"),
    ...count(pins.added.length, "pin criado", "pins criados"),
    ...count(pins.removed.length, "pin apagado", "pins apagados"),
    ...count(moved, "pin movido", "pins movidos"),
    ...count(pins.changed.length - moved, "pin editado", "pins editados"),
    ...(same(a.fog, b.fog) ? [] : ["névoa alterada"]),
    ...(same(a.terrain, b.terrain) ? [] : ["terreno alterado"]),
    ...(a.background === b.background ? [] : ["chão de fundo trocado"]),
    ...(same(a.grid, b.grid) ? [] : ["grade alterada"]),
    ...(a.system_key === b.system_key ? [] : ["sistema e tema trocados"]),
    ...(from.name === to.name ? [] : ["nome trocado"]),
    ...(from.shared === to.shared ? [] : ["compartilhamento com os jogadores alterado"]),
    ...(from.backgroundId === to.backgroundId ? [] : [to.backgroundId ? "imagem de fundo trocada" : "imagem de fundo retirada"]),
  ];
}

/** Do que a outra sessão mudou em `remote`, o que deixa de existir ao gravar `mine`. */
export function describeOverwritten(base: MapDraftState, remote: MapDraftState, mine: MapDraftState): string[] {
  const value = <T>(before: T, theirs: T, ours: T): T => !same(before, theirs) && !same(theirs, ours) ? theirs : before;
  function items<T extends Item>(before: readonly T[], theirs: readonly T[], ours: readonly T[]): T[] {
    const find = (list: readonly T[], id: string) => list.find((item) => item.id === id);
    const ids = new Set([...before, ...theirs].map((item) => item.id));
    return [...ids].flatMap((id) => value(find(before, id), find(theirs, id), find(ours, id)) ?? []);
  }
  const [a, b, c] = [base.document, remote.document, mine.document];
  return describeMapChanges(base, {
    document: {
      ...a,
      structures: items(a.structures, b.structures, c.structures),
      pins: items(a.pins, b.pins, c.pins),
      fog: value(a.fog, b.fog, c.fog),
      terrain: value(a.terrain, b.terrain, c.terrain),
      background: value(a.background, b.background, c.background),
      grid: value(a.grid, b.grid, c.grid),
      system_key: value(a.system_key, b.system_key, c.system_key),
    },
    name: value(base.name, remote.name, mine.name),
    shared: value(base.shared, remote.shared, mine.shared),
    backgroundId: value(base.backgroundId, remote.backgroundId, mine.backgroundId),
  });
}
