import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SYSTEM_STARTERS } from "../../../../shared/rules/system-starters.ts";
import { exportSheet, type InventoryData } from "@/lib/nexus/sheets";
import { NexusProvider, useNexus } from "@/lib/nexus/store";
import { SheetImport } from "./SheetImport";

// FIC-17: a importação de um herói evoluído, da tela até a fila de sincronização.
const harness = vi.hoisted(() => ({
  fields: {} as Record<string, string[]>,
  store: null as unknown,
  signedOut: false,
  auth: {
    auth: {
      getSession: async () => ({
        data: { session: harness.signedOut ? null : { user: { id: "alice" } } },
        error: null,
      }),
      refreshSession: async () => undefined,
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
    },
  },
  campaign: {
    id: "11111111-1111-4111-8111-111111111111",
    owner_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    name: "Mesa",
    description: null,
  },
}));
const caps = () => ({
  protocol_version: 1,
  campaign_id: harness.campaign.id,
  role: "owner",
  entity_fields: harness.fields,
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
vi.mock("@/lib/nexus/use-auto-sync", () => ({ useAutoSync: () => undefined }));
vi.mock("@/lib/nexus/seed", () => ({ seedDemo: vi.fn(async () => undefined) }));
vi.mock("@/lib/nexus/portrait-store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/nexus/portrait-store")>()),
  storePortrait: async () => undefined,
  deletePortrait: async () => undefined,
}));
vi.mock("../../../../frontend/lib/portrait-prepare", () => ({
  preparePortrait: async () => new Blob(["foto"]),
}));
vi.mock("@/lib/mobile-sync/index.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/mobile-sync/index.ts")>();
  return { ...actual, openSyncStore: () => harness.store };
});

const ring = SYSTEM_STARTERS.find((starter) => starter.id === "one-ring")!;
const items: InventoryData[] = [
  {
    sheet_id: "x",
    name: "Machado",
    category: "weapon",
    quantity: 1,
    resource_cost: 0,
    damage_bonus: 5,
    damage_type: "superficial",
    protection: 0,
    notes: "",
    acquired: true,
    equipped: true,
    sort_order: 0,
    custom_values: { catalog_id: "axe", carga: 2, recompensa: "keen" },
  },
  {
    sheet_id: "x",
    name: "Corda",
    category: "equipment",
    quantity: 3,
    resource_cost: 0,
    damage_bonus: 0,
    protection: 0,
    notes: "achada em jogo",
    acquired: true,
    equipped: false,
    sort_order: 1,
  },
];
const hero = exportSheet(
  {
    name: "Frár",
    system_key: "one-ring",
    template_name: ring.template.name,
    template_version: ring.template.version,
    values: {
      nome: "Frár",
      valor: 5,
      sabedoria: 5,
      machados: 5,
      sombra: 4,
      cicatrizes: 2,
      pontos_aventura: 14,
    },
    effects: [],
  },
  items,
);

let nexus: ReturnType<typeof useNexus>;
function Probe() {
  nexus = useNexus();
  return null;
}

async function importHero(sheetFields: string[], model = ring, file = hero) {
  const actual = await import("@/lib/mobile-sync/index.ts");
  const memory = new actual.MemorySyncStore(new actual.MemoryCoordinator());
  harness.store = Object.assign(memory, {
    getOrCreateDeviceId: async () => "22222222-2222-4222-8222-222222222222",
  });
  harness.fields = {
    system_templates: ["name", "schema"],
    character_sheets: sheetFields,
    character_inventory: [
      "sheet_id",
      "name",
      "category",
      "quantity",
      "resource_cost",
      "damage_bonus",
      "damage_type",
      "protection",
      "notes",
      "acquired",
      "equipped",
      "sort_order",
      "custom_values",
    ],
  };
  render(
    <NexusProvider>
      <Probe />
      <SheetImport onImported={vi.fn()} />
    </NexusProvider>,
  );
  await waitFor(() => expect(nexus.mode).toBe(harness.signedOut ? "local" : "connected"));
  if (!harness.signedOut)
    await act(async () => {
      const data = {
        name: model.template.name,
        version: model.template.version,
        status: "approved",
        schema: model.template,
      };
      // applyRemote, como num pull: o modelo do V5 passa do limite de 32 KB de uma operação.
      const id = "33333333-3333-4333-8333-333333333333";
      await nexus.engine!.applyRemote({
        entity_type: "system_templates",
        entity_id: id,
        version: 1,
        action: "upsert",
        record: {
          entity_type: "system_templates",
          id,
          version: 1,
          data: JSON.parse(JSON.stringify(data)),
        },
      });
      await nexus.refresh();
    });
  fireEvent.change(screen.getByLabelText("Arquivo JSON de fichas"), {
    target: { files: [{ size: 10, text: async () => JSON.stringify(file) }] },
  });
}

const queued = async () =>
  (await nexus.engine!.readState()).outbox
    .map((entry) => entry.mutation)
    .map((mutation) => ({
      type: mutation.entity_type,
      data: Object.fromEntries(
        mutation.changes.map((change) => [
          change.path.join("."),
          change.after.exists ? change.after.value : undefined,
        ]),
      ),
    }));

afterEach(() => {
  cleanup();
  harness.signedOut = false;
});

describe("importação conectada de O Um Anel v3 pela tela", () => {
  it("enfileira a ficha com a marca e cada item do arquivo uma única vez", async () => {
    await importHero(["template_id", "name", "values", "restore"]);
    // Sem escolher foto: o retrato é opcional em O Um Anel v3.
    const button = await screen.findByRole("button", { name: "Importar 1 ficha(s)" });
    expect(screen.getByLabelText("Foto de Frár (opcional)")).toBeInTheDocument();
    expect(button).toBeEnabled();
    fireEvent.click(button);
    await waitFor(async () => expect(await queued()).toHaveLength(3));
    const [sheet, ...inventory] = await queued();
    expect(sheet).toMatchObject({
      type: "character_sheets",
      data: { restore: true, values: hero.values },
    });
    expect(Object.keys(sheet!.data).sort()).toEqual(["name", "restore", "template_id", "values"]);
    expect(inventory.map(({ type }) => type)).toEqual([
      "character_inventory",
      "character_inventory",
    ]);
    expect(inventory.map(({ data: { sheet_id: _sheet, ...item } }) => item)).toEqual(
      hero.inventory,
    );
  });
  it("sem a marca, explica quem importa e não enfileira nada", async () => {
    await importHero(["template_id", "name", "values"]);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "quem mestra a campanha faz a importação",
    );
    expect(screen.queryByRole("button", { name: /^Importar \d/ })).not.toBeInTheDocument();
    expect(await queued()).toEqual([]);
  });
  it("no modo local, o herói v3 também dispensa a foto", async () => {
    harness.signedOut = true;
    await importHero([]);
    const button = await screen.findByRole("button", { name: "Importar 1 ficha(s)" });
    expect(screen.getByLabelText("Foto de Frár (opcional)")).toBeInTheDocument();
    expect(button).toBeEnabled();
  });
  it.each(["connected", "local"])("em Vampiro V5 (%s), continua exigindo a foto", async (mode) => {
    harness.signedOut = mode === "local";
    const vampire = SYSTEM_STARTERS.find((starter) => starter.id === "vampire-v5")!;
    const file = exportSheet(
      {
        name: "Lia",
        system_key: vampire.id,
        template_name: vampire.template.name,
        template_version: vampire.template.version,
        values: { ...vampire.values, nome: "Lia" },
        effects: [],
      },
      [],
    );
    await importHero(["template_id", "name", "values", "restore"], vampire, file);
    const button = await screen.findByRole("button", { name: "Importar 1 ficha(s)" });
    expect(screen.getByLabelText("Foto de Lia")).toBeInTheDocument();
    expect(button).toBeDisabled();
  });
});
