import type { Db } from "./db.ts";

/** Ritos da campanha e favoritos de O Um Anel. A RLS decide quem lê e quem grava. */

const RITE_COLUMNS = "id,campaign_id,name,discipline,test,effect,cost,source,version";

export type CampaignRiteInput = { name: string; discipline: string; test: string; effect: string; cost: string; source: string };

export function listCampaignRites(db: Db, campaignId: string) {
  return db.from("one_ring_campaign_rites").select(RITE_COLUMNS).eq("campaign_id", campaignId).order("name");
}

export function insertCampaignRite(db: Db, campaignId: string, rite: CampaignRiteInput) {
  return db.from("one_ring_campaign_rites").insert({ ...rite, campaign_id: campaignId }).select(RITE_COLUMNS).single();
}

/** Sem linha na resposta, outra gravação mudou a versão: a tela trata como conflito. */
export function updateCampaignRite(db: Db, campaignId: string, riteId: string, version: number, rite: CampaignRiteInput) {
  return db.from("one_ring_campaign_rites").update(rite).eq("campaign_id", campaignId).eq("id", riteId).eq("version", version).select(RITE_COLUMNS).maybeSingle();
}

export function deleteCampaignRite(db: Db, campaignId: string, riteId: string, version: number) {
  return db.from("one_ring_campaign_rites").delete().eq("campaign_id", campaignId).eq("id", riteId).eq("version", version).select("id").maybeSingle();
}

export function listRiteFavorites(db: Db, campaignId: string) {
  return db.from("one_ring_rite_favorites").select("catalog_rite_id,campaign_rite_id").eq("campaign_id", campaignId);
}

/** `key` vem de shared/one-ring/rites.ts: "catalogo:<id>" ou "campanha:<uuid>". */
function favoriteColumn(key: string): { column: "catalog_rite_id" | "campaign_rite_id"; value: string } {
  const [kind, value] = key.split(":");
  if (kind === "catalogo" && value) return { column: "catalog_rite_id", value };
  if (kind === "campanha" && value) return { column: "campaign_rite_id", value };
  throw new Error("Rito desconhecido.");
}

export function addRiteFavorite(db: Db, campaignId: string, key: string) {
  const { column, value } = favoriteColumn(key);
  return db.from("one_ring_rite_favorites").insert({ campaign_id: campaignId, [column]: value });
}

export function removeRiteFavorite(db: Db, campaignId: string, key: string) {
  const { column, value } = favoriteColumn(key);
  return db.from("one_ring_rite_favorites").delete().eq("campaign_id", campaignId).eq(column, value);
}
