"use client";

import { useState } from "react";

import { creationRolls, cryptoRandom, type CreationRoll } from "../../../shared/rules/creation-rolls";
import type { FieldValue } from "../../../shared/rules/sheet-template";
import styles from "../sheet-creation-wizard.module.css";

type Props = {
  systemKey: string | null | undefined;
  step: string;
  busy: boolean;
  values: Record<string, FieldValue>;
  onRoll: (values: Record<string, FieldValue>) => void;
};

/** Botões "Rolar" da etapa e o detalhe dos dados do último resultado. */
export function CreationRollButtons({ systemKey, step, busy, values, onRoll }: Props) {
  const [last, setLast] = useState({ step: "", detail: "" });
  const rolls = creationRolls(systemKey, step);
  if (!rolls.length) return null;
  function run(item: CreationRoll) {
    const result = item.roll(cryptoRandom, values);
    onRoll(result.values);
    setLast({ step, detail: result.detail });
  }
  return <div className={styles.rolls}>
    <div className={styles.rollButtons}>
      {rolls.map((item) => <button type="button" key={item.id} disabled={busy} onClick={() => run(item)}>{item.label}</button>)}
    </div>
    <p role="status" aria-live="polite">{last.step === step ? last.detail : ""}</p>
  </div>;
}
