"use client";

import { useEffect, useState } from "react";

import { browserDb } from "../../lib/data/browser";
import * as sheetRepo from "../../lib/data/sheets";
import { PORTRAIT_SMALL_SIZE } from "../../lib/portraits";
import { readableFields } from "../../lib/sheet-history";
import type { SheetTemplate } from "../../../shared/rules/sheet-template";
import { PortraitAvatar, usePortraitUrls } from "../portrait-picker";

type PartySheet = { id: string; name: string; owner_id: string; template_id: string; values: Record<string, unknown>; portrait_path: string | null };

/** FIC-12: fichas dos outros jogadores, só para leitura, para quem não mestra. */
export function PartySheets({ campaignId, viewerId, templates }: {
  campaignId: string; viewerId: string; templates: Array<{ id: string; schema: SheetTemplate }>;
}) {
  const [sheets, setSheets] = useState<PartySheet[]>([]);
  const [sheetId, setSheetId] = useState("");
  const [error, setError] = useState("");

  // Relê a cada escolha, para mostrar o que o outro jogador gravou depois.
  useEffect(() => {
    let active = true;
    void (async () => {
      const result = await sheetRepo.listPublicSheets(browserDb(), campaignId);
      if (!active) return;
      setError(result.error ? "Não foi possível carregar as fichas da mesa." : "");
      if (!result.error) setSheets((result.data as unknown as PartySheet[]).filter((sheet) => sheet.owner_id !== viewerId));
    })();
    return () => { active = false; };
  }, [campaignId, viewerId, sheetId]);

  const sheet = sheets.find((item) => item.id === sheetId);
  const template = templates.find((item) => item.id === sheet?.template_id)?.schema;
  const urls = usePortraitUrls([sheet?.portrait_path], PORTRAIT_SMALL_SIZE);

  return <article className="sheet-intro" aria-label="Fichas da mesa">
    <p className="eyebrow">FICHAS DA MESA / SOMENTE LEITURA</p>
    {error ? <p className="sheet-feedback" role="alert">{error}</p> : null}
    {sheets.length === 0 && !error ? <p>Nenhuma ficha de outro jogador ainda.</p> : <label>Ficha de outro jogador
      <select value={sheetId} onChange={(event) => setSheetId(event.target.value)}>
        <option value="">Selecione</option>
        {sheets.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>}
    {sheet ? <>
      <h3>{sheet.name}</h3>
      <PortraitAvatar url={sheet.portrait_path ? urls[sheet.portrait_path] : undefined} name={sheet.name} />
      {template
        ? <dl>{readableFields(template, sheet.values).map((field) => <div key={field.id}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl>
        : <p>O modelo desta ficha não está disponível.</p>}
    </> : null}
  </article>;
}
