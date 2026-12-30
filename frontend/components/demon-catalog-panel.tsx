"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { browserDb } from "../lib/data/browser";
import * as data from "../lib/data/demon";
import { DEMON_HOUSES, DEMON_LORES } from "../../shared/rules/demon-fallen-creation-data.ts";
import styles from "./one-ring-rites-panel.module.css";

type Props = { campaignId: string; canManage: boolean };

const KINDS: Array<[data.DemonKind, string]> = [
  ["evocacao", "Evocações"], ["forma", "Formas apocalípticas"], ["ritual", "Rituais"], ["pacto", "Pactos"],
];
const KIND_LABEL: Record<data.DemonKind, string> = { evocacao: "Evocação", forma: "Forma apocalíptica", ritual: "Ritual", pacto: "Pacto" };
const EMPTY: data.DemonEntryInput = {
  name: "", house: "", lore_field: "", required_rank: "", test: "", faith_cost: "", note: "", source_title: "", source_page: "",
};
const PENDING = "pendente";
const loreName = (id: string | null) => DEMON_LORES.find(([lore]) => lore === id)?.[1] ?? null;

function failure(code: string | undefined): string {
  if (code === "23505") return "Já existe uma entrada com este nome. Edite a que está na lista.";
  if (code === "23503") return "Esta evocação já foi ativada em uma ficha e não pode ser excluída.";
  if (code === "22023") return "Confira os campos. A campanha também precisa de um modelo de Demônio aprovado.";
  return "Não foi possível gravar.";
}

export function DemonCatalogPanel({ campaignId, canManage }: Props) {
  const [reference, setReference] = useState<data.DemonReference[]>([]);
  const [entries, setEntries] = useState<data.DemonEntry[]>([]);
  const [kind, setKind] = useState<data.DemonKind>("ritual");
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState<{ id: string; version: number } | null>(null);
  const [conflict, setConflict] = useState<"changed" | "deleted" | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const db = browserDb();
    const [catalog, rows] = await Promise.all([data.listDemonReference(db), data.listDemonEntries(db, campaignId)]);
    if (catalog.error || !rows) { setMessage("Não foi possível carregar o catálogo de Demônio."); return null; }
    setReference((catalog.data ?? []) as unknown as data.DemonReference[]);
    setEntries(rows);
    return rows;
  }, [campaignId]);

  useEffect(() => { void load(); }, [load]);

  const close = () => { setEditing(null); setConflict(null); setForm(EMPTY); };
  const imported = new Set(entries.map((entry) => entry.catalog_key).filter(Boolean));
  const taken = new Set(entries.map((entry) => `${entry.kind}:${entry.name.toLowerCase()}`));
  const missing = reference.filter((item) => !imported.has(item.key) && !taken.has(`${item.kind}:${item.name.toLowerCase()}`));

  async function importKeys(keys: string[] | null) {
    setBusy(true);
    const { data: added, error } = await data.importDemonReference(browserDb(), campaignId, keys);
    setMessage(error ? failure(error.code) : added === 0 ? "Essas entradas já estavam na campanha."
      : added === 1 ? "1 entrada importada." : `${added} entradas importadas.`);
    await load();
    setBusy(false);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (conflict === "deleted") return;
    setBusy(true);
    const { error } = await data.saveDemonEntry(browserDb(), campaignId, kind, editing, form);
    const rows = await load();
    // Recusa ou conflito deixam o formulário com o que foi digitado.
    if (!error) { close(); setMessage("Entrada salva."); }
    else if (error.code === "40001" && editing && rows) {
      const stored = rows.find((row) => row.id === editing.id);
      setConflict(stored ? "changed" : "deleted");
      if (stored) setEditing({ id: stored.id, version: stored.version });
      setMessage("");
    } else setMessage(failure(error.code));
    setBusy(false);
  }

  async function remove(entry: data.DemonEntry) {
    if (!window.confirm(`Excluir "${entry.name}" da campanha?`)) return;
    const { error } = await data.deleteDemonEntry(browserDb(), campaignId, entry);
    setMessage(!error ? "Entrada excluída." : error.code === "40001"
      ? "Outra pessoa mudou ou excluiu esta entrada. A lista foi recarregada; confira e repita a ação." : failure(error.code));
    if (!error && editing?.id === entry.id) close();
    await load();
  }

  function edit(entry: data.DemonEntry) {
    setKind(entry.kind);
    setEditing({ id: entry.id, version: entry.version });
    setConflict(null);
    setMessage("");
    setForm({
      name: entry.name, house: entry.house ?? "", lore_field: entry.lore_field ?? "",
      required_rank: entry.required_rank?.toString() ?? "", test: entry.test ?? "",
      faith_cost: entry.faith_cost?.toString() ?? "", note: entry.note,
      source_title: entry.source_title, source_page: entry.source_page.toString(),
    });
  }

  const set = (key: keyof data.DemonEntryInput) => (event: { target: { value: string } }) =>
    setForm({ ...form, [key]: event.target.value });

  return (
    <section className={`content ${styles.panel}`} aria-labelledby="demonio-titulo">
      <header>
        <p className={styles.eyebrow}>DEMÔNIO: A QUEDA</p>
        <h2 id="demonio-titulo">Catálogo da campanha</h2>
        <p>Nomes, números e página. O efeito na história é decidido pelo narrador, e o que não tem fonte aparece como pendente.</p>
      </header>
      {message && <p role="status">{message}</p>}

      {canManage && missing.length > 0 && (
        <section aria-labelledby="referencia-titulo">
          <h3 id="referencia-titulo">Referência para importar ({missing.length})</h3>
          <div className={styles.actions}><button type="button" disabled={busy} onClick={() => void importKeys(null)}>Importar tudo</button></div>
          <ul className={styles.list}>
            {missing.map((item) => (
              <li key={item.key}>
                <p><b>{item.name}</b> ({KIND_LABEL[item.kind]}), {item.source_title}, p. {item.source_page}</p>
                <div className={styles.actions}><button type="button" disabled={busy} onClick={() => void importKeys([item.key])}>Importar<span className={styles.hidden}> {item.name}</span></button></div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {KINDS.map(([id, label]) => {
        const rows = entries.filter((entry) => entry.kind === id);
        return (
          <section key={id} aria-labelledby={`demonio-${id}`}>
            <h3 id={`demonio-${id}`}>{label} ({rows.length})</h3>
            {rows.length === 0 ? <p>Nenhuma entrada na campanha.</p> : (
              <ul className={styles.list}>
                {rows.map((entry) => (
                  <li key={entry.id}>
                    <h4>{entry.name}</h4>
                    <dl>
                      {entry.kind === "forma" && <><dt>Casa</dt><dd>{entry.house ?? PENDING}</dd></>}
                      {(entry.kind === "forma" || entry.kind === "evocacao") && <><dt>Doutrina</dt><dd>{loreName(entry.lore_field) ?? PENDING}</dd></>}
                      {entry.kind === "evocacao" && <><dt>Nível</dt><dd>{entry.required_rank ?? PENDING}</dd></>}
                      {entry.kind !== "forma" && <><dt>Teste</dt><dd>{entry.test ?? PENDING}</dd><dt>Custo de Fé</dt><dd>{entry.faith_cost ?? PENDING}</dd></>}
                      <dt>Nota</dt><dd>{entry.note}</dd>
                      <dt>Fonte</dt><dd>{entry.source_title}, p. {entry.source_page}</dd>
                    </dl>
                    {canManage && (
                      <div className={styles.actions}>
                        <button type="button" onClick={() => edit(entry)}>Editar<span className={styles.hidden}> {entry.name}</span></button>
                        <button type="button" onClick={() => void remove(entry)}>Excluir<span className={styles.hidden}> {entry.name}</span></button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}

      {canManage && (
        <form className={styles.form} onSubmit={save} aria-label={editing ? "Editar entrada de Demônio" : "Nova entrada de Demônio"}>
          <h3>{editing ? "Editar entrada" : "Nova entrada"}</h3>
          <label>Tipo<select value={kind} disabled={Boolean(editing)} onChange={(event) => setKind(event.target.value as data.DemonKind)}>
            {KINDS.map(([id]) => <option key={id} value={id}>{KIND_LABEL[id]}</option>)}
          </select></label>
          <label>Nome<input required minLength={2} maxLength={120} value={form.name} onChange={set("name")} /></label>
          {kind === "forma" && <label>Casa<select value={form.house} onChange={set("house")}>
            <option value="">Pendente</option>{DEMON_HOUSES.map((house) => <option key={house} value={house}>{house}</option>)}
          </select></label>}
          {(kind === "forma" || kind === "evocacao") && <label>Doutrina<select required={kind === "evocacao"} value={form.lore_field} onChange={set("lore_field")}>
            <option value="">{kind === "evocacao" ? "Escolha" : "Pendente"}</option>{DEMON_LORES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select></label>}
          {kind === "evocacao" && <label>Nível (1 a 5)<input type="number" min={1} max={5} value={form.required_rank} onChange={set("required_rank")} /></label>}
          {kind !== "forma" && <>
            <label>Teste<input minLength={2} maxLength={160} value={form.test} onChange={set("test")} /></label>
            <label>Custo de Fé (1 a 10)<input type="number" min={1} max={10} value={form.faith_cost} onChange={set("faith_cost")} /></label>
          </>}
          <label>Fonte (livro)<input required minLength={2} maxLength={160} value={form.source_title} onChange={set("source_title")} /></label>
          <label>Página<input required type="number" min={1} max={5000} value={form.source_page} onChange={set("source_page")} /></label>
          <label>Nota curta, com suas palavras<textarea required minLength={12} maxLength={500} value={form.note} onChange={set("note")} /></label>
          {conflict && <p role="alert">{conflict === "changed"
            ? "Outra pessoa mudou esta entrada. O seu texto continua no formulário e a versão gravada aparece na lista."
            : "Esta entrada foi excluída em outro lugar. O seu texto continua no formulário para você copiar."}</p>}
          <div className={styles.actions}>
            {conflict !== "deleted" && <button type="submit" disabled={busy}>{conflict === "changed" ? "Gravar sobre a versão nova" : editing ? "Salvar alterações" : "Cadastrar"}</button>}
            {editing && <button type="button" onClick={close}>{conflict ? "Descartar o meu texto" : "Cancelar"}</button>}
          </div>
        </form>
      )}
    </section>
  );
}
