"use client";

import { useEffect, useRef, useState } from "react";

import type { SheetStates } from "./map-pin-states";

/** Atraso máximo entre mudar a ficha e o pino mudar para os outros. */
export const STATES_REFRESH_MS = 15_000;
const NONE: SheetStates = {};

/**
 * Relê os estados das fichas a cada 15 s com a aba visível, e na hora em que ela volta a ficar visível.
 * Uma leitura que falha mantém o que estava na tela. `load` nulo desliga o relógio (mapa sem pino de ficha).
 */
export function useSheetStates(load: (() => Promise<SheetStates>) | null, key: string): SheetStates {
  const [states, setStates] = useState<SheetStates>(NONE);
  const latest = useRef(load);
  latest.current = load;
  const enabled = load !== null;

  useEffect(() => {
    setStates(NONE);
    if (!enabled) return;
    let active = true;
    let reading = false;
    let shown = "{}";
    const read = async () => {
      if (reading || document.visibilityState === "hidden") return;
      reading = true;
      try {
        const next = await latest.current?.();
        if (!active || !next) return;
        const text = JSON.stringify(next);
        if (text !== shown) { shown = text; setStates(next); }
      } catch { /* a próxima leitura tenta de novo */ } finally { reading = false; }
    };
    void read();
    const timer = window.setInterval(() => void read(), STATES_REFRESH_MS);
    const onVisible = () => void read();
    document.addEventListener("visibilitychange", onVisible);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [enabled, key]);

  return states;
}
