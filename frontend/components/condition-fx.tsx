import type { CSSProperties } from "react";
import type { ConditionFx as Fx } from "../../shared/condition-fx/types.ts";
import styles from "./condition-fx.module.css";

/** Animação de Estado sobre um retrato redondo. Com movimento reduzido fica no quadro `still`. */
export function ConditionFx({ fx, scale = 1 }: { fx: Fx; scale?: number }) {
  const width = fx.frameW * scale;
  const vars = {
    "--fx-width": `${width}px`,
    "--fx-height": `${fx.frameH * scale}px`,
    "--fx-sheet": `${width * fx.frames}px`,
    "--fx-still": `${-width * fx.still}px`,
    "--fx-time": `${fx.frames / fx.fps}s`,
    backgroundImage: `url(${fx.src})`,
    animationTimingFunction: `steps(${fx.frames})`,
  } as CSSProperties;
  return <span className={styles.fx} role="img" aria-label={fx.label} style={vars} />;
}
