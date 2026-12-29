"use client";

import { useState } from "react";

import { MM_ADVANTAGES } from "../../../shared/rules/mm-advantages-data";
import styles from "./mm-editors.module.css";
import { searchable, type MmEditorProps } from "./mm-power-editor";

const GROUPS = ["Combate", "Perícia", "Sorte", "Geral"] as const;
// "•" mudaria a contagem de pontos do item.
const clean = (text: string) => text.replaceAll("•", "").trim();

/** Vantagens do catálogo (1 PP por graduação) ou um item livre com custo informado. */
export function MmAdvantagePicker({ id, label, items, busy, errorNode, onChange }: MmEditorProps) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState("");
  const [rank, setRank] = useState(1);
  const [detail, setDetail] = useState("");
  const [freeName, setFreeName] = useState("");
  const [freeCost, setFreeCost] = useState(1);
  const matches = MM_ADVANTAGES.filter((item) => searchable(item.name).includes(searchable(query)));
  const advantage = matches.find((item) => item.name === picked) ?? (query ? matches[0] : MM_ADVANTAGES.find((item) => item.name === picked));
  const ranks = advantage?.ranked ? rank : 1;
  const rankOk = Number.isInteger(ranks) && ranks >= 1 && ranks <= (advantage?.maxRank ?? 99);
  const extra = clean(detail);
  const item = advantage && `${advantage.name}${extra ? ` (${extra})` : ""}${advantage.ranked ? ` ${ranks}` : ""} (${ranks})`;
  const free = clean(freeName) && `${clean(freeName)} (${freeCost})`;
  const freeOk = Boolean(free) && Number.isInteger(freeCost) && freeCost >= 1 && freeCost <= 99;

  function add() {
    if (!item || !rankOk || items.includes(item)) return;
    onChange([...items, item]);
    setPicked("");
    setQuery("");
    setRank(1);
    setDetail("");
  }

  function addFree() {
    if (!freeOk || items.includes(free)) return;
    onChange([...items, free]);
    setFreeName("");
    setFreeCost(1);
  }

  return <fieldset className={styles.editor} id={id} tabIndex={-1}>
    <legend>{label}</legend>
    {items.length === 0 ? <p className={styles.hint}>Nenhuma vantagem escolhida.</p> : <ul className={styles.list} aria-label="Vantagens escolhidas">
      {items.map((entry, index) => <li className={styles.item} key={`${index}-${entry}`}>
        <span className={styles.itemText}>{entry}</span>
        <span className={styles.itemActions}><button type="button" className={styles.button} disabled={busy} aria-label={`Remover ${entry}`} onClick={() => onChange(items.filter((_, other) => other !== index))}>Remover</button></span>
      </li>)}
    </ul>}
    <div className={styles.panel}>
      <div className={styles.row}>
        <label className={styles.control}>Buscar vantagem
          <input type="search" disabled={busy} value={query} onChange={(event) => { setQuery(event.target.value); setPicked(""); }}
            onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(); } }} />
        </label>
        <label className={styles.control}>Vantagem
          <select disabled={busy} value={advantage?.name ?? ""} onChange={(event) => { setPicked(event.target.value); setRank(1); }}>
            <option value="">Selecione ({matches.length})</option>
            {GROUPS.map((group) => <optgroup key={group} label={group}>
              {matches.filter((entry) => entry.group === group).map((entry) => <option key={entry.name} value={entry.name}>{entry.name}</option>)}
            </optgroup>)}
          </select>
        </label>
      </div>
      <div className={styles.row}>
        {advantage?.ranked && <label className={`${styles.control} ${styles.narrow}`}>Graduação
          <input type="number" inputMode="numeric" min={1} max={advantage.maxRank} disabled={busy} value={rank || ""} onChange={(event) => setRank(Number(event.target.value))} />
        </label>}
        <label className={styles.control}>Detalhe (opcional)
          <input maxLength={120} disabled={busy} value={detail} onChange={(event) => setDetail(event.target.value)} />
        </label>
        <button type="button" className={styles.primary} disabled={busy || !item || !rankOk || items.includes(item)} onClick={add}>Adicionar vantagem</button>
      </div>
      <p className={styles.hint} role="status" aria-live="polite">{!item ? "1 ponto de poder por graduação." : !rankOk ? `Graduação de 1 a ${advantage!.maxRank ?? 99}.` : items.includes(item) ? "Já está na lista." : `Vai entrar como: ${item}`}</p>
      <div className={styles.row}>
        <label className={styles.control}>Item livre
          <input maxLength={200} disabled={busy} value={freeName} onChange={(event) => setFreeName(event.target.value)} />
        </label>
        <label className={`${styles.control} ${styles.narrow}`}>Custo (PP)
          <input type="number" inputMode="numeric" min={1} max={99} disabled={busy} value={freeCost || ""} onChange={(event) => setFreeCost(Number(event.target.value))} />
        </label>
        <button type="button" className={styles.button} disabled={busy || !freeOk || items.includes(free)} onClick={addFree}>Adicionar item livre</button>
      </div>
    </div>
    {errorNode}
  </fieldset>;
}
