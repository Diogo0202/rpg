/** Leitura dos retratos para a interface: o que está no aparelho e o que o servidor conhece. */
import { useCallback, useEffect, useRef, useState } from "react";
import { PORTRAIT_BUCKET } from "../../../../frontend/lib/portraits";
import { useNexus } from "@/lib/nexus/store";
import { getSupabaseAuth } from "./auth";
import { listPortraits, onPortraitsChange } from "./portrait-store";

export type PortraitStatus = "present" | "pending" | "missing" | "unknown";
/** `path` é o caminho no bucket, ou uma chave `device:` que nunca pode ir ao servidor. */
export type SheetPortraitInfo = { status: PortraitStatus; url?: string; path?: string };

export const DEVICE_PORTRAIT_KEY = "device:";

/** Renova antes dos 60 minutos de validade das URLs assinadas. */
const REFRESH_MS = 50 * 60_000;
const signed = new Map<string, { url: string; expires: number }>();

async function signPortraits(paths: string[]): Promise<Record<string, string>> {
  const client = getSupabaseAuth();
  const urls: Record<string, string> = {};
  const now = Date.now();
  const stale = [...new Set(paths)].filter((path) => {
    const hit = signed.get(path);
    if (!hit || hit.expires <= now) return true;
    urls[path] = hit.url;
    return false;
  });
  if (!client || !stale.length) return urls;
  const { data } = await client.storage.from(PORTRAIT_BUCKET).createSignedUrls(stale, 3600);
  for (const item of data ?? []) {
    if (!item.path || !item.signedUrl) continue;
    signed.set(item.path, { url: item.signedUrl, expires: now + REFRESH_MS - 60_000 });
    urls[item.path] = item.signedUrl;
  }
  return urls;
}

/** Sobe a cada evento que pode ter mudado um retrato ou vencido uma URL. */
function useRefreshTick(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((value) => value + 1);
    const unsubscribe = onPortraitsChange(bump);
    const timer = setInterval(bump, REFRESH_MS);
    window.addEventListener("online", bump);
    window.addEventListener("offline", bump);
    return () => {
      unsubscribe();
      clearInterval(timer);
      window.removeEventListener("online", bump);
      window.removeEventListener("offline", bump);
    };
  }, []);
  return tick;
}

/** URLs assinadas para caminhos que já vêm prontos, como os pins da visão do jogador. */
export function useSignedPortraits(paths: (string | null | undefined)[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const tick = useRefreshTick();
  const key = [...new Set(paths.filter((path): path is string => Boolean(path)))].sort().join("|");
  useEffect(() => {
    let live = true;
    if (!key) {
      setUrls({});
      return;
    }
    signPortraits(key.split("|"))
      .then((result) => {
        if (live) setUrls(result);
      })
      .catch(() => {
        if (live) setUrls({});
      });
    return () => {
      live = false;
    };
  }, [key, tick]);
  return urls;
}

type Loaded = {
  scope: string;
  device: Map<string, string | undefined>;
  /** Nulo quando não há como saber: sem rede ou consulta recusada. */
  remote: Map<string, string | null> | null;
  urls: Record<string, string>;
};

export function useSheetPortraits(): (sheetId: string) => SheetPortraitInfo {
  const { mode, accountId, campaignId, state } = useNexus();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const objectUrls = useRef(new Map<string, string>());
  const tick = useRefreshTick();
  const scope = `${mode}:${accountId}:${campaignId}`;

  useEffect(
    () => () => {
      objectUrls.current.forEach((url) => URL.revokeObjectURL?.(url));
      objectUrls.current.clear();
    },
    [],
  );

  useEffect(() => {
    let live = true;
    void (async () => {
      const stored = await listPortraits({ accountId, campaignId });
      let remote: Loaded["remote"] = null;
      let urls: Record<string, string> = {};
      const client = getSupabaseAuth();
      if (mode === "connected" && client && navigator.onLine !== false) {
        try {
          const { data, error } = await client
            .from("character_sheets")
            .select("id,portrait_path")
            .eq("campaign_id", campaignId);
          if (!error && data) {
            remote = new Map(
              data.map((row) => [String(row.id), (row.portrait_path as string | null) ?? null]),
            );
            urls = await signPortraits(
              [...remote.values()].filter((path): path is string => Boolean(path)),
            ).catch(() => ({}));
          }
        } catch {
          /* sem resposta, o estado fica desconhecido */
        }
      }
      if (!live) return;
      const device = new Map<string, string | undefined>();
      const kept = new Set<string>();
      for (const [sheetId, photo] of stored) {
        let url = objectUrls.current.get(photo.token);
        if (!url) {
          url = URL.createObjectURL?.(new Blob([photo.data], { type: photo.type }));
          if (url) objectUrls.current.set(photo.token, url);
        }
        kept.add(photo.token);
        device.set(sheetId, url);
      }
      for (const [token, url] of objectUrls.current) {
        if (kept.has(token)) continue;
        URL.revokeObjectURL?.(url);
        objectUrls.current.delete(token);
      }
      setLoaded({ scope, device, remote, urls });
    })().catch(() => {
      if (live) setLoaded(null);
    });
    return () => {
      live = false;
    };
  }, [accountId, campaignId, mode, scope, tick, state?.cursor]);

  return useCallback(
    (sheetId: string): SheetPortraitInfo => {
      if (!loaded || loaded.scope !== scope) return { status: "unknown" };
      if (loaded.device.has(sheetId)) {
        return {
          status: mode === "local" ? "present" : "pending",
          url: loaded.device.get(sheetId),
          path: DEVICE_PORTRAIT_KEY + sheetId,
        };
      }
      if (mode === "local") return { status: "missing" };
      if (!loaded.remote?.has(sheetId)) return { status: "unknown" };
      const path = loaded.remote.get(sheetId);
      return path ? { status: "present", path, url: loaded.urls[path] } : { status: "missing" };
    },
    [loaded, mode, scope],
  );
}

/** O Um Anel v3 é o único com retrato opcional. */
export function portraitOptional(sheet: {
  system_key?: unknown;
  template_version?: unknown;
}): boolean {
  return sheet.system_key === "one-ring" && sheet.template_version === 3;
}
