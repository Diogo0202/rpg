"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { browserDb } from "../lib/data/browser";
import * as data from "../lib/data/npc-notes";
import { downloadText } from "../lib/download";
import { toJson, toMarkdown, toPrintHtml, type ExportDocument, type ExportNpc } from "../lib/npc-export";

/**
 * ATL-08: favoritos e versão pessoal de NPCs (privados de cada pessoa) e dossiês do narrador.
 * Quem lê o quê é decidido no banco (migration 20270115100200).
 */
type Npc = { id: string; name: string; body: { description?: unknown } };
type Note = { entity_id: string; favorite: boolean; personal_name: string; personal_description: string; notes: string; version: number };
type Dossier = { id: string; title: string; version: number };
type Section = { id: string; dossier_id: string; position: number; title: string; body: string; version: number };
type NoteText = { personal_name: string; personal_description: string; notes: string };
/** `version` é a lida ao abrir o formulário; null quando ainda não havia anotação. */
type NoteDraft = NoteText & { entityId: string; version: number | null };
type SectionDraft = { id: string; version: number; title: string; body: string };
type Result = { error: unknown; data?: unknown };

const STALE = "Outra gravação mudou ou removeu este registro depois que você abriu. Nada foi sobrescrito e o seu texto continua no formulário.";
const description = (npc: Npc) => String(npc.body.description ?? "");

async function loadAll(campaignId: string, canManage: boolean) {
  const db = browserDb();
  const empty = Promise.resolve({ data: [], error: null });
  const results = await Promise.all([
    data.listNpcs(db, campaignId), data.listNpcNotes(db, campaignId),
    canManage ? data.listDossiers(db, campaignId) : empty, canManage ? data.listDossierSections(db, campaignId) : empty,
  ]);
  const failed = results.find((result) => result.error);
  if (failed?.error) throw failed.error;
  const [npcs, notes, dossiers, sections] = results.map((result) => result.data ?? []);
  return { npcs: npcs as Npc[], notes: notes as Note[], dossiers: dossiers as Dossier[], sections: sections as Section[] };
}

function printDocument(document_: ExportDocument) {
  document.querySelector("iframe[data-print]")?.remove();
  const frame = document.createElement("iframe");
  frame.dataset.print = "true";
  frame.title = "Versão de impressão";
  // Sem allow-scripts: o conteúdo é só texto escapado.
  frame.setAttribute("sandbox", "allow-same-origin allow-modals");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0";
  frame.onload = () => frame.contentWindow?.print();
  frame.srcdoc = toPrintHtml(document_);
  document.body.appendChild(frame);
}

export function NarratorToolsPanel({ campaignId, canManage }: { campaignId: string; canManage: boolean }) {
  const [state, setState] = useState<Awaited<ReturnType<typeof loadAll>>>({ npcs: [], notes: [], dossiers: [], sections: [] });
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [noteDraft, setNoteDraft] = useState<NoteDraft | null>(null);
  const [newDossier, setNewDossier] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [titleDraft, setTitleDraft] = useState<{ id: string; version: number; title: string } | null>(null);
  const [sectionDraft, setSectionDraft] = useState<SectionDraft | null>(null);
  const [newSection, setNewSection] = useState({ title: "", body: "" });
  const [dragged, setDragged] = useState("");
  const [focus, setFocus] = useState("");
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    let active = true;
    loadAll(campaignId, canManage)
      .then((loaded) => { if (active) setState(loaded); })
      .catch(() => { if (active) setMessage("Não foi possível carregar favoritos e dossiês."); });
    return () => { active = false; };
  }, [campaignId, canManage, revision]);

  // Devolve o foco ao botão usado, depois que a lista muda de ordem.
  useEffect(() => {
    if (!focus || busy) return;
    const button = list.current?.querySelector<HTMLButtonElement>(`button[data-move="${focus}"]`);
    if (button && !button.disabled) button.focus();
    else list.current?.querySelector<HTMLButtonElement>(`button[data-move^="${focus.split(":")[0]}:"]:not(:disabled)`)?.focus();
  }, [focus, state, busy]);

  const { npcs, notes, dossiers, sections } = state;
  const noteOf = (id: string) => notes.find((note) => note.entity_id === id);
  const favorites = npcs.filter((npc) => noteOf(npc.id)?.favorite);
  const dossier = dossiers.find((item) => item.id === selectedId) ?? dossiers[0];
  const dossierSections = sections.filter((section) => section.dossier_id === dossier?.id);

  async function write(action: () => PromiseLike<Result>, done: string): Promise<boolean> {
    if (busy) return false;
    setBusy(true); setMessage("");
    try {
      const { error, data: rows } = await action();
      if (error) throw error;
      const stale = Array.isArray(rows) && rows.length === 0;
      setMessage(stale ? STALE : done);
      return !stale;
    } catch (error) {
      const code = (error as { code?: string }).code;
      setMessage(code === "PT409" || code === "23505" ? STALE : "A gravação falhou. Confira os limites e o seu acesso à campanha.");
      return false;
    } finally { setBusy(false); setRevision((value) => value + 1); }
  }

  function toggleFavorite(npc: Npc) {
    const note = noteOf(npc.id);
    void write(() => note ? data.setNpcFavorite(browserDb(), npc.id, !note.favorite) : data.insertNpcNote(browserDb(), { campaignId, entityId: npc.id, favorite: true }),
      note?.favorite ? "Favorito removido." : "NPC marcado como favorito.");
  }
  function openNote(npc: Npc) {
    const note = noteOf(npc.id);
    setNoteDraft({ entityId: npc.id, version: note?.version ?? null, personal_name: note?.personal_name ?? "", personal_description: note?.personal_description ?? description(npc), notes: note?.notes ?? "" });
  }
  async function saveNote(draft: NoteDraft) {
    const patch = { personal_name: draft.personal_name, personal_description: draft.personal_description, notes: draft.notes };
    if (await write(() => draft.version === null
      ? data.insertNpcNote(browserDb(), { campaignId, entityId: draft.entityId, ...patch })
      : data.updateNpcNote(browserDb(), draft.entityId, draft.version, patch), "Versão pessoal salva. O registro da campanha não mudou.")) setNoteDraft(null);
  }

  /** Relê antes de exportar: só sai o que o banco ainda entrega a esta pessoa. */
  async function collect(): Promise<Awaited<ReturnType<typeof loadAll>> | null> {
    try {
      const loaded = await loadAll(campaignId, canManage);
      setState(loaded);
      return loaded;
    } catch {
      setMessage("Não foi possível ler os dados para exportar.");
      return null;
    }
  }
  async function exportAs(format: "json" | "markdown" | "print", dossierId?: string) {
    const loaded = await collect();
    if (!loaded) return;
    const chosen = dossierId ? loaded.dossiers.find((item) => item.id === dossierId) : undefined;
    if (dossierId && !chosen) { setMessage("Este dossiê não está mais disponível."); return; }
    const exported: ExportNpc[] = chosen ? [] : loaded.npcs.flatMap((npc) => {
      const note = loaded.notes.find((item) => item.entity_id === npc.id);
      return note?.favorite ? [{ name: npc.name, description: description(npc), personalName: note.personal_name, personalDescription: note.personal_description, notes: note.notes }] : [];
    });
    const file: ExportDocument = {
      title: chosen?.title ?? "NPCs favoritos",
      npcs: exported,
      sections: chosen ? loaded.sections.filter((section) => section.dossier_id === chosen.id).map(({ title, body }) => ({ title, body })) : [],
    };
    const name = chosen ? "dossie" : "npcs-favoritos";
    if (format === "json") downloadText(`${name}.json`, toJson(file));
    else if (format === "markdown") downloadText(`${name}.md`, toMarkdown(file), "text/markdown;charset=utf-8");
    else printDocument(file);
  }

  async function createDossier(event: FormEvent) {
    event.preventDefault();
    if (!newDossier.trim()) return;
    if (await write(() => data.createDossier(browserDb(), campaignId, newDossier.trim()), "Dossiê criado.")) setNewDossier("");
  }
  async function saveTitle(draft: { id: string; version: number; title: string }) {
    if (!draft.title.trim()) { setMessage("O dossiê precisa de um título."); return; }
    if (await write(() => data.renameDossier(browserDb(), draft.id, draft.version, draft.title.trim()), "Título salvo.")) setTitleDraft(null);
  }
  async function addSection(event: FormEvent) {
    event.preventDefault();
    if (!dossier || !newSection.title.trim()) return;
    if (await write(() => data.createDossierSection(browserDb(), { campaignId, dossierId: dossier.id, title: newSection.title.trim(), body: newSection.body }), "Seção incluída."))
      setNewSection({ title: "", body: "" });
  }
  async function saveSection(draft: SectionDraft) {
    if (!draft.title.trim()) { setMessage("A seção precisa de um título."); return; }
    if (await write(() => data.updateDossierSection(browserDb(), draft.id, draft.version, { title: draft.title.trim(), body: draft.body }), "Seção salva.")) setSectionDraft(null);
  }
  function move(sectionId: string, to: number) {
    if (!dossier) return;
    const ids = dossierSections.map((section) => section.id);
    const from = ids.indexOf(sectionId);
    if (from < 0 || to < 0 || to >= ids.length || from === to) return;
    ids.splice(to, 0, ...ids.splice(from, 1));
    void write(() => data.reorderDossierSections(browserDb(), dossier.id, dossier.version, ids), "Ordem salva.");
  }

  const draftNpc = noteDraft ? npcs.find((npc) => npc.id === noteDraft.entityId) : undefined;
  const draftNote = noteDraft ? noteOf(noteDraft.entityId) : undefined;
  const noteChanged = Boolean(noteDraft && draftNote && draftNote.version !== noteDraft.version);
  const editedSection = sectionDraft ? sections.find((section) => section.id === sectionDraft.id) : undefined;
  const sectionChanged = Boolean(sectionDraft && editedSection && editedSection.version !== sectionDraft.version);
  const titleChanged = Boolean(titleDraft && dossier?.id === titleDraft.id && dossier.version !== titleDraft.version);
  const exportButtons = (label: string, dossierId?: string) => <div className="actions" role="group" aria-label={`Exportar ${label}`}>
    <button className="quiet" type="button" onClick={() => void exportAs("json", dossierId)}>JSON</button>
    <button className="quiet" type="button" onClick={() => void exportAs("markdown", dossierId)}>Markdown</button>
    <button className="quiet" type="button" onClick={() => void exportAs("print", dossierId)}>Imprimir</button>
  </div>;

  return <section className="content world-library-layout" aria-label="NPCs e dossiês">
    <article className="generation-card">
      <p className="eyebrow">SÓ VOCÊ VÊ</p><h2>Meus NPCs</h2>
      <p>Favoritos e versões pessoais são privados. O registro da campanha não muda.</p>
      <div className="actions"><button className="quiet" type="button" onClick={() => setRevision((value) => value + 1)}>Atualizar NPCs</button></div>
      <p role="status">{message}</p>
      <ul aria-label="NPCs da campanha">{npcs.map((npc) => {
        const note = noteOf(npc.id);
        return <li className="inventory-item" key={npc.id}>
          <h3>{npc.name}</h3>
          {note?.personal_name && <small>Na minha versão: {note.personal_name}</small>}
          {note?.notes && <p className="inventory-notes">{note.notes}</p>}
          <div className="actions">
            <button className="quiet" type="button" disabled={busy} aria-pressed={Boolean(note?.favorite)} onClick={() => toggleFavorite(npc)}>Favorito: {npc.name}</button>
            <button className="quiet" type="button" disabled={busy} onClick={() => openNote(npc)}>Anotar {npc.name}</button>
            {note && (note.personal_name || note.personal_description || note.notes) && <button className="quiet" type="button" disabled={busy}
              onClick={() => { if (window.confirm(`Apagar a sua versão de ${npc.name}?`)) void write(() => data.deleteNpcNote(browserDb(), npc.id), "Versão pessoal apagada."); }}>Apagar minha versão de {npc.name}</button>}
          </div>
        </li>;
      })}</ul>
      {npcs.length === 0 && <p>Nenhum NPC no Mundo.</p>}
      {noteDraft && <form className="inventory-form" aria-label="Minha versão do NPC" onSubmit={(event) => { event.preventDefault(); void saveNote(noteDraft); }}>
        <h3>Minha versão de {draftNpc?.name ?? "NPC que não está mais disponível"}</h3>
        <label>Meu nome para o NPC<input autoFocus maxLength={160} value={noteDraft.personal_name} onChange={(event) => setNoteDraft({ ...noteDraft, personal_name: event.target.value })} /></label>
        <label>Minha descrição<textarea rows={4} maxLength={8000} value={noteDraft.personal_description} onChange={(event) => setNoteDraft({ ...noteDraft, personal_description: event.target.value })} /></label>
        <label>Minhas anotações<textarea rows={4} maxLength={4000} value={noteDraft.notes} onChange={(event) => setNoteDraft({ ...noteDraft, notes: event.target.value })} /></label>
        {draftNote && noteChanged && <p role="alert">Sua versão mudou em outra tela. Lá está: {draftNote.personal_name || "sem nome"}; {draftNote.notes || "sem anotações"}.</p>}
        <div className="actions">
          <button className="primary" type="submit" disabled={busy}>Salvar minha versão</button>
          {draftNote && (noteChanged || noteDraft.version === null) && <button className="quiet" type="button" disabled={busy} onClick={() => void saveNote({ ...noteDraft, version: draftNote.version })}>Salvar por cima</button>}
          <button className="quiet" type="button" onClick={() => setNoteDraft(null)}>Cancelar</button>
        </div>
      </form>}
      <h3>Favoritos ({favorites.length})</h3>
      <p>{favorites.map((npc) => npc.name).join(", ") || "Nenhum favorito."}</p>
      {exportButtons("favoritos")}
    </article>

    {canManage && <article className="generation-card">
      <p className="eyebrow">DONO E MESTRE</p><h2>Dossiês do narrador</h2>
      <form className="inventory-form" aria-label="Novo dossiê" onSubmit={createDossier}>
        <label>Título do novo dossiê<input maxLength={160} value={newDossier} onChange={(event) => setNewDossier(event.target.value)} /></label>
        <div className="actions"><button className="primary" type="submit" disabled={busy || !newDossier.trim()}>Criar dossiê</button></div>
      </form>
      {dossiers.length > 0 && <div className="actions" role="group" aria-label="Dossiês">{dossiers.map((item) => <button key={item.id} className="quiet" type="button" aria-pressed={item.id === dossier?.id}
        onClick={() => { setSelectedId(item.id); setSectionDraft(null); setTitleDraft(null); }}>{item.title}</button>)}</div>}
      {dossier && <>
        <h3>{dossier.title}</h3>
        {titleDraft?.id === dossier.id ? <form className="inventory-form" aria-label="Renomear dossiê" onSubmit={(event) => { event.preventDefault(); void saveTitle(titleDraft); }}>
          <label>Título do dossiê<input autoFocus maxLength={160} value={titleDraft.title} onChange={(event) => setTitleDraft({ ...titleDraft, title: event.target.value })} /></label>
          {titleChanged && <p role="alert">O dossiê mudou em outra tela. Título atual: {dossier.title}.</p>}
          <div className="actions"><button className="primary" type="submit" disabled={busy}>Salvar título</button>
            {titleChanged && <button className="quiet" type="button" disabled={busy} onClick={() => void saveTitle({ ...titleDraft, version: dossier.version })}>Salvar título por cima</button>}
            <button className="quiet" type="button" onClick={() => setTitleDraft(null)}>Cancelar</button></div>
        </form> : <div className="actions">
          <button className="quiet" type="button" disabled={busy} onClick={() => setTitleDraft({ id: dossier.id, version: dossier.version, title: dossier.title })}>Renomear dossiê</button>
          <button className="quiet" type="button" disabled={busy} onClick={() => { if (window.confirm(`Excluir o dossiê ${dossier.title}?`)) void write(() => data.deleteDossier(browserDb(), dossier.id, dossier.version), "Dossiê excluído."); }}>Excluir dossiê</button>
        </div>}
        <ol ref={list} aria-label="Seções do dossiê">{dossierSections.map((section, index) => <li className="inventory-item" key={section.id} draggable={sectionDraft?.id !== section.id}
          onDragStart={(event) => { setDragged(section.id); event.dataTransfer.setData("text/plain", section.id); }}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => { event.preventDefault(); move(dragged, index); setDragged(""); }}>
          <h4>{section.title}</h4>
          {sectionDraft?.id === section.id ? <form className="inventory-form" aria-label="Editar seção" onSubmit={(event) => { event.preventDefault(); void saveSection(sectionDraft); }}>
            <label>Título da seção<input autoFocus maxLength={160} value={sectionDraft.title} onChange={(event) => setSectionDraft({ ...sectionDraft, title: event.target.value })} /></label>
            <label>Texto da seção<textarea rows={5} maxLength={8000} value={sectionDraft.body} onChange={(event) => setSectionDraft({ ...sectionDraft, body: event.target.value })} /></label>
            {sectionChanged && <p role="alert">Esta seção mudou em outra tela. Texto atual: {section.body || "vazio"}.</p>}
            <div className="actions"><button className="primary" type="submit" disabled={busy}>Salvar seção</button>
              {sectionChanged && <button className="quiet" type="button" disabled={busy} onClick={() => void saveSection({ ...sectionDraft, version: section.version })}>Salvar seção por cima</button>}
              <button className="quiet" type="button" onClick={() => setSectionDraft(null)}>Cancelar</button></div>
          </form> : <>
            <p className="inventory-notes">{section.body}</p>
            <div className="actions">
              <button className="quiet" type="button" data-move={`${section.id}:up`} disabled={busy || index === 0} onClick={() => { setFocus(`${section.id}:up`); move(section.id, index - 1); }}>Subir {section.title}</button>
              <button className="quiet" type="button" data-move={`${section.id}:down`} disabled={busy || index === dossierSections.length - 1} onClick={() => { setFocus(`${section.id}:down`); move(section.id, index + 1); }}>Descer {section.title}</button>
              <button className="quiet" type="button" disabled={busy} onClick={() => setSectionDraft({ id: section.id, version: section.version, title: section.title, body: section.body })}>Editar {section.title}</button>
              <button className="quiet" type="button" disabled={busy} onClick={() => { if (window.confirm(`Excluir a seção ${section.title}?`)) void write(() => data.deleteDossierSection(browserDb(), section.id, section.version), "Seção excluída."); }}>Excluir {section.title}</button>
            </div>
          </>}
        </li>)}</ol>
        <p>Arraste uma seção ou use os botões Subir e Descer.</p>
        <form className="inventory-form" aria-label="Nova seção" onSubmit={addSection}>
          <label>Título da nova seção<input maxLength={160} value={newSection.title} onChange={(event) => setNewSection({ ...newSection, title: event.target.value })} /></label>
          <label>Texto da nova seção<textarea rows={4} maxLength={8000} value={newSection.body} onChange={(event) => setNewSection({ ...newSection, body: event.target.value })} /></label>
          <div className="actions"><button className="primary" type="submit" disabled={busy || !newSection.title.trim()}>Incluir seção</button></div>
        </form>
        {exportButtons("dossiê", dossier.id)}
      </>}
    </article>}
  </section>;
}
