"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { browserDb } from "../lib/data/browser";
import { listActiveCombats } from "../lib/data/combat";
import { createEntity, findEntity } from "../lib/data/world";
import { ApiError } from "../lib/api/http";
import { sessionJson } from "../lib/api/session";
import { combatBlockOf } from "../lib/generated-content";
import { fieldsToRows, type SystemFieldRow } from "../lib/generation-fields";
import {
  applyRequest, autoInsertBlocker, createContentLedger, createOrderKeys, generatedEntityBody, keepsPending, orderSignature,
  savedSignature, withSystemFields, type ActiveCombat, type GeneratedEntry, type PendingInsert,
} from "../lib/generation-orders";

// Fora do componente: chave, registro salvo e pendências sobrevivem à troca de aba.
const orderKeys = createOrderKeys();
const ledger = createContentLedger();

type Options = {
  campaignId: string; viewerId: string; canManage: boolean; setMessage: (message: string) => void; setLoading: (loading: boolean) => void;
  /** Nome digitado no formulário; só vale quando o conteúdo gerado não trouxe um. */
  systemName?: string;
};

/** GER-06: combates ativos, inserção manual e inserção automática do conteúdo gerado. */
export function useCombatInsert({ campaignId, viewerId, canManage, setMessage, setLoading, systemName }: Options) {
  const [combats, setCombats] = useState<ActiveCombat[]>([]);
  const [combatId, setCombatId] = useState("");
  const [saveEntity, setSaveEntity] = useState(true);
  const [auto, setAuto] = useState(false);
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

  /** Falso só quando o banco confirma que o registro salvo foi excluído. */
  async function isSaved(content: string) {
    const id = ledger.savedId(content);
    if (id === undefined) return false;
    if (id === null) return true;
    const { data, error } = await findEntity(browserDb(), campaignId, id);
    if (error || data) return true;
    ledger.forget(content);
    return false;
  }

  /** Grava com o mesmo id até confirmar; `false` quando não deu para confirmar. */
  async function writeEntity(entry: GeneratedEntry, content: string) {
    const id = ledger.startSave(content);
    try {
      const { error } = await createEntity(browserDb(), {
        id, campaignId, createdBy: viewerId, kind: entry.kind === "item" ? "item" : "npc", name: entry.name, body: generatedEntityBody(entry),
      });
      // 23505: a tentativa anterior gravou, mas a resposta se perdeu.
      if (!error || error.code === "23505") { ledger.saved(content, id); return true; }
      if (error.code) ledger.dropSave(content);
    } catch { /* sem resposta: continua pendente */ }
    return false;
  }

  /** Botão "Salvar no mundo". */
  async function saveEntry(entry: GeneratedEntry) {
    const content = savedSignature(campaignId, entry);
    if (ledger.pendingInsert(content)) {
      setMessage("A inserção no combate deste conteúdo ficou sem confirmação e pode já tê-lo salvo. Repita a inserção antes de salvar.");
      return;
    }
    setLoading(true); setMessage("");
    try {
      if (await isSaved(content)) setMessage("Este conteúdo já está salvo no mundo. Para mudar os campos, edite o registro em Mundo.");
      else setMessage(await writeEntity(entry, content) ? "Conteúdo salvo na biblioteca do mundo." : "Falha ao gravar. Confira suas permissões e as migrations.");
    } finally { setLoading(false); }
  }

  /** Ordem nova; devolve o motivo em texto quando não dá para montá-la. */
  async function newOrder(entry: GeneratedEntry, rows: readonly SystemFieldRow[], content: string): Promise<PendingInsert | string> {
    const { request, error } = applyRequest(entry, rows, { combatId, saveEntity }, systemName);
    if (error) return error;
    if (request.save_entity) {
      // A gravação pelo botão se resolve antes, com o mesmo id.
      if (ledger.pendingSave(content) && !await writeEntity(withSystemFields(entry, rows, systemName).entry, content)) {
        return "A gravação anterior no mundo segue sem confirmação. Nada foi inserido. Tente de novo.";
      }
      if (await isSaved(content)) request.save_entity = false;
    }
    const signature = orderSignature(campaignId, request);
    return { signature, body: { ...request, idempotency_key: orderKeys.keyFor(signature) } };
  }

  /** A API regenera o conteúdo pela seed. Uma ordem sem confirmação é repetida como foi enviada. */
  async function insert(entry: GeneratedEntry, rows: readonly SystemFieldRow[]) {
    if (!canManage || entry.ai || entry.kind === "item") return;
    const content = savedSignature(campaignId, entry);
    const pending = ledger.pendingInsert(content);
    if (!pending && (!combatBlockOf(entry.details) || !combatId)) return;
    if (inFlight.current.has(content)) return;
    inFlight.current.add(content);
    setLoading(true); setMessage("");
    try {
      const order = pending ?? await newOrder(entry, rows, content);
      if (typeof order === "string") { setMessage(order); return; }
      const { signature, body } = order;
      // Guardada antes do envio: vale mesmo se o narrador trocar de aba durante o pedido.
      if (body.save_entity) ledger.holdInsert(content, order);
      try {
        const payload = await sessionJson<{ application?: { participant_name?: string; entity_id?: string | null } } | null>(
          `/api/v1/campaigns/${encodeURIComponent(campaignId)}/content/apply`,
          { method: "POST", body },
          { missingApi: "Configure NEXT_PUBLIC_API_URL para acessar a API.", signedOut: "Entre na campanha para inserir no combate.", rejected: "Não foi possível inserir no combate." },
        );
        orderKeys.confirm(signature);
        ledger.releaseInsert(content);
        const already = !body.save_entity && ledger.savedId(content) !== undefined;
        if (body.save_entity) ledger.saved(content, payload?.application?.entity_id ?? null);
        setMessage(`${payload?.application?.participant_name ?? entry.name} entrou no combate${body.save_entity ? " e foi salvo no mundo" : ""}.`
          + (already ? " O registro já estava no mundo." : "") + (pending ? " Este era o pedido que aguardava confirmação." : ""));
      } catch (failure) {
        const reason = failure instanceof Error ? failure.message : "Falha ao inserir no combate.";
        if (keepsPending(failure, Boolean(pending))) {
          setMessage(`${reason} A inserção não foi confirmada. Use Inserir no combate para repetir sem duplicar.`);
          return;
        }
        ledger.releaseInsert(content);
        // Combate encerrado ou removido depois que a lista foi lida.
        const stale = failure instanceof ApiError && (failure.status === 404 || failure.status === 409);
        const updated = stale && await refresh();
        setMessage(updated ? `${reason} A lista de combates foi atualizada.` : reason);
      }
    } finally {
      inFlight.current.delete(content);
      setLoading(false);
    }
  }

  /** Chamada logo depois de gerar; item e rascunho de IA nunca entram. */
  async function autoInsert(entry: GeneratedEntry) {
    if (!auto || !canManage || entry.ai || entry.kind === "item") return;
    if (ledger.pendingInsert(savedSignature(campaignId, entry))) { await insert(entry, []); return; }
    const current = await refresh();
    if (!current) { setMessage("Não foi possível ler os combates ativos. Use Inserir no combate."); return; }
    const blocker = autoInsertBlocker(entry, current, combatId);
    if (blocker) setMessage(blocker);
    else await insert(entry, fieldsToRows(entry.system?.fields));
  }

  const pendingFor = (entry: GeneratedEntry) => Boolean(ledger.pendingInsert(savedSignature(campaignId, entry)));

  return { combats, combatId, setCombatId, saveEntity, setSaveEntity, auto, setAuto, refresh, saveEntry, insert, autoInsert, pendingFor };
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

/** Aparece mesmo sem combate ativo: a repetição é o que resolve a pendência. */
export function PendingInsertNotice({ insert, entry, disabled }: { insert: CombatInsert; entry: GeneratedEntry; disabled: boolean }) {
  if (!insert.pendingFor(entry)) return null;
  return <div className="generation-actions">
    <p>A inserção deste conteúdo no combate aguarda confirmação.</p>
    <button className="quiet" type="button" disabled={disabled} onClick={() => void insert.insert(entry, [])}>Repetir inserção pendente</button>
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
