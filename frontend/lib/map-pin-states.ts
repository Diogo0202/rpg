import { STATE_FX } from "../../shared/state-fx/catalog.ts";
import { SEVERITY, statesOf } from "../../shared/state-fx/match.ts";
import type { StateFxId } from "../../shared/state-fx/types.ts";

/** Estados das fichas nos pinos do mapa, sem React e sem rede. */
export const MAX_PIN_STATES = 3;

/** `hidden`: só o dono e quem mestra veem; a mesa ainda não. */
export type PinState = { id: StateFxId; label: string; hidden?: boolean };
/** Estados por ficha, do mais grave ao mais leve. */
export type SheetStates = Readonly<Record<string, readonly PinState[]>>;

const isStateId = (value: unknown): value is StateFxId => typeof value === "string" && Object.hasOwn(STATE_FX, value);

function bySeverity(states: readonly PinState[]): PinState[] {
  const byId = new Map<StateFxId, PinState>();
  for (const state of states) if (!byId.has(state.id)) byId.set(state.id, state);
  return [...byId.values()].sort((a, b) => SEVERITY.indexOf(a.id) - SEVERITY.indexOf(b.id));
}

/** Linhas de party_status_public. Uma linha ou um id que não se entende fica de fora, sem derrubar o mapa. */
export function sheetStatesFromRows(rows: readonly unknown[] | null | undefined): SheetStates {
  const result: Record<string, PinState[]> = {};
  for (const row of rows ?? []) {
    if (!row || typeof row !== "object") continue;
    const { id, values, states: table } = row as Record<string, unknown>;
    if (typeof id !== "string" || !table || typeof table !== "object") continue;
    const { system_key: system, conditions, life_state: life, life_revealed: revealed } = table as Record<string, unknown>;
    const found: PinState[] = [];
    if (life === "torpor") found.push({ id: "torpor", label: "Torpor", ...(revealed === true ? {} : { hidden: true }) });
    if (life === "final_death") found.push({ id: "morto", label: "Morte Final", hidden: true });
    const fields = values && typeof values === "object" && !Array.isArray(values) ? values as Record<string, unknown> : {};
    for (const state of statesOf(typeof system === "string" ? system : null, fields)) found.push({ id: state.id, label: state.label });
    for (const condition of Array.isArray(conditions) ? conditions : []) {
      if (isStateId(condition)) found.push({ id: condition, label: STATE_FX[condition].label });
    }
    const states = bySeverity(found);
    if (states.length) result[id] = states;
  }
  return result;
}

/** O que sobra para a mesa: a prévia "ver como jogador" não pode mostrar o que está oculto. */
export function publicStates(states: SheetStates): SheetStates {
  return Object.fromEntries(Object.entries(states)
    .map(([id, list]) => [id, list.filter((state) => !state.hidden)] as const).filter(([, list]) => list.length > 0));
}

export function splitPinStates(states: readonly PinState[]): { shown: readonly PinState[]; more: number } {
  return { shown: states.slice(0, MAX_PIN_STATES), more: Math.max(0, states.length - MAX_PIN_STATES) };
}

export const pinStateName = (state: PinState) => state.hidden ? `${state.label} (oculto da mesa)` : state.label;

export function pinTitle(label: string, states: readonly PinState[] = []): string {
  return states.length ? `${label}: ${states.map(pinStateName).join(", ")}` : label;
}

/**
 * Centraliza a fileira no pino e a empurra para dentro quando ela passaria da borda. A porcentagem do translate
 * é a largura da própria fileira, já com o contador, então não é preciso medir o texto.
 */
export const rowShift = (left: number, width: number) => `translateX(clamp(${-left}px, -50%, calc(${width - left}px - 100%)))`;

export type MapViewport = { x: number; y: number; width: number; height: number };
export type StateRow = { left: number; top: number; size: number; below: boolean };

const MIN_ICON = 16;
const MAX_ICON = 40;

/**
 * Posição, em px da tela, da fileira de estados de um pino. O SVG usa xMidYMid meet, então sobra margem de um
 * lado quando a proporção da tela difere da do mapa. Sem espaço acima, a fileira desce para baixo do nome.
 */
export function stateRow(pin: { x: number; y: number; radius: number }, view: MapViewport, screen: { width: number; height: number }): StateRow | null {
  const scale = Math.min(screen.width / view.width, screen.height / view.height);
  if (!(scale > 0) || !Number.isFinite(scale)) return null;
  if (pin.x + pin.radius < view.x || pin.x - pin.radius > view.x + view.width || pin.y + pin.radius < view.y || pin.y - pin.radius > view.y + view.height) return null;
  const left = (screen.width - view.width * scale) / 2 + (pin.x - view.x) * scale;
  const centre = (screen.height - view.height * scale) / 2 + (pin.y - view.y) * scale;
  // Passos de 4 px: um zoom contínuo não refaz as animações a cada quadro.
  const size = Math.round(Math.min(MAX_ICON, Math.max(MIN_ICON, pin.radius * scale)) / 4) * 4;
  const above = centre - (pin.radius + 40) * scale - size;
  return above >= 0 ? { left, top: above, size, below: false } : { left, top: centre + (pin.radius + 140) * scale, size, below: true };
}
