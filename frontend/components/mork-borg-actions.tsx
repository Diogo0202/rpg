"use client";

import { useState } from "react";

import { ABILITY_IDS, ABILITY_LABELS } from "../../shared/rules/mork-borg/abilities.ts";
import { attackAction, defenseAction, payOmen, POWER_BLOCKED, powerAction, signed, testAction, weaponsOf, type Run } from "../../shared/rules/mork-borg/actions.ts";
import { abilityOf, dcFor } from "../../shared/rules/mork-borg/checks.ts";
import type { AbilityId, Character, CheckKind, CheckOptions, DiceSpec } from "../../shared/rules/mork-borg/contracts.ts";
import { specText } from "../../shared/rules/mork-borg/dice.ts";
import { canUsePower } from "../../shared/rules/mork-borg/resources.ts";
import { scrollById } from "../../shared/rules/mork-borg/scrolls.ts";
import styles from "./mork-borg.module.css";

type Props = { character: Character; run: Run };

/** CD base e presságio de um teste, com a conta aberta antes de rolar. */
function useDc(character: Character, kind: CheckKind, itemDc?: number) {
  const [base, setBase] = useState("");
  const [omen, setOmen] = useState(false);
  const spending = omen && character.omens > 0;
  const options: CheckOptions = { baseDc: base === "" ? itemDc : Number(base), omenLowersDc: spending };
  const breakdown = dcFor(character, kind, options);
  const ability = abilityOf(kind);
  const view = <>
    <label>CD base (vazio usa {itemDc ?? 12})
      <input type="number" inputMode="numeric" value={base} placeholder={String(itemDc ?? 12)} onChange={(event) => setBase(event.target.value)} />
    </label>
    <label className={styles.check}>
      <input type="checkbox" checked={spending} disabled={character.omens === 0} onChange={(event) => setOmen(event.target.checked)} />
      Gastar presságio na CD (restam {character.omens})
    </label>
    <div className={styles.dc}>
      <p><strong>CD {breakdown.total}</strong>, d20 {signed(character.abilities[ability])} de {ABILITY_LABELS[ability]}</p>
      <ul>{breakdown.parts.map((part, index) => <li key={index}>{part.label}: {index === 0 ? part.value : signed(part.value)}</li>)}</ul>
    </div>
  </>;
  return { options, view, clear: () => setOmen(false) };
}

export function ActionPanels(props: Props) {
  return <>
    <TestPanel {...props} />
    <AttackPanel {...props} />
    <DefensePanel {...props} />
    <PowerPanel {...props} />
  </>;
}

function TestPanel({ character, run }: Props) {
  const [kind, setKind] = useState<AbilityId>("agilidade");
  const dc = useDc(character, kind);
  return <section className={styles.card} aria-labelledby="mb-teste">
    <h2 id="mb-teste">Teste</h2>
    <form className={styles.form} onSubmit={(event) => {
      event.preventDefault();
      run(`Teste de ${ABILITY_LABELS[kind]}`, (dice) => testAction(dice, payOmen(character, dc.options), kind, dc.options), [kind]);
      dc.clear();
    }}>
      <label>Habilidade
        <select value={kind} onChange={(event) => setKind(event.target.value as AbilityId)}>
          {ABILITY_IDS.map((id) => <option key={id} value={id}>{ABILITY_LABELS[id]}</option>)}
        </select>
      </label>
      {dc.view}
      <button type="submit">Rolar teste</button>
    </form>
  </section>;
}

function AttackPanel({ character, run }: Props) {
  const weapons = weaponsOf(character);
  const [key, setKey] = useState("");
  const chosen = weapons.find((entry) => entry.key === key) ?? weapons[0];
  const dc = useDc(character, chosen.weapon.attack, chosen.weapon.fixedDc?.attack);
  return <section className={styles.card} aria-labelledby="mb-ataque">
    <h2 id="mb-ataque">Ataque</h2>
    <form className={styles.form} onSubmit={(event) => {
      event.preventDefault();
      run(`Ataque com ${chosen.weapon.name}`, (dice) => attackAction(dice, payOmen(character, dc.options), chosen, dc.options), [abilityOf(chosen.weapon.attack)]);
      dc.clear();
    }}>
      <label>Arma
        <select value={chosen.key} onChange={(event) => setKey(event.target.value)}>
          {weapons.map((entry) => <option key={entry.key} value={entry.key}>{entry.weapon.name} ({specText(entry.weapon.damage)})</option>)}
        </select>
      </label>
      {dc.view}
      <button type="submit">Atacar</button>
    </form>
  </section>;
}

function DefensePanel({ character, run }: Props) {
  const [count, setCount] = useState("1");
  const [sides, setSides] = useState(6);
  const [breakShield, setBreakShield] = useState(false);
  const breaking = breakShield && character.shield;
  // Arma com CD própria de defesa (p. ex. de especialidade) já entra como base.
  const guard = weaponsOf(character).find((entry) => entry.weapon.fixedDc?.defense !== undefined)?.weapon;
  const dc = useDc(character, "defesa", guard?.fixedDc?.defense);
  const damage: DiceSpec = { count: Math.min(10, Math.max(1, Math.trunc(Number(count)) || 1)), sides };
  return <section className={styles.card} aria-labelledby="mb-defesa">
    <h2 id="mb-defesa">Defesa</h2>
    <form className={styles.form} onSubmit={(event) => {
      event.preventDefault();
      const options = { ...dc.options, breakShield: breaking };
      run(`Defesa contra ${specText(damage)}`, (dice) => defenseAction(dice, payOmen(character, options), damage, options), [abilityOf("defesa")]);
      dc.clear();
      setBreakShield(false);
    }}>
      <label>Dados de dano do inimigo
        <input type="number" inputMode="numeric" min={1} max={10} value={count} onChange={(event) => setCount(event.target.value)} />
      </label>
      <label>Lados do dado de dano
        <select value={sides} onChange={(event) => setSides(Number(event.target.value))}>
          {[2, 4, 6, 8, 10, 12].map((value) => <option key={value} value={value}>d{value}</option>)}
        </select>
      </label>
      <label className={styles.check}>
        <input type="checkbox" checked={breaking} disabled={!character.shield} onChange={(event) => setBreakShield(event.target.checked)} />
        Quebrar o escudo para ignorar o ataque{!character.shield && " (sem escudo)"}
      </label>
      {guard && <p className={styles.hint}>CD base {guard.fixedDc?.defense} por causa de {guard.name}. Sem ela na mão, digite 12.</p>}
      {dc.view}
      <button type="submit">Defender</button>
    </form>
  </section>;
}

function PowerPanel({ character, run }: Props) {
  const weapons = weaponsOf(character);
  const [index, setIndex] = useState(0);
  const [key, setKey] = useState("desarmado");
  const scrollId = character.scrolls[index] ?? character.scrolls[0];
  const wielded = weapons.find((entry) => entry.key === key)?.weapon ?? null;
  const blocked = scrollId === undefined ? "sem-pergaminho" : canUsePower(character, wielded);
  const dc = useDc(character, "poder");
  return <section className={styles.card} aria-labelledby="mb-poder">
    <h2 id="mb-poder">Poderes</h2>
    <form className={styles.form} onSubmit={(event) => {
      event.preventDefault();
      if (scrollId === undefined) return;
      run(`Poder ${scrollById(scrollId)?.name ?? scrollId}`, (dice) => powerAction(dice, payOmen(character, dc.options), scrollId, wielded, dc.options), [abilityOf("poder")]);
      dc.clear();
    }}>
      <label>Pergaminho
        <select value={character.scrolls[index] === undefined ? 0 : index} onChange={(event) => setIndex(Number(event.target.value))} disabled={character.scrolls.length === 0}>
          {character.scrolls.length === 0 ? <option value={0}>Nenhum</option> : character.scrolls.map((id, position) => <option key={position} value={position}>{scrollById(id)?.name ?? id}</option>)}
        </select>
      </label>
      <label>Arma na mão
        <select value={wielded ? key : "desarmado"} onChange={(event) => setKey(event.target.value)}>
          {weapons.map((entry) => <option key={entry.key} value={entry.key}>{entry.weapon.name}</option>)}
        </select>
      </label>
      {dc.view}
      {blocked && <p className={styles.warning}>⚠ Impedido: {POWER_BLOCKED[blocked]}.</p>}
      {character.dazed && <p className={styles.warning}>⚠ Zonzo: todo Poder falha por uma hora.</p>}
      <button type="submit" disabled={blocked !== null}>Usar Poder</button>
    </form>
  </section>;
}
