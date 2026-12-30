"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { browserDb } from "../lib/data/browser";
import * as data from "../lib/data/narrative-map";
import { listEntities } from "../lib/data/world";
import {
  EMPTY_SNAPSHOT, neighbourRegion, normalizeSnapshot, routeName, stepTension,
  type NarrativeKind, type NarrativeSnapshot,
} from "../lib/narrative-map";
import { SystemCredit } from "./system-credit";
import styles from "./narrative-map-panel.module.css";

type Props = { campaignId: string; canManage: boolean };
type Entity = { id: string; name: string; kind: string };
type Target = NarrativeKind | "map";
type Editing = { target: Target; id: string | null; version: number; values: Record<string, unknown> };
type Field = { key: string; label: string; type?: "long" | "number" | "check" | "select"; max?: number; min?: number; optional?: boolean; required?: boolean; options?: Array<[string, string]> };
type Conflict = "changed" | "deleted" | null;

const CONFLICT = "Outra gravação mudou este item. O mapa foi recarregado; confira e repita a ação.";
const DELETED = "Este item foi excluído em outro lugar. O mapa foi recarregado.";
const KIND_LABEL: Record<Target, string> = { map: "mapa", region: "região", route: "rota", blessing: "bênção", encounter: "encontro" };
const REVEAL: Field = { key: "revealed", label: "Revelado aos jogadores", type: "check" };
const NOTES: Field = { key: "narrator_notes", label: "Notas do narrador", type: "long", max: 4000 };
const DESCRIPTION: Field = { key: "description", label: "Descrição visível", type: "long", max: 2000 };

export function NarrativeMapPanel({ campaignId, canManage }: Props) {
  const [snapshot, setSnapshot] = useState<NarrativeSnapshot>(EMPTY_SNAPSHOT);
  const [entities, setEntities] = useState<Entity[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [conflict, setConflict] = useState<Conflict>(null);
  const [message, setMessage] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const db = browserDb();
    if (!canManage) {
      const { data: view, error } = await data.playerView(db, campaignId);
      if (error) setMessage("Não foi possível abrir o mapa.");
      else setSnapshot(normalizeSnapshot(view));
      setLoaded(true);
      return;
    }
    const [maps, regions, routes, blessings, encounters, world] = await Promise.all([
      data.listRows(db, "map", campaignId), data.listRows(db, "region", campaignId), data.listRows(db, "route", campaignId),
      data.listRows(db, "blessing", campaignId), data.listRows(db, "encounter", campaignId), listEntities(db, campaignId),
    ]);
    if (maps.error || regions.error || routes.error || blessings.error || encounters.error) setMessage("Não foi possível abrir o mapa.");
    else setSnapshot(normalizeSnapshot({ map: maps.data?.[0] ?? null, regions: regions.data, routes: routes.data, blessings: blessings.data, encounters: encounters.data }));
    setEntities((world.data ?? []) as unknown as Entity[]);
    setLoaded(true);
  }, [campaignId, canManage]);

  useEffect(() => { void load(); }, [load]);

  const { map, regions, routes, blessings, encounters } = snapshot;
  const selected = regions.find((region) => region.id === selectedId) ?? regions[0] ?? null;

  const regionOptions = regions.map((region): [string, string] => [region.id, region.name]);
  function fields(target: Target): Field[] {
    switch (target) {
      case "map": return [
        { key: "title", label: "Título do mapa", required: true, max: 160 },
        { key: "summary", label: "Resumo visível", type: "long", max: 2000 }, NOTES,
        { key: "tension_limit", label: "Limite de tensão (1 a 20)", type: "number" }, REVEAL];
      case "region": return [
        { key: "name", label: "Nome da região", required: true, max: 120 }, DESCRIPTION, NOTES,
        { key: "x", label: "Posição horizontal (0 a 100)", type: "number" }, { key: "y", label: "Posição vertical (0 a 100)", type: "number" }, REVEAL];
      case "route": return [
        { key: "from_region_id", label: "Região de origem", type: "select", required: true, options: regionOptions },
        { key: "to_region_id", label: "Região de destino", type: "select", required: true, options: regionOptions },
        { key: "label", label: "Nome ou condição da rota", max: 120 }, NOTES, REVEAL];
      case "blessing": return [{ key: "name", label: "Nome da bênção", required: true, max: 160 }, DESCRIPTION,
        { key: "effect", label: "Efeito visível", type: "long", max: 2000 },
        { key: "source", label: "Fonte visível", max: 240 }, NOTES, REVEAL];
      case "encounter": return [
        { key: "name", label: "Nome do encontro", required: true, max: 160 },
        { key: "region_id", label: "Região do encontro", type: "select", required: true, options: regionOptions },
        DESCRIPTION,
        { key: "signal", label: "Sinal visível", type: "long", max: 2000 },
        { key: "difficulty", label: "Dificuldade, só narrador (0 a 30, opcional)", type: "number", min: 0, max: 30, optional: true },
        { key: "threat", label: "Ameaça, só narrador", type: "select", options: [["baixo", "Baixa"], ["médio", "Média"], ["alto", "Alta"]] },
        { key: "response", label: "Resposta possível, só narrador", type: "long", max: 4000 },
        { key: "consequence", label: "Consequência, só narrador", type: "long", max: 4000 }, NOTES,
        { key: "entity_id", label: "Antagonista do Mundo", type: "select", options: entities.map((item): [string, string] => [item.id, `${item.name} (${item.kind})`]) },
        { key: "blessing_id", label: "Bênção ligada", type: "select", options: blessings.map((item): [string, string] => [item.id, item.name]) },
        { key: "resolved", label: "Encontro resolvido", type: "check" }, REVEAL];
    }
  }

  function open(target: Target, row?: { id: string; version?: number }) {
    const source = (row ?? {}) as Record<string, unknown>;
    const values = Object.fromEntries(fields(target).map((field) => {
      const fallback = field.type === "check" ? false
        : field.key === "tension_limit" ? 6 : field.key === "x" || field.key === "y" ? 50
        : field.type === "select" && field.required ? field.options?.[field.key === "to_region_id" ? 1 : 0]?.[0] ?? "" : "";
      return [field.key, source[field.key] ?? fallback];
    }));
    setEditing({ target, id: row?.id ?? null, version: row?.version ?? 0, values });
    setConflict(null);
    setMessage("");
  }

  const close = () => { setEditing(null); setConflict(null); };
  const refusal = (code?: string) => code === "23514"
    ? "O banco recusou: confira limites, posição, tensão e se a rota liga duas regiões."
    : "Não foi possível salvar.";

  /** Versão gravada agora, ou null quando a linha não existe mais. */
  async function storedVersion(target: Target, id: string): Promise<number | null | undefined> {
    const { data: rows, error } = await data.listRows(browserDb(), target, campaignId);
    if (error) return undefined;
    return ((rows ?? []) as unknown as Array<{ id: string; version: number }>).find((row) => row.id === id)?.version ?? null;
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!editing || conflict === "deleted") return;
    const values: Record<string, unknown> = { ...editing.values };
    for (const field of fields(editing.target)) {
      if (field.type === "number") values[field.key] = field.optional && values[field.key] === "" ? null : Number(values[field.key]);
      if (field.type === "select" && !values[field.key]) values[field.key] = null;
    }
    if (editing.target !== "map" && !editing.id) values.map_id = map?.id;
    const db = browserDb();
    setBusy(true);
    const { data: saved, error } = editing.id
      ? await data.updateRow(db, editing.target, campaignId, editing.id, editing.version, values)
      : await data.insertRow(db, editing.target, campaignId, values);
    // Recusa ou conflito deixam o formulário aberto com o que foi digitado.
    if (error) setMessage(refusal(error.code));
    else if (saved) { close(); setMessage("Alteração salva."); }
    else {
      const version = await storedVersion(editing.target, editing.id!);
      if (version === undefined) setMessage("Não foi possível salvar.");
      else {
        setConflict(version === null ? "deleted" : "changed");
        if (version !== null) setEditing({ ...editing, version });
        setMessage("");
      }
    }
    await load();
    setBusy(false);
  }

  /** Grava ou exclui sem formulário: não há texto a preservar. */
  async function act(target: Target, id: string, run: () => PromiseLike<{ data: unknown; error: { code?: string } | null }>, done: string) {
    setBusy(true);
    const { data: saved, error } = await run();
    if (error) setMessage(refusal(error.code));
    else setMessage(saved ? done : (await storedVersion(target, id)) === null ? DELETED : CONFLICT);
    await load();
    setBusy(false);
    return Boolean(saved);
  }

  async function patch(target: Target, row: { id: string; version?: number }, values: Record<string, unknown>) {
    await act(target, row.id, () => data.updateRow(browserDb(), target, campaignId, row.id, row.version ?? 0, values), "Alteração salva.");
  }

  async function remove(target: Target, row: { id: string; version?: number }, name: string) {
    if (!window.confirm(`Excluir ${KIND_LABEL[target]} "${name}"?`)) return;
    const removed = await act(target, row.id, () => data.deleteRow(browserDb(), target, campaignId, row.id, row.version ?? 0), "Item excluído.");
    if (removed && editing?.id === row.id) close();
  }

  const controls = (target: Target, row: { id: string; version?: number; revealed?: boolean }, name: string) => canManage && (
    <span className={styles.actions}>
      <span className={styles.state}>{row.revealed ? "Revelado" : "Oculto"}</span>
      <button type="button" disabled={busy} onClick={() => void patch(target, row, { revealed: !row.revealed })}>{row.revealed ? "Ocultar" : "Revelar"}<span className={styles.hidden}> {name}</span></button>
      <button type="button" onClick={() => open(target, row)}>Editar<span className={styles.hidden}> {name}</span></button>
      <button type="button" disabled={busy} onClick={() => void remove(target, row, name)}>Excluir<span className={styles.hidden}> {name}</span></button>
    </span>
  );
  const notes = (text?: string) => canManage && text ? <p className={styles.notes}>Notas do narrador: {text}</p> : null;

  const form = editing && (
    <form className={styles.form} onSubmit={save} aria-label={`${editing.id ? "Editar" : "Criar"} ${KIND_LABEL[editing.target]}`}>
      <h3>{editing.id ? "Editar" : "Criar"} {KIND_LABEL[editing.target]}</h3>
      {fields(editing.target).map((field) => {
        const value = editing.values[field.key];
        const change = (next: unknown) => setEditing({ ...editing, values: { ...editing.values, [field.key]: next } });
        if (field.type === "check") return <label key={field.key} className={styles.check}><input type="checkbox" checked={Boolean(value)} onChange={(event) => change(event.target.checked)} /> {field.label}</label>;
        return <label key={field.key}>{field.label}
          {field.type === "long" ? <textarea maxLength={field.max} value={String(value)} onChange={(event) => change(event.target.value)} />
            : field.type === "select" ? <select required={field.required} value={String(value ?? "")} onChange={(event) => change(event.target.value)}>
              {!field.required && <option value="">Nenhum</option>}{field.options?.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
            : <input type={field.type === "number" ? "number" : "text"} step={field.optional ? 1 : "any"} min={field.min} max={field.type === "number" ? field.max : undefined} required={field.required || (field.type === "number" && !field.optional)} maxLength={field.type === "number" ? undefined : field.max} value={String(value)} onChange={(event) => change(event.target.value)} />}
        </label>;
      })}
      {conflict && <p role="alert" className={styles.message}>{conflict === "changed"
        ? "Outra gravação mudou este item. O seu texto continua no formulário e a versão gravada aparece no mapa."
        : "Este item foi excluído em outro lugar. O seu texto continua no formulário para você copiar."}</p>}
      <div className={styles.actions}>
        {conflict !== "deleted" && <button type="submit" disabled={busy}>{conflict === "changed" ? "Gravar sobre a versão nova" : "Salvar"}</button>}
        <button type="button" onClick={close}>{conflict ? "Descartar o meu texto" : "Cancelar"}</button>
      </div>
    </form>
  );

  return (
    <section className={`content ${styles.panel}`} aria-labelledby="mapa-narrativo-titulo">
      <header className={styles.header}>
        <div><p className={styles.eyebrow}>SHADOWLORDS · MAPA NARRATIVO</p><h2 id="mapa-narrativo-titulo">{map?.title ?? "Mapa narrativo"}</h2>{map?.summary && <p>{map.summary}</p>}</div>
        <button type="button" onClick={() => void load()}>Atualizar mapa</button>
      </header>
      {message && <p role="status" className={styles.message}>{message}</p>}
      {!loaded ? <p>Carregando o mapa.</p> : !map ? (
        <>
          <p>{canManage ? "Esta campanha ainda não tem mapa. Ele começa vazio." : "O narrador ainda não revelou um mapa nesta campanha."}</p>
          {canManage && !editing && <button type="button" onClick={() => open("map")}>Criar mapa</button>}
          {form}
        </>
      ) : (
        <>
          {controls("map", map, map.title)}
          {notes(map.narrator_notes)}
          <div className={styles.tension}>
            <label htmlFor="tensao">Tensão {map.tension} de {map.tension_limit}</label>
            <progress id="tensao" max={map.tension_limit} value={map.tension} />
            {canManage && <span className={styles.actions}>
              <button type="button" disabled={busy || map.tension <= 0} onClick={() => void patch("map", map, { tension: stepTension(map, -1) })}>Reduzir tensão</button>
              <button type="button" disabled={busy || map.tension >= map.tension_limit} onClick={() => void patch("map", map, { tension: stepTension(map, 1) })}>Aumentar tensão</button>
            </span>}
          </div>
          {canManage && <div className={styles.actions}>
            <button type="button" onClick={() => open("region")}>Nova região</button>
            <button type="button" disabled={regions.length < 2} onClick={() => open("route")}>Nova rota</button>
            <button type="button" onClick={() => open("blessing")}>Nova bênção</button>
            <button type="button" disabled={!regions.length} onClick={() => open("encounter")}>Novo encontro</button>
          </div>}
          {form}

          {regions.length > 0 && (
            <svg className={styles.map} viewBox="-6 -6 112 112" role="group" aria-label="Desenho do mapa. Use Tab e as setas para escolher uma região.">
              {routes.map((route) => {
                const from = regions.find((region) => region.id === route.from_region_id);
                const to = regions.find((region) => region.id === route.to_region_id);
                return from && to ? <line key={route.id} x1={from.x} y1={from.y} x2={to.x} y2={to.y} className={canManage && !route.revealed ? styles.hiddenRoute : styles.route}><title>{routeName(route, regions)}</title></line> : null;
              })}
              {regions.map((region) => (
                <g key={region.id} id={`regiao-${region.id}`} role="button" tabIndex={0} aria-pressed={selected?.id === region.id}
                  aria-label={`Região ${region.name}${canManage && !region.revealed ? ", oculta" : ""}`}
                  onClick={() => setSelectedId(region.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedId(region.id); return; }
                    const next = neighbourRegion(regions, region.id, event.key);
                    if (next) { event.preventDefault(); setSelectedId(next); document.getElementById(`regiao-${next}`)?.focus(); }
                  }}>
                  <circle cx={region.x} cy={region.y} r={3.2} className={canManage && !region.revealed ? styles.hiddenRegion : styles.region} />
                  <text x={region.x} y={region.y + 7} textAnchor="middle">{region.name}</text>
                </g>
              ))}
            </svg>
          )}

          <h3>Regiões em lista</h3>
          {regions.length === 0 ? <p>Nenhuma região {canManage ? "cadastrada" : "revelada"}.</p> : (
            <ul className={styles.list}>
              {regions.map((region) => (
                <li key={region.id}>
                  <button type="button" aria-pressed={selected?.id === region.id} onClick={() => setSelectedId(region.id)}>{region.name}</button>
                  {controls("region", region, region.name)}
                </li>
              ))}
            </ul>
          )}
          {selected && (
            <article className={styles.detail} aria-live="polite">
              <h3>{selected.name}</h3>
              {selected.description && <p>{selected.description}</p>}
              {notes(selected.narrator_notes)}
              <h4>Encontros</h4>
              <ul className={styles.list}>
                {encounters.filter((item) => item.region_id === selected.id).map((item) => {
                  const entity = item.entity_name ?? entities.find((candidate) => candidate.id === item.entity_id)?.name;
                  const blessing = blessings.find((candidate) => candidate.id === item.blessing_id);
                  return <li key={item.id}>
                    <strong>{item.name}</strong>{item.resolved && " · resolvido"}
                    {item.description && <p>{item.description}</p>}
                    {item.signal && <p>Sinal: {item.signal}</p>}
                    {canManage && item.difficulty != null && <p className={styles.notes}>Dificuldade: {item.difficulty}</p>}
                    {canManage && item.threat && <p className={styles.notes}>Ameaça: {item.threat}</p>}
                    {canManage && item.response && <p className={styles.notes}>Resposta possível: {item.response}</p>}
                    {canManage && item.consequence && <p className={styles.notes}>Consequência: {item.consequence}</p>}
                    {entity && <p>Antagonista: {entity}</p>}
                    {blessing && <p>Bênção: {blessing.name}</p>}
                    {notes(item.narrator_notes)}
                    {controls("encounter", item, item.name)}
                  </li>;
                })}
              </ul>
            </article>
          )}
          <h3>Rotas</h3>
          <ul className={styles.list}>{routes.map((route) => <li key={route.id}>{routeName(route, regions)}{notes(route.narrator_notes)}{controls("route", route, routeName(route, regions))}</li>)}</ul>
          <h3>Bênçãos</h3>
          <ul className={styles.list}>{blessings.map((item) => <li key={item.id}><strong>{item.name}</strong>{item.description && <p>{item.description}</p>}{item.effect && <p>Efeito: {item.effect}</p>}{item.source && <p>Fonte: {item.source}</p>}{notes(item.narrator_notes)}{controls("blessing", item, item.name)}</li>)}</ul>
        </>
      )}
      <SystemCredit systemKey="shadowlords" />
    </section>
  );
}
