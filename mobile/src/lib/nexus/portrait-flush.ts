/**
 * Envio das fotos guardadas no aparelho. Vai direto ao Supabase, fora do outbox,
 * e só depois que o servidor confirma que a ficha existe.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, type RefObject } from "react";
import { PORTRAIT_BUCKET, portraitObjectPath } from "../../../../frontend/lib/portraits";
import type { SyncEngine } from "@/lib/mobile-sync/index.ts";
import { getSupabaseAuth } from "./auth";
import {
  deletePortrait,
  listPortraits,
  onPortraitsChange,
  type PortraitScope,
  type StoredPortrait,
} from "./portrait-store";

export type FlushContext = PortraitScope & {
  client: SupabaseClient;
  /** Falso quando a conta ou a campanha mudou desde o início. */
  isCurrent: () => boolean;
  isDeleted?: (sheetId: string) => Promise<boolean>;
};

async function flushOne(
  context: FlushContext,
  sheetId: string,
  stored: StoredPortrait,
): Promise<void> {
  const { client, accountId, campaignId, isCurrent } = context;
  if (await context.isDeleted?.(sheetId)) {
    await deletePortrait(context, sheetId);
    return;
  }
  const read = () =>
    client
      .from("character_sheets")
      .select("id,version,portrait_path")
      .eq("id", sheetId)
      .eq("campaign_id", campaignId)
      .maybeSingle();
  const first = await read();
  // A ficha que o servidor ainda não conhece fica para a próxima rodada.
  if (!isCurrent() || first.error || !first.data) return;
  const bucket = client.storage.from(PORTRAIT_BUCKET);
  const path = portraitObjectPath(campaignId, accountId, crypto.randomUUID());
  const upload = await bucket.upload(path, stored.data, {
    contentType: stored.type,
    upsert: false,
  });
  if (upload.error) return;
  let version = first.data.version as number;
  for (let attempt = 0; attempt < 2 && isCurrent(); attempt += 1) {
    const result = await client
      .from("character_sheets")
      .update({ portrait_path: path })
      .eq("id", sheetId)
      .eq("campaign_id", campaignId)
      .eq("version", version)
      .select("id")
      .maybeSingle();
    if (!result.error && result.data) {
      await deletePortrait(context, sheetId, stored.token);
      return;
    }
    const again = await read();
    // A resposta pode ter se perdido depois da gravação.
    if (again.data?.portrait_path === path) {
      await deletePortrait(context, sheetId, stored.token);
      return;
    }
    // Sem saber se gravou, o objeto fica: um arquivo órfão é melhor que um retrato quebrado.
    if (result.error && again.error) return;
    if (result.error || again.error || !again.data) break;
    version = again.data.version as number;
  }
  await bucket.remove([path]);
}

async function flushOnce(context: FlushContext): Promise<void> {
  for (const [sheetId, stored] of await listPortraits(context)) {
    if (!context.isCurrent()) return;
    await flushOne(context, sheetId, stored);
  }
}

type Flight = { context: FlushContext; again: boolean; done: Promise<void> };
const flights = new Map<string, Flight>();

/** Uma rodada por conta e campanha; pedidos durante a rodada pedem mais uma. */
export function flushPortraits(context: FlushContext): Promise<void> {
  const key = `${context.accountId}:${context.campaignId}`;
  const running = flights.get(key);
  if (running) {
    running.context = context;
    running.again = true;
    return running.done;
  }
  const flight: Flight = { context, again: false, done: Promise.resolve() };
  flights.set(key, flight);
  flight.done = (async () => {
    try {
      do {
        flight.again = false;
        const run = () => flushOnce(flight.context);
        // O Web Locks impede que duas abas enviem a mesma foto.
        if (globalThis.navigator?.locks)
          await navigator.locks.request(`nexus-portraits:${key}`, run);
        else await run();
      } while (flight.again && flight.context.isCurrent());
    } finally {
      flights.delete(key);
    }
  })();
  return flight.done;
}

type Options = PortraitScope & {
  mode: "local" | "connected";
  /** Muda a cada leitura do cache: conexão, sincronização manual ou automática. */
  state: unknown;
  engineRef: RefObject<SyncEngine | null>;
  authAccountRef: RefObject<string | null>;
};

export function usePortraitFlush({
  mode,
  accountId,
  campaignId,
  state,
  engineRef,
  authAccountRef,
}: Options) {
  useEffect(() => {
    const engine = engineRef.current;
    const client = getSupabaseAuth();
    if (mode !== "connected" || !engine || !client) return;
    const run = () => {
      if (navigator.onLine === false) return;
      void flushPortraits({
        client,
        accountId,
        campaignId,
        isCurrent: () => authAccountRef.current === accountId && engineRef.current === engine,
        isDeleted: async (sheetId) =>
          (await engine.getRecord("character_sheets", sheetId))?.deleted === true,
      }).catch(() => undefined); // a foto continua no aparelho para a próxima rodada
    };
    run();
    const unsubscribe = onPortraitsChange(run);
    window.addEventListener("online", run);
    return () => {
      unsubscribe();
      window.removeEventListener("online", run);
    };
  }, [mode, accountId, campaignId, state, engineRef, authAccountRef]);
}
