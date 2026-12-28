"use client";

import { useState } from "react";
import { CONDITION_FX } from "../../shared/condition-fx/catalog.ts";
import { ConditionFx } from "./condition-fx";
import styles from "./condition-fx.module.css";

/** Conferência das animações de Estado, em /dev/condition-fx. */
export function ConditionFxGallery() {
  const [light, setLight] = useState(false);
  const [scale, setScale] = useState(2);
  return (
    <main className={`${styles.gallery} ${light ? styles.light : ""}`}>
      <h1>Animações de Estado</h1>
      <p>{CONDITION_FX.length} Estados. Com movimento reduzido, cada um mostra o quadro parado.</p>
      <div className={styles.controls}>
        <label><input type="checkbox" checked={light} onChange={(event) => setLight(event.target.checked)} />Fundo claro</label>
        <label>Tamanho
          <select value={scale} onChange={(event) => setScale(Number(event.target.value))}>
            {[1, 2, 3].map((value) => <option key={value} value={value}>{value}×</option>)}
          </select>
        </label>
      </div>
      <ul>
        {CONDITION_FX.map((fx) => {
          const radius = 22 * scale;
          return (
            <li key={fx.id}>
              <div className={styles.token}>
                <span className={styles.face} style={{ width: radius * 2, height: radius * 2, left: fx.pivot[0] * scale - radius, top: fx.pivot[1] * scale - radius }} />
                <ConditionFx fx={fx} scale={scale} />
              </div>
              <strong>{fx.label}</strong>
              <small>{fx.id} · gravidade {fx.severity}</small>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
