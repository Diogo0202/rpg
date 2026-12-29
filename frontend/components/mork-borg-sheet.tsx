"use client";

import { useState } from "react";

import { ABILITY_IDS, ABILITY_LABELS } from "../../shared/rules/mork-borg/abilities.ts";
import { carriedCount, carryLimit, isOverloaded } from "../../shared/rules/mork-borg/checks.ts";
import { CLASSES, classById, specialtyById } from "../../shared/rules/mork-borg/classes.ts";
import { healthState } from "../../shared/rules/mork-borg/combat.ts";
import type { AbilityId, Character, ClassId } from "../../shared/rules/mork-borg/contracts.ts";
import { createCharacter, rollClass } from "../../shared/rules/mork-borg/creation.ts";
import { ARMORS } from "../../shared/rules/mork-borg/equipment.ts";
import { scrollById } from "../../shared/rules/mork-borg/scrolls.ts";
import type { Run } from "./mork-borg-fixture";
import styles from "./mork-borg-fixture.module.css";

export const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;
export const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : "0");
const HEALTH = { vivo: "vivo", caido: "Caído", morto: "morto" } as const;

export function CreationPanel({ run }: { run: Run }) {
  const [choice, setChoice] = useState<"sem" | "sorteada" | ClassId>("sem");
  const [name, setName] = useState("");
  const [first, setFirst] = useState<AbilityId>("forca");
  const [second, setSecond] = useState<AbilityId>("agilidade");

  const create = () => run("Criar personagem", (dice) => {
    const classId = choice === "sem" ? null : choice === "sorteada" ? rollClass(dice) : choice;
    const character = createCharacter(dice, { classId, name: name.trim() || undefined, ...(classId === null ? { bestOfFour: [first, second] } : {}) });
    return { created: true, character, message: `${character.name || "Sem nome"}, ${classById(classId)?.name ?? "sem classe"}, ${character.hp} PV.` };
  });

  return <section className={styles.card} aria-labelledby="mb-criacao">
    <h2 id="mb-criacao">Criar personagem</h2>
    <form className={styles.form} onSubmit={(event) => { event.preventDefault(); create(); }}>
      <label>Nome (opcional)
        <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="off" />
      </label>
      <label>Classe
        <select value={choice} onChange={(event) => setChoice(event.target.value as typeof choice)}>
          <option value="sem">Sem classe</option>
          <option value="sorteada">Sortear a classe (d6)</option>
          {CLASSES.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      {choice === "sem" && <>
        <label>Primeira habilidade com 4d6
          <select value={first} onChange={(event) => {
            const value = event.target.value as AbilityId;
            if (value === second) setSecond(first);
            setFirst(value);
          }}>
            {ABILITY_IDS.map((id) => <option key={id} value={id}>{ABILITY_LABELS[id]}</option>)}
          </select>
        </label>
        <label>Segunda habilidade com 4d6
          <select value={second} onChange={(event) => setSecond(event.target.value as AbilityId)}>
            {ABILITY_IDS.filter((id) => id !== first).map((id) => <option key={id} value={id}>{ABILITY_LABELS[id]}</option>)}
          </select>
        </label>
      </>}
      <button type="submit">Criar personagem</button>
    </form>
  </section>;
}

export function SheetPanel({ character }: { character: Character }) {
  const limit = carryLimit(character.abilities);
  const carried = carriedCount(character);
  const facts: [string, string | number][] = [
    ["PV", `${character.hp} de ${character.hpMax} (${HEALTH[healthState(character.hp)]})`],
    ["Presságios", character.omens],
    ["Poderes hoje", character.powersLeft],
    ["Prata", character.silver],
    ["Armadura original", ARMORS[character.armorOriginal].name],
    ["Armadura atual", ARMORS[character.armorCurrent].name],
    ["Escudo", character.shield ? "sim" : "não"],
    ["Carga", `${carried} de ${limit.normal} (máximo ${limit.max})${carried > limit.max ? " ⚠ acima do máximo" : isOverloaded(character) ? " ⚠ acima da carga" : ""}`],
    ["Comida (dias)", character.foodDays],
    ["Dias sem comer", character.hungryDays],
    ["Infecção", character.infected ? "sim" : "não"],
    ["Zonzo", character.dazed ? "sim" : "não"],
  ];
  return <section className={styles.card} aria-labelledby="mb-ficha">
    <h2 id="mb-ficha">Ficha: {character.name || "sem nome"}</h2>
    <p>{classById(character.classId)?.name ?? "Sem classe"}{character.origin !== null && `, origem ${character.origin}`}</p>
    <dl className={styles.abilities}>
      {ABILITY_IDS.map((id) => <div key={id}><dt>{ABILITY_LABELS[id]}</dt><dd>{signed(character.abilities[id])}</dd></div>)}
    </dl>
    <dl className={styles.facts}>
      {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    <h3>Itens</h3>
    {character.items.length === 0 ? <p>Nenhum item.</p> : <ul>
      {character.items.map((item, index) => <li key={index}>
        {item.name}{item.quantity > 1 && ` ×${item.quantity}`}{item.uses !== undefined && ` (${count(item.uses, "uso", "usos")})`}{item.broken && " ✖ quebrada"}
      </li>)}
    </ul>}
    <h3>Pergaminhos</h3>
    {character.scrolls.length === 0 ? <p>Nenhum pergaminho.</p> : <ul>
      {character.scrolls.map((id, index) => <li key={index}>{scrollById(id)?.name ?? id}</li>)}
    </ul>}
    <h3>Especialidades</h3>
    {character.specialties.length === 0 ? <p>Nenhuma especialidade.</p> : <ul>
      {character.specialties.map((id, index) => <li key={index}>{specialtyById(id)?.name ?? id}</li>)}
    </ul>}
  </section>;
}
