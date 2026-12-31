import type { Db } from "./db.ts";

/** Mapa narrativo. O narrador lê as tabelas; os demais, só a função filtrada no banco. */

export const NARRATIVE_TABLES = {
  map: "narrative_maps",
  region: "narrative_map_regions",
  route: "narrative_map_routes",
  blessing: "narrative_map_blessings",
  encounter: "narrative_map_encounters",
} as const;
type Target = keyof typeof NARRATIVE_TABLES;

export function playerView(db: Db, campaignId: string) {
  return db.rpc("narrative_map_player_view", { p_campaign: campaignId });
}

export function listRows(db: Db, target: Target, campaignId: string) {
  return db.from(NARRATIVE_TABLES[target]).select("*").eq("campaign_id", campaignId).order("updated_at");
}

export function insertRow(db: Db, target: Target, campaignId: string, values: Record<string, unknown>) {
  return db.from(NARRATIVE_TABLES[target]).insert({ ...values, campaign_id: campaignId }).select("id").single();
}

/** Sem linha na resposta, a versão mudou em outro lugar. */
export function updateRow(db: Db, target: Target, campaignId: string, id: string, version: number, values: Record<string, unknown>) {
  return db.from(NARRATIVE_TABLES[target]).update(values).eq("campaign_id", campaignId).eq("id", id).eq("version", version).select("id").maybeSingle();
}

export function deleteRow(db: Db, target: Target, campaignId: string, id: string, version: number) {
  return db.from(NARRATIVE_TABLES[target]).delete().eq("campaign_id", campaignId).eq("id", id).eq("version", version).select("id").maybeSingle();
}
