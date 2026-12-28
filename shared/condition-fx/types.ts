/** Animação de Estado em folha horizontal: `frames` quadros de frameW x frameH, um ao lado do outro. */
export type ConditionFx = {
  id: string;
  label: string;
  src: string;
  frameW: number;
  frameH: number;
  frames: number;
  fps: number;
  /** Ponto do quadro que cai no centro do retrato. */
  pivot: readonly [number, number];
  /** Quadro mostrado com movimento reduzido. */
  still: number;
  /** De 1 (leve) a 5 (grave): decide quem anima sobre o retrato. */
  severity: 1 | 2 | 3 | 4 | 5;
};
