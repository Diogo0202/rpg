import type { Db } from "./db.ts";

export type DemonKind = "evocacao" | "forma" | "ritual" | "pacto";

export type DemonReference = {
  key: string; kind: DemonKind; name: string; house: string | null; lore_field: string | null;
  required_rank: number | null; test: string | null; faith_cost: number | null; note: string;
  source_title: string; source_page: number;
};

export type DemonEntry = Omit<DemonReference, "key"> & { id: string; catalog_key: string | null; version: number };

export type DemonEntryInput = {
  name: string; house: string; lore_field: string; required_rank: string; test: string;
  faith_cost: string; note: string; source_title: string; source_page: string;
};

const SHARED = "id,catalog_key,name,lore_field,required_rank,test,faith_cost,source_title,source_page,version";

export function listDemonReference(db: Db) {
  return db.from("demon_reference_entries")
    .select("key,kind,name,house,lore_field,required_rank,test,faith_cost,note,source_title,source_page").order("position");
}

/** Evocações ficam na tabela usada pela ativação; o resto, na tabela própria. */
export async function listDemonEntries(db: Db, campaignId: string): Promise<DemonEntry[] | null> {
  const [evocations, others] = await Promise.all([
    db.from("demon_evocation_catalog").select(`${SHARED},note:verification_note`).eq("campaign_id", campaignId).order("name"),
    db.from("demon_campaign_entries").select(`${SHARED},kind,house,note`).eq("campaign_id", campaignId).order("name"),
  ]);
  if (evocations.error || others.error) return null;
  return [
    ...(evocations.data ?? []).map((row) => ({ ...(row as unknown as DemonEntry), kind: "evocacao" as const, house: null })),
    ...(others.data ?? []) as unknown as DemonEntry[],
  ];
}

export function importDemonReference(db: Db, campaignId: string, keys: string[] | null) {
  return db.rpc("import_demon_reference", { p_campaign_id: campaignId, p_keys: keys });
}

export function saveDemonEntry(db: Db, campaignId: string, kind: DemonKind,
  current: { id: string; version: number } | null, entry: DemonEntryInput) {
  return db.rpc("save_demon_entry", {
    p_campaign_id: campaignId, p_kind: kind, p_id: current?.id ?? null,
    p_expected_version: current?.version ?? null, p_data: entry,
  });
}

export function deleteDemonEntry(db: Db, campaignId: string, entry: { kind: DemonKind; id: string; version: number }) {
  return db.rpc("delete_demon_entry", {
    p_campaign_id: campaignId, p_kind: entry.kind, p_id: entry.id, p_expected_version: entry.version,
  });
}
