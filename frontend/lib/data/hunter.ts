import type { Db } from "./db.ts";

/** Células de Caçador e o estado de Desespero calculado no banco. */

export function hunterSheetState(db: Db, sheetId: string) {
  return db.rpc("hunter_sheet_state", { p_sheet_id: sheetId });
}

/**
 * `notes` e `threat` são campos calculados (migration 20270115100000): só dono e mestres recebem valor,
 * os demais recebem nulo. A gravação deles passa pelas funções do banco, que conferem a versão.
 */
export function listCells(db: Db, campaignId: string) {
  return db.from("hunter_cells").select("id,name,danger,desperation,notes,version").eq("campaign_id", campaignId).order("name");
}

export function listCellMembers(db: Db, campaignId: string) {
  return db.from("hunter_cell_members").select("cell_id,sheet_id,role").eq("campaign_id", campaignId);
}

export function listCellTargets(db: Db, campaignId: string) {
  return db.from("hunter_cell_targets").select("id,cell_id,name,kind,status,threat,notes,updated_at").eq("campaign_id", campaignId).order("threat", { ascending: false }).order("name");
}

export function listCellBonds(db: Db, campaignId: string) {
  return db.from("hunter_cell_bonds").select("id,cell_id,from_sheet_id,to_sheet_id,to_target_id,kind,description").eq("campaign_id", campaignId);
}

/** Nomes públicos das fichas, visíveis a todos os membros da campanha. */
export function listPublicSheetNames(db: Db, campaignId: string) {
  return db.from("party_status_public").select("id,name").eq("campaign_id", campaignId).order("name");
}

export function createCell(db: Db, campaignId: string, name: string) {
  return db.from("hunter_cells").insert({ campaign_id: campaignId, name });
}

/**
 * As alterações abaixo devolvem as linhas tocadas. Lista vazia quer dizer que outra gravação mudou ou
 * removeu o registro depois da leitura (ou que o banco recusou a pessoa).
 */
export function updateCell(db: Db, cell: { id: string; version: number }, patch: { name?: string; danger?: number; desperation?: number; notes?: string }) {
  return db.rpc("save_hunter_cell", { p_cell_id: cell.id, p_version: cell.version, p_patch: patch });
}

export function deleteCell(db: Db, cell: { id: string; version: number }) {
  return db.from("hunter_cells").delete().eq("id", cell.id).eq("version", cell.version).select("id");
}

export function addCellMember(db: Db, member: { cellId: string; campaignId: string; sheetId: string; role: string }) {
  return db.from("hunter_cell_members").insert({ cell_id: member.cellId, campaign_id: member.campaignId, sheet_id: member.sheetId, role: member.role });
}

export function removeCellMember(db: Db, cellId: string, sheetId: string) {
  return db.from("hunter_cell_members").delete().eq("cell_id", cellId).eq("sheet_id", sheetId).select("sheet_id");
}

export function updateCellMemberRole(db: Db, cellId: string, sheetId: string, previousRole: string, role: string) {
  return db.from("hunter_cell_members").update({ role }).eq("cell_id", cellId).eq("sheet_id", sheetId).eq("role", previousRole).select("sheet_id");
}

export function addCellTarget(db: Db, target: { cellId: string; name: string; kind: string; threat: number; notes: string }) {
  return db.rpc("add_hunter_target", { p_cell_id: target.cellId, p_name: target.name, p_kind: target.kind, p_threat: target.threat, p_notes: target.notes });
}

export function setCellTargetStatus(db: Db, targetId: string, status: string) {
  return db.from("hunter_cell_targets").update({ status }).eq("id", targetId).select("id");
}

/** `updated_at` lido na abertura do formulário funciona como versão do alvo. */
export function updateCellTarget(db: Db, target: { id: string; updated_at: string }, patch: { name: string; kind: string; threat: number; notes: string }) {
  return db.rpc("save_hunter_target", { p_target_id: target.id, p_updated_at: target.updated_at, p_name: patch.name, p_kind: patch.kind, p_threat: patch.threat, p_notes: patch.notes });
}

export function removeCellTarget(db: Db, targetId: string) {
  return db.from("hunter_cell_targets").delete().eq("id", targetId).select("id");
}

/** O vínculo aponta para outra ficha ou para um alvo, nunca para os dois. */
export function addCellBond(db: Db, bond: {
  cellId: string; campaignId: string; fromSheetId: string; kind: string; description: string; toSheetId: string | null; toTargetId: string | null;
}) {
  return db.from("hunter_cell_bonds").insert({
    cell_id: bond.cellId, campaign_id: bond.campaignId, from_sheet_id: bond.fromSheetId, kind: bond.kind, description: bond.description,
    to_sheet_id: bond.toSheetId, to_target_id: bond.toTargetId,
  });
}

export function updateCellBond(db: Db, bond: { id: string; kind: string; description: string }, patch: { kind: string; description: string }) {
  return db.from("hunter_cell_bonds").update(patch).eq("id", bond.id).eq("kind", bond.kind).eq("description", bond.description).select("id");
}

export function removeCellBond(db: Db, bondId: string) {
  return db.from("hunter_cell_bonds").delete().eq("id", bondId).select("id");
}
