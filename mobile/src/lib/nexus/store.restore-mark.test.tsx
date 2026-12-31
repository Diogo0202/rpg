import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NexusProvider, useNexus } from "./store";

// FIC-17: a marca de restauração entra na operação enfileirada somente quando o servidor a anuncia.
const harness = vi.hoisted(() => ({
  fields: [] as string[],
  store: null as unknown,
  // Um cliente só: o provider refaz os efeitos quando o objeto muda.
  auth: { auth: {
    getSession: async () => ({ data: { session: { user: { id: "alice" } } }, error: null }),
    refreshSession: async () => undefined,
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
  } },
  campaign: { id: "11111111-1111-4111-8111-111111111111", owner_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Mesa", description: null },
}));
const caps = () => ({
  protocol_version: 1, campaign_id: harness.campaign.id, role: "owner",
  entity_fields: { character_sheets: harness.fields },
});

vi.mock("@/lib/nexus/auth", () => ({
  accessTokenProvider: () => async () => "token",
  getSupabaseAuth: () => harness.auth,
  getSupabaseConfigProblem: () => null,
}));
vi.mock("@/lib/nexus/prefs", () => ({
  prefGet: async (key: string) => {
    if (key.startsWith("nexus-cached-campaigns-v1:alice")) return [harness.campaign];
    if (key.startsWith("nexus-selected-campaign-v1:alice")) return harness.campaign.id;
    if (key.startsWith("nexus-cached-capabilities-v1:alice:")) return caps();
    return undefined;
  },
  prefSet: async () => undefined,
}));
// O sync automático abre um canal de tempo real, que este teste não precisa.
vi.mock("./use-auto-sync", () => ({ useAutoSync: () => undefined }));
vi.mock("@/lib/nexus/seed", () => ({ seedDemo: vi.fn(async () => undefined) }));
vi.mock("@/lib/mobile-sync/index.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/mobile-sync/index.ts")>();
  return { ...actual, openSyncStore: () => harness.store };
});

let nexus: ReturnType<typeof useNexus>;
function Probe() { nexus = useNexus(); return null; }

async function queued(fields: string[], restore: boolean) {
  const actual = await import("@/lib/mobile-sync/index.ts");
  const memory = new actual.MemorySyncStore(new actual.MemoryCoordinator());
  harness.store = Object.assign(memory, { getOrCreateDeviceId: async () => "22222222-2222-4222-8222-222222222222" });
  harness.fields = fields;
  render(<NexusProvider><Probe /></NexusProvider>);
  await waitFor(() => expect(nexus.mode).toBe("connected"));
  await act(async () => {
    await nexus.create("character_sheets", { template_id: "33333333-3333-4333-8333-333333333333", name: "Lia", values: {} }, { restore });
  });
  const [entry] = (await nexus.engine!.readState()).outbox;
  return Object.fromEntries(entry!.mutation.changes.map((change) => [change.path.join("."), change.after]));
}

afterEach(cleanup);

describe("marca de restauração na fila", () => {
  it("acompanha a criação pedida como restauração pelo mestre", async () => {
    const changes = await queued(["name", "restore", "template_id", "values"], true);
    expect(changes.restore).toEqual({ exists: true, value: true });
  });
  it("fica de fora quando o servidor não a anuncia (jogador ou servidor antigo)", async () => {
    expect(await queued(["name", "template_id", "values"], true)).not.toHaveProperty("restore");
  });
  it("cria a ficha com a lista de condições vazia só quando o servidor a recebe", async () => {
    expect((await queued(["effects", "name", "template_id", "values"], false)).effects).toEqual({ exists: true, value: [] });
    cleanup();
    expect(await queued(["name", "template_id", "values"], false)).not.toHaveProperty("effects");
  });
  it("fica de fora da criação comum", async () => {
    expect(await queued(["name", "restore", "template_id", "values"], false)).not.toHaveProperty("restore");
  });
});

// SIS-04, revisão do lote 3: a gravação de um formulário confere o valor que ele tinha como atual.
describe("gravação a partir de um formulário desatualizado", () => {
  it("recusa o campo mudado por outra escrita e não toca no que não foi editado", async () => {
    await queued(["name", "template_id", "values"], false);
    const id = (await nexus.engine!.readState()).outbox[0]!.mutation.entity_id;
    const sheet = () => nexus.engine!.getRecord("character_sheets", id);
    await act(async () => { await nexus.update("character_sheets", id, [{ path: ["values"], value: { lema: "novo", nota: "" } }]); });

    await act(async () => {
      await expect(nexus.update("character_sheets", id, [{ path: ["values"], value: { lema: "meu" }, from: { lema: "velho" } }])).rejects.toThrow("O registro mudou");
    });
    expect((await sheet())!.data.values).toEqual({ lema: "novo", nota: "" });

    // O formulário ainda mostrava o lema antigo, sem edição: só a anotação sobe.
    await act(async () => { await nexus.update("character_sheets", id, [{ path: ["values"], value: { lema: "velho", nota: "minha" }, from: { lema: "velho", nota: "" } }]); });
    expect((await sheet())!.data.values).toEqual({ lema: "novo", nota: "minha" });
  });
});
