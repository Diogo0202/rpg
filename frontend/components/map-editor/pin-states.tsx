"use client";

import { useEffect, useState, type RefObject } from "react";

import type { MapPin } from "../../lib/map-document";
import { pinStateName, rowShift, splitPinStates, stateRow, type MapViewport, type SheetStates } from "../../lib/map-pin-states";
import { StateFxIcon } from "../state-fx";
import styles from "./map-editor.module.css";

function useElementSize(ref: RefObject<Element | null>) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const { width, height } = element.getBoundingClientRect();
      setSize((current) => current.width === width && current.height === height ? current : { width, height });
    };
    measure();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

/**
 * Fileiras de estados por cima do SVG. As animações são canvas, e canvas dentro de SVG (foreignObject) sai
 * do lugar no Safari e suja a exportação em PNG. É enfeite: os nomes estão no título do pino e em MapStatesList.
 */
export function PinStatesLayer({ pins, states, svgRef, view, radiusOf }: {
  pins: readonly MapPin[]; states: SheetStates; svgRef: RefObject<SVGSVGElement | null>; view: MapViewport; radiusOf: (pin: MapPin) => number;
}) {
  const screen = useElementSize(svgRef);
  return <div className={styles.statesLayer} aria-hidden="true">
    {pins.map((pin) => {
      const list = pin.sheet_id ? states[pin.sheet_id] : undefined;
      if (!list?.length) return null;
      const row = stateRow({ x: pin.x, y: pin.y, radius: radiusOf(pin) }, view, screen);
      if (!row) return null;
      const { shown, more } = splitPinStates(list);
      return <span key={pin.id} className={styles.stateRow} data-pin-states={pin.id} style={{ left: row.left, top: row.top, transform: rowShift(row.left, screen.width) }}>
        {shown.map((state) => <span key={state.id} data-state={state.id} className={`${styles.stateIcon} ${state.hidden ? styles.stateHidden : ""}`} style={{ width: row.size, height: row.size }}>
          <StateFxIcon id={state.id} size={row.size} /></span>)}
        {more > 0 && <span className={styles.stateMore} style={{ height: row.size, minWidth: row.size, fontSize: Math.max(11, row.size * 0.5) }}>+{more}</span>}
      </span>;
    })}
  </div>;
}

/** Os mesmos estados em texto, para toque, leitor de tela e quem reduz movimento. */
export function MapStatesList({ pins, states }: { pins: readonly MapPin[]; states: SheetStates }) {
  const rows = pins.flatMap((pin) => {
    const list = pin.sheet_id ? states[pin.sheet_id] : undefined;
    return list?.length ? [{ id: pin.id, label: pin.label, names: list.map(pinStateName).join(", ") }] : [];
  });
  if (!rows.length) return null;
  return <ul className={styles.statesList} aria-label="Estados no mapa">
    {rows.map((row) => <li key={row.id}><b>{row.label}:</b> {row.names}</li>)}
  </ul>;
}
