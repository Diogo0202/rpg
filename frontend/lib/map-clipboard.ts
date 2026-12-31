import type { MapClip } from "./map-editing.ts";

/**
 * Cópia de trecho de mapa entre mapas e campanhas. Fica só nesta aba (sessionStorage) e só a mesma
 * conta cola, para o conteúdo do narrador não passar a outra pessoa no mesmo navegador.
 */
const KEY = "rpg-atlas:map-clip";

export function writeMapClip(viewerId: string, clip: MapClip): void {
  try { window.sessionStorage.setItem(KEY, JSON.stringify({ viewerId, clip })); } catch { /* Sem armazenamento, não há cópia. */ }
}

export function readMapClip(viewerId: string): MapClip | null {
  try {
    const stored = JSON.parse(window.sessionStorage.getItem(KEY) ?? "null") as { viewerId?: string; clip?: MapClip } | null;
    return stored?.viewerId === viewerId && Array.isArray(stored.clip?.structures) && Array.isArray(stored.clip?.pins) ? stored.clip : null;
  } catch { return null; }
}
