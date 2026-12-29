"use client";

import { useState } from "react";

import { fixedDice, randomDice } from "../../shared/rules/mork-borg/dice.ts";
import type { BrokenResult, CalendarDie, Character, Dice, DieRoll, MiseryCalendar } from "../../shared/rules/mork-borg/contracts.ts";
import { healthState } from "../../shared/rules/mork-borg/combat.ts";
import { newCalendar } from "../../shared/rules/mork-borg/miseries.ts";
import { ActionPanels } from "./mork-borg-actions";
import { CreationPanel, SheetPanel } from "./mork-borg-sheet";
import { BrokenPanel, CalendarPanel, EncounterPanel, ResourcePanel } from "./mork-borg-table";
import styles from "./mork-borg-fixture.module.css";

/** O que uma ação muda. Só é aplicado se todos os dados dela saírem. */
export type Change = {
  message: string;
  character?: Character;
  calendar?: MiseryCalendar;
  /** Calendário à espera da confirmação do mestre (sétima Miséria). */
  pendingEnd?: MiseryCalendar;
  broken?: BrokenResult;
  /** Personagem recém-criado: apaga o estado do anterior. */
  created?: boolean;
  /** Reações possíveis logo depois da rolagem. Somem na ação seguinte. */
  after?: FollowUp[];
};
export type FollowUp = { label: string; action: (dice: Dice) => Change };
export type Run = (title: string, action: (dice: Dice) => Change) => void;

type Entry = { id: number; title: string; message: string; typed: boolean; dice: readonly DieRoll[] };

export function MorkBorgFixture() {
  const [character, setCharacter] = useState<Character | null>(null);
  const [calendar, setCalendar] = useState<MiseryCalendar>(() => newCalendar(20));
  const [pendingEnd, setPendingEnd] = useState<MiseryCalendar | null>(null);
  const [broken, setBroken] = useState<BrokenResult | null>(null);
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [history, setHistory] = useState<Entry[]>([]);
  const [message, setMessage] = useState("Crie um personagem para começar.");
  const [error, setError] = useState("");
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState("");

  const run: Run = (title, action) => {
    setError("");
    try {
      const values = typing ? typed.split(/[\s,;]+/).filter(Boolean).map(Number) : null;
      if (values?.some((value) => !Number.isInteger(value))) throw new Error("use apenas números inteiros separados por espaço ou vírgula");
      const dice = values ? fixedDice(values) : randomDice();
      const change = action(dice);
      if (change.created) { setBroken(null); setCharacter(change.character ?? null); }
      else if (change.character) {
        // Sair de 0 PV ou morrer encerra o resultado de Caído anterior.
        if (change.character.hp !== 0) setBroken(null);
        setCharacter(change.character);
      }
      setFollowUps(change.after ?? []);
      if (change.broken) setBroken(change.broken);
      if (change.calendar) setCalendar(change.calendar);
      if (change.pendingEnd) setPendingEnd(change.pendingEnd);
      setMessage(`${title}: ${change.message}`);
      setHistory((entries) => [{ id: entries.length + 1, title, message: change.message, typed: typing, dice: [...dice.log] }, ...entries]);
      if (values) setTyped(values.slice(dice.log.length).join(" "));
    } catch (caught) {
      const reason = caught instanceof Error ? caught.message : String(caught);
      setError(`${title} não foi feito: ${reason}.${typing ? " Nada mudou; complete ou corrija os dados digitados." : ""}`);
    }
  };

  const dead = character !== null && (healthState(character.hp) === "morto" || broken?.kind === "morte");

  return <main className={styles.page}>
    <header>
      <h1>Mesa de conferência: MÖRK BORG</h1>
      <p>Página de desenvolvimento para conferir as regras; não é a tela do produto, que virá do motor, e nada é salvo.</p>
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

    {character && <>
      {followUps.length > 0 && <section className={`${styles.card} ${styles.alert}`} aria-labelledby="mb-reacao">
        <h2 id="mb-reacao">Depois da rolagem</h2>
        <p>{message}</p>
        <div className={styles.buttons}>
          {followUps.map(({ label, action }) => <button key={label} type="button" onClick={() => run(label, action)}>{label}</button>)}
        </div>
      </section>}
      {dead && <p className={styles.dead} role="alert">✖ {character.name || "O personagem"} morreu. Crie outro personagem para continuar.</p>}
      <SheetPanel character={character} />
      {!dead && character.hp === 0 && <BrokenPanel character={character} broken={broken} run={run} />}
      {/* key: troca de personagem zera as escolhas dos formulários */}
      <fieldset className={styles.plain} disabled={dead} key={history.find((entry) => entry.title === "Criar personagem")?.id}>
        <legend className={styles.srOnly}>Ações do personagem</legend>
        <ActionPanels character={character} run={run} />
        <ResourcePanel character={character} run={run} />
      </fieldset>
    </>}

    <CalendarPanel
      calendar={calendar}
      pendingEnd={pendingEnd}
      run={run}
      onDie={(die: CalendarDie) => { setCalendar(newCalendar(die)); setPendingEnd(null); }}
      onConfirm={() => { if (pendingEnd) setCalendar(pendingEnd); setPendingEnd(null); setMessage("Fim do mundo confirmado pelo mestre."); }}
      onCancel={() => { setPendingEnd(null); setMessage("Fim do mundo adiado: o calendário ficou como estava."); }}
    />
    <EncounterPanel run={run} />

    <section className={styles.card} aria-labelledby="mb-historico">
      <h2 id="mb-historico">Histórico</h2>
      {history.length === 0 ? <p>Nenhuma ação ainda.</p> : <ol className={styles.history} reversed>
        {history.map((entry) => <li key={entry.id}>
          <strong>{entry.title}</strong>{entry.typed && " (dados informados)"}: {entry.message}
          {entry.dice.length > 0 && <ul className={styles.dice}>
            {entry.dice.map((die, index) => <li key={index}>{die.label}: d{die.sides} = <b>{die.value}</b></li>)}
          </ul>}
        </li>)}
      </ol>}
    </section>

    <div className={styles.result}>
      {error && <p className={styles.error} role="alert">⚠ {error}</p>}
      <p role="status" aria-live="polite">{message}</p>
    </div>
  </main>;
}
