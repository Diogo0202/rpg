/**
 * Desenho ainda não salvo, guardado na memória da aba. Trocar de mapa ou de área desmonta o
 * editor; ao voltar, o desenho continua. Recarregar ou fechar a aba pede confirmação.
 */

import type { MapDocumentV2, MapPin } from "../../lib/map-document";
import type { Point } from "../../lib/map-geometry";
import type { Tool } from "./editor-model";
import type { EditableMap } from "./map-editor-data";

export type MapDraft = {
  /** Versão salva sobre a qual o desenho foi feito. */
  base: EditableMap;
  document: MapDocumentV2;
  past: MapDocumentV2[];
  future: MapDocumentV2[];
  name: string;
  shared: boolean;
  tool: Tool;
  draftPoints: Point[];
  pinDraft: { pin: MapPin; isNew: boolean } | null;
};

const drafts = new Map<string, MapDraft>();

const ask = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };

function watchUnload() {
  if (drafts.size) window.addEventListener("beforeunload", ask);
  else window.removeEventListener("beforeunload", ask);
}

export const draftKey = (viewerId: string, campaignId: string, mapId: string) => `${viewerId}/${campaignId}/${mapId}`;

export const readDraft = (key: string) => drafts.get(key);

export function keepDraft(key: string, draft: MapDraft) {
  drafts.set(key, draft);
  watchUnload();
}

export function dropDraft(key: string) {
  if (drafts.delete(key)) watchUnload();
}

/** Mapas com desenho guardado nesta campanha, para os apagados em outra sessão não sumirem. */
export function draftedMaps(viewerId: string, campaignId: string): EditableMap[] {
  const prefix = draftKey(viewerId, campaignId, "");
  return [...drafts].filter(([key]) => key.startsWith(prefix)).map(([, draft]) => draft.base);
}
