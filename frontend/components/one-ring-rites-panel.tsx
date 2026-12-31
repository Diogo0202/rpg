"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { browserDb } from "../lib/data/browser";
import * as data from "../lib/data/one-ring-rites";
import {
  RITE_DISCIPLINES, RITE_HOUSE_LABEL, RITE_ORIGIN_LABELS, campaignKey, catalogRites, filterRites, type ListedRite,
} from "../../shared/one-ring/rites.ts";
import styles from "./one-ring-rites-panel.module.css";

type Props = { campaignId: string; canManage: boolean; canFavorite: boolean };
type Stored = data.CampaignRiteInput & { id: string; version: number };
const EMPTY: data.CampaignRiteInput = { name: "", discipline: "abrigo", test: "", effect: "", cost: "", source: "" };
const CONFLICT = "Outra pessoa mudou este rito. A lista foi recarregada; confira e repita a ação.";
const DELETED = "Este rito foi excluído em outro lugar. A lista foi recarregada.";

export function OneRingRitesPanel({ campaignId, canManage, canFavorite }: Props) {
  const [own, setOwn] = useState<Stored[]>([]);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [discipline, setDiscipline] = useState("");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState<{ id: string; version: number } | null>(null);
  const [conflict, setConflict] = useState<"changed" | "deleted" | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const db = browserDb();
    const [rites, marked] = await Promise.all([data.listCampaignRites(db, campaignId), data.listRiteFavorites(db, campaignId)]);
    if (rites.error || marked.error) { setMessage("Não foi possível carregar os ritos da campanha."); return; }
    setOwn((rites.data ?? []) as unknown as Stored[]);
    setFavorites(new Set((marked.data ?? []).map((row) => {
      const favorite = row as { catalog_rite_id: string | null; campaign_rite_id: string | null };
      return favorite.catalog_rite_id ? `catalogo:${favorite.catalog_rite_id}` : campaignKey(favorite.campaign_rite_id ?? "");
    })));
  }, [campaignId]);

  useEffect(() => { void load(); }, [load]);

  const rites = useMemo<ListedRite[]>(() => [
    ...catalogRites(),
    ...own.map((rite) => ({
      key: campaignKey(rite.id), name: rite.name, discipline: rite.discipline, test: rite.test, effect: rite.effect,
      cost: rite.cost, origin: "campaign" as const, reference: rite.source,
    })),
  ], [own]);
  const shown = filterRites(rites, { query, discipline, onlyFavorites, favorites });

  async function toggle(key: string) {
    const db = browserDb();
    const marked = favorites.has(key);
    const { error } = await (marked ? data.removeRiteFavorite(db, campaignId, key) : data.addRiteFavorite(db, campaignId, key));
    // 23505: o favorito já estava gravado em outra aba.
    setMessage(error && error.code !== "23505" ? "Não foi possível gravar o favorito." : "");
    await load();
  }

  const close = () => { setEditing(null); setConflict(null); setForm(EMPTY); };

  /** Versão gravada agora, null quando o rito não existe mais, undefined se a leitura falhou. */
  async function storedVersion(id: string): Promise<number | null | undefined> {
    const { data: rows, error } = await data.listCampaignRites(browserDb(), campaignId);
    if (error) return undefined;
    return ((rows ?? []) as unknown as Stored[]).find((row) => row.id === id)?.version ?? null;
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (conflict === "deleted") return;
    if (!form.source.trim()) { setMessage("Informe a fonte do rito."); return; }
    setBusy(true);
    const db = browserDb();
    const result = editing
      ? await data.updateCampaignRite(db, campaignId, editing.id, editing.version, form)
      : await data.insertCampaignRite(db, campaignId, form);
    // Recusa ou conflito deixam o formulário com o que foi digitado.
    if (result.error) setMessage("Não foi possível salvar. Confira os campos obrigatórios.");
    else if (result.data) { close(); setMessage("Rito salvo."); }
    else {
      const version = await storedVersion(editing!.id);
      if (version === undefined) setMessage("Não foi possível salvar.");
      else {
        setConflict(version === null ? "deleted" : "changed");
        if (version !== null) setEditing({ id: editing!.id, version });
        setMessage("");
      }
    }
    await load();
    setBusy(false);
  }

  async function remove(rite: Stored) {
    if (!window.confirm(`Excluir o rito "${rite.name}" da campanha?`)) return;
    const { data: removed, error } = await data.deleteCampaignRite(browserDb(), campaignId, rite.id, rite.version);
    setMessage(error ? "Não foi possível excluir." : removed ? "Rito excluído." : (await storedVersion(rite.id)) === null ? DELETED : CONFLICT);
    if (removed && editing?.id === rite.id) close();
    await load();
  }

  const field = (key: keyof data.CampaignRiteInput, label: string, max: number, long = false) => (
    <label>{label}
      {long
        ? <textarea required maxLength={max} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />
        : <input required maxLength={max} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />}
    </label>
  );

  return (
    <section className={`content ${styles.panel}`} aria-labelledby="ritos-titulo">
      <header>
        <p className={styles.eyebrow}>O UM ANEL · {RITE_HOUSE_LABEL.toUpperCase()}</p>
        <h2 id="ritos-titulo">Ritos</h2>
        <p>Os ritos abaixo são material da casa. Eles não fazem parte das regras oficiais de O Um Anel.</p>
      </header>
      <div className={styles.filters} role="search">
        <label>Buscar rito<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <label>Disciplina<select value={discipline} onChange={(event) => setDiscipline(event.target.value)}>
          <option value="">Todas</option>{RITE_DISCIPLINES.map((item) => <option key={item} value={item}>{item}</option>)}
        </select></label>
        <label className={styles.check}><input type="checkbox" checked={onlyFavorites} onChange={(event) => setOnlyFavorites(event.target.checked)} /> Só favoritos</label>
      </div>
      {message && <p role="status">{message}</p>}
      <p aria-live="polite">{shown.length} {shown.length === 1 ? "rito" : "ritos"}</p>
      <ul className={styles.list}>
        {shown.map((rite) => {
          const stored = own.find((item) => campaignKey(item.id) === rite.key);
          return (
            <li key={rite.key}>
              <h3>{rite.name}</h3>
              <p className={styles.tags}><span>{RITE_HOUSE_LABEL}</span><span>{rite.origin === "campaign" ? "Rito da campanha" : RITE_ORIGIN_LABELS[rite.origin]}</span><span>{rite.discipline}</span></p>
              <dl>
                <dt>Teste</dt><dd>{rite.test}</dd>
                <dt>Efeito</dt><dd>{rite.effect}</dd>
                <dt>Custo</dt><dd>{rite.cost}</dd>
                <dt>Referência</dt><dd>{rite.reference}</dd>
              </dl>
              <div className={styles.actions}>
                {canFavorite && <button type="button" aria-pressed={favorites.has(rite.key)} onClick={() => void toggle(rite.key)}>{favorites.has(rite.key) ? "Remover dos favoritos" : "Favoritar"}<span className={styles.hidden}> {rite.name}</span></button>}
                {canManage && stored && <>
                  <button type="button" onClick={() => { setEditing({ id: stored.id, version: stored.version }); setConflict(null); setMessage(""); setForm({ name: stored.name, discipline: stored.discipline, test: stored.test, effect: stored.effect, cost: stored.cost, source: stored.source }); }}>Editar<span className={styles.hidden}> {rite.name}</span></button>
                  <button type="button" onClick={() => void remove(stored)}>Excluir<span className={styles.hidden}> {rite.name}</span></button>
                </>}
              </div>
            </li>
          );
        })}
      </ul>
      {canManage && (
        <form className={styles.form} onSubmit={save} aria-label={editing ? "Editar rito da campanha" : "Novo rito da campanha"}>
          <h3>{editing ? "Editar rito da campanha" : "Novo rito da campanha"}</h3>
          {field("name", "Nome", 120)}
          <label>Disciplina do rito<select value={form.discipline} onChange={(event) => setForm({ ...form, discipline: event.target.value })}>{RITE_DISCIPLINES.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
          {field("test", "Teste", 160)}
          {field("effect", "Efeito", 1200, true)}
          {field("cost", "Custo", 600, true)}
          {field("source", "Fonte (obrigatória)", 240)}
          {conflict && <p role="alert">{conflict === "changed"
            ? "Outra pessoa mudou este rito. O seu texto continua no formulário e a versão gravada aparece na lista."
            : "Este rito foi excluído em outro lugar. O seu texto continua no formulário para você copiar."}</p>}
          <div className={styles.actions}>
            {conflict !== "deleted" && <button type="submit" disabled={busy}>{conflict === "changed" ? "Gravar sobre a versão nova" : editing ? "Salvar alterações" : "Acrescentar rito"}</button>}
            {editing && <button type="button" onClick={close}>{conflict ? "Descartar o meu texto" : "Cancelar"}</button>}
          </div>
        </form>
      )}
    </section>
  );
}
