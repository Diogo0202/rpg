import type { Db } from "./db.ts";

/** Imagens da campanha: narradores leem a tabela (procedência); jogadores usam a RPC da galeria. */

export const IMAGE_COLUMNS = "id,title,license,origin,shared,storage_path,mime,bytes,width,height,sha256,provider,model,prompt,params,author_id,created_at";

export function listImages(db: Db, campaignId: string) {
  return db.from("campaign_images").select(IMAGE_COLUMNS).eq("campaign_id", campaignId).order("created_at", { ascending: false });
}

export function listImagePaths(db: Db, campaignId: string, imageId: string) {
  return db.from("campaign_images").select("storage_path").eq("campaign_id", campaignId).eq("id", imageId).maybeSingle();
}

/** Só título, licença e visibilidade mudam; a procedência é fixa no banco. */
export function updateImage(db: Db, campaignId: string, imageId: string, patch: { title?: string; license?: string; shared?: boolean }) {
  return db.from("campaign_images").update(patch).eq("campaign_id", campaignId).eq("id", imageId).select("id").maybeSingle();
}

export function listSharedImages(db: Db, campaignId: string) {
  return db.rpc("list_shared_campaign_images", { p_campaign_id: campaignId });
}

export function listBackgroundMaps(db: Db, campaignId: string) {
  return db.from("maps").select("id,name,version,background_image_id").eq("campaign_id", campaignId).order("name");
}

/** Grava só na versão lida; `data` nulo indica que outra sessão mudou o mapa. */
export function setMapBackground(db: Db, campaignId: string, map: { id: string; version: number }, imageId: string | null) {
  return db.from("maps").update({ background_image_id: imageId })
    .eq("id", map.id).eq("campaign_id", campaignId).eq("version", map.version).select("id").maybeSingle();
}
