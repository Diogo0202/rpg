import type { RealtimeChannel, RealtimePostgresChangesPayload, SupabaseClient } from "@supabase/supabase-js";

export type TableEvent = "*" | "INSERT" | "UPDATE" | "DELETE";
export type TableListener = { table: string; event?: TableEvent; filter?: string };
export type TableChange = RealtimePostgresChangesPayload<Record<string, unknown>>;

let opened = 0;

/**
 * Abre um canal de `postgres_changes` só desta assinatura. O cliente do navegador é único e
 * devolve o canal existente quando o tópico se repete; acrescentar escutas a um canal já
 * assinado lança erro. O sufixo permite que duas telas escutem a mesma tabela.
 */
export function openTableChannel(
  client: Pick<SupabaseClient, "channel">,
  topic: string,
  listeners: readonly TableListener[],
  onChange: (change: TableChange) => void,
  onState: (state: string) => void,
): RealtimeChannel {
  opened += 1;
  let channel = client.channel(`${topic}:${opened}`);
  for (const listener of listeners) {
    channel = channel.on(
      "postgres_changes",
      { event: listener.event ?? "*", schema: "public", table: listener.table, ...(listener.filter ? { filter: listener.filter } : {}) },
      onChange,
    );
  }
  return channel.subscribe(onState);
}
