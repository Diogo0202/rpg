"use client";

import { FormEvent, useEffect, useRef, useState } from "react";

import { browserDb } from "../lib/data/browser";
import * as hunter from "../lib/data/hunter";
import { authenticatedPost } from "./character-effects-panel";
import styles from "./system-roll-panel.module.css";

/**
 * ATL-04: Hunter cells persisted per campaign (migration 20261026190000). Members read; owner and masters edit.
 * F4: Desesperação (Desperation) and Perigo (Danger) live only here; a sheet joins one cell (hunter_cell_members).
 */
/** Notas e ameaça chegam nulas para quem não é dono nem mestre. */
type Cell = { id: string; name: string; danger: number; desperation: number; notes: string | null; version: number };
type Member = { cell_id: string; sheet_id: string; role: string };
type Target = { id: string; cell_id: string; name: string; kind: "antagonista" | "alvo"; status: string; threat: number | null; notes: string | null; updated_at: string };
type Bond = { id: string; cell_id: string; from_sheet_id: string; to_sheet_id: string | null; to_target_id: string | null; kind: string; description: string };
type Sheet = { id: string; name: string };

const STATUSES: Record<string, string> = { ativo: "Ativo", vigiado: "Vigiado", neutralizado: "Neutralizado", fugitivo: "Fugitivo" };
const BOND_KINDS: Record<string, string> = { confianca: "Confiança", divida: "Dívida", rivalidade: "Rivalidade", juramento: "Juramento", suspeita: "Suspeita", protecao: "Proteção" };
type CellChanges = Partial<{ name: string; danger: number; desperation: number; notes: string }>;
/** Só os campos que a pessoa mexeu, com a versão da célula que estava na tela quando ela começou. */
type CellDraft = { version: number; changes: CellChanges };
/** Formulário aberto de um membro, alvo ou vínculo; `base` é o que a pessoa leu ao abrir. */
type ItemEdit =
  | { type: "member"; id: string; base: string; role: string }
  | { type: "target"; id: string; base: string; name: string; kind: Target["kind"]; threat: number; notes: string }
  | { type: "bond"; id: string; base: { kind: string; description: string }; kind: string; description: string };
type WriteResult = { error: unknown; data?: unknown };
const STALE = "Outra gravação mudou ou removeu este registro depois que você abriu. Nada foi sobrescrito e o seu texto continua no formulário.";

export function HunterCellsPanel({ campaignId, canManage, refreshKey = 0, onChanged }: {
  campaignId: string; canManage: boolean; refreshKey?: number; onChanged?: () => void;
}) {
  const campaignRef = useRef(campaignId);
  campaignRef.current = campaignId;
  const [cells, setCells] = useState<Cell[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [targets, setTargets] = useState<Target[]>([]);
  const [bonds, setBonds] = useState<Bond[]>([]);
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [newCell, setNewCell] = useState("");
  const [drafts, setDrafts] = useState<Record<string, CellDraft>>({});
  const [edit, setEdit] = useState<ItemEdit | null>(null);
  const [memberDraft, setMemberDraft] = useState({ sheetId: "", role: "" });
  const [targetDraft, setTargetDraft] = useState({ name: "", kind: "antagonista" as Target["kind"], threat: 1, notes: "" });
  const [bondDraft, setBondDraft] = useState({ from: "", to: "", kind: "confianca", description: "" });

  useEffect(() => {
    const requestCampaign = campaignId;
    let active = true;
    async function load() {
      try {
        const db = browserDb();
        const [cellResult, memberResult, targetResult, bondResult, sheetResult] = await Promise.all([
          hunter.listCells(db, requestCampaign),
          hunter.listCellMembers(db, requestCampaign),
          hunter.listCellTargets(db, requestCampaign),
          hunter.listCellBonds(db, requestCampaign),
          hunter.listPublicSheetNames(db, requestCampaign),
        ]);
        if (!active || campaignRef.current !== requestCampaign) return;
        const failed = [cellResult, memberResult, targetResult, bondResult, sheetResult].find((result) => result.error);
        if (failed?.error) throw failed.error;
        setCells((cellResult.data ?? []) as Cell[]);
        setMembers((memberResult.data ?? []) as Member[]);
        setTargets((targetResult.data ?? []) as Target[]);
        setBonds((bondResult.data ?? []) as Bond[]);
        setSheets((sheetResult.data ?? []) as Sheet[]);
      } catch {
        if (active) setMessage("Não foi possível carregar as células de caçadores.");
      }
    }
    void load();
    return () => { active = false; };
  }, [campaignId, revision, refreshKey]);

  const cell = cells.find((item) => item.id === selectedId) ?? cells[0];
  const draft = cell ? drafts[cell.id] : undefined;
  const shown = cell ? { name: cell.name, danger: cell.danger, desperation: cell.desperation, notes: cell.notes ?? "", ...draft?.changes } : null;
  const conflict = Boolean(cell && draft && draft.version !== cell.version);

  function change(changes: CellChanges) {
    if (!cell) return;
    setSelectedId(cell.id);
    setDrafts((current) => {
      const previous = current[cell.id] ?? { version: cell.version, changes: {} };
      return { ...current, [cell.id]: { version: previous.version, changes: { ...previous.changes, ...changes } } };
    });
  }
  const dropDraft = (cellId: string) => setDrafts((current) => Object.fromEntries(Object.entries(current).filter(([id]) => id !== cellId)));

  const sheetName = (id: string | null) => sheets.find((sheet) => sheet.id === id)?.name ?? "Ficha sem acesso";
  const cellMembers = members.filter((member) => member.cell_id === cell?.id);
  const cellTargets = targets.filter((target) => target.cell_id === cell?.id);
  const cellBonds = bonds.filter((bond) => bond.cell_id === cell?.id);

  /** Grava e relê. Zero linhas tocadas é conflito: o formulário fica como está. */
  async function write(action: () => PromiseLike<WriteResult>, done: string): Promise<boolean> {
    if (!canManage || busy) return false;
    setBusy(true); setMessage("");
    try {
      const { error, data } = await action();
      if (error) throw error;
      const stale = Array.isArray(data) && data.length === 0;
      setMessage(stale ? STALE : done);
      setRevision((value) => value + 1);
      if (!stale) onChanged?.();
      return !stale;
    } catch (error) {
      setMessage((error as { code?: string }).code === "23505"
        ? "Já existe um registro assim: nome de célula repetido ou ficha que já está em outra célula. Seu texto continua no formulário."
        : "A gravação falhou. Confira os limites e se você é mestre da campanha.");
      return false;
    } finally { setBusy(false); }
  }

  async function createCell(event: FormEvent) {
    event.preventDefault();
    const name = newCell.trim();
    if (name.length < 2 || name.length > 120) { setMessage("O nome da célula precisa ter de 2 a 120 caracteres."); return; }
    if (await write(() => hunter.createCell(browserDb(), campaignId, name), "Célula criada.")) setNewCell("");
  }
  async function saveDraft(version: number) {
    if (!cell || !draft) return;
    const changes = { ...draft.changes, ...(draft.changes.name === undefined ? {} : { name: draft.changes.name.trim() }) };
    const { name, danger, desperation, notes } = { ...cell, notes: cell.notes ?? "", ...changes };
    if (name.length < 2 || name.length > 120 || [danger, desperation].some((value) => !Number.isInteger(value) || value < 0 || value > 5) || notes.length > 4000) {
      setMessage("O nome tem de 2 a 120 caracteres, Perigo e Desesperação vão de 0 a 5 e as notas até 4000."); return;
    }
    if (await write(() => hunter.updateCell(browserDb(), { id: cell.id, version }, changes), "Célula atualizada.")) dropDraft(cell.id);
  }
  function saveCell(event: FormEvent) {
    event.preventDefault();
    if (!draft) { setMessage("Nada mudou nesta célula."); return; }
    void saveDraft(draft.version);
  }
  async function removeCell() {
    if (!cell || !window.confirm(`Excluir a célula ${cell.name}? Membros, alvos e vínculos saem junto.`)) return;
    if (await write(() => hunter.deleteCell(browserDb(), cell), "Célula excluída.")) { dropDraft(cell.id); setSelectedId(""); setEdit(null); }
  }
  /** F4: one-step change through adjust_hunter_cell (atomic, idempotent by operation id, logged in hunter_events). */
  function adjust(dangerDelta: number, desperationDelta: number) {
    if (!cell || !canManage || busy) return;
    const { id, version } = cell;
    const operationId = crypto.randomUUID();
    setBusy(true); setMessage("");
    void authenticatedPost(`/api/v1/hunter/cells/${id}/adjust`, { operation_id: operationId, danger_delta: dangerDelta, desperation_delta: desperationDelta })
      .then((result) => {
        const saved = (result as { cell?: { version?: number } }).cell?.version;
        // The click supersedes a typed value of the same number; the text draft stays on the new version.
        setDrafts((current) => {
          const previous = current[id];
          if (!previous || previous.version !== version || saved !== version + 1) return current;
          const changes = { ...previous.changes };
          if (dangerDelta) delete changes.danger;
          if (desperationDelta) delete changes.desperation;
          return { ...current, [id]: { version: saved, changes } };
        });
        setMessage("Célula ajustada."); setRevision((value) => value + 1); onChanged?.();
      })
      .catch((error: unknown) => setMessage(error instanceof Error ? error.message : "O ajuste falhou."))
      .finally(() => setBusy(false));
  }
  async function addMember(event: FormEvent) {
    event.preventDefault();
    if (!cell || !memberDraft.sheetId) return;
    if (await write(() => hunter.addCellMember(browserDb(), { cellId: cell.id, campaignId, sheetId: memberDraft.sheetId, role: memberDraft.role.trim().slice(0, 80) }), "Membro incluído."))
      setMemberDraft({ sheetId: "", role: "" });
  }
  async function addTarget(event: FormEvent) {
    event.preventDefault();
    const name = targetDraft.name.trim();
    if (!cell || name.length < 2 || name.length > 120) { setMessage("O alvo precisa de um nome de 2 a 120 caracteres."); return; }
    if (await write(() => hunter.addCellTarget(browserDb(), { cellId: cell.id, name, kind: targetDraft.kind, threat: targetDraft.threat, notes: targetDraft.notes.slice(0, 2000) }), "Alvo registrado."))
      setTargetDraft({ name: "", kind: "antagonista", threat: 1, notes: "" });
  }
  async function addBond(event: FormEvent) {
    event.preventDefault();
    if (!cell || !bondDraft.from || !bondDraft.to) return;
    const [kind, id] = bondDraft.to.split(":");
    if (kind === "sheet" && id === bondDraft.from) { setMessage("Um vínculo liga duas fichas diferentes."); return; }
    if (await write(() => hunter.addCellBond(browserDb(), {
      cellId: cell.id, campaignId, fromSheetId: bondDraft.from, kind: bondDraft.kind, description: bondDraft.description.slice(0, 500),
      toSheetId: kind === "sheet" ? id : null, toTargetId: kind === "target" ? id : null,
    }), "Vínculo registrado.")) setBondDraft({ from: "", to: "", kind: "confianca", description: "" });
  }

  /** What the database holds now for the open form; null once the record is gone. */
  function currentBase(open: ItemEdit): ItemEdit["base"] | null {
    if (open.type === "member") return cellMembers.find((item) => item.sheet_id === open.id)?.role ?? null;
    if (open.type === "target") return cellTargets.find((item) => item.id === open.id)?.updated_at ?? null;
    const bond = cellBonds.find((item) => item.id === open.id);
    return bond ? { kind: bond.kind, description: bond.description } : null;
  }
  async function saveItem(open: ItemEdit) {
    if (!cell) return;
    if (open.type === "target" && (open.name.trim().length < 2 || !Number.isInteger(open.threat) || open.threat < 0 || open.threat > 5)) {
      setMessage("O alvo precisa de um nome de 2 a 120 caracteres e ameaça de 0 a 5."); return;
    }
    const saved = await write(() => open.type === "member"
      ? hunter.updateCellMemberRole(browserDb(), cell.id, open.id, open.base, open.role.trim())
      : open.type === "target"
        ? hunter.updateCellTarget(browserDb(), { id: open.id, updated_at: open.base }, { name: open.name.trim(), kind: open.kind, threat: open.threat, notes: open.notes })
        : hunter.updateCellBond(browserDb(), { id: open.id, ...open.base }, { kind: open.kind, description: open.description }),
    "Alteração salva.");
    if (saved) setEdit(null);
  }
  function editForm(open: ItemEdit, label: string) {
    const current = currentBase(open);
    const changed = current !== null && JSON.stringify(current) !== JSON.stringify(open.base);
    return <form aria-label={`Editar ${label}`} onSubmit={(event) => { event.preventDefault(); void saveItem(open); }}>
      {open.type === "member" && <label>Papel de {label}<input maxLength={80} autoFocus value={open.role} onChange={(event) => setEdit({ ...open, role: event.target.value })} /></label>}
      {open.type === "target" && <>
        <div className={styles.inline}>
          <label>Nome do alvo<input maxLength={120} autoFocus value={open.name} onChange={(event) => setEdit({ ...open, name: event.target.value })} /></label>
          <label>Tipo do alvo<select value={open.kind} onChange={(event) => setEdit({ ...open, kind: event.target.value as Target["kind"] })}><option value="antagonista">Antagonista</option><option value="alvo">Alvo</option></select></label>
          <label>Ameaça do alvo<input type="number" min={0} max={5} value={open.threat} onChange={(event) => setEdit({ ...open, threat: Number(event.target.value) })} /></label>
        </div>
        <label>Notas do alvo<textarea maxLength={2000} value={open.notes} onChange={(event) => setEdit({ ...open, notes: event.target.value })} /></label>
      </>}
      {open.type === "bond" && <>
        <label>Tipo do vínculo<select autoFocus value={open.kind} onChange={(event) => setEdit({ ...open, kind: event.target.value })}>{Object.entries(BOND_KINDS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label>Descrição do vínculo<input maxLength={500} value={open.description} onChange={(event) => setEdit({ ...open, description: event.target.value })} /></label>
      </>}
      <div className={styles.inline}>
        <button className={styles.rollButton} type="submit" disabled={busy}>Salvar alteração</button>
        {changed && <button type="button" disabled={busy} onClick={() => { const rebased = { ...open, base: current } as ItemEdit; setEdit(rebased); void saveItem(rebased); }}>Salvar por cima</button>}
        <button type="button" onClick={() => setEdit(null)}>Cancelar</button>
      </div>
    </form>;
  }
  const editing = (type: ItemEdit["type"], id: string) => edit?.type === type && edit.id === id ? edit : null;

  return <section className={`content ${styles.panel}`} aria-label="Células de caçadores">
    <header className={styles.header}><div><p className={styles.eyebrow}>CAÇADOR · CÉLULAS</p><h2>Células da campanha</h2></div><p>{canManage ? "Você edita as células como mestre." : "Leitura para os membros da campanha; o mestre edita."}</p><button type="button" onClick={() => setRevision((value) => value + 1)}>Atualizar células</button></header>
    {message && <p className={styles.message} role="status">{message}</p>}
    {canManage && <p className={styles.note}>Notas e ameaça: só você e os mestres leem.</p>}
    <div className={styles.layout}>
      <article className={styles.card}>
        <h3>Células</h3>
        {cells.length ? <ul className={styles.cellList}>{cells.map((item) => <li key={item.id}><button type="button" aria-pressed={item.id === cell?.id} onClick={() => setSelectedId(item.id)}>{item.name} · Perigo {item.danger} · Desesperação {item.desperation}</button></li>)}</ul> : <p>Nenhuma célula registrada.</p>}
        {canManage && <form className={styles.inline} onSubmit={createCell}><label>Nova célula<input value={newCell} maxLength={120} onChange={(event) => setNewCell(event.target.value)} /></label><button className={styles.rollButton} type="submit" disabled={busy}>Criar</button></form>}
      </article>
      {cell && shown && <article className={styles.card}>
        <h3>{cell.name}</h3>
        {canManage ? <form aria-label="Editar célula" onSubmit={saveCell}>
          <label>Nome da célula<input maxLength={120} value={shown.name} onChange={(event) => change({ name: event.target.value })} /></label>
          <div className={styles.inline}>
            <label>Perigo<input type="number" min={0} max={5} value={shown.danger} onChange={(event) => change({ danger: Number(event.target.value) })} /></label>
            <label>Desesperação<input type="number" min={0} max={5} value={shown.desperation} onChange={(event) => change({ desperation: Number(event.target.value) })} /></label>
          </div>
          <div className={styles.inline} role="group" aria-label="Ajuste rápido da célula">
            <button type="button" disabled={busy || cell.danger <= 0} onClick={() => adjust(-1, 0)}>Perigo −1</button>
            <button type="button" disabled={busy || cell.danger >= 5} onClick={() => adjust(1, 0)}>Perigo +1</button>
            <button type="button" disabled={busy || cell.desperation <= 0} onClick={() => adjust(0, -1)}>Desesperação −1</button>
            <button type="button" disabled={busy || cell.desperation >= 5} onClick={() => adjust(0, 1)}>Desesperação +1</button>
          </div>
          <label>Notas<textarea maxLength={4000} value={shown.notes} onChange={(event) => change({ notes: event.target.value })} /></label>
          {conflict && <p className={styles.note} role="alert">Outra gravação mudou esta célula. Agora ela está como &quot;{cell.name}&quot;, Perigo {cell.danger}, Desesperação {cell.desperation}, notas: {cell.notes || "vazias"}. Seu texto continua no formulário.</p>}
          <div className={styles.inline}>
            <button className={styles.rollButton} type="submit" disabled={busy}>Salvar célula</button>
            {conflict && <button type="button" disabled={busy} onClick={() => void saveDraft(cell.version)}>Salvar o que mudei por cima</button>}
            {draft && <button type="button" onClick={() => dropDraft(cell.id)}>Descartar minhas mudanças</button>}
            <button type="button" disabled={busy} onClick={() => void removeCell()}>Excluir célula</button>
          </div>
        </form> : <p className={styles.poolLine}>Perigo <b>{cell.danger}</b> · Desesperação <b>{cell.desperation}</b>{cell.notes ? ` · ${cell.notes}` : ""}</p>}

        <h3>Membros</h3>
        <ul className={styles.rows}>{cellMembers.map((member) => { const open = editing("member", member.sheet_id); const name = sheetName(member.sheet_id); return <li key={member.sheet_id}><span>{name}{member.role ? ` · ${member.role}` : ""}</span>
          {canManage && <span>
            <button type="button" aria-label={`editar ${name}`} disabled={busy} onClick={() => setEdit({ type: "member", id: member.sheet_id, base: member.role, role: member.role })}>editar</button>
            <button type="button" aria-label={`remover ${name}`} disabled={busy} onClick={() => void write(() => hunter.removeCellMember(browserDb(), cell.id, member.sheet_id), "Membro removido.")}>remover</button>
          </span>}
          {open && editForm(open, name)}</li>; })}</ul>
        {canManage && <form className={styles.inline} onSubmit={addMember}>
          <label>Ficha<select value={memberDraft.sheetId} onChange={(event) => setMemberDraft({ ...memberDraft, sheetId: event.target.value })}><option value="">Selecione</option>{sheets.filter((sheet) => !members.some((member) => member.sheet_id === sheet.id)).map((sheet) => <option key={sheet.id} value={sheet.id}>{sheet.name}</option>)}</select></label>
          <label>Papel<input maxLength={80} value={memberDraft.role} onChange={(event) => setMemberDraft({ ...memberDraft, role: event.target.value })} /></label>
          <button className={styles.rollButton} type="submit" disabled={busy || !memberDraft.sheetId}>Incluir</button>
        </form>}

        <h3>Antagonistas e alvos</h3>
        <ul className={styles.rows}>{cellTargets.map((target) => { const open = editing("target", target.id); return <li key={target.id}><span>{target.name} · {target.kind === "alvo" ? "Alvo" : "Antagonista"} {canManage && target.threat !== null ? ` · ameaça ${target.threat}` : ""} · {STATUSES[target.status] ?? target.status}{target.notes ? ` · ${target.notes}` : ""}</span>
          {canManage && <span>
            <select aria-label={`Situação de ${target.name}`} value={target.status} disabled={busy} onChange={(event) => void write(() => hunter.setCellTargetStatus(browserDb(), target.id, event.target.value), "Situação atualizada.")}>{Object.entries(STATUSES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
            <button type="button" aria-label={`editar ${target.name}`} disabled={busy} onClick={() => setEdit({ type: "target", id: target.id, base: target.updated_at, name: target.name, kind: target.kind, threat: target.threat ?? 1, notes: target.notes ?? "" })}>editar</button>
            <button type="button" aria-label={`remover ${target.name}`} disabled={busy} onClick={() => void write(() => hunter.removeCellTarget(browserDb(), target.id), "Alvo removido.")}>remover</button>
          </span>}
          {open && editForm(open, target.name)}</li>; })}</ul>
        {canManage && <form onSubmit={addTarget}>
          <div className={styles.inline}>
            <label>Nome<input maxLength={120} value={targetDraft.name} onChange={(event) => setTargetDraft({ ...targetDraft, name: event.target.value })} /></label>
            <label>Tipo<select value={targetDraft.kind} onChange={(event) => setTargetDraft({ ...targetDraft, kind: event.target.value as Target["kind"] })}><option value="antagonista">Antagonista</option><option value="alvo">Alvo</option></select></label>
            <label>Ameaça<input type="number" min={0} max={5} value={targetDraft.threat} onChange={(event) => setTargetDraft({ ...targetDraft, threat: Number(event.target.value) })} /></label>
          </div>
          <label>Notas<textarea maxLength={2000} value={targetDraft.notes} onChange={(event) => setTargetDraft({ ...targetDraft, notes: event.target.value })} /></label>
          <button className={styles.rollButton} type="submit" disabled={busy}>Registrar alvo</button>
        </form>}

        <h3>Vínculos</h3>
        <ul className={styles.rows}>{cellBonds.map((bond) => {
          const open = editing("bond", bond.id);
          const label = `${sheetName(bond.from_sheet_id)} → ${bond.to_sheet_id ? sheetName(bond.to_sheet_id) : cellTargets.find((target) => target.id === bond.to_target_id)?.name ?? "alvo"}`;
          return <li key={bond.id}><span>{label} · {BOND_KINDS[bond.kind] ?? bond.kind}{bond.description ? ` · ${bond.description}` : ""}</span>
            {canManage && <span>
              <button type="button" aria-label={`editar vínculo ${label}`} disabled={busy} onClick={() => setEdit({ type: "bond", id: bond.id, base: { kind: bond.kind, description: bond.description }, kind: bond.kind, description: bond.description })}>editar</button>
              <button type="button" aria-label={`remover vínculo ${label}`} disabled={busy} onClick={() => void write(() => hunter.removeCellBond(browserDb(), bond.id), "Vínculo removido.")}>remover</button>
            </span>}
            {open && editForm(open, label)}</li>;
        })}</ul>
        {canManage && cellMembers.length > 0 && <form onSubmit={addBond}>
          <div className={styles.inline}>
            <label>De<select value={bondDraft.from} onChange={(event) => setBondDraft({ ...bondDraft, from: event.target.value })}><option value="">Membro</option>{cellMembers.map((member) => <option key={member.sheet_id} value={member.sheet_id}>{sheetName(member.sheet_id)}</option>)}</select></label>
            <label>Para<select value={bondDraft.to} onChange={(event) => setBondDraft({ ...bondDraft, to: event.target.value })}><option value="">Membro ou alvo</option>
              {cellMembers.map((member) => <option key={member.sheet_id} value={`sheet:${member.sheet_id}`}>{sheetName(member.sheet_id)}</option>)}
              {cellTargets.map((target) => <option key={target.id} value={`target:${target.id}`}>{target.name}</option>)}</select></label>
            <label>Tipo<select value={bondDraft.kind} onChange={(event) => setBondDraft({ ...bondDraft, kind: event.target.value })}>{Object.entries(BOND_KINDS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
          </div>
          <label>Descrição<input maxLength={500} value={bondDraft.description} onChange={(event) => setBondDraft({ ...bondDraft, description: event.target.value })} /></label>
          <button className={styles.rollButton} type="submit" disabled={busy || !bondDraft.from || !bondDraft.to}>Registrar vínculo</button>
        </form>}
      </article>}
    </div>
  </section>;
}
