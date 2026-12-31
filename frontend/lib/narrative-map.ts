/** Formato do mapa narrativo na tela. A visão do jogador e a do narrador usam as mesmas chaves. */

export type NarrativeKind = "region" | "route" | "blessing" | "encounter";
type Row = { id: string; version?: number; revealed?: boolean; narrator_notes?: string };
export type NarrativeMap = Row & { title: string; summary: string; tension: number; tension_limit: number };
export type Region = Row & { name: string; description: string; x: number; y: number };
export type Route = Row & { from_region_id: string; to_region_id: string; label: string };
export type Blessing = Row & { name: string; description: string; effect: string; source: string };
export type Encounter = Row & {
  region_id: string; name: string; description: string; resolved: boolean;
  entity_id?: string | null; entity_name?: string | null; blessing_id: string | null; signal: string;
  /** Só o narrador recebe os quatro campos abaixo. */
  difficulty?: number | null; threat?: "baixo" | "médio" | "alto" | null; response?: string; consequence?: string;
};
export type NarrativeSnapshot = { map: NarrativeMap | null; regions: Region[]; routes: Route[]; blessings: Blessing[]; encounters: Encounter[] };

export const EMPTY_SNAPSHOT: NarrativeSnapshot = { map: null, regions: [], routes: [], blessings: [], encounters: [] };

export function normalizeSnapshot(raw: unknown): NarrativeSnapshot {
  const source = (raw ?? {}) as Partial<NarrativeSnapshot>;
  return {
    map: source.map ?? null,
    regions: (source.regions ?? []).map((region) => ({ ...region, x: Number(region.x), y: Number(region.y) }))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR") || a.id.localeCompare(b.id)),
    routes: source.routes ?? [],
    blessings: source.blessings ?? [],
    encounters: source.encounters ?? [],
  };
}

export function routeName(route: Route, regions: Region[]): string {
  const name = (id: string) => regions.find((region) => region.id === id)?.name ?? "região desconhecida";
  return `${name(route.from_region_id)} e ${name(route.to_region_id)}${route.label ? `: ${route.label}` : ""}`;
}

/** Próximo valor da tensão dentro de 0 e do limite da campanha. */
export function stepTension(map: Pick<NarrativeMap, "tension" | "tension_limit">, delta: number): number {
  return Math.min(map.tension_limit, Math.max(0, map.tension + delta));
}

/** Setas movem a seleção entre as regiões, na ordem da lista, com volta no fim. */
export function neighbourRegion(regions: Region[], currentId: string | null, key: string): string | null {
  const step = key === "ArrowRight" || key === "ArrowDown" ? 1 : key === "ArrowLeft" || key === "ArrowUp" ? -1 : 0;
  if (!step || !regions.length) return null;
  const index = regions.findIndex((region) => region.id === currentId);
  return regions[(index + step + regions.length) % regions.length].id;
}
