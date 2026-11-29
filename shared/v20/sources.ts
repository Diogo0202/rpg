import catalog from "./catalog.json" with { type: "json" };

export const V20_BOOKS = catalog.sources;
export type BookChoice = { source_id: string; enabled: boolean; can_manage: boolean };
type Rpc = (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

export async function readBooks(rpc: Rpc, campaignId: string): Promise<BookChoice[]> {
  const { data, error } = await rpc("v20_books", { p_campaign_id: campaignId });
  if (error) throw new Error(error.message);
  if (!Array.isArray(data) || data.length === 0) throw new Error("A biblioteca desta campanha está indisponível.");
  return data as BookChoice[];
}

export async function setBook(rpc: Rpc, campaignId: string, sourceId: string, enabled: boolean) {
  const { error } = await rpc("v20_set_book", { p_campaign_id: campaignId, p_source_id: sourceId, p_enabled: enabled });
  if (error) throw new Error(error.message);
}
