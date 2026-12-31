import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SYSTEM_STARTERS } from "../../../../shared/rules/system-starters";
import { createVaultBackup } from "@/lib/sheet-backup.ts";
import { exportSheet, type SheetData } from "@/lib/nexus/sheets";
import { MapPanel } from "./MapPanel";
import { SheetEditor } from "./SheetEditor";
import { SheetImport } from "./SheetImport";

const env = vi.hoisted(() => ({
  nexus: {} as Record<string, unknown>,
  client: null as unknown,
  photos: [] as Array<[string, { data: ArrayBuffer; type: string; token: string }]>,
  editorData: null as null | {
    portraitUrls: Record<string, string>;
    loadReferences: (
      id: string,
    ) => Promise<{ sheets: Array<{ id: string; portrait_path: string | null }> }>;
    saveMap: (map: unknown, patch: unknown) => Promise<unknown>;
    loadSheetStates: (id: string) => Promise<Record<string, Array<{ id: string }>>>;
  },
  store: vi.fn(async () => undefined),
  remove: vi.fn(async () => undefined),
  update: vi.fn(async () => true),
  create: vi.fn(
    async (_type: string, _data: unknown, opts?: { id?: string }) => opts?.id ?? "item",
  ),
}));

vi.mock("@/lib/nexus/store", () => ({ useNexus: () => env.nexus }));
vi.mock("@/lib/nexus/auth", () => ({ getSupabaseAuth: () => env.client }));
vi.mock("@/lib/nexus/portrait-store", () => ({
  listPortraits: async () => env.photos,
  onPortraitsChange: () => () => undefined,
  storePortrait: env.store,
  deletePortrait: env.remove,
}));
vi.mock("../../../../frontend/lib/portrait-prepare", () => ({
  preparePortrait: async () => new Blob(["foto"]),
}));
vi.mock("./InventoryEditor", () => ({ InventoryEditor: () => null }));
vi.mock("../../../../frontend/components/map-editor/map-editor", () => ({
  MapEditor: (props: { data: typeof env.editorData }) => {
    env.editorData = props.data;
    return null;
  },
}));
vi.mock("../../../../frontend/components/map-interactions-panel", () => ({
  MapInteractionsPanel: () => null,
}));

const starter = SYSTEM_STARTERS[0]!;
const sheetData: SheetData = {
  name: "Lia",
  system_key: starter.id,
  template_name: starter.template.name,
  template_version: starter.template.version,
  values: { ...starter.values, nome: "Lia" },
  effects: [],
};
const sheet = {
  id: "s1",
  type: "character_sheets",
  version: 1,
  data: sheetData,
  pending: false,
  conflict: false,
};

/** Cliente falso: fichas e mapas da campanha, com URLs assinadas. */
function fakeClient(
  rows: Array<{ id: string; portrait_path: string | null }>,
  maps: unknown[] = [],
  failure = false,
) {
  return {
    from: (table: string) => {
      const builder = {
        select: () => builder,
        eq: () => builder,
        order: () => builder,
        then: (resolve: (value: unknown) => void) =>
          resolve(
            failure
              ? { data: null, error: { message: "sem rede" } }
              : { data: table === "maps" ? maps : rows, error: null },
          ),
      };
      return builder;
    },
    storage: {
      from: () => ({
        createSignedUrls: async (paths: string[]) => ({
          data: paths.map((path) => ({ path, signedUrl: `https://signed.test/${path}` })),
        }),
      }),
    },
  };
}

function nexus(mode: "local" | "connected", sheets = [sheet]) {
  env.nexus = {
    mode,
    accountId: "account",
    campaignId: "campaign",
    state: { cursor: "1" },
    ready: true,
    user: null,
    capabilities: { role: "owner" },
    list: (type: string) => (type === "character_sheets" ? sheets : []),
    create: env.create,
    update: env.update,
    remove: vi.fn(async () => undefined),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  env.photos = [];
  env.client = null;
  env.editorData = null;
});

const save = () => fireEvent.click(screen.getByRole("button", { name: "Salvar ficha" }));

describe("retrato no editor de fichas", () => {
  it("refuses to save only when the photo is known to be missing", async () => {
    nexus("local");
    render(<SheetEditor sheet={sheet} />);
    await screen.findByText(/sem foto/);
    save();
    expect(env.update).not.toHaveBeenCalled();
  });

  it("does not block when the server cannot be consulted", async () => {
    nexus("connected");
    env.client = fakeClient([], [], true);
    render(<SheetEditor sheet={sheet} />);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByText(/sem foto/)).not.toBeInTheDocument();
    save();
    await waitFor(() => expect(env.update).toHaveBeenCalled());
  });

  it("does not block while the photo waits on the device", async () => {
    nexus("connected");
    env.client = fakeClient([{ id: "s1", portrait_path: null }]);
    env.photos = [["s1", { data: new ArrayBuffer(1), type: "image/webp", token: "t" }]];
    render(<SheetEditor sheet={sheet} />);
    await screen.findByText(/ainda não subiu/);
    save();
    await waitFor(() => expect(env.update).toHaveBeenCalled());
  });
});

describe("retrato na importação", () => {
  const pick = () => {
    const backup = createVaultBackup([
      exportSheet(sheetData, []),
      exportSheet(
        { ...sheetData, name: "Bento", values: { ...sheetData.values, nome: "Bento" } },
        [],
      ),
    ]);
    fireEvent.change(screen.getByLabelText("Arquivo JSON de fichas"), {
      target: { files: [{ size: 10, text: async () => JSON.stringify(backup) }] },
    });
  };
  const addPhoto = (name: string) =>
    fireEvent.change(screen.getByLabelText(`Foto de ${name}`), {
      target: { files: [new File(["x"], "f.png", { type: "image/png" })] },
    });

  it("imports only after every sheet has a photo, storing each before creating", async () => {
    nexus("local", []);
    const onImported = vi.fn();
    render(<SheetImport onImported={onImported} />);
    pick();
    const button = await screen.findByRole("button", { name: "Importar 2 ficha(s)" });
    expect(button).toBeDisabled();
    addPhoto("Lia");
    await screen.findByAltText("Retrato de Lia").catch(() => undefined);
    expect(button).toBeDisabled();
    addPhoto("Bento");
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await waitFor(() => expect(onImported).toHaveBeenCalled());
    expect(env.store).toHaveBeenCalledTimes(2);
    for (const [type, , options] of env.create.mock.calls)
      if (type === "character_sheets") expect(options).toMatchObject({ restore: true });
    expect(env.store.mock.invocationCallOrder[0]!).toBeLessThan(
      env.create.mock.invocationCallOrder[0]!,
    );
  });

  it("lets a sheet leave the list and rolls back stored photos on failure", async () => {
    nexus("local", []);
    env.create.mockRejectedValueOnce(new Error("Falhou."));
    render(<SheetImport onImported={vi.fn()} />);
    pick();
    fireEvent.click(await screen.findByRole("button", { name: "Remover Bento da lista" }));
    addPhoto("Lia");
    const button = screen.getByRole("button", { name: "Importar 1 ficha(s)" });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    expect(await screen.findByRole("alert")).toHaveTextContent("Falhou.");
    expect(env.remove).toHaveBeenCalledTimes(1);
  });
});

describe("retrato nos mapas", () => {
  const map = {
    id: "m1",
    campaign_id: "campaign",
    name: "Porto",
    document: {},
    version: 1,
    system_key: null,
    shared_with_players: false,
    updated_at: "",
  };

  it("hands signed server portraits to the narrator editor", async () => {
    nexus("connected");
    env.client = fakeClient([{ id: "s1", portrait_path: "campaign/u/a.webp" }], [map]);
    render(<MapPanel />);
    await waitFor(() =>
      expect(env.editorData?.portraitUrls).toEqual({
        "campaign/u/a.webp": "https://signed.test/campaign/u/a.webp",
      }),
    );
    expect((await env.editorData!.loadReferences("campaign")).sheets).toEqual([
      expect.objectContaining({ id: "s1", portrait_path: "campaign/u/a.webp" }),
    ]);
  });

  it("keeps the last Torpor read from the server when the connection drops", async () => {
    nexus("connected");
    const states = { system_key: "vampire-v3", conditions: [], life_state: "torpor", life_revealed: false };
    env.client = fakeClient([{ id: "s1", portrait_path: null, values: {}, states }] as never, [map]);
    render(<MapPanel />);
    await waitFor(() => expect(env.editorData).not.toBeNull());
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    try {
      expect((await env.editorData!.loadSheetStates("campaign")).s1?.[0]?.id).toBe("torpor");
      online.mockReturnValue(false);
      expect((await env.editorData!.loadSheetStates("campaign")).s1?.[0]?.id).toBe("torpor");
    } finally { online.mockRestore(); }
  });

  it("uses device photos in local mode and never saves the device key", async () => {
    URL.createObjectURL = () => "blob:foto";
    URL.revokeObjectURL = () => undefined;
    nexus("local");
    env.nexus.list = (type: string) =>
      type === "character_sheets"
        ? [sheet]
        : type === "maps"
          ? [{ id: "m1", version: 1, data: { name: "Porto" } }]
          : [];
    env.photos = [["s1", { data: new ArrayBuffer(1), type: "image/webp", token: "t" }]];
    render(<MapPanel />);
    fireEvent.click(screen.getByRole("button", { name: "Porto" }));
    await waitFor(() => expect(env.editorData?.portraitUrls).toEqual({ "device:s1": "blob:foto" }));
    await env.editorData!.saveMap(map, {
      name: "Porto",
      document: { pins: [{ id: "p", portrait_path: "device:s1" }] },
    });
    expect(env.update).toHaveBeenCalledWith(
      "maps",
      "m1",
      expect.arrayContaining([{ path: ["document"], value: { pins: [{ id: "p" }] } }]),
    );
    Reflect.deleteProperty(URL, "createObjectURL");
    Reflect.deleteProperty(URL, "revokeObjectURL");
  });
});
