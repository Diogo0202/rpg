"use client";

import { useEffect, useMemo, useState } from "react";
import { CAMPAIGN_COMPENDIUM_COLUMNS, type CampaignCompendiumRow } from "../lib/campaign-compendium";
import { implantProposal, implantsFromCompendium } from "../lib/cpr-compendium";
import { CYBERWARE_CATEGORY_LABELS, CYBERWARE_INSTALL_LABELS, cyberwareStatus, formatHomebrewImplant, implantEntry } from "../lib/cyberware";
import { cyberwareCategories, cyberwareInstalls, type CyberwareCategory, type CyberwareEntry, type CyberwareInstall, type CyberwarePicksRule, type FieldValue } from "../lib/sheet-template";
import { createClient } from "../lib/supabase/client";
import styles from "./cyberware-picker.module.css";

type Props = {
  rule: CyberwarePicksRule;
  label: string;
  values: Record<string, FieldValue>;
  /** Items a package grants: locked on the list and free of eurobucks. */
  granted: string[];
  busy: boolean;
  campaignId?: string;
  error?: string;
  onChange: (items: string[]) => void;
};

type Draft = { name: string; category: CyberwareCategory; install: CyberwareInstall; dice: string; loss: string; cost: string; requires: string; description: string };
const emptyDraft: Draft = { name: "", category: "membros", install: "clinica", dice: "2d6", loss: "7", cost: "500", requires: "", description: "" };

function describe(entry: CyberwareEntry): string {
  const parts = [`PH ${entry.humanity_loss}${entry.dice && entry.dice !== "0" ? ` (${entry.dice})` : ""}`, `${entry.cost}eb`, CYBERWARE_INSTALL_LABELS[entry.install]];
  if (entry.slots) parts.push(`${entry.slots} espaços`);
  if (entry.requires) parts.push(`pede ${entry.requires}${(entry.slot_cost ?? 1) > 1 ? ` (${entry.slot_cost} espaços)` : ""}`);
  return parts.join(" · ");
}

/** Implant picker: role suggestions, the catalog by category, Humanity and eurobucks, and homebrew implants. */
export function CyberwarePicker({ rule, label, values, granted, busy, campaignId, error, onChange }: Props) {
  const raw = values[rule.collection];
  const items = useMemo(() => Array.isArray(raw) ? raw.filter((item): item is string => typeof item === "string") : [], [raw]);
  const status = useMemo(() => cyberwareStatus(rule, values, granted), [rule, values, granted]);
  const [category, setCategory] = useState<CyberwareCategory | "todas">("todas");
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [draftError, setDraftError] = useState("");
  const [notice, setNotice] = useState("");
  const [campaignImplants, setCampaignImplants] = useState<string[]>([]);
  const owned = new Set(items.map((item) => item.trim().toLowerCase()));
  const foundations = new Set(status.items.filter((item) => item.entry?.slots).map((item) => item.entry!.name.trim().toLowerCase()));
  const selected = rule.suggested_field ? values[rule.suggested_field] : undefined;
  const suggested = typeof selected === "string" ? rule.suggested?.[selected] ?? [] : [];
  const freeLeft = [...granted];

  // Implants the game master approved in the campaign compendium join the catalog.
  useEffect(() => {
    if (!campaignId || !rule.allow_homebrew) return;
    let active = true;
    let client: ReturnType<typeof createClient>;
    // Without Supabase (dev fixtures, offline) the picker still works with the book catalog.
    try { client = createClient(); } catch { return; }
    client.from("campaign_compendium_entries").select(CAMPAIGN_COMPENDIUM_COLUMNS).eq("campaign_id", campaignId).eq("status", "approved")
      .then(({ data }) => { if (active && Array.isArray(data)) setCampaignImplants(implantsFromCompendium(data as CampaignCompendiumRow[])); });
    return () => { active = false; };
  }, [campaignId, rule.allow_homebrew]);

  function add(item: string) { if (!busy) onChange([...items, item]); }
  function remove(index: number) { if (!busy) onChange(items.filter((_, position) => position !== index)); }

  function draftEntry(): CyberwareEntry | null {
    const name = draft.name.trim();
    const loss = Number(draft.loss);
    const cost = Number(draft.cost);
    if (!name || name.length > 80 || /[(),]/.test(name)) { setDraftError("Dê um nome de até 80 caracteres, sem vírgulas ou parênteses."); return null; }
    if (!Number.isInteger(loss) || loss < 0 || loss > 100) { setDraftError("A perda de Humanidade é um inteiro de 0 a 100 (use a média do dado)."); return null; }
    if (!Number.isInteger(cost) || cost < 0 || cost > 1000000) { setDraftError("O preço é um inteiro de 0 a 1.000.000 eb."); return null; }
    if (/[(),]/.test(draft.requires)) { setDraftError("O requisito não pode ter vírgulas ou parênteses."); return null; }
    setDraftError("");
    return { name, category: draft.category, install: draft.install, humanity_loss: loss, dice: draft.dice.trim() || null, cost, requires: draft.requires.trim() || null };
  }

  function createImplant() {
    const entry = draftEntry();
    if (!entry) return;
    add(formatHomebrewImplant(entry));
    setNotice(`${entry.name} entrou na lista de implantes.`);
  }

  async function propose() {
    const entry = draftEntry();
    if (!entry || !campaignId) return;
    try {
      const { error: problem } = await createClient().rpc("compendium_propose_entry", implantProposal(campaignId, entry, draft.description));
      setNotice(problem ? `Não foi possível enviar ao compêndio: ${problem.message}` : `${entry.name} foi enviado ao compêndio para o Mestre revisar.`);
    } catch (problem) {
      setNotice(`Não foi possível enviar ao compêndio: ${problem instanceof Error ? problem.message : "sem conexão"}`);
    }
  }

  const catalog = rule.catalog.filter((entry) => category === "todas" || entry.category === category);
  const over = typeof rule.budget === "number" && status.cost > rule.budget;
  return <fieldset className={styles.picker} id={`sheet-field-${rule.collection}`} tabIndex={-1} aria-invalid={Boolean(error)}>
    <legend>{label}</legend>

    <div className={`${styles.meters} ${status.problems.length ? "" : styles.metersOk}`} role="status" aria-live="polite">
      <p><span>Humanidade</span><strong>{status.expectedHumanity}</strong><small>perda {status.humanityLoss}</small></p>
      <p className={over ? styles.over : ""}><span>Implantes comprados</span><strong>{status.cost}eb</strong><small>{typeof rule.budget === "number" ? `orçamento ${rule.budget}eb` : "sem limite"}</small></p>
      {status.slots.map((slot) => <p key={slot.foundation} className={slot.used > slot.available ? styles.over : ""}><span>{slot.foundation}</span><strong>{slot.used}/{slot.available}</strong><small>espaços</small></p>)}
    </div>

    {suggested.length > 0 && <section className={styles.block} aria-label="Implantes do seu papel">
      <h4>Implantes do papel {String(selected)}</h4>
      <ul className={styles.chips}>{suggested.map((name) => {
        const has = owned.has(name.trim().toLowerCase());
        return <li key={name}><span>{name}</span>{has ? <small>na ficha</small> : <button type="button" disabled={busy} onClick={() => add(name)}>Adicionar</button>}</li>;
      })}</ul>
    </section>}

    <section className={styles.block} aria-label="Implantes escolhidos">
      <h4>Na ficha ({items.length})</h4>
      {items.length === 0 ? <p className={styles.empty}>Nenhum implante ainda.</p> : <ul className={styles.owned}>{items.map((item, index) => {
        const entry = implantEntry(rule, item);
        const position = freeLeft.indexOf(item);
        const locked = position >= 0;
        if (locked) freeLeft.splice(position, 1);
        return <li key={`${item}-${index}`} className={entry ? "" : styles.unknown}>
          <span><strong>{entry?.name ?? item}</strong><small>{entry ? describe(entry) : "fora do catálogo"}{locked ? " · do pacote, sem custo em eb" : ""}</small></span>
          {locked ? <em>Pacote</em> : <button type="button" disabled={busy} onClick={() => remove(index)} aria-label={`Remover ${item}`}>Remover</button>}
        </li>;
      })}</ul>}
    </section>

    {status.problems.length > 0 && <ul className={styles.problems}>{status.problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>}

    <section className={styles.block} aria-label="Catálogo de implantes">
      <h4>Catálogo</h4>
      <div className={styles.tabs} role="group" aria-label="Filtrar por categoria">
        {(["todas", ...cyberwareCategories] as const).map((item) => <button type="button" key={item} aria-pressed={category === item} onClick={() => setCategory(item)}>
          {item === "todas" ? "Todas" : CYBERWARE_CATEGORY_LABELS[item]}
        </button>)}
      </div>
      <div className={styles.catalog}>{catalog.map((entry) => {
        const blocked = Boolean(entry.requires) && !foundations.has(entry.requires!.trim().toLowerCase());
        return <button type="button" key={entry.name} className={styles.entry} disabled={busy || blocked} onClick={() => add(entry.name)}
          title={blocked ? `Instale ${entry.requires} antes` : `Adicionar ${entry.name}`}>
          <span>{entry.name}</span><small>{describe(entry)}</small>
        </button>;
      })}</div>
      {campaignImplants.length > 0 && <>
        <h4>Aprovados no compêndio da campanha</h4>
        <div className={styles.catalog}>{campaignImplants.map((item) => <button type="button" key={item} className={styles.entry} disabled={busy} onClick={() => add(item)}>
          <span>{item.split(" (")[0]}</span><small>{item.slice(item.indexOf("(") + 1, -1)}</small>
        </button>)}</div>
      </>}
    </section>

    {rule.allow_homebrew && <details className={styles.block}>
      <summary>Criar implante</summary>
      <div className={styles.form}>
        <label>Nome<input value={draft.name} maxLength={80} disabled={busy} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Remendo-19" /></label>
        <label>Categoria<select value={draft.category} disabled={busy} onChange={(event) => setDraft({ ...draft, category: event.target.value as CyberwareCategory })}>
          {cyberwareCategories.map((item) => <option key={item} value={item}>{CYBERWARE_CATEGORY_LABELS[item]}</option>)}
        </select></label>
        <label>Local de instalação<select value={draft.install} disabled={busy} onChange={(event) => setDraft({ ...draft, install: event.target.value as CyberwareInstall })}>
          {cyberwareInstalls.map((item) => <option key={item} value={item}>{CYBERWARE_INSTALL_LABELS[item]}</option>)}
        </select></label>
        <label>Dado de Humanidade<input value={draft.dice} maxLength={20} disabled={busy} onChange={(event) => setDraft({ ...draft, dice: event.target.value })} placeholder="2d6" /></label>
        <label>Perda na criação (média)<input type="number" min={0} max={100} value={draft.loss} disabled={busy} onChange={(event) => setDraft({ ...draft, loss: event.target.value })} /></label>
        <label>Preço (eb)<input type="number" min={0} max={1000000} value={draft.cost} disabled={busy} onChange={(event) => setDraft({ ...draft, cost: event.target.value })} /></label>
        <label>Requer (fundação)<input value={draft.requires} maxLength={80} disabled={busy} list="cyberware-foundations" onChange={(event) => setDraft({ ...draft, requires: event.target.value })} placeholder="Ciberbraço" /></label>
        <datalist id="cyberware-foundations">{rule.catalog.filter((entry) => entry.slots).map((entry) => <option key={entry.name} value={entry.name} />)}</datalist>
        <label className={styles.full}>Descrição para o compêndio<textarea rows={2} maxLength={4000} value={draft.description} disabled={busy} onChange={(event) => setDraft({ ...draft, description: event.target.value })} placeholder="O que o implante faz na mesa" /></label>
        {draftError && <p className={styles.problemText} role="alert">{draftError}</p>}
        <div className={styles.actions}>
          <button type="button" disabled={busy} onClick={createImplant}>Adicionar à ficha</button>
          {campaignId && <button type="button" disabled={busy} onClick={() => void propose()}>Enviar ao compêndio</button>}
        </div>
      </div>
    </details>}
    {notice && <p className={styles.notice} role="status">{notice}</p>}
    {error && <span className={styles.problemText}>{error}</span>}
  </fieldset>;
}
