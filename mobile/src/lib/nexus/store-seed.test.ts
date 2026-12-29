import { describe, expect, it } from "vitest";
import { MemoryCoordinator, MemorySyncStore, SyncEngine } from "@/lib/mobile-sync/index.ts";
import { creationChanges } from "./records";
import { sheetFromBackup } from "./sheets";
import { seedLocalDemoOnce } from "./store";
import { LOCAL_ACCOUNT_ID, LOCAL_CAMPAIGN_ID, LOCAL_ENTITY_FIELDS, LocalOnlyTransport } from "./config";

const device = "00000000-0000-4000-8000-000000000001";

describe("local demo startup", () => {
  it("seeds once when two provider initializations race on the same partition", async () => {
    const store = new MemorySyncStore(new MemoryCoordinator());
    const makeEngine = () => new SyncEngine({ accountId: LOCAL_ACCOUNT_ID, campaignId: LOCAL_CAMPAIGN_ID, deviceId: device, entityFields: LOCAL_ENTITY_FIELDS }, store, new LocalOnlyTransport());
    const first = makeEngine(), second = makeEngine();
    await Promise.all([seedLocalDemoOnce(first), seedLocalDemoOnce(second)]);
    const state = await first.readState();
    expect(state.outbox).toHaveLength(6);
    expect(state.outbox.filter((entry) => entry.mutation.action === "create")).toHaveLength(6);
  });

  it("accepts every field of a backup whose model is not built in", async () => {
    const engine = new SyncEngine({ accountId: LOCAL_ACCOUNT_ID, campaignId: LOCAL_CAMPAIGN_ID, deviceId: device, entityFields: LOCAL_ENTITY_FIELDS }, new MemorySyncStore(new MemoryCoordinator()), new LocalOnlyTransport());
    const field = { id: "nome", label: "Nome", kind: "text" as const, required: true, options: [], expression: null };
    const sheet = sheetFromBackup({ format: "rpg-nexus-sheet", format_version: 1, name: "Lia", template: { name: "Minha mesa", version: 1, fields: [field] }, values: { nome: "Lia" }, effects: [] });
    const changes = creationChanges(sheet as unknown as Parameters<typeof creationChanges>[0]);
    const mutation = await engine.enqueue({ entityType: "character_sheets", action: "create", changes });
    expect((await engine.getRecord("character_sheets", mutation.entity_id))?.data).toMatchObject({ template_schema: { name: "Minha mesa" } });
  });
});
