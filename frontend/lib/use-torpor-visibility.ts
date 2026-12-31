"use client";

import { useEffect, useRef } from "react";

import type { Db } from "./data/db";
import { readLifeState } from "./data/sheets";
import { STATES_REFRESH_MS } from "./use-sheet-states";

/**
 * Revelar o Torpor não muda a versão da ficha, então outra tela aberta não saberia da troca.
 * Relê a cada 15 s enquanto a ficha está em Torpor; `db` nulo desliga. Trocar `revealed` nesta tela
 * recomeça a contagem e descarta a leitura que já estava a caminho.
 */
export function useTorporVisibility(db: () => Db | null, sheetId: string, enabled: boolean, revealed: boolean, onChange: (revealed: boolean) => void) {
  const latest = useRef({ db, onChange });
  latest.current = { db, onChange };
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const read = async () => {
      if (document.visibilityState === "hidden") return;
      const client = latest.current.db();
      if (!client) return;
      const { data, error } = await readLifeState(client, sheetId);
      const life = data as { state?: string; revealed?: boolean } | null;
      if (active && !error && life?.state === "torpor" && (life.revealed === true) !== revealed) latest.current.onChange(life.revealed === true);
    };
    const refresh = () => void read().catch(() => undefined);
    const timer = window.setInterval(refresh, STATES_REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [sheetId, enabled, revealed]);
}
