"use client";

import { useState } from "react";

import { ABILITY_IDS, ABILITY_LABELS } from "../../shared/rules/mork-borg/abilities.ts";
import { DECOCTIONS, specialtyById } from "../../shared/rules/mork-borg/classes.ts";
import { dropArmor, repairArmor, rollBroken } from "../../shared/rules/mork-borg/combat.ts";
import type { BrokenResult, CalendarDie, Character, MiseryCalendar, RestKind } from "../../shared/rules/mork-borg/contracts.ts";
import { rollMorale, rollReaction } from "../../shared/rules/mork-borg/encounter.ts";
import { dawn, MISERY_LIMIT } from "../../shared/rules/mork-borg/miseries.ts";
import { advance, rerollScumSpecialties } from "../../shared/rules/mork-borg/progression.ts";
import { brewDecoctions, clearDaze, passDay, rest, startDay } from "../../shared/rules/mork-borg/resources.ts";
import { scrollById } from "../../shared/rules/mork-borg/scrolls.ts";
import type { Run } from "./mork-borg-fixture";
import { count, signed } from "./mork-borg-sheet";
import styles from "./mork-borg-fixture.module.css";

function brokenText(result: BrokenResult): string {
  if (result.kind === "inconsciente") return `1: inconsciente por ${count(result.turns, "turno", "turnos")}; volta com ${result.hpBack} PV.`;
  if (result.kind === "membro" || result.kind === "olho") return `2: perde um ${result.kind}; fora por ${count(result.turns, "turno", "turnos")}, volta com ${result.hpBack} PV.`;
  if (result.kind === "hemorragia") return `3: hemorragia, morre em ${count(result.hours, "hora", "horas")} sem tratamento; CD ${result.firstHourDc} na primeira hora, ${result.lastHourDc} na última.`;
  return "4: morte.";
}

export function BrokenPanel({ character, broken, run }: { character: Character; broken: BrokenResult | null; run: Run }) {
  return <section className={`${styles.card} ${styles.alert}`} aria-labelledby="mb-caido">
    <h2 id="mb-caido">⚠ Caído: 0 PV</h2>
    {!broken ? <button type="button" onClick={() => run("Caído", (dice) => {
      const result = rollBroken(dice);
      return { broken: result, message: brokenText(result) };
    })}>Rolar a tabela de Caído (d4)</button> : <>
      <p>{brokenText(broken)}</p>
      {"hpBack" in broken && <button type="button" onClick={() => run("Recuperação", () => (
        { character: { ...character, hp: broken.hpBack }, message: `Voltou com ${broken.hpBack} PV.` }
      ))}>Levantar com {broken.hpBack} PV</button>}
    </>}
  </section>;
}

export function ResourcePanel({ character, run }: { character: Character; run: Run }) {
  const [hours, setHours] = useState("");
  const repair = repairArmor(character);
  const doRest = (title: string, kind: RestKind) => run(title, (dice) => {
    const result = rest(dice, character, kind, hours === "" ? undefined : { hours: Number(hours) });
    return { character: result.character, message: `curou ${result.healed} PV, perdeu ${result.lost} PV, recuperou ${count(result.omensRestored, "presságio", "presságios")}.` };
  });
  const day = (fed: boolean) => run(fed ? "Dia com comida" : "Dia sem comida", (dice) => {
    const result = passDay(dice, character, fed);
    return { character: result.character, message: `perdeu ${result.lost} PV; comida para ${count(result.character.foodDays, "dia", "dias")}, ${count(result.character.hungryDays, "dia", "dias")} sem comer.` };
  });
  return <>
    <section className={styles.card} aria-labelledby="mb-tempo">
      <h2 id="mb-tempo">Descanso e dias</h2>
      <div className={styles.buttons}>
        <button type="button" onClick={() => run("Amanhecer", (dice) => {
          const next = startDay(dice, character);
          return { character: next, message: `${count(next.powersLeft, "uso", "usos")} de Poder hoje.` };
        })}>Amanhecer (refaz Poderes)</button>
      </div>
      <label>Horas da noite (vazio = 8; presságios pedem 6)
        <input type="number" inputMode="numeric" min={0} value={hours} onChange={(event) => setHours(event.target.value)} />
      </label>
      <div className={styles.buttons}>
        <button type="button" onClick={() => doRest("Fôlego", "folego")}>Tomar fôlego</button>
        <button type="button" onClick={() => doRest("Noite", "noite")}>Dormir uma noite</button>
        <button type="button" onClick={() => day(true)}>Passar um dia com comida</button>
        <button type="button" onClick={() => day(false)}>Passar um dia sem comida</button>
        <button type="button" disabled={!character.dazed} onClick={() => run("Uma hora", () => ({ character: clearDaze(character), message: "não está mais zonzo." }))}>Passar a hora do zonzo</button>
      </div>
      <label className={styles.check}>
        <input type="checkbox" checked={character.infected} onChange={(event) => {
          const infected = event.target.checked;
          run("Infecção", () => ({ character: { ...character, infected }, message: infected ? "infeccionado." : "curado da infecção." }));
        }} />
        Infeccionado
      </label>
      {character.classId === "herbalista" && <div className={styles.buttons}>
        <button type="button" onClick={() => run("Decocções", (dice) => {
          const brew = brewDecoctions(dice);
          const names = brew.numbers.map((number) => DECOCTIONS.find((item) => item.number === number)?.name ?? number);
          return { message: `${names.join(" e ")}, ${count(brew.doses, "dose", "doses")} no total.` };
        })}>Preparar decocções</button>
      </div>}
    </section>

    <section className={styles.card} aria-labelledby="mb-armadura">
      <h2 id="mb-armadura">Armadura e melhoria</h2>
      <p>{repair ? `O reparo de um grau custa ${repair.cost} de prata.` : "Sem reparo disponível."}</p>
      <div className={styles.buttons}>
        <button type="button" disabled={!repair} onClick={() => run("Reparo", () => (
          repair ? { character: repair.character, message: `um grau reparado por ${repair.cost} de prata.` } : { message: "sem reparo disponível." }
        ))}>Reparar armadura</button>
        <button type="button" disabled={character.armorCurrent === 0} onClick={() => run("Avaria", () => ({ character: dropArmor(character), message: "a armadura caiu um grau." }))}>Avariar um grau</button>
        <button type="button" onClick={() => run("Melhoria", (dice) => {
          const { hp, loot, abilities, character: next } = advance(dice, character);
          const found = loot.kind === "nada" ? "nada" : loot.kind === "prata" ? `${loot.silver} de prata`
            : `pergaminho ${loot.kind} ${loot.scrollId ? scrollById(loot.scrollId)?.name ?? loot.scrollId : ""}`;
          const changes = ABILITY_IDS.map((id) => `${ABILITY_LABELS[id]} ${signed(abilities[id].before)} → ${signed(abilities[id].after)}`).join(", ");
          return { character: next, message: `PV máximo +${hp.increased} (6d10 = ${hp.rolled}). Achados: ${found}. ${changes}.` };
        })}>Melhorar (liberado pelo mestre)</button>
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
    <button type="button" onClick={() => run("Especialidade da Escória", (dice) => {
      const choice = first ? "primeira" : { replace: which === "todas" ? character.specialties : [character.specialties[Number(which)]] };
      const next = rerollScumSpecialties(dice, character, choice);
      return { character: next, message: next.specialties.map(name).join(" e ") + "." };
    })}>{first ? "Sortear a segunda especialidade (primeira melhoria)" : "Sortear de novo"}</button>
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
      : <button type="button" onClick={() => run("Amanhecer do calendário", (dice) => {
        const result = dawn(dice, calendar);
        if (result.calendar.ended) return { pendingEnd: result.calendar, message: `saiu ${result.roll}: sétima Miséria, aguarda o mestre.` };
        return { calendar: result.calendar, message: `saiu ${result.roll}: ${result.misery ? `Miséria ${result.misery}` : "nada acontece"}.` };
      })}>Amanhecer no calendário</button>}
  </section>;
}

export function EncounterPanel({ run }: { run: Run }) {
  const [morale, setMorale] = useState("7");
  return <section className={styles.card} aria-labelledby="mb-encontro">
    <h2 id="mb-encontro">Reação e moral</h2>
    <button type="button" onClick={() => run("Reação", (dice) => {
      const reaction = rollReaction(dice);
      return { message: `${reaction.total}: ${reaction.kind.replace("-", " ")}.` };
    })}>Rolar reação</button>
    <form className={styles.form} onSubmit={(event) => {
      event.preventDefault();
      run("Moral", (dice) => {
        const result = rollMorale(dice, Number(morale));
        return { message: `${result.total} contra moral ${morale}: ${result.broken ? `quebrou${result.outcome ? `, ${result.outcome}` : ""}` : "mantém a posição"}.` };
      });
    }}>
      <label>Moral do inimigo
        <input type="number" inputMode="numeric" required value={morale} onChange={(event) => setMorale(event.target.value)} />
      </label>
      <button type="submit">Testar moral</button>
    </form>
  </section>;
}
