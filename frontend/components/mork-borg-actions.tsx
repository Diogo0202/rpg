"use client";

import { useState } from "react";

import { ABILITY_IDS, ABILITY_LABELS } from "../../shared/rules/mork-borg/abilities.ts";
import { abilityOf, dcFor, rollCheck } from "../../shared/rules/mork-borg/checks.ts";
import { cancelDefenseFumble, healthState, maximizeDamage, omenReducesDamage, rollAttack, rollDefense, sacrificeShield } from "../../shared/rules/mork-borg/combat.ts";
import type { AbilityId, AttackOutcome, Character, CheckKind, CheckOptions, CheckResult, DefenseOutcome, Dice, DiceSpec, PowerOutcome, WeaponData } from "../../shared/rules/mork-borg/contracts.ts";
import { specText } from "../../shared/rules/mork-borg/dice.ts";
import { IMPROVISED, UNARMED } from "../../shared/rules/mork-borg/equipment.ts";
import { canUsePower, spendOmen, usePower as castPower } from "../../shared/rules/mork-borg/resources.ts";
import { scrollById } from "../../shared/rules/mork-borg/scrolls.ts";
import type { Change, FollowUp, Run } from "./mork-borg-fixture";
import { signed } from "./mork-borg-sheet";
import styles from "./mork-borg-fixture.module.css";

type Props = { character: Character; run: Run };

const BLOCKED: Record<NonNullable<PowerOutcome["blocked"]>, string> = {
  "sem-usos": "sem usos de Poder hoje",
  "arma-de-duas-maos": "arma de duas mãos na mão",
  armadura: "armadura pesada demais para pergaminhos",
  analfabeto: "o personagem não lê pergaminhos",
  "sem-pergaminho": "sem pergaminho",
};

const describe = (check: CheckResult) =>
  `d20 ${check.natural} ${check.modifier < 0 ? "−" : "+"} ${Math.abs(check.modifier)} = ${check.total} contra CD ${check.dc.total}. ` +
  `${check.success ? "✓ Sucesso" : "✖ Falha"}${check.crit ? ", Crítico" : ""}${check.fumble ? ", Vexame" : ""}.`;

/** Presságio que refaz a rolagem a partir de como o personagem estava antes dela. */
function reroll(before: Character, again: (dice: Dice, character: Character) => Change): FollowUp[] {
  const paid = spendOmen(before);
  return paid ? [{ label: "Presságio: rolar de novo", action: (dice) => again(dice, paid) }] : [];
}

function attackWith(dice: Dice, before: Character, key: string, weapon: WeaponData, options: CheckOptions): Change {
  return attackChange(rollAttack(dice, before, weapon, options), before, key, weapon, reroll(before, (again, paid) => attackWith(again, paid, key, weapon, options)));
}

function attackChange(attack: AttackOutcome, before: Character, key: string, weapon: WeaponData, again: FollowUp[]): Change {
  const after = [...again];
  const paid = spendOmen(before);
  const best = maximizeDamage(attack, weapon);
  if (paid && best.damage > attack.damage) after.push({ label: "Presságio: dano máximo", action: () => attackChange(best, paid, key, weapon, []) });
  if (paid && attack.weaponBreaks) after.push({
    label: "Presságio: anular o Vexame",
    action: () => attackChange({ ...attack, weaponBreaks: false, check: { ...attack.check, fumble: false } }, paid, key, weapon, []),
  });
  return {
    character: attack.weaponBreaks ? { ...before, items: before.items.map((item, index) => (String(index) === key ? { ...item, broken: true } : item)) } : before,
    message: `${describe(attack.check)}${attack.check.success ? ` Dano ${attack.damage}, antes da armadura do alvo.` : ""}` +
      `${attack.targetArmorDrops ? " A armadura do alvo cai um grau." : ""}${attack.weaponBreaks ? " A arma quebra ou se perde." : ""}`,
    after,
  };
}

type DefenseOptions = CheckOptions & { breakShield?: boolean };

function defendAgainst(dice: Dice, before: Character, damage: DiceSpec, options: DefenseOptions): Change {
  const outcome = rollDefense(dice, before, damage, options);
  const rolled = dice.log.filter((die) => die.label === "dano do inimigo").reduce((sum, die) => sum + die.value, 0);
  return defenseChange(outcome, before, rolled, reroll(before, (again, paid) => defendAgainst(again, paid, damage, options)));
}

function defenseChange(outcome: DefenseOutcome, before: Character, rolled: number, again: FollowUp[]): Change {
  const { character, check, damageTaken, reduction } = outcome;
  const after = [...again];
  const offer = (label: string, react: (dice: Dice) => DefenseOutcome | null) => after.push({
    label,
    action: (dice) => {
      const next = react(dice);
      if (!next) throw new Error("não há mais o que mudar neste golpe");
      return defenseChange(next, before, rolled, []);
    },
  });
  if (damageTaken > 0 && character.shield) offer("Quebrar o escudo e ignorar o dano", () => sacrificeShield(outcome));
  if (damageTaken > 0 && character.omens > 0) offer("Presságio: reduzir d6 do dano", (dice) => omenReducesDamage(dice, outcome));
  if (check.fumble && character.omens > 0) offer("Presságio: anular o Vexame", () => cancelDefenseFumble(outcome, before, rolled));
  const health = healthState(character.hp);
  return {
    character,
    message: `${describe(check)} Dano recebido ${damageTaken} (armadura −${reduction.armor}, escudo −${reduction.shield}).` +
      `${before.shield && !character.shield ? " Escudo quebrado." : ""}${outcome.extraAttack ? " Um ataque extra." : ""} PV ${character.hp}.` +
      `${health === "caido" ? " Caído." : health === "morto" ? " Morto." : ""}`,
    after,
  };
}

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
  /** Gasta o presságio marcado e desmarca a caixa. */
  const pay = () => {
    if (!spending) return character;
    const paid = spendOmen(character);
    if (!paid) throw new Error("sem presságios");
    return paid;
  };
  return { options, view, pay, clear: () => setOmen(false) };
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
      run(`Teste de ${ABILITY_LABELS[kind]}`, (dice) => {
        const test = (rolling: Dice, tester: Character): Change => (
          { character: tester, message: describe(rollCheck(rolling, tester, kind, dc.options)), after: reroll(tester, test) }
        );
        const change = test(dice, dc.pay());
        dc.clear();
        return change;
      });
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

const weaponsOf = (character: Character): { key: string; weapon: WeaponData }[] => [
  ...character.items.flatMap((item, index) => (item.weapon && !item.broken ? [{ key: String(index), weapon: item.weapon }] : [])),
  { key: "desarmado", weapon: UNARMED },
  { key: "improvisada", weapon: IMPROVISED },
];

function AttackPanel({ character, run }: Props) {
  const weapons = weaponsOf(character);
  const [key, setKey] = useState("");
  const chosen = weapons.find((entry) => entry.key === key) ?? weapons[0];
  const dc = useDc(character, chosen.weapon.attack, chosen.weapon.fixedDc?.attack);
  return <section className={styles.card} aria-labelledby="mb-ataque">
    <h2 id="mb-ataque">Ataque</h2>
    <form className={styles.form} onSubmit={(event) => {
      event.preventDefault();
      run(`Ataque com ${chosen.weapon.name}`, (dice) => {
        const change = attackWith(dice, dc.pay(), chosen.key, chosen.weapon, dc.options);
        dc.clear();
        return change;
      });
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
  const damage: DiceSpec = { count: Math.max(1, Math.trunc(Number(count)) || 1), sides };
  return <section className={styles.card} aria-labelledby="mb-defesa">
    <h2 id="mb-defesa">Defesa</h2>
    <form className={styles.form} onSubmit={(event) => {
      event.preventDefault();
      run(`Defesa contra ${specText(damage)}`, (dice) => {
        const change = defendAgainst(dice, dc.pay(), damage, { ...dc.options, breakShield: breaking });
        dc.clear();
        setBreakShield(false);
        return change;
      });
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
      run(`Poder ${scrollById(scrollId)?.name ?? scrollId}`, (dice) => {
        const paid = dc.pay();
        const power = castPower(dice, paid, scrollId, wielded, dc.options);
        dc.clear();
        if (power.blocked) return { message: `Não rolou: ${BLOCKED[power.blocked]}.` };
        // Zonzo: falha sem d20, mas o d2 de PV vale.
        return {
          character: power.character,
          message: `${power.check ? describe(power.check) : "✖ Falha sem rolar, por estar zonzo."} ` +
            `${power.success ? "Gastou um uso." : `Perdeu ${power.hpLost} PV e ficou zonzo.`} Usos restantes: ${power.character.powersLeft}.`,
        };
      });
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
      {blocked && <p className={styles.warning}>⚠ Impedido: {BLOCKED[blocked]}.</p>}
      {character.dazed && <p className={styles.warning}>⚠ Zonzo: todo Poder falha por uma hora.</p>}
      <button type="submit" disabled={blocked !== null}>Usar Poder</button>
    </form>
  </section>;
}
