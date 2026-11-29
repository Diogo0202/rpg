"use client";

import { useEffect, useRef, useState } from "react";
import { V20_STARTER } from "../../../../shared/v20/starter";
import { describeV20Roll, localV20Roll, V20_ACTIONS, V20_ROLL_PATH, type V20Roll } from "../../../../shared/v20/table";

type ActionId = (typeof V20_ACTIONS)[number]["id"];
type Reply = { sheet?: { values: Record<string, unknown>; version: number }; roll?: V20Roll; state?: string; blood_bond?: number; frenzy_successes?: number; generation_before?: number; generation_after?: number; generation_applied?: boolean };
type Sheet = { id: string; name: string; version: number; values: Record<string, unknown> };
type Queue = (path: string, label: string, body: Record<string, unknown>) => Promise<{ status: "queued" } | { status: "sent"; result: unknown }>;
type Post = (path: string, body: Record<string, unknown>) => Promise<unknown>;

export function V20Table({ sheet, post, queue, readState, onSheet, narrator = false }: { sheet: Sheet; post?: Post; queue?: Queue; readState?: (path: string) => Promise<unknown>; onSheet?: (sheet: NonNullable<Reply["sheet"]>) => void; narrator?: boolean }) {
  const [attribute, setAttribute] = useState("");
  const [ability, setAbility] = useState("");
  const [difficulty, setDifficulty] = useState(6);
  const [specialty, setSpecialty] = useState(false);
  const [willpower, setWillpower] = useState(false);
  const [turn, setTurn] = useState("");
  const [actionId, setActionId] = useState<ActionId>("sangue_inicial");
  const [amount, setAmount] = useState(1);
  const [kind, setKind] = useState("letal");
  const [note, setNote] = useState("");
  const [subject, setSubject] = useState("");
  const [victimGeneration, setVictimGeneration] = useState("");
  const [targetGeneration, setTargetGeneration] = useState("");
  const [life, setLife] = useState("");
  const path = V20_ROLL_PATH + "/sheets/" + sheet.id;
  useEffect(() => {
    let active = true;
    if (readState) void readState(path + "/state").then((data) => {
      if (active) setLife((data as Reply | null)?.state ?? "");
    }).catch(() => undefined);
    return () => { active = false; };
  }, [path, readState]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const inFlight = useRef(false);
  const unresolved = useRef(new Map<string, string>());
  const narratorActions: readonly ActionId[] = ["alimentar", "degeneracao", "torpor", "despertar", "morte_final", "laco_sangue", "diablerie"];
  const canQueue = (id: ActionId) => id === "sangue" || id === "cura" || id === "dano";
  const choices = V20_ACTIONS.filter(({ id }) => (post || canQueue(id)) && (narrator || !narratorActions.includes(id)));
  const action = choices.find(({ id }) => id === actionId) ?? choices[0];
  const needsNote = ["note", "amountNote", "difficultyNote", "bond", "subject"].includes(action.input) || (action.id === "cura" && kind === "agravado");
  const needsSubject = action.input === "bond" || action.input === "subject";
  const fields = V20_STARTER.template.fields;
  const rating = (field: string) => Number(sheet.values[field] ?? 0);
  const pool = rating(attribute) + rating(ability);
  const woundLevels = rating("dano_contundente") + rating("dano_letal") + rating("dano_agravado");
  const penalty = [0, 0, 1, 1, 2, 2, 5, pool][Math.min(7, woundLevels)] ?? 0;
  const offlinePool = Math.max(0, pool - penalty);
  const blocked = ["torpor", "final_death", "morte_final"].includes(life) || Boolean(!life && (sheet.values.torpor || sheet.values.morte_final));

  async function send(path: string, body: Record<string, unknown>) {
    if (!post) throw new Error("A ação precisa de conexão.");
    const key = JSON.stringify([path, body]);
    const operationId = unresolved.current.get(key) ?? globalThis.crypto.randomUUID();
    unresolved.current.set(key, operationId);
    const result = await post(path, { ...body, operation_id: operationId });
    unresolved.current.delete(key);
    return result;
  }

  async function run(task: () => Promise<string>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage("");
    try {
      const entry = await task();
      setHistory((current) => [entry, ...current].slice(0, 8));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "A ação falhou.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function roll() {
    return run(async () => {
      if (!Number.isSafeInteger(difficulty) || difficulty < 2 || difficulty > 10) throw new Error("A dificuldade vai de 2 a 10.");
      if (!Number.isSafeInteger(pool) || pool < 1 || pool > 50) throw new Error("Escolha traços para uma parada de 1 a 50 dados.");
      if (post && willpower && !/^[A-Za-z0-9:._-]{1,80}$/.test(turn)) throw new Error("Informe a identificação do turno para gastar Força de Vontade.");
      if (!post && offlinePool < 1) throw new Error("A penalidade de Vitalidade esgotou a parada.");
      const result = post ? await send(V20_ROLL_PATH, {
        pool, difficulty, specialty, sheet_id: sheet.id, use_willpower: willpower, ...(willpower ? { turn } : {}),
      }) as V20Roll : localV20Roll(offlinePool, difficulty, specialty);
      if (result.willpower_spent && readState) {
        const state = await readState(path + "/state").catch(() => null) as Reply | null;
        if (state?.sheet) onSheet?.(state.sheet);
      }
      return describeV20Roll(result);
    });
  }

  function adjust() {
    return run(async () => {
      const body: Record<string, unknown> = { action: action.id };
      if (["turn", "damage", "amountNote"].includes(action.input)) body.amount = amount;
      if (action.input === "damage" || action.id === "cura") body.kind = kind;
      if (["turn", "night", "bond"].includes(action.input)) {
        if (!/^[A-Za-z0-9:._-]{1,80}$/.test(turn)) throw new Error("Informe a identificação do turno.");
        body.turn = turn;
      }
      if (["difficulty", "difficultyNote"].includes(action.input)) body.difficulty = difficulty;
      if (needsSubject) {
        if (!subject.trim()) throw new Error("Informe o outro personagem.");
        body.subject = subject.trim();
      }
      if (action.id === "diablerie" && (victimGeneration || targetGeneration)) {
        const validGeneration = (value: string) => /^\d{1,2}$/.test(value) && Number(value) >= 3 && Number(value) <= 15;
        if (!validGeneration(victimGeneration) || !validGeneration(targetGeneration)) throw new Error("Informe as duas gerações ou deixe ambas vazias.");
        body.victim_generation = Number(victimGeneration);
        body.target_generation = Number(targetGeneration);
      }
      if (needsNote) {
        if (note.trim().length < 12 || note.trim().length > 240) throw new Error("Registre a decisão em 12 a 240 caracteres.");
        body.note = note.trim();
      }
      let result: Reply;
      if (queue && canQueue(action.id)) {
        const answer = await queue(path + "/actions", action.label, body);
        if (answer.status === "queued") return action.label + " · na fila de sincronização";
        result = answer.result as Reply;
      } else {
        result = await send(path + "/actions", body) as Reply;
      }
      if (result.sheet) onSheet?.(result.sheet);
      if (result.state) setLife(result.state);
      if (result.generation_before != null && result.generation_after != null) {
        return action.label + (result.generation_applied ? " · geração " + result.generation_before + " → " + result.generation_after : " · decisão registrada");
      }
      if (result.blood_bond != null) return action.label + " · grau " + result.blood_bond;
      return result.roll ? `${action.label} · ${describeV20Roll(result.roll)}` : action.label + (result.state ? ` · ${result.state}` : "");
    });
  }

  return <section aria-label="Mesa de Vampiro V20" className="v20-table">
    <h3>{sheet.name}</h3>
    <p>Sangue {rating("pontos_sangue")} de {10 + rating("ant_geracao")} · Força de Vontade {Math.max(0, rating("forca_vontade") - rating("vontade_gasta"))} · Vitalidade {woundLevels}/7</p>
    {blocked && <p>{(life === "final_death" || life === "morte_final" || sheet.values.morte_final) ? "Morte final" : "Em torpor"}</p>}
    <fieldset disabled={busy || blocked}>
      <legend>Rolagem V20</legend>
      <label>Atributo<select value={attribute} onChange={(event) => setAttribute(event.target.value)}>
        <option value="">Selecione</option>
        {fields.filter((field) => field.creation_step === "attributes").map((field) => <option key={field.id} value={field.id}>{field.label} · {rating(field.id)}</option>)}
      </select></label>
      <label>Habilidade<select value={ability} onChange={(event) => setAbility(event.target.value)}>
        <option value="">Sem habilidade</option>
        {fields.filter((field) => field.creation_step === "skills").map((field) => <option key={field.id} value={field.id}>{field.label} · {rating(field.id)}</option>)}
      </select></label>
      <label>Dificuldade<input type="number" min={2} max={10} value={difficulty} onChange={(event) => setDifficulty(event.target.valueAsNumber)} /></label>
      <label><input type="checkbox" checked={specialty} onChange={(event) => setSpecialty(event.target.checked)} /> Especialização se aplicável</label>
      {post && <label><input type="checkbox" checked={willpower} onChange={(event) => setWillpower(event.target.checked)} /> Gastar Força de Vontade</label>}
      <button type="button" onClick={() => void roll()} disabled={pool < 1}>Rolar {pool}d10{post ? "" : " localmente"}</button>
    </fieldset>
    {(post || queue) && <fieldset disabled={busy}>
      <legend>Ações de mesa</legend>
      <label>Turno<input value={turn} onChange={(event) => setTurn(event.target.value)} maxLength={80} /></label>
      <label>Ação<select value={action.id} onChange={(event) => setActionId(event.target.value as ActionId)}>
        {choices.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select></label>
      {["turn", "damage", "amountNote"].includes(action.input) && <label>Quantidade<input type="number" min={1} max={50} value={amount} onChange={(event) => setAmount(event.target.valueAsNumber)} /></label>}
      {(action.input === "damage" || action.id === "cura") && <label>Tipo de dano<select value={kind} onChange={(event) => setKind(event.target.value)}>
        <option value="contundente">Contundente</option><option value="letal">Letal</option><option value="agravado">Agravado</option>
      </select></label>}
      {needsSubject && <label>Outro personagem<input value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={120} /></label>}
      {action.id === "diablerie" && <>
        <label>Geração da vítima<input inputMode="numeric" value={victimGeneration} onChange={(event) => setVictimGeneration(event.target.value)} /></label>
        <label>Geração resultante<input inputMode="numeric" value={targetGeneration} onChange={(event) => setTargetGeneration(event.target.value)} /></label>
      </>}
      {needsNote && <label>Registro do narrador<textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={240} /></label>}
      <button type="button" onClick={() => void adjust()}>Confirmar ação</button>
    </fieldset>}
    <p role="status">{message || history[0]}</p>
    {history.length > 1 && <details><summary>Histórico</summary><ul>{history.slice(1).map((entry, index) => <li key={index}>{entry}</li>)}</ul></details>}
  </section>;
}

