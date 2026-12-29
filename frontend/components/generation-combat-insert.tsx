"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { browserDb } from "../lib/data/browser";
import { listActiveCombats } from "../lib/data/combat";
import { ApiError } from "../lib/api/http";
import { sessionJson } from "../lib/api/session";
import { combatBlockOf } from "../lib/generated-content";
import { fieldsToRows, type SystemFieldRow } from "../lib/generation-fields";
import {
  applyRequest, autoInsertBlocker, createOrderKeys, orderSignature, savedSignature, type ActiveCombat, type GeneratedEntry,
} from "../lib/generation-orders";

// Fora do componente: a chave de uma ordem sem confirmação sobrevive à troca de aba.
const orderKeys = createOrderKeys();

type Options = {
  campaignId: string; canManage: boolean; setMessage: (message: string) => void; setLoading: (loading: boolean) => void;
  /** Nome digitado no formulário; só vale quando o conteúdo gerado não trouxe um. */
  systemName?: string;
};

/** GER-06: combates ativos, inserção manual e inserção automática do conteúdo gerado. */
export function useCombatInsert({ campaignId, canManage, setMessage, setLoading, systemName }: Options) {
  const [combats, setCombats] = useState<ActiveCombat[]>([]);
  const [combatId, setCombatId] = useState("");
  const [saveEntity, setSaveEntity] = useState(true);
  const [auto, setAuto] = useState(false);
  /** Conteúdos já gravados no mundo nesta tela. */
  const savedContent = useRef(new Set<string>());
  const inFlight = useRef(new Set<string>());
  // Leitura atrasada de outra campanha não pode preencher a lista.
  const campaignRef = useRef(campaignId);
  campaignRef.current = campaignId;

  /** `null` quando a leitura falha; a lista anterior fica como estava. */
  const refresh = useCallback(async () => {
    const { data, error } = await listActiveCombats(browserDb(), campaignId);
    if (error || campaignRef.current !== campaignId) return null;
    const rows = (data ?? []) as ActiveCombat[];
    setCombats(rows);
    setCombatId((current) => rows.some((row) => row.id === current) ? current : rows[0]?.id ?? "");
    return rows;
  }, [campaignId]);

  useEffect(() => {
    if (canManage) void refresh();
  }, [canManage, refresh]);

  /** A API regenera o conteúdo pela seed e insere o bloco no combate ativo. */
  async function insert(entry: GeneratedEntry, rows: readonly SystemFieldRow[]) {
    if (!canManage || entry.ai || entry.kind === "item" || !combatBlockOf(entry.details) || !combatId) return;
    const { request, error } = applyRequest(entry, rows, { combatId, saveEntity }, systemName);
    if (error) { setMessage(error); return; }
    const signature = orderSignature(campaignId, request);
    if (inFlight.current.has(signature)) return;
    inFlight.current.add(signature);
    setLoading(true); setMessage("");
    try {
      const payload = await sessionJson<{ application?: { participant_name?: string } } | null>(
        `/api/v1/campaigns/${encodeURIComponent(campaignId)}/content/apply`,
        { method: "POST", body: { ...request, idempotency_key: orderKeys.keyFor(signature) } },
        { missingApi: "Configure NEXT_PUBLIC_API_URL para acessar a API.", signedOut: "Entre na campanha para inserir no combate.", rejected: "Não foi possível inserir no combate." },
      );
      orderKeys.confirm(signature);
      if (request.save_entity) savedContent.current.add(savedSignature(campaignId, entry));
      setMessage(`${payload?.application?.participant_name ?? entry.name} entrou no combate${request.save_entity ? " e foi salvo no mundo" : ""}.`);
    } catch (failure) {
      const unconfirmed = failure instanceof ApiError && (failure.kind === "network" || failure.kind === "timeout" || failure.status >= 500);
      const reason = failure instanceof Error ? failure.message : "Falha ao inserir no combate.";
      if (unconfirmed) setMessage(`${reason} A inserção não foi confirmada. Use Inserir no combate para repetir sem duplicar.`);
      else {
        // Combate encerrado ou removido depois que a lista foi lida.
        const stale = failure instanceof ApiError && (failure.status === 404 || failure.status === 409);
        const updated = stale && await refresh();
        setMessage(updated ? `${reason} A lista de combates foi atualizada.` : reason);
      }
    } finally {
      inFlight.current.delete(signature);
      setLoading(false);
    }
  }

  /** Chamada logo depois de gerar; item e rascunho de IA nunca entram. */
  async function autoInsert(entry: GeneratedEntry) {
    if (!auto || !canManage || entry.ai || entry.kind === "item") return;
    const current = await refresh();
    if (!current) { setMessage("Não foi possível ler os combates ativos. Use Inserir no combate."); return; }
    const blocker = autoInsertBlocker(entry, current, combatId);
    if (blocker) setMessage(blocker);
    else await insert(entry, fieldsToRows(entry.system?.fields));
  }

  return { combats, combatId, setCombatId, saveEntity, setSaveEntity, auto, setAuto, savedContent, refresh, insert, autoInsert };
}

type CombatInsert = ReturnType<typeof useCombatInsert>;

function CombatSelect({ insert, id, label }: { insert: CombatInsert; id: string; label: string }) {
  return <>
    <label className="select-label" htmlFor={id}>{label}</label>
    <select id={id} value={insert.combatId} onChange={(event) => insert.setCombatId(event.target.value)}>
      {insert.combats.map((combat) => <option key={combat.id} value={combat.id}>{combat.title}</option>)}
    </select>
  </>;
}

/** Opção escolhida antes de gerar, desligada por padrão. */
export function AutoInsertOptions({ insert }: { insert: CombatInsert }) {
  return <div className="generation-actions">
    <label><input type="checkbox" checked={insert.auto} onChange={(event) => insert.setAuto(event.target.checked)} /> Inserir no combate assim que gerar</label>
    {insert.auto && (insert.combats.length ? <>
      <CombatSelect insert={insert} id="generation-auto-combat" label="Combate da inserção automática" />
      <label><input type="checkbox" checked={insert.saveEntity} onChange={(event) => insert.setSaveEntity(event.target.checked)} /> Salvar no mundo ao inserir</label>
    </> : <p>Nenhum combate ativo: abra uma cena em Modo cena.</p>)}
  </div>;
}

/** Inserção manual, dentro do quadro do bloco de combate. */
export function CombatInsertActions({ insert, disabled, onInsert }: { insert: CombatInsert; disabled: boolean; onInsert: () => void }) {
  return <div className="generation-actions">
    {insert.combats.length ? <>
      <CombatSelect insert={insert} id="generation-combat" label="Combate ativo" />
      <label><input type="checkbox" checked={insert.saveEntity} onChange={(event) => insert.setSaveEntity(event.target.checked)} /> Também salvar no mundo</label>
      <button className="primary" type="button" disabled={disabled || !insert.combatId} onClick={onInsert}>Inserir no combate</button>
    </> : <p>Abra uma cena em Modo cena para inserir este bloco no combate.</p>}
    <button className="quiet" type="button" disabled={disabled} onClick={() => void insert.refresh()}>Atualizar combates</button>
  </div>;
}
