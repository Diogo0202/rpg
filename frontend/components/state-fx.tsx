"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

import { seedFrom } from "../../shared/dice3d/random";
import { STATE_FX } from "../../shared/state-fx/catalog";
import { mountFx } from "../../shared/state-fx/loop";
import type { StateFxId } from "../../shared/state-fx/types";
import styles from "./state-fx.module.css";

type State = { id: StateFxId; label: string };

/** One effect on a square canvas, or on a pair of them when something sits in between. */
function FxLayers({ id, size, children }: { id: StateFxId; size: number; children?: ReactNode }) {
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const seed = seedFrom(useId() + id);
  useEffect(() => front.current ? mountFx({ back: back.current, front: front.current }, id, { size, seed }) : undefined, [id, size, seed]);
  const box = { width: size, height: size };
  return <>
    {children !== undefined && <canvas ref={back} className={styles.layer} style={box} aria-hidden="true" />}
    {children}
    <canvas ref={front} className={children === undefined ? styles.icon : `${styles.layer} ${styles.front}`} style={box} aria-hidden="true" />
  </>;
}

/** Animation alone, for places where the state name is already written next to it. */
export function StateFxIcon({ id, size = 28 }: { id: StateFxId; size?: number }) {
  return STATE_FX[id] ? <FxLayers id={id} size={size} /> : null;
}

/** Decorative animation beside the state name, which always stays as text. */
export function StateFxBadge({ id, label, size = 28 }: { id: StateFxId; label?: string; size?: number }) {
  return <span className={styles.badge} data-state-fx={id}>
    <FxLayers id={id} size={size} />
    <span>{label ?? STATE_FX[id].label}</span>
  </span>;
}

/** The output of statesOf as a row of badges. */
export function StateFxList({ states, size, label = "Estados" }: { states: readonly State[]; size?: number; label?: string }) {
  if (!states.length) return null;
  return <ul className={styles.list} aria-label={label}>
    {states.map((state, index) => <li key={`${state.id}-${index}`}><StateFxBadge id={state.id} label={state.label} size={size} /></li>)}
  </ul>;
}

/**
 * Effects behind and in front of a portrait; only the first two states play.
 * `size` is the side of the effect square: the portrait should take about 54% of it.
 */
export function StateFxPortrait({ states, size, children }: { states: readonly State[]; size: number; children: ReactNode }) {
  const [first, second] = [...new Set(states.map((state) => state.id))];
  let content = children;
  if (second) content = <FxLayers id={second} size={size}>{content}</FxLayers>;
  if (first) content = <FxLayers id={first} size={size}>{content}</FxLayers>;
  return <span className={styles.portrait} style={{ width: size, height: size }}>{content}</span>;
}
