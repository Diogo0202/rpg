"use client";

import { useState } from "react";

import {
  adjustAction, advanceAction, brewAction, brokenAction, buyAction, calendarAction, clearDazeAction, consumeAction, dawnAction, dayAction,
  dropArmorAction, infectionAction, initiativeAction, moraleAction, reactionAction, repairAction, restAction, scumAction, SHOP_ENTRIES, standUpAction, type Run,
} from "../../shared/rules/mork-borg/actions.ts";
import { specialtyById } from "../../shared/rules/mork-borg/classes.ts";
import { repairArmor } from "../../shared/rules/mork-borg/combat.ts";
import type { CalendarDie, Character, MiseryCalendar, RestKind } from "../../shared/rules/mork-borg/contracts.ts";
import { MISERY_LIMIT } from "../../shared/rules/mork-borg/miseries.ts";
import type { readBroken } from "../../shared/rules/mork-borg/sheet.ts";
import styles from "./mork-borg.module.css";

export function BrokenPanel({ character, broken, run }: { character: Character; broken: ReturnType<typeof readBroken>; run: Run }) {
  const hpBack = broken?.hpBack ?? null;
  return <section className={`${styles.card} ${styles.alert}`} aria-labelledby="mb-caido">
    <h2 id="mb-caido">⚠ Caído: 0 PV</h2>
    {!broken ? <button type="button" onClick={() => run("Caído", brokenAction)}>Rolar a tabela de Caído (d4)</button> : <>
      <p>{broken.text}</p>
      {hpBack !== null && <button type="button" onClick={() => run("Recuperação", () => standUpAction(character, hpBack))}>Levantar com {hpBack} PV</button>}
    </>}
  </section>;
}

type Adjustable = Parameters<typeof adjustAction>[1];

/** Dano sem defesa, cura, compra e consumo: o que a mesa decide sem rolar. Fica ativo até na morte, para corrigir erro. */
export function AdjustPanel({ character, run }: { character: Character; run: Run }) {
  const [field, setField] = useState<Adjustable>("hp");
  const [amount, setAmount] = useState("1");
  const value = Math.abs(Math.trunc(Number(amount)));
  const change = (sign: 1 | -1) => run("Ajuste", () => adjustAction(character, field, sign * value));
  return <section className={styles.card} aria-labelledby="mb-ajuste">
    <h2 id="mb-ajuste">Ajustes da mesa</h2>
    <div className={styles.form}>
      <label>Recurso
        <select value={field} onChange={(event) => setField(event.target.value as Adjustable)}>
          <option value="hp">PV (dano ou cura)</option><option value="silver">Prata</option><option value="omens">Presságios</option><option value="foodDays">Dias de comida</option>
        </select>
      </label>
      <label>Quantidade
        <input type="number" inputMode="numeric" min={1} value={amount} onChange={(event) => setAmount(event.target.value)} />
      </label>
    </div>
    <div className={styles.buttons}>
      <button type="button" disabled={!value} onClick={() => change(-1)}>Tirar</button>
      <button type="button" disabled={!value} onClick={() => change(1)}>Somar</button>
    </div>
    {character.items.some((item) => item.uses !== undefined) && <div className={styles.buttons}>
      {character.items.map((item, index) => item.uses !== undefined && <button key={index} type="button" disabled={item.uses === 0} onClick={() => run("Uso", () => consumeAction(character, index))}>
        Gastar 1 de {item.name} ({item.uses})
      </button>)}
    </div>}
  </section>;
}

export function ShopPanel({ character, run }: { character: Character; run: Run }) {
  const [id, setId] = useState(SHOP_ENTRIES[0].id);
  const chosen = SHOP_ENTRIES.find((entry) => entry.id === id) ?? SHOP_ENTRIES[0];
  return <section className={styles.card} aria-labelledby="mb-loja">
    <h2 id="mb-loja">Comprar</h2>
    <p>Prata: {character.silver}. Preços da p. 25.</p>
    <label>Item
      <select value={id} onChange={(event) => setId(event.target.value)}>
        {["Armas", "Proteção", "Equipamento"].map((group) => <optgroup key={group} label={group}>
          {SHOP_ENTRIES.filter((entry) => entry.group === group).map((entry) => <option key={entry.id} value={entry.id}>{entry.name} ({entry.price})</option>)}
        </optgroup>)}
      </select>
    </label>
    {chosen.id.startsWith("armadura-") && character.armorOriginal > 0 && <p className={styles.hint}>A armadura nova ocupa o lugar da atual.</p>}
    <button type="button" disabled={chosen.price > character.silver} onClick={() => run("Compra", (dice) => buyAction(dice, character, id))}>Comprar por {chosen.price}</button>
  </section>;
}

export function ResourcePanel({ character, run }: { character: Character; run: Run }) {
  const [hours, setHours] = useState("");
  const repair = repairArmor(character);
  const doRest = (title: string, kind: RestKind) => run(title, (dice) => restAction(dice, character, kind, hours === "" ? undefined : Number(hours)));
  const day = (fed: boolean) => run(fed ? "Dia com comida" : "Dia sem comida", (dice) => dayAction(dice, character, fed));
  return <>
    <section className={styles.card} aria-labelledby="mb-tempo">
      <h2 id="mb-tempo">Descanso e dias</h2>
      <div className={styles.buttons}>
        <button type="button" onClick={() => run("Amanhecer", (dice) => dawnAction(dice, character))}>Amanhecer (refaz Poderes)</button>
      </div>
      <label>Horas da noite (vazio = 8; presságios pedem 6)
        <input type="number" inputMode="numeric" min={0} value={hours} onChange={(event) => setHours(event.target.value)} />
      </label>
      <div className={styles.buttons}>
        <button type="button" onClick={() => doRest("Fôlego", "folego")}>Tomar fôlego</button>
        <button type="button" onClick={() => doRest("Noite", "noite")}>Dormir uma noite</button>
        <button type="button" onClick={() => day(true)}>Passar um dia com comida</button>
        <button type="button" onClick={() => day(false)}>Passar um dia sem comida</button>
        <button type="button" disabled={!character.dazed} onClick={() => run("Uma hora", () => clearDazeAction(character))}>Passar a hora do zonzo</button>
      </div>
      <label className={styles.check}>
        <input type="checkbox" checked={character.infected} onChange={(event) => {
          const infected = event.target.checked;
          run("Infecção", () => infectionAction(character, infected));
        }} />
        Infeccionado
      </label>
      {character.classId === "herbalista" && <div className={styles.buttons}>
        <button type="button" onClick={() => run("Decocções", brewAction)}>Preparar decocções</button>
      </div>}
    </section>

    <section className={styles.card} aria-labelledby="mb-armadura">
      <h2 id="mb-armadura">Armadura e melhoria</h2>
      <p>{repair ? `O reparo de um grau custa ${repair.cost} de prata.` : "Sem reparo disponível."}</p>
      <div className={styles.buttons}>
        <button type="button" disabled={!repair} onClick={() => run("Reparo", () => repairAction(character))}>Reparar armadura</button>
        <button type="button" disabled={character.armorCurrent === 0} onClick={() => run("Avaria", () => dropArmorAction(character))}>Avariar um grau</button>
        <button type="button" onClick={() => run("Melhoria", (dice) => advanceAction(dice, character))}>Melhorar (liberado pelo mestre)</button>
      </div>
      {character.classId === "escoria" && <ScumPanel character={character} run={run} />}
    </section>
  </>;
}

/** Especialidades da Escória ao melhorar (p. 48). */
function ScumPanel({ character, run }: { character: Character; run: Run }) {
  const [which, setWhich] = useState("0");
  const first = character.specialties.length < 2;
  const name = (id: string) => specialtyById(id)?.name ?? id;
  return <div className={styles.form}>
    {!first && <label>Especialidade da Escória a sortear de novo
      <select value={which} onChange={(event) => setWhich(event.target.value)}>
        {character.specialties.map((id, index) => <option key={id} value={index}>{name(id)}</option>)}
        <option value="todas">As duas</option>
      </select>
    </label>}
    <button type="button" onClick={() => run("Especialidade da Escória", (dice) => scumAction(dice, character, which))}>{first ? "Sortear a segunda especialidade (primeira melhoria)" : "Sortear de novo"}</button>
  </div>;
}

type CalendarProps = {
  calendar: MiseryCalendar;
  pendingEnd: MiseryCalendar | null;
  run: Run;
  onDie: (die: CalendarDie) => void;
  onConfirm: () => void;
  onCancel: () => void;
};

export function CalendarPanel({ calendar, pendingEnd, run, onDie, onConfirm, onCancel }: CalendarProps) {
  return <section className={styles.card} aria-labelledby="mb-calendario">
    <h2 id="mb-calendario">Calendário de Nechrubel</h2>
    <label>Dado do calendário (trocar reinicia)
      <select value={calendar.die} onChange={(event) => onDie(Number(event.target.value) as CalendarDie)}>
        {[100, 20, 10, 6, 2].map((value) => <option key={value} value={value}>d{value}</option>)}
      </select>
    </label>
    <p>Dia {calendar.day}. Misérias: {calendar.active.length} de {MISERY_LIMIT}{calendar.active.length > 0 && ` (${calendar.active.join(", ")})`}.</p>
    {calendar.ended ? <p className={styles.dead} role="alert">✖ O mundo acabou na sétima Miséria, 7:7. A campanha terminou.</p>
      : pendingEnd ? <div className={styles.confirm} role="group" aria-label="Confirmação da sétima Miséria">
        <p><strong>⚠ Saiu a sétima Miséria.</strong> Confirma o fim?</p>
        <div className={styles.buttons}>
          <button type="button" onClick={onConfirm}>Confirmar a sétima Miséria</button>
          <button type="button" onClick={onCancel}>Cancelar</button>
        </div>
      </div>
      : <button type="button" onClick={() => run("Amanhecer do calendário", (dice) => calendarAction(dice, calendar))}>Amanhecer no calendário</button>}
  </section>;
}

export function EncounterPanel({ character, run }: { character: Character | null; run: Run }) {
  const [morale, setMorale] = useState("7");
  return <section className={styles.card} aria-labelledby="mb-encontro">
    <h2 id="mb-encontro">Encontro</h2>
    <div className={styles.buttons}>
      <button type="button" onClick={() => run("Iniciativa do grupo", (dice) => initiativeAction(dice, null))}>Iniciativa do grupo</button>
      {character && <button type="button" onClick={() => run("Iniciativa própria", (dice) => initiativeAction(dice, character))}>Iniciativa própria</button>}
      <button type="button" onClick={() => run("Reação", reactionAction)}>Rolar reação</button>
    </div>
    <form className={styles.form} onSubmit={(event) => { event.preventDefault(); run("Moral", (dice) => moraleAction(dice, Number(morale))); }}>
      <label>Moral do inimigo
        <input type="number" inputMode="numeric" required value={morale} onChange={(event) => setMorale(event.target.value)} />
      </label>
      <button type="submit">Testar moral</button>
    </form>
  </section>;
}

export type Entry = { id: number; title: string; message: string; note?: string; dice: readonly { sides: number; value: number; label: string }[] };

export function HistoryPanel({ entries }: { entries: readonly Entry[] }) {
  return <section className={styles.card} aria-labelledby="mb-historico">
    <h2 id="mb-historico">Histórico</h2>
    {entries.length === 0 ? <p>Nenhuma ação ainda.</p> : <ol className={styles.history} reversed>
      {entries.map((entry) => <li key={entry.id}>
        <strong>{entry.title}</strong>{entry.note && ` (${entry.note})`}: {entry.message}
        {entry.dice.length > 0 && <ul className={styles.dice}>
          {entry.dice.map((die, index) => <li key={index}>{die.label}: d{die.sides} = <b>{die.value}</b></li>)}
        </ul>}
      </li>)}
    </ol>}
  </section>;
}
