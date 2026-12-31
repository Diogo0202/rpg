import type { Db } from "./db.ts";

/** Links de leitura (COF-08). Toda a regra de acesso está nas funções do banco. */
export type ShareLink = { id: string; created_at: string; expires_at: string; access_count: number; last_access_at: string | null };

export function createSheetShareLink(db: Db, sheetId: string, hours: number) {
  return db.rpc("create_sheet_share_link", { p_sheet_id: sheetId, p_hours: hours });
}

export function listSheetShareLinks(db: Db, sheetId: string) {
  return db.rpc("list_sheet_share_links", { p_sheet_id: sheetId });
}

export function revokeSheetShareLink(db: Db, linkId: string) {
  return db.rpc("revoke_sheet_share_link", { p_link_id: linkId });
}

/** Leitura pública: única chamada deste arquivo que funciona sem conta. */
export function getSharedSheet(db: Db, token: string) {
  return db.rpc("get_shared_sheet", { p_token: token });
}
