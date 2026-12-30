import type { MapRpc } from "./map-interactions.ts";

/**
 * Pedidos de mapa feitos sem conexão. Ficam neste aparelho, separados por conta e campanha, e levam
 * o mesmo operation_id no reenvio, então o servidor não os registra duas vezes.
 */
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type Queued = Record<string, unknown>;

export const isNetworkError = (message: string): boolean => /failed to fetch|networkerror|network request failed|load failed|fetch failed/i.test(message);

export function createMapRequestQueue(rpc: MapRpc, scope: { userId: string; campaignId: string }, store: Store, online: () => boolean) {
  const key = `rpg-atlas:map-requests:${scope.userId}:${scope.campaignId}`;
  const read = (): Queued[] => {
    try {
      const value = JSON.parse(store.getItem(key) ?? "[]");
      return Array.isArray(value) ? value : [];
    } catch { return []; }
  };
  const write = (items: Queued[]) => items.length ? store.setItem(key, JSON.stringify(items)) : store.removeItem(key);
  const add = (args: Queued) => {
    if (!read().some((item) => item.p_operation_id === args.p_operation_id)) write([...read(), args]);
    return { data: { queued: true }, error: null };
  };
  let flushing: Promise<{ sent: number; refused: string[] }> | null = null;

  async function drain() {
    let sent = 0;
    const refused: string[] = [];
    for (const item of read()) {
      if (!online()) break;
      const result = await rpc("request_map_action", item);
      if (result.error && isNetworkError(result.error.message)) break;
      if (result.error) refused.push(result.error.message); else sent += 1;
      write(read().filter((other) => other.p_operation_id !== item.p_operation_id));
    }
    return { sent, refused };
  }

  return {
    pending: () => read().length,
    /** Uma só drenagem por vez: o evento de conexão e a abertura da tela podem coincidir. */
    flush: () => flushing ??= drain().finally(() => { flushing = null; }),
    rpc: (async (name, args) => {
      if (name !== "request_map_action") return rpc(name, args);
      if (!online()) return add(args);
      const result = await rpc(name, args);
      return result.error && isNetworkError(result.error.message) ? add(args) : result;
    }) as MapRpc,
  };
}
