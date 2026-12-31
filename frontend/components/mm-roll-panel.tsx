"use client";

import { useEffect, useRef, useState } from "react";

import { mmDice } from "@dice3d/mutantes-malfeitores";
import { mmResult, signed } from "@dice3d/result";
import { MM_CONDITIONS } from "../../shared/rules/mm-conditions";
import { MM_ABILITIES, MM_DEFENSES, MM_FIELDS, MM_NAMED_SKILLS, MM_SKILLS, mmTraitFields } from "../../shared/rules/mm-creation-data";
import { MM_SYSTEM_KEY, type MmRollResult } from "../../shared/rules/mm-types";
import { buildChronicleContext, chronicleActivityLabel, newRollKey, withChronicle, type ChronicleActivityStatus } from "../lib/chronicle-context";
import { authenticatedPostWithChronicle } from "./character-effects-panel";
import { DiceTrayOverlay, type TrayRoll } from "./dice-tray";
import shared from "./system-roll-panel.module.css";
import styles from "./mm-roll-panel.module.css";

type Sheet = { id: string; name: string; values: unknown };
type Values = Record<string, unknown>;
type Mode = "check" | "attack" | "resistance";
type Effect = "damage" | "affliction" | "other";
type Entry = { title: string; at: string; result: MmRollResult; chronicle: ChronicleActivityStatus | null };

const MODES: Array<[Mode, string]> = [["check", "Teste"], ["attack", "Ataque"], ["resistance", "Resistência"]];
const EFFECTS: Array<[Effect, string]> = [["damage", "Dano"], ["affliction", "Aflição"], ["other", "Outro"]];
const CIRCUMSTANCES = [-5, -2, 0, 2, 5];
const RESISTANCES: Array<[string, string]> = [["resistencia", "Resistência"], ...MM_DEFENSES.map(([id, label]): [string, string] => [id, label])];
const FORMULAS = new Map(MM_FIELDS.flatMap((field) => field.kind === "formula" && field.id.startsWith("total_") ? [[field.id, field.expression!.split(" + ")] as const] : []));

/** A ficha guarda só os campos brutos: os totais seguem as fórmulas do modelo, que são somas. */
function total(values: Values, id: string): number {
  const terms = FORMULAS.get(id);
  if (terms) return terms.reduce((sum, term) => sum + total(values, term), 0);
  const value = values[id];
  return typeof value === "number" && Number.isSafeInteger(value) ? value : 0;
}

function traitChoices(values: Values) {
  const named = new Set(MM_NAMED_SKILLS.map(([id]) => id));
  return [
    { group: "Habilidades", items: MM_ABILITIES.map(([id, label]) => ({ id: `total_${id}`, label })) },
    { group: "Perícias", items: [...MM_SKILLS, ...MM_NAMED_SKILLS].flatMap(([id, label]) => {
      const name = String(values[`nome_${id}`] ?? "").trim();
      // Espaço sem nome e sem graduação não foi comprado.
      if (named.has(id) && !name && !total(values, `per_${id}`)) return [];
      return [{ id: `total_per_${id}`, label: name ? `${label}: ${name}` : label }];
    }) },
    { group: "Defesas", items: [...RESISTANCES.map(([id, label]) => ({ id: `total_${id}`, label })), { id: "total_iniciativa", label: "Iniciativa" }] },
  ].map((group) => ({ ...group, items: group.items.map((item) => ({ ...item, value: total(values, item.id) })) }));
}

function number(value: string, min: number, max: number, name: string): number {
  const parsed = Number(value);
  if (!value.trim() || !Number.isInteger(parsed) || parsed < min || parsed > max) throw new Error(`${name}: informe um número de ${min} a ${max}.`);
  return parsed;
}

function describe(result: MmRollResult): string {
  const die = result.kind !== "resistance" && result.routine ? "rotina 10" : `d20 ${result.d20}`;
  const hero = result.kind !== "attack" && result.hero_point ? " · ponto heroico" : "";
  if (result.kind === "attack") {
    return `${result.verdict} · total ${result.total} contra Defesa ${result.defense} · ${die} ${signed(result.bonus)}${result.circumstance ? ` · circunstância ${signed(result.circumstance)}` : ""}${result.resistance_dc !== null ? ` · salvamento do alvo CD ${result.resistance_dc}` : ""}`;
  }
  const extra = result.kind === "check" ? result.circumstance ? ` · circunstância ${signed(result.circumstance)}` : "" : result.penalty ? ` · penalidade −${result.penalty}` : "";
  return `${result.verdict} · total ${result.total} contra CD ${result.dc} · ${die} ${signed(result.bonus)}${extra}${hero}`;
}

/** Orientação depois de uma resistência falha. Nada é gravado na ficha. */
function guidance(result: MmRollResult, penalty: number): string[] {
  if (result.kind !== "resistance" || result.success) return [];
  const conditions = result.conditions.map((id) => {
    const found = MM_CONDITIONS.find((item) => item.name.toLowerCase() === id);
    const included = found?.includes.map((part) => MM_CONDITIONS.find((item) => item.id === part)?.name).join(", ");
    return `Marque a condição ${found?.name ?? id}${included ? ` (inclui ${included})` : ""}.`;
  });
  return [
    ...conditions,
    ...(result.toughness_penalty_added ? [`Some ${result.toughness_penalty_added} à penalidade de dano: passa a ${penalty + result.toughness_penalty_added}.`] : []),
    ...(result.effect === "affliction" ? [`Aplique a condição do ${result.degrees}º grau da Aflição.`] : []),
  ];
}

export function MmRollPanel({ character, campaignId }: { character: Sheet; campaignId?: string }) {
  const values = (character.values ?? {}) as Values;
  const selectedRef = useRef(character.id);
  selectedRef.current = character.id;
  const pending = useRef<AbortController | null>(null);
  const history = useRef(new Map<string, Entry[]>());
  const [mode, setMode] = useState<Mode>("check");
  const [traitId, setTraitId] = useState("");
  const [dc, setDc] = useState("10");
  const [attackId, setAttackId] = useState(1);
  const [defense, setDefense] = useState("20");
  const [threat, setThreat] = useState(20);
  const [effect, setEffect] = useState<Effect>("damage");
  const [resistanceId, setResistanceId] = useState("resistencia");
  const [rank, setRank] = useState("10");
  const [penaltyInput, setPenaltyInput] = useState<string | null>(null);
  const [circumstance, setCircumstance] = useState(0);
  const [routine, setRoutine] = useState(false);
  const [heroPoint, setHeroPoint] = useState(false);
  const [minion, setMinion] = useState(false);
  const [staggered, setStaggered] = useState(false);
  const [critical, setCritical] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [tray, setTray] = useState<TrayRoll | null>(null);

  useEffect(() => {
    setTraitId(""); setAttackId(1); setPenaltyInput(null); setCircumstance(0); setRoutine(false);
    setHeroPoint(false); setMinion(false); setStaggered(false); setCritical(false); setMessage(""); setTray(null); setBusy(false);
    return () => { pending.current?.abort(); pending.current = null; };
  }, [character.id]);

  const groups = traitChoices(values);
  const traits = groups.flatMap((group) => group.items);
  const trait = traits.find((item) => item.id === traitId) ?? traits[0];
  const attacks = [1, 2, 3, 4].map((id) => ({
    id, name: String(values[`ataque_${id}_nome`] ?? "").trim(),
    bonus: total(values, `ataque_${id}_bonus`), rank: total(values, `ataque_${id}_efeito`),
  })).filter((item) => item.name || item.bonus || item.rank);
  const attack = attacks.find((item) => item.id === attackId) ?? attacks[0];
  const penalty = penaltyInput ?? String(total(values, "dano_penalidade"));
  const entries = history.current.get(character.id) ?? [];
  const last = entries[0]?.result;
  const advice = last?.kind === "resistance" ? guidance(last, last.penalty) : [];

  async function roll() {
    const controller = new AbortController();
    pending.current?.abort();
    pending.current = controller;
    const characterId = character.id;
    setBusy(true);
    setMessage("");
    try {
      let title: string;
      let payload: Record<string, unknown>;
      let traitIds: string[];
      if (mode === "check") {
        title = `${trait.label} contra CD ${dc}`;
        traitIds = [trait.id];
        payload = { bonus: trait.value, dc: number(dc, 0, 60, "CD"), circumstance, routine, hero_point: heroPoint && !routine };
      } else if (mode === "attack") {
        if (!attack) return;
        title = attack.name || `Ataque ${attack.id}`;
        traitIds = [`ataque_${attack.id}_bonus`, `ataque_${attack.id}_efeito`];
        payload = { bonus: attack.bonus, defense: number(defense, 0, 60, "Defesa do alvo"), rank: attack.rank, circumstance, routine, critical_threat: threat, effect };
      } else {
        title = `${RESISTANCES.find(([id]) => id === resistanceId)?.[1]} contra ${EFFECTS.find(([id]) => id === effect)?.[1]}`;
        traitIds = [`total_${resistanceId}`];
        payload = {
          bonus: total(values, `total_${resistanceId}`), rank: number(rank, 0, 40, "Graduação"), effect,
          ...(effect === "damage" ? { penalty: number(penalty, 0, 50, "Penalidade de dano"), staggered } : {}),
          minion, hero_point: heroPoint, critical,
        };
      }
      const context = buildChronicleContext({ sheetId: characterId, campaignId, traitIds: traitIds.flatMap(mmTraitFields), rollKey: newRollKey("mm") });
      const { data, chronicle } = await authenticatedPostWithChronicle(`/api/v1/system-rolls/mutantes-malfeitores/${mode}`, withChronicle(payload, context), controller.signal);
      const result = data as MmRollResult;
      if (controller.signal.aborted || selectedRef.current !== characterId) return;
      const at = new Date().toLocaleTimeString();
      history.current.set(characterId, [{ title, at, result, chronicle }, ...(history.current.get(characterId) ?? [])].slice(0, 8));
      const requests = mmDice(result);
      setTray(requests.length ? { id: `${characterId}-${at}-${result.d20}-${result.total}`, systemKey: MM_SYSTEM_KEY, requests, summary: `${title} · ${describe(result)}`, result: mmResult(result) } : null);
    } catch (error) {
      if (!controller.signal.aborted && selectedRef.current === characterId) setMessage(error instanceof Error ? error.message : "Falha ao rolar.");
    } finally {
      if (pending.current === controller) { pending.current = null; setBusy(false); }
    }
  }

  function chooseEffect(next: Effect) {
    setEffect(next);
    if (next !== "other") setResistanceId(next === "damage" ? "resistencia" : "fortitude");
  }

  const effectSelect = <label>Efeito<select value={effect} onChange={(event) => chooseEffect(event.target.value as Effect)}>{EFFECTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>;
  const check = (label: string, checked: boolean, set: (value: boolean) => void, disabled = false) =>
    <label><input type="checkbox" checked={checked && !disabled} disabled={disabled} onChange={(event) => set(event.target.checked)} /> {label}</label>;

  return <section className={`content ${shared.panel}`}>
    <header className={shared.header}><div><p className={shared.eyebrow}>MUTANTES &amp; MALFEITORES · 3ª EDIÇÃO</p><h2>{character.name}</h2></div><p>Rolagens vinculadas à ficha ativa. Os recursos da ficha não mudam.</p></header>
    <div className={shared.layout}>
      <article className={shared.card}>
        <h3>Montar a rolagem</h3>
        <div className={styles.modes} role="group" aria-label="Tipo de rolagem">{MODES.map(([id, label]) => <button key={id} type="button" aria-pressed={mode === id} onClick={() => { setMode(id); setMessage(""); }}>{label}</button>)}</div>
        {mode === "check" ? <div className={shared.selectGrid}>
          <label>Característica<select value={trait.id} onChange={(event) => setTraitId(event.target.value)}>{groups.map((group) => <optgroup key={group.group} label={group.group}>{group.items.map((item) => <option key={item.id} value={item.id}>{item.label} · {signed(item.value)}</option>)}</optgroup>)}</select></label>
          <label>CD<input type="number" min={0} max={60} value={dc} onChange={(event) => setDc(event.target.value)} /></label>
        </div> : mode === "attack" ? attack ? <div className={shared.selectGrid}>
          <label>Ataque<select value={attack.id} onChange={(event) => setAttackId(Number(event.target.value))}>{attacks.map((item) => <option key={item.id} value={item.id}>{item.name || `Ataque ${item.id}`} · {signed(item.bonus)}, efeito {item.rank}</option>)}</select></label>
          <label>Defesa do alvo (já com o 10)<input type="number" min={0} max={60} value={defense} onChange={(event) => setDefense(event.target.value)} /></label>
          {effectSelect}
          <label>Crítico a partir de<select value={threat} onChange={(event) => setThreat(Number(event.target.value))}>{[20, 19, 18, 17, 16].map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        </div> : <p className={shared.note}>A ficha não tem ataques preenchidos.</p> : <div className={shared.selectGrid}>
          {effectSelect}
          <label>Resistir com<select value={resistanceId} onChange={(event) => setResistanceId(event.target.value)}>{RESISTANCES.map(([id, label]) => <option key={id} value={id}>{label} · {signed(total(values, `total_${id}`))}</option>)}</select></label>
          <label>Graduação do efeito<input type="number" min={0} max={40} value={rank} onChange={(event) => setRank(event.target.value)} /></label>
          {effect === "damage" && <label>Penalidade de dano<input type="number" min={0} max={50} value={penalty} onChange={(event) => setPenaltyInput(event.target.value)} /></label>}
        </div>}
        {mode !== "resistance" && <label className={shared.target}>Circunstância<select value={circumstance} onChange={(event) => setCircumstance(Number(event.target.value))}>{CIRCUMSTANCES.map((value) => <option key={value} value={value}>{value ? signed(value) : "Nenhuma"}</option>)}</select></label>}
        <div className={shared.checks}>
          {mode !== "resistance" && check("Rotina (vale 10, sem rolar)", routine, setRoutine)}
          {mode !== "attack" && check("Ponto heroico (rerrolagem)", heroPoint, setHeroPoint, mode === "check" && routine)}
          {mode === "resistance" && <>
            {effect === "damage" && check("Já abatido", staggered, setStaggered)}
            {check("Capanga", minion, setMinion)}
            {check("Atingido por crítico (+5 na CD)", critical, setCritical)}
          </>}
        </div>
        {mode !== "attack" && <p className={shared.note}>Com ponto heroico, um resultado de 1 a 10 no dado soma 10. O gasto do ponto é anotado por você.</p>}
        {message && <p className={shared.message} role="status">{message}</p>}
        <button className={shared.rollButton} type="button" disabled={busy || (mode === "attack" && !attack)} onClick={() => void roll()}>{busy ? "Rolando…" : "Rolar"}</button>
        {advice.length > 0 && <ul className={styles.advice} aria-label="Consequências da falha">{advice.map((item) => <li key={item}>{item}</li>)}</ul>}
      </article>
      <article className={shared.card}>
        <h3>Histórico desta ficha</h3>
        {entries.length ? <ol className={shared.history}>{entries.map((entry, index) => <li key={`${entry.at}-${index}`}><div><b>{entry.title}</b><time>{entry.at}</time></div><p>{describe(entry.result)}</p>{chronicleActivityLabel(entry.chronicle) && <small className={shared.chronicle}>{chronicleActivityLabel(entry.chronicle)}</small>}</li>)}</ol> : <p>Nenhuma rolagem nesta sessão.</p>}
      </article>
    </div>
    <DiceTrayOverlay roll={tray} onDone={() => setTray(null)} />
  </section>;
}
