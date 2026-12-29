"use client";

import { characterFromValues, readBroken, sheetHealth, type SheetValues } from "../../shared/rules/mork-borg/sheet.ts";
import type { FollowUp, Run } from "../../shared/rules/mork-borg/actions.ts";
import { ActionPanels } from "./mork-borg-actions";
import { SheetPanel } from "./mork-borg-sheet";
import { AdjustPanel, BrokenPanel, ResourcePanel, ShopPanel } from "./mork-borg-table";
import styles from "./mork-borg.module.css";

/** Ficha e ações de um personagem. A sessão e a mesa de conferência trocam só o `run`. */
export function MorkBorgBoard({ values, followUps, message, run }: { values: SheetValues; followUps: readonly FollowUp[]; message: string; run: Run }) {
  const character = characterFromValues(values);
  const health = sheetHealth(values);
  const dead = health === "morto";
  return <>
    {followUps.length > 0 && <section className={`${styles.card} ${styles.alert}`} aria-labelledby="mb-reacao">
      <h2 id="mb-reacao">Depois da rolagem</h2>
      <p>{message}</p>
      <div className={styles.buttons}>
        {followUps.map(({ label, action }) => <button key={label} type="button" onClick={() => run(label, action)}>{label}</button>)}
      </div>
    </section>}
    {dead && <p className={styles.dead} role="alert">✖ {character.name || "O personagem"} morreu. As ações ficam travadas; corrija os PV em Ajustes da mesa se foi engano.</p>}
    <SheetPanel character={character} />
    {health === "caido" && <BrokenPanel character={character} broken={readBroken(values.caido)} run={run} />}
    <fieldset className={styles.plain} disabled={dead}>
      <legend className={styles.srOnly}>Ações do personagem</legend>
      <ActionPanels character={character} run={run} />
      <ResourcePanel character={character} run={run} />
      <ShopPanel character={character} run={run} />
    </fieldset>
    <AdjustPanel character={character} run={run} />
  </>;
}
