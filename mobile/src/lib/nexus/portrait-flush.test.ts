// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPortraits } from "./portrait-flush";
import { clearPortraits, listPortraits, storePortrait } from "./portrait-store";

const db = vi.hoisted(() => new Map<string, unknown>());
vi.mock("./prefs", () => ({
  prefSet: async (key: string, value: unknown) => {
    db.set(key, value);
  },
  prefEntries: async (prefix: string) => [...db].filter(([key]) => key.startsWith(prefix)),
  prefDelete: async (key: string, match?: (value: unknown) => boolean) => {
    if (db.has(key) && (!match || match(db.get(key)))) db.delete(key);
  },
  prefDeletePrefix: async (prefix: string) => {
    for (const key of db.keys()) if (key.startsWith(prefix)) db.delete(key);
  },
}));

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const D = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const scope = { accountId: A, campaignId: C };
const photo = () => new Blob(["foto"], { type: "image/webp" });

type Row = { id: string; version: number; portrait_path: string | null };

/** Servidor falso: `updates` decide o resultado de cada gravação, na ordem. */
function server(row: Row | null, updates: Array<"ok" | "conflict" | "error"> = []) {
  const state = {
    row,
    uploads: [] as string[],
    removed: [] as string[],
    patches: [] as Array<{ patch: unknown; version: unknown }>,
  };
  const client = {
    from: () => {
      let patch: { portrait_path: string } | null = null;
      const filters: Record<string, unknown> = {};
      const builder = {
        select: () => builder,
        update: (value: { portrait_path: string }) => {
          patch = value;
          return builder;
        },
        eq: (column: string, value: unknown) => {
          filters[column] = value;
          return builder;
        },
        maybeSingle: async () => {
          if (!patch) return { data: state.row ? { ...state.row } : null, error: null };
          state.patches.push({ patch, version: filters.version });
          const outcome = updates.shift() ?? "ok";
          if (outcome === "error") return { data: null, error: { message: "recusado" } };
          if (outcome === "conflict") {
            state.row!.version += 1;
            return { data: null, error: null };
          }
          state.row = {
            ...state.row!,
            portrait_path: patch.portrait_path,
            version: state.row!.version + 1,
          };
          return { data: { id: state.row.id }, error: null };
        },
      };
      return builder;
    },
    storage: {
      from: () => ({
        upload: async (path: string) => {
          state.uploads.push(path);
          return { error: null };
        },
        remove: async (paths: string[]) => {
          state.removed.push(...paths);
          return { error: null };
        },
      }),
    },
  };
  return { state, client: client as never };
}

const stored = async () => (await listPortraits(scope)).map(([sheetId]) => sheetId);
const run = (client: never, isCurrent: () => boolean = () => true) =>
  flushPortraits({ ...scope, client, isCurrent });

beforeEach(async () => {
  db.clear();
  await storePortrait(scope, "s1", photo());
});

describe("fotos no aparelho", () => {
  it("separates photos by account and campaign and clears only what was asked", async () => {
    await storePortrait({ accountId: B, campaignId: C }, "s2", photo());
    await storePortrait({ accountId: A, campaignId: D }, "s3", photo());
    expect(await stored()).toEqual(["s1"]);
    await clearPortraits(A, C);
    expect(await stored()).toEqual([]);
    expect(await listPortraits({ accountId: A, campaignId: D })).toHaveLength(1);
    await clearPortraits(A);
    expect(await listPortraits({ accountId: A, campaignId: D })).toHaveLength(0);
    expect(await listPortraits({ accountId: B, campaignId: C })).toHaveLength(1);
  });
});

describe("envio das fotos", () => {
  it("keeps the photo while the server does not know the sheet", async () => {
    const { state, client } = server(null);
    await run(client);
    expect(state.uploads).toEqual([]);
    expect(await stored()).toEqual(["s1"]);
  });

  it("uploads to the account folder, links with the version and drops the device copy", async () => {
    const { state, client } = server({ id: "s1", version: 3, portrait_path: null });
    await run(client);
    expect(state.uploads).toHaveLength(1);
    expect(state.uploads[0]!.startsWith(`${C}/${A}/`)).toBe(true);
    expect(state.patches).toEqual([{ patch: { portrait_path: state.uploads[0] }, version: 3 }]);
    expect(await stored()).toEqual([]);
  });

  it("re-reads the version and retries once after a conflict", async () => {
    const { state, client } = server({ id: "s1", version: 3, portrait_path: null }, [
      "conflict",
      "ok",
    ]);
    await run(client);
    expect(state.patches.map((entry) => entry.version)).toEqual([3, 4]);
    expect(state.removed).toEqual([]);
    expect(await stored()).toEqual([]);
  });

  it.each([[["error"]], [["conflict", "conflict"]]] as const)(
    "removes the object and keeps the photo when linking fails: %j",
    async (updates) => {
      const { state, client } = server({ id: "s1", version: 3, portrait_path: null }, [...updates]);
      await run(client);
      expect(state.removed).toEqual(state.uploads);
      expect(await stored()).toEqual(["s1"]);
    },
  );

  it("does not upload twice when two flushes run at once", async () => {
    const { state, client } = server({ id: "s1", version: 1, portrait_path: null });
    await Promise.all([run(client), run(client)]);
    expect(state.uploads).toHaveLength(1);
  });

  it("stops and cleans up when the account changes mid-flight", async () => {
    const { state, client } = server({ id: "s1", version: 1, portrait_path: null });
    await run(client, () => state.uploads.length === 0);
    expect(state.patches).toEqual([]);
    expect(state.removed).toEqual(state.uploads);
    expect(await stored()).toEqual(["s1"]);
  });

  it("drops the photo of a deleted sheet without any upload", async () => {
    const { state, client } = server(null);
    await flushPortraits({ ...scope, client, isCurrent: () => true, isDeleted: async () => true });
    expect(state.uploads).toEqual([]);
    expect(await stored()).toEqual([]);
  });

  it("keeps a newer photo chosen while the previous one was uploading", async () => {
    const { state, client } = server({ id: "s1", version: 1, portrait_path: null });
    const fake = client as unknown as {
      storage: { from: () => { upload: (path: string) => Promise<{ error: null }> } };
    };
    const bucket = fake.storage.from();
    let replaced = false;
    fake.storage.from = () => ({
      ...bucket,
      upload: async (path: string) => {
        if (!replaced) {
          replaced = true;
          await storePortrait(scope, "s1", photo());
        }
        return bucket.upload(path);
      },
    });
    await run(client);
    expect(await stored()).toEqual(["s1"]);
    await run(client);
    expect(state.uploads).toHaveLength(2);
    expect(await stored()).toEqual([]);
  });
});
