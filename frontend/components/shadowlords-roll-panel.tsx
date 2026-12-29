"use client";

import { useEffect, useRef, useState } from "react";

import { shadowlordsDamageDice, shadowlordsDice } from "@dice3d/shadowlords";
import { shadowlordsResult, signed } from "@dice3d/result";
import { SHADOWLORDS_SPELLS } from "../../shared/rules/shadowlords-catalog";
import { SHADOWLORDS_ATTRIBUTES } from "../../shared/rules/shadowlords-creation-data";
import { buildChronicleContext, chronicleActivityLabel, newRollKey, withChronicle, type ChronicleActivityStatus } from "../lib/chronicle-context";
import type { SessionCharacter } from "../lib/character-session";
import { spendMetaCurrency } from "../lib/sheet-adjustments";
import {
  acceptOpenFailures, attackModes, attackPlan, attackSkills, canSpendPv, damageAmount, healAmount, isOpenFailure,
  shadowlordsDerived, sheetSpells, sheetWeapons, skillsOf, SPELL_ATTRIBUTES, testModifier, type AttackMode,
} from "../lib/shadowlords-rolls";
import { authenticatedPost, authenticatedPostWithChronicle } from "./character-effects-panel";
import { DiceTrayOverlay, type TrayRoll } from "./dice-tray";
import styles from "./system-roll-panel.module.css";

type TestResult = { dice: number[]; modifier: number; skill_bonus: number; situational: number; total: number; target: number; success: boolean; missing: number; verdict: string };
type AttackResult = TestResult & { damage_dice: number[]; damage_total: number | null; potential_damage: number | null };
type Curse = { roll: number; min: number; max: number; effect: string };
type SpellResult = TestResult & { curse: Curse | null };
type OracleResult = { die: number; verdict: string; outcome: string };
type Entry = { id: number; title: string; at: string; chronicle?: ChronicleActivityStatus | null; paid?: number; accepted?: boolean } & (
  | { kind: "test"; result: TestResult }
  | { kind: "attack"; result: AttackResult }
  | { kind: "spell"; result: SpellResult }
  | { kind: "oracle"; result: OracleResult }
  | { kind: "note"; result: string });
type Kind = "test" | "attack" | "spell" | "oracle";

const MODE_LABELS: Record<AttackMode, string> = { melee: "Corpo a corpo", ranged: "À distância", thrown: "Arremesso" };
const TARGETS = [13, 14, 15, 16, 17, 18];
const COUNTS = [0, 1, 2, 3];
const label = (id: string) => SHADOWLORDS_ATTRIBUTES.find(([key]) => key === id)?.[1] ?? id;

function describeTest(result: TestResult, paid?: number): string {
  const parts = [
    `${result.success || paid !== undefined ? "Sucesso" : "Falha"} · total ${result.total + (paid ?? 0)} contra ${result.target}`,
    `3d6 ${result.dice.join(" · ")}`, `modificador ${signed(result.modifier)}`,
  ];
  if (result.skill_bonus) parts.push("habilidade +1");
  if (result.situational) parts.push(`situação ${signed(result.situational)}`);
  if (paid !== undefined) parts.push(`${paid} PV gastos`);
  return parts.join(" · ");
}

function describe(entry: Entry): string {
  if (entry.kind === "note") return entry.result;
  if (entry.kind === "oracle") return `${entry.result.verdict} · d6 ${entry.result.die}`;
  const text = describeTest(entry.result, entry.paid);
  const won = entry.result.success || entry.paid !== undefined;
  if (entry.kind === "attack") {
    if (!won) return text;
    return `${text} · Dano ${entry.result.potential_damage ?? "?"}${entry.result.damage_dice.length ? ` (dados ${entry.result.damage_dice.join(" · ")})` : ""}`;
  }
  // A Maldição só aparece depois que o jogador aceita a falha: pagar os PV que faltam a anula.
  if (entry.kind === "spell" && !won && entry.accepted && entry.result.curse) {
    return `${text} · Maldição ${entry.result.curse.roll}: ${entry.result.curse.effect}`;
  }
  return text;
}

/**
 * Shadowlords: PV, teste, ataque, feitiço e oráculo. O servidor rola os dados; dano, cura e
 * gasto de PV passam pelo recurso `pv` da ficha.
 */
export function ShadowlordsRollPanel({ character, campaignId, onSheet }: {
  character: SessionCharacter; campaignId?: string; onSheet: (character: SessionCharacter) => void;
}) {
  const [kind, setKind] = useState<Kind>("test");
  const [attributeId, setAttributeId] = useState("forca");
  const [skill, setSkill] = useState("");
  const [target, setTarget] = useState(13);
  const [defense, setDefense] = useState(10);
  const [boons, setBoons] = useState(0);
  const [banes, setBanes] = useState(0);
  const [weaponName, setWeaponName] = useState("");
  const [modeId, setModeId] = useState<AttackMode>("melee");
  const [strength, setStrength] = useState(false);
  const [double, setDouble] = useState(false);
  const [spellName, setSpellName] = useState("");
  const [allSpells, setAllSpells] = useState(false);
  const [spellAttribute, setSpellAttribute] = useState("inteligencia");
  const [oracle, setOracle] = useState<"yes_no" | "golden">("yes_no");
  const [amount, setAmount] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [tray, setTray] = useState<TrayRoll | null>(null);
  const [, setRevision] = useState(0);
  const history = useRef(new Map<string, Entry[]>());
  const nextId = useRef(0);
  const paying = useRef(new Set<number>());
  const operationId = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const selected = useRef(character.id);
  selected.current = character.id;

  useEffect(() => {
    setKind("test"); setAttributeId("forca"); setSkill(""); setTarget(13); setDefense(10); setBoons(0); setBanes(0);
    setWeaponName(""); setModeId("melee"); setStrength(false); setDouble(false); setSpellName(""); setAllSpells(false);
    setAmount(1); setBusy(false); setMessage(""); setTray(null);
    return () => { operationId.current += 1; controller.current?.abort(); };
  }, [character.id]);

  const values = character.values as Record<string, unknown>;
  const derived = shadowlordsDerived(values);
  const skills = skillsOf(values);
  const { weapons, unknown } = sheetWeapons(values);
  const weapon = weapons.find((item) => item.name === weaponName) ?? weapons[0];
  const modes = weapon ? attackModes(weapon) : [];
  const mode = modes.includes(modeId) ? modeId : modes[0];
  const fitting = weapon && mode ? attackSkills(values, weapon, mode) : [];
  const ownSpells = sheetSpells(values);
  const spells = allSpells || !ownSpells.length ? SHADOWLORDS_SPELLS : ownSpells;
  const spell = spells.find((item) => item.name === spellName) ?? spells[0];
  const plan = weapon && mode ? attackPlan(values, weapon, mode, { skill: fitting.includes(skill) ? skill : fitting[0], strengthOnThrown: strength }) : null;
  const attackSkill = skill === "none" ? "" : fitting.includes(skill) ? skill : fitting[0] ?? "";
  const testSkill = skills.includes(skill) ? skill : "";
  // Feitiçaria vale em toda conjuração (p.50), então já vem marcada.
  const spellSkill = skill !== "none" && skills.includes("Feitiçaria") ? "Feitiçaria" : "";
  const entries = history.current.get(character.id) ?? [];

  function write(sheetId: string, change: (list: Entry[]) => Entry[]) {
    history.current.set(sheetId, change(history.current.get(sheetId) ?? []).slice(0, 8));
    setRevision((value) => value + 1);
  }

  async function adjust(sheet: SessionCharacter, delta: number, reason: string) {
    const saved = await spendMetaCurrency(sheet.id, "pv", delta, reason);
    const next = { ...sheet, version: saved.version, values: saved.values as SessionCharacter["values"] };
    onSheet(next);
    return next;
  }

  /** Uma operação por vez; respostas de outra ficha são descartadas. */
  async function run(task: (signal: AbortSignal, stale: () => boolean) => Promise<void>) {
    if (busy) return;
    const id = ++operationId.current;
    const sheetId = character.id;
    const current = new AbortController();
    controller.current = current;
    setBusy(true);
    setMessage("");
    const stale = () => id !== operationId.current || selected.current !== sheetId;
    try { await task(current.signal, stale); } catch (error) {
      if (!stale() && !current.signal.aborted) setMessage(error instanceof Error ? error.message : "Falha na ação.");
    } finally { if (id === operationId.current) setBusy(false); }
  }

  async function post(path: string, payload: Record<string, unknown>, traitId: string, signal: AbortSignal) {
    const chronicle = buildChronicleContext({ sheetId: character.id, campaignId, traitIds: [traitId], rollKey: newRollKey("shadowlords") });
    return authenticatedPostWithChronicle(path, withChronicle(payload, chronicle), signal);
  }

  const entry = (title: string) => ({ id: ++nextId.current, title, at: new Date().toLocaleTimeString() });

  function showDice(title: string, shown: Entry[]) {
    const tests = shown.flatMap((item) => item.kind === "note" || item.kind === "oracle" ? [] : [item.result]);
    const requests = shown.flatMap((item) => item.kind === "oracle" ? shadowlordsDice([item.result.die])
      : item.kind === "note" ? [] : [...shadowlordsDice(item.result.dice), ...(item.kind === "attack" && item.result.success ? shadowlordsDamageDice(item.result.damage_dice) : [])]);
    const only = shown.length === 1 ? tests[0] : undefined;
    setTray({
      id: `${character.id}-${shown[0].id}`, systemKey: "shadowlords", requests,
      summary: `${title} · ${shown.map(describe).join(" | ")}`,
      result: only && shadowlordsResult({
        dice: only.dice, modifier: only.modifier, skillBonus: only.skill_bonus, situational: only.situational,
        total: only.total, target: only.target, success: only.success, verdict: only.verdict,
      }),
    });
  }

  const rollTest = () => run(async (signal, stale) => {
    const sheetId = character.id;
    const title = `${label(attributeId)}${testSkill ? ` + ${testSkill}` : ""}`;
    write(sheetId, acceptOpenFailures);
    const { data, chronicle } = await post("/api/v1/system-rolls/shadowlords", {
      modifier: testModifier(derived.mods[attributeId]), skilled: Boolean(testSkill), boons, banes, target,
    }, attributeId, signal);
    if (stale()) return;
    const done: Entry = { ...entry(title), kind: "test", result: data as AttackResult, chronicle };
    write(sheetId, (list) => [done, ...list]);
    showDice(title, [done]);
  });

  const rollAttack = () => run(async (signal, stale) => {
    if (!weapon || !mode) return;
    const sheetId = character.id;
    const { attributeId: trait, canDouble, ...request } = attackPlan(values, weapon, mode, { skill: attackSkill, strengthOnThrown: strength });
    const count = canDouble && double ? 2 : 1;
    const title = `Ataque com ${weapon.name} (${MODE_LABELS[mode].toLowerCase()})`;
    write(sheetId, acceptOpenFailures);
    const shown: Entry[] = [];
    for (let index = 0; index < count; index += 1) {
      const { data, chronicle } = await post("/api/v1/system-rolls/shadowlords", { ...request, boons, banes, target: defense }, trait, signal);
      if (stale()) return;
      const done: Entry = { ...entry(count > 1 ? `${title} ${index + 1}/2` : title), kind: "attack", result: data as AttackResult, chronicle };
      write(sheetId, (list) => [done, ...list]);
      shown.push(done);
    }
    showDice(title, shown);
  });

  const cast = () => run(async (signal, stale) => {
    if (!spell) return;
    if (!canSpendPv(spell.cost, derived.pv)) throw new Error("O custo do feitiço precisa ser menor que o PV atual.");
    const sheetId = character.id;
    const title = `Feitiço: ${spell.name}`;
    write(sheetId, acceptOpenFailures);
    const paid = await adjust(character, spell.cost, title);
    try {
      if (stale()) throw new Error("A ficha ativa mudou.");
      const { data, chronicle } = await post("/api/v1/system-rolls/shadowlords/spell", {
        modifier: testModifier(derived.mods[spellAttribute]), skilled: Boolean(spellSkill), boons, banes, target,
      }, spellAttribute, signal);
      if (stale()) throw new Error("A ficha ativa mudou.");
      const done: Entry = { ...entry(`${title} · ${spell.cost} PV`), kind: "spell", result: data as SpellResult, chronicle };
      write(sheetId, (list) => [done, ...list]);
      showDice(title, [done]);
    } catch (error) {
      const cause = error instanceof Error ? error.message : "A rolagem falhou.";
      let note: string;
      try {
        await adjust(paid, -spell.cost, `Devolução: ${spell.name}`);
        note = `A rolagem não saiu e os ${spell.cost} PV voltaram para a ficha.`;
      } catch {
        note = `A rolagem não saiu e a devolução falhou. Recupere ${spell.cost} PV na ficha.`;
      }
      if (stale()) write(sheetId, (list) => [{ ...entry(title), kind: "note", result: note }, ...list]);
      else setMessage(`${cause} ${note}`);
    }
  });

  const askOracle = () => run(async (signal, stale) => {
    const sheetId = character.id;
    const title = oracle === "yes_no" ? "Oráculo: Sim ou Não" : "Regra de Ouro";
    const result = await authenticatedPost("/api/v1/system-rolls/shadowlords/oracle", { kind: oracle }, signal) as OracleResult;
    if (stale()) return;
    const done: Entry = { ...entry(title), kind: "oracle", result };
    write(sheetId, (list) => [done, ...list]);
    showDice(title, [done]);
  });

  const payFailure = (failed: Entry & { kind: "test" | "attack" | "spell" }) => run(async () => {
    const sheetId = character.id;
    const cost = failed.result.missing;
    if (!canSpendPv(cost, derived.pv)) throw new Error("PV insuficiente para virar a rolagem.");
    // Trocar de ficha e voltar libera os botões; a trava impede cobrar duas vezes a mesma falha.
    if (paying.current.has(failed.id)) return;
    paying.current.add(failed.id);
    try {
      await adjust(character, cost, `${failed.title}: virar a falha`);
      write(sheetId, (list) => list.map((item) => item.id === failed.id ? { ...item, paid: cost } : item));
    } finally { paying.current.delete(failed.id); }
  });

  const accept = (id: number) => write(character.id, (list) => list.map((item) => item.id === id ? { ...item, accepted: true } : item));

  const changePv = (direction: 1 | -1) => run(async () => {
    const value = direction === 1 ? damageAmount(amount, derived.pv) : healAmount(amount, derived.pvLost);
    if (!value) return;
    await adjust(character, direction * value, direction === 1 ? "Dano" : "Cura");
  });

  const skillSelect = (options: string[], value: string) => <label>Habilidade (+1)<select value={value || "none"} onChange={(event) => setSkill(event.target.value)}>
    <option value="none">Nenhuma</option>{options.map((item) => <option key={item} value={item}>{item}</option>)}
  </select></label>;
  const attributeSelect = (ids: string[], value: string, onChange: (id: string) => void) => <label>Atributo<select value={value} onChange={(event) => onChange(event.target.value)}>
    {ids.map((id) => <option key={id} value={id}>{label(id)} {signed(derived.mods[id])}</option>)}
  </select></label>;
  const targetFields = <>
    <label>Dificuldade<select value={TARGETS.includes(target) ? target : "free"} onChange={(event) => { if (event.target.value !== "free") setTarget(Number(event.target.value)); }}>
      {TARGETS.map((value) => <option key={value} value={value}>{value}</option>)}<option value="free">Outra</option>
    </select></label>
    <label>Valor da dificuldade<input type="number" min={1} max={40} value={target} onChange={(event) => setTarget(Number(event.target.value))} /></label>
  </>;
  const situation = <>
    <label>Dádivas (+1 cada)<select value={boons} onChange={(event) => setBoons(Number(event.target.value))}>{COUNTS.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
    <label>Perdições (−1 cada)<select value={banes} onChange={(event) => setBanes(Number(event.target.value))}>{COUNTS.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
  </>;
  const validTarget = (value: number) => Number.isInteger(value) && value >= 1 && value <= 40;
  const rollButton = (text: string, onClick: () => unknown, disabled: boolean) => <button className={styles.rollButton} type="button" disabled={busy || disabled} onClick={() => void onClick()}>{busy ? "Aguarde…" : text}</button>;

  return <>
    <header className={styles.header}><div><p className={styles.eyebrow}>SHADOWLORDS · 3d6</p><h2>{character.name}</h2></div><p>Defesa <b>{derived.defense}</b>. Dano, cura, feitiços e falhas compradas alteram os PV da ficha.</p></header>
    <div className={styles.layout}>
      <article className={styles.card}>
        <h3>Pontos de Vida</h3>
        <p className={styles.poolLine}>PV <b>{derived.pv} / {derived.pvMax}</b></p>
        <progress aria-label="Pontos de Vida" max={Math.max(1, derived.pvMax)} value={Math.max(0, derived.pv)} style={{ width: "100%" }} />
        {derived.dead && <p className={styles.message} role="alert">Morte: PV em {derived.pv}. A personagem não age.</p>}
        <div className={styles.inline}>
          <label>Quantidade<input type="number" min={1} max={200} value={amount} onChange={(event) => setAmount(Number(event.target.value))} /></label>
          <button className={styles.ghostButton} type="button" disabled={busy || !damageAmount(amount, derived.pv)} onClick={() => void changePv(1)}>Sofrer dano</button>
          <button className={styles.ghostButton} type="button" disabled={busy || !healAmount(amount, derived.pvLost)} onClick={() => void changePv(-1)}>Curar</button>
        </div>

        <h3>Montar a rolagem</h3>
        <label>Tipo<select value={kind} onChange={(event) => { setKind(event.target.value as Kind); setSkill(""); }}>
          <option value="test">Teste de Atributo</option><option value="attack">Ataque</option><option value="spell">Feitiço</option><option value="oracle">Oráculo</option>
        </select></label>
        {kind === "test" && <>
          <div className={styles.selectGrid}>{attributeSelect(SHADOWLORDS_ATTRIBUTES.map(([id]) => id), attributeId, setAttributeId)}{skillSelect(skills, testSkill)}{targetFields}{situation}</div>
          {rollButton("Rolar teste", rollTest, derived.dead || !validTarget(target))}
        </>}
        {kind === "attack" && (weapon && mode && plan ? <>
          <div className={styles.selectGrid}>
            <label>Arma<select value={weapon.name} onChange={(event) => { setWeaponName(event.target.value); setSkill(""); }}>{weapons.map((item) => <option key={item.name} value={item.name}>{item.name} · {item.dice}d6</option>)}</select></label>
            <label>Modo<select value={mode} onChange={(event) => { setModeId(event.target.value as AttackMode); setSkill(""); }}>{modes.map((item) => <option key={item} value={item}>{MODE_LABELS[item]}</option>)}</select></label>
            {skillSelect(fitting, attackSkill)}
            <label>Defesa do alvo<input type="number" min={1} max={40} value={defense} onChange={(event) => setDefense(Number(event.target.value))} /></label>
            {situation}
          </div>
          <p className={styles.poolLine}>{label(plan.attributeId)} {signed(plan.modifier)} no ataque. Dano {plan.damage_dice}d6 {signed(plan.damage_modifier)}, mínimo 1.</p>
          <div className={styles.checks}>
            {mode === "thrown" && <label><input type="checkbox" checked={strength} onChange={(event) => setStrength(event.target.checked)} /> Somar Força ao dano</label>}
            {plan.canDouble && <label><input type="checkbox" checked={double} onChange={(event) => setDouble(event.target.checked)} /> Ataque Duplo (duas rolagens)</label>}
          </div>
          {rollButton("Atacar", rollAttack, derived.dead || !validTarget(defense))}
        </> : <p className={styles.note}>A ficha não tem arma do catálogo de Shadowlords.</p>)}
        {kind === "attack" && unknown.length > 0 && <p className={styles.note}>Fora do catálogo: {unknown.join(", ")}.</p>}
        {kind === "spell" && spell && <>
          <div className={styles.selectGrid}>
            <label>Feitiço<select value={spell.name} onChange={(event) => setSpellName(event.target.value)}>{spells.map((item) => <option key={item.name} value={item.name}>{item.name} · {item.cost} PV</option>)}</select></label>
            {attributeSelect(SPELL_ATTRIBUTES, spellAttribute, setSpellAttribute)}
            {skillSelect(skills.filter((item) => item === "Feitiçaria"), spellSkill)}
            {targetFields}{situation}
          </div>
          {ownSpells.length > 0 && <div className={styles.checks}><label><input type="checkbox" checked={allSpells} onChange={(event) => setAllSpells(event.target.checked)} /> Mostrar os {SHADOWLORDS_SPELLS.length} feitiços</label></div>}
          <p className={styles.note}>{spell.effect} Os {spell.cost} PV saem antes da rolagem. Uma falha traz Maldição.</p>
          {!derived.dead && !canSpendPv(spell.cost, derived.pv) && <p className={styles.note}>PV insuficiente: com PV em zero a personagem morre.</p>}
          {rollButton(`Conjurar (${spell.cost} PV)`, cast, !canSpendPv(spell.cost, derived.pv) || !validTarget(target))}
        </>}
        {kind === "oracle" && <>
          <label>Pergunta<select value={oracle} onChange={(event) => setOracle(event.target.value as typeof oracle)}><option value="yes_no">Sim ou Não</option><option value="golden">Regra de Ouro</option></select></label>
          <p className={styles.note}>{oracle === "yes_no" ? "1d6: 1 a 3 sim, 4 a 6 não." : "Na dúvida, estime a chance e leia o 1d6."}</p>
          {rollButton("Consultar", askOracle, false)}
        </>}
        {message && <p className={styles.message} role="status">{message}</p>}
      </article>
      <article className={styles.card}>
        <h3>Histórico desta ficha</h3>
        {entries.length ? <ol className={styles.history}>{entries.map((item) => <li key={item.id}>
          <div><b>{item.title}</b><time>{item.at}</time></div>
          <p>{describe(item)}</p>
          {item.kind !== "note" && item.kind !== "oracle" && isOpenFailure({ success: item.result.success, paid: item.paid, accepted: item.accepted }) && <>
            {canSpendPv(item.result.missing, derived.pv)
              ? <p>Faltam {item.result.missing}. Gastar PV vira o resultado; PV em zero mata.</p>
              : <p>Faltam {item.result.missing}. PV insuficiente: o gasto levaria a zero e mataria a personagem.</p>}
            <div className={styles.checks}>
              <button className={styles.ghostButton} type="button" disabled={busy || !canSpendPv(item.result.missing, derived.pv)} onClick={() => void payFailure(item)}>Gastar {item.result.missing} PV</button>
              <button className={styles.ghostButton} type="button" disabled={busy} onClick={() => accept(item.id)}>Aceitar falha</button>
            </div>
          </>}
          {chronicleActivityLabel(item.chronicle ?? null) && <small className={styles.chronicle}>{chronicleActivityLabel(item.chronicle ?? null)}</small>}
        </li>)}</ol> : <p>Nenhuma rolagem nesta sessão.</p>}
      </article>
    </div>
    <DiceTrayOverlay roll={tray} onDone={() => setTray(null)} />
  </>;
}
