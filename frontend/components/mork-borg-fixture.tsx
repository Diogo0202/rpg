"use client";

import { useState } from "react";

import { applyChange, type FollowUp, type Run } from "../../shared/rules/mork-borg/actions.ts";
import type { CalendarDie, MiseryCalendar } from "../../shared/rules/mork-borg/contracts.ts";
import { fixedDice, randomDice } from "../../shared/rules/mork-borg/dice.ts";
import { newCalendar } from "../../shared/rules/mork-borg/miseries.ts";
import { characterFromValues, valuesFromCharacter, type SheetValues } from "../../shared/rules/mork-borg/sheet.ts";
import { MorkBorgBoard } from "./mork-borg-board";
import { CreationPanel } from "./mork-borg-sheet";
import { CalendarPanel, EncounterPanel, HistoryPanel, type Entry } from "./mork-borg-table";
import styles from "./mork-borg.module.css";

export function MorkBorgFixture() {
  const [values, setValues] = useState<SheetValues | null>(null);
  const [created, setCreated] = useState(0);
  const [calendar, setCalendar] = useState<MiseryCalendar>(() => newCalendar(20));
  const [pendingEnd, setPendingEnd] = useState<MiseryCalendar | null>(null);
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [history, setHistory] = useState<Entry[]>([]);
  const [message, setMessage] = useState("Crie um personagem para começar.");
  const [error, setError] = useState("");
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState("");

  const run: Run = (title, action) => {
    setError("");
    try {
      const faces = typing ? typed.split(/[\s,;]+/).filter(Boolean).map(Number) : null;
      if (faces?.some((value) => !Number.isInteger(value))) throw new Error("use apenas números inteiros separados por espaço ou vírgula");
      const dice = faces ? fixedDice(faces) : randomDice();
      const change = action(dice);
      if (change.created && change.character) {
        setValues({ nome: change.character.name, ...valuesFromCharacter(change.character) });
        setCreated((count) => count + 1);
      } else if (values) setValues(applyChange(values, change) ?? values);
      setFollowUps(change.after ?? []);
      if (change.calendar) setCalendar(change.calendar);
      if (change.pendingEnd) setPendingEnd(change.pendingEnd);
      setMessage(`${title}: ${change.message}`);
      setHistory((entries) => [{ id: entries.length + 1, title, message: change.message, note: typing ? "dados informados" : undefined, dice: [...dice.log] }, ...entries]);
      if (faces) setTyped(faces.slice(dice.log.length).join(" "));
    } catch (caught) {
      const reason = caught instanceof Error ? caught.message : String(caught);
      setError(`${title} não foi feito: ${reason}.${typing ? " Nada mudou; complete ou corrija os dados digitados." : ""}`);
    }
  };

  return <main className={styles.page}>
    <header>
      <h1>Mesa de conferência: MÖRK BORG</h1>
      <p>Página de desenvolvimento para conferir as regras com dados sorteados ou digitados. Usa os painéis da sessão, e nada é salvo.</p>
    </header>

    <section className={styles.card} aria-labelledby="mb-dados">
      <h2 id="mb-dados">Dados</h2>
      <button type="button" aria-pressed={typing} onClick={() => { setTyping(!typing); setError(""); }}>Digitar os dados</button>
      <p className={styles.hint}>{typing ? "Modo digitado ligado: cada ação consome os valores na ordem das regras." : "Modo digitado desligado: o aparelho sorteia."}</p>
      {typing && <label>Valores rolados na mesa
        <input value={typed} onChange={(event) => setTyped(event.target.value)} inputMode="text" autoComplete="off" placeholder="ex.: 14 3 6" />
      </label>}
    </section>

    <CreationPanel run={run} />
    {/* key: troca de personagem zera as escolhas dos formulários */}
    {values && <MorkBorgBoard key={created} values={values} followUps={followUps} message={message} run={run} />}
    <CalendarPanel
      calendar={calendar}
      pendingEnd={pendingEnd}
      run={run}
      onDie={(die: CalendarDie) => { setCalendar(newCalendar(die)); setPendingEnd(null); }}
      onConfirm={() => { if (pendingEnd) setCalendar(pendingEnd); setPendingEnd(null); setMessage("Fim do mundo confirmado pelo mestre."); }}
      onCancel={() => { setPendingEnd(null); setMessage("Fim do mundo adiado: o calendário ficou como estava."); }}
    />
    <EncounterPanel character={values ? characterFromValues(values) : null} run={run} />
    <HistoryPanel entries={history} />

    <div className={styles.result}>
      {error && <p className={styles.error} role="alert">⚠ {error}</p>}
      <p role="status" aria-live="polite">{message}</p>
    </div>
  </main>;
}
