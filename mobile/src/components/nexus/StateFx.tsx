import { useEffect, useId, useRef, type ReactNode } from "react";
import { seedFrom } from "../../../../shared/dice3d/random.ts";
import { STATE_FX } from "../../../../shared/state-fx/catalog.ts";
import { mountFx } from "../../../../shared/state-fx/loop.ts";
import { statesOf, type StateEffect } from "../../../../shared/state-fx/match.ts";
import type { StateFxId } from "../../../../shared/state-fx/types.ts";
import type { SheetData } from "@/lib/nexus/sheets";

type State = { id: StateFxId; label: string };

/** States of a stored sheet. Stored effects are untyped JSON, so entries without a text label are skipped. */
export function sheetStatesOf(data: SheetData) {
  const effects = (data.effects ?? []).filter(
    (effect) => typeof (effect as Partial<StateEffect> | null)?.label === "string",
  );
  return statesOf(data.system_key, data.values, effects as unknown as StateEffect[]);
}

/** One effect on a square canvas, or on a pair of them when something sits in between. */
function FxLayers({ id, size, children }: { id: StateFxId; size: number; children?: ReactNode }) {
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const seed = seedFrom(useId() + id);
  useEffect(
    () =>
      front.current
        ? mountFx({ back: back.current, front: front.current }, id, { size, seed })
        : undefined,
    [id, size, seed],
  );
  const box = { width: size, height: size };
  if (children === undefined)
    return (
      <canvas
        ref={front}
        className="inline-block shrink-0 align-middle"
        style={box}
        aria-hidden="true"
      />
    );
  return (
    <>
      <canvas
        ref={back}
        className="pointer-events-none absolute left-0 top-0"
        style={box}
        aria-hidden="true"
      />
      {children}
      <canvas
        ref={front}
        className="pointer-events-none absolute left-0 top-0"
        style={box}
        aria-hidden="true"
      />
    </>
  );
}

/** Animation alone, for places where the state name is already written next to it. */
export function StateFxIcon({ id, size = 28 }: { id: StateFxId; size?: number }) {
  return STATE_FX[id] ? <FxLayers id={id} size={size} /> : null;
}

/** Decorative animation beside the state name, which always stays as text. */
export function StateFxBadge({
  id,
  label,
  size = 28,
}: {
  id: StateFxId;
  label?: string;
  size?: number;
}) {
  const fx = STATE_FX[id];
  if (!fx) return <span>{label ?? id}</span>;
  return (
    <span
      data-state-fx={id}
      className="inline-flex max-w-full items-center gap-1.5 rounded-full border-2 bg-parchment-deep py-0.5 pl-1 pr-2.5 text-xs font-semibold text-ink"
      style={{ borderColor: fx.tone }}
    >
      <FxLayers id={id} size={size} />
      <span className="min-w-0 break-words">{label ?? fx.label}</span>
    </span>
  );
}

/** The output of statesOf as a row of badges. */
export function StateFxList({
  states,
  size,
  label = "Estados",
}: {
  states: readonly State[];
  size?: number;
  label?: string;
}) {
  if (!states.length) return null;
  return (
    <ul className="flex min-w-0 flex-wrap gap-2" aria-label={label}>
      {states.map((state) => (
        <li key={state.id} className="max-w-full">
          <StateFxBadge id={state.id} label={state.label} size={size} />
        </li>
      ))}
    </ul>
  );
}

/**
 * Effects behind and in front of a portrait; only the first two states play.
 * `size` is the side of the effect square: the portrait should take about 54% of it.
 */
export function StateFxPortrait({
  states,
  size,
  children,
}: {
  states: readonly State[];
  size: number;
  children: ReactNode;
}) {
  const [first, second] = [...new Set(states.map((state) => state.id))];
  let content: ReactNode = <span className="relative">{children}</span>;
  if (second)
    content = (
      <FxLayers id={second} size={size}>
        {content}
      </FxLayers>
    );
  if (first)
    content = (
      <FxLayers id={first} size={size}>
        {content}
      </FxLayers>
    );
  return (
    <span
      className="relative grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
    >
      {content}
    </span>
  );
}
