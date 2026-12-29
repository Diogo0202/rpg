"use client";

import { MM_CONDITIONS } from "../../../shared/rules/mm-conditions";
import wizardStyles from "../sheet-creation-wizard.module.css";
import styles from "./mm-editors.module.css";
import { searchable, type MmEditorProps } from "./mm-power-editor";

const nameOf = new Map(MM_CONDITIONS.map((condition) => [condition.id, condition.name]));
const names = (ids: string[]) => ids.map((id) => nameOf.get(id) ?? id).join(", ");
const same = (a: string, b: string) => searchable(a.trim()) === searchable(b);

/** Marcadores das condições do livro; texto que não está no catálogo continua na lista. */
export function MmConditionPicker({ id, label, items, busy, errorNode, onChange }: MmEditorProps) {
  const others = items.filter((item) => !MM_CONDITIONS.some((condition) => same(item, condition.name)));
  return <fieldset className={styles.editor} id={id} tabIndex={-1}>
    <legend>{label}</legend>
    <div className={wizardStyles.powerList}>
      {MM_CONDITIONS.map((condition) => {
        const checked = items.some((item) => same(item, condition.name));
        const note = [condition.includes.length ? `Inclui ${names(condition.includes)}` : "", condition.replaces.length ? `Substitui ${names(condition.replaces)}` : ""].filter(Boolean).join(". ");
        return <label className={`${wizardStyles.power} ${checked ? wizardStyles.powerChecked : ""}`} key={condition.id}>
          <input type="checkbox" checked={checked} disabled={busy} onChange={(event) => onChange(event.target.checked ? [...items, condition.name] : items.filter((item) => !same(item, condition.name)))} />
          <span>{condition.name}</span>{note && <small>{note}</small>}
        </label>;
      })}
    </div>
    {others.length > 0 && <ul className={styles.list} aria-label="Outras condições">
      {others.map((entry) => <li className={styles.item} key={entry}><span className={styles.itemText}>{entry}</span>
        <span className={styles.itemActions}><button type="button" className={styles.button} disabled={busy} aria-label={`Remover ${entry}`} onClick={() => onChange(items.filter((item) => item !== entry))}>Remover</button></span></li>)}
    </ul>}
    {errorNode}
  </fieldset>;
}
