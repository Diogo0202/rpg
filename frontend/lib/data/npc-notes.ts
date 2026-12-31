import type { Db } from "./db.ts";

/** ATL-08: favoritos e versão pessoal de NPCs, e dossiês do narrador (RLS no banco). */

export function listNpcs(db: Db, campaignId: string) {
  return db.from("world_entities").select("id,name,body").eq("campaign_id", campaignId).eq("kind", "npc").order("name");
}

/** Só as linhas de quem está conectado, e só de NPCs que essa pessoa ainda pode ler. */
export function listNpcNotes(db: Db, campaignId: string) {
  return db.from("npc_personal_notes").select("entity_id,favorite,personal_name,personal_description,notes,version").eq("campaign_id", campaignId);
}

export function insertNpcNote(db: Db, note: { campaignId: string; entityId: string; favorite?: boolean; personal_name?: string; personal_description?: string; notes?: string }) {
  const { campaignId, entityId, ...values } = note;
  return db.from("npc_personal_notes").insert({ ...values, campaign_id: campaignId, entity_id: entityId }).select("entity_id");
}

export function setNpcFavorite(db: Db, entityId: string, favorite: boolean) {
  return db.from("npc_personal_notes").update({ favorite }).eq("entity_id", entityId).select("entity_id");
}

export function updateNpcNote(db: Db, entityId: string, version: number, patch: { personal_name: string; personal_description: string; notes: string }) {
  return db.from("npc_personal_notes").update(patch).eq("entity_id", entityId).eq("version", version).select("entity_id");
}

export function deleteNpcNote(db: Db, entityId: string) {
  return db.from("npc_personal_notes").delete().eq("entity_id", entityId).select("entity_id");
}

export function listDossiers(db: Db, campaignId: string) {
  return db.from("narrator_dossiers").select("id,title,version").eq("campaign_id", campaignId).order("created_at");
}

export function listDossierSections(db: Db, campaignId: string) {
  return db.from("narrator_dossier_sections").select("id,dossier_id,position,title,body,version").eq("campaign_id", campaignId).order("position");
}

export function createDossier(db: Db, campaignId: string, title: string) {
  return db.from("narrator_dossiers").insert({ campaign_id: campaignId, title }).select("id");
}

export function renameDossier(db: Db, dossierId: string, version: number, title: string) {
  return db.from("narrator_dossiers").update({ title }).eq("id", dossierId).eq("version", version).select("id");
}

export function deleteDossier(db: Db, dossierId: string, version: number) {
  return db.from("narrator_dossiers").delete().eq("id", dossierId).eq("version", version).select("id");
}

export function createDossierSection(db: Db, section: { campaignId: string; dossierId: string; title: string; body: string }) {
  return db.from("narrator_dossier_sections").insert({ campaign_id: section.campaignId, dossier_id: section.dossierId, title: section.title, body: section.body }).select("id");
}

export function updateDossierSection(db: Db, sectionId: string, version: number, patch: { title: string; body: string }) {
  return db.from("narrator_dossier_sections").update(patch).eq("id", sectionId).eq("version", version).select("id");
}

export function deleteDossierSection(db: Db, sectionId: string, version: number) {
  return db.from("narrator_dossier_sections").delete().eq("id", sectionId).eq("version", version).select("id");
}

/** Ordem completa e a versão lida: o banco recusa ordem parcial, repetida ou vencida. */
export function reorderDossierSections(db: Db, dossierId: string, version: number, sectionIds: string[]) {
  return db.rpc("reorder_dossier_sections", { p_dossier_id: dossierId, p_version: version, p_section_ids: sectionIds });
}
