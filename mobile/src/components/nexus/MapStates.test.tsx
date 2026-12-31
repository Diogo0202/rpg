import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MapCanvas } from "../../../../frontend/components/map-editor/map-canvas";
import { MapStatesList } from "../../../../frontend/components/map-editor/pin-states";
import { createEmptyDocument, type MapDocumentV2 } from "../../../../frontend/lib/map-document";
import { kitForSystem } from "../../../../frontend/lib/map-kits";
import { sheetStatesFromRows, type SheetStates } from "../../../../frontend/lib/map-pin-states";
import { STATES_REFRESH_MS, useSheetStates } from "../../../../frontend/lib/use-sheet-states";

vi.mock("../../../../shared/state-fx/loop.ts", () => ({ mountFx: () => () => undefined }));

const document = { ...createEmptyDocument(null), pins: [
  { id: "p1", kind: "character", x: 4000, y: 3000, label: "Lia", sheet_id: "s1" },
  { id: "p2", kind: "npc", x: 5000, y: 3000, label: "Taverneiro" },
] } as unknown as MapDocumentV2;
const states = sheetStatesFromRows([{ id: "s1", values: {}, states: { system_key: "vampire-v3", conditions: ["cego", "surdo", "sangrando", "cansado"], life_state: "torpor", life_revealed: false } }]);

beforeEach(() => {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ width: 800, height: 600, top: 0, left: 0, right: 800, bottom: 600, x: 0, y: 0, toJSON: () => ({}) });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

const canvas = (props: { sheetStates?: SheetStates } = {}) =>
  render(<MapCanvas document={document} kit={kitForSystem(null)} mode="player" label="Mapa" portraitUrls={{}} {...props} />).container;

describe("estados no mapa", () => {
  it("põe três ícones e o contador sobre o pino, fora do SVG", () => {
    const container = canvas({ sheetStates: states });
    const row = container.querySelector('[data-pin-states="p1"]')!;
    expect(row.querySelectorAll("[data-state]")).toHaveLength(3);
    expect(row).toHaveTextContent("+2");
    expect(row.closest("svg")).toBeNull();
    expect(row.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(container.querySelector('[data-pin-states="p2"]')).toBeNull();
    expect([...container.querySelectorAll("title")].map((title) => title.textContent)).toContainEqual(expect.stringMatching(/^Lia: .*Torpor \(oculto da mesa\)/));
  });

  it("sem estados o mapa fica como antes", () => {
    expect(canvas().querySelector("[data-pin-states]")).toBeNull();
  });

  it("escreve os nomes embaixo do mapa", () => {
    render(<MapStatesList pins={document.pins} states={states} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByRole("list", { name: "Estados no mapa" })).toHaveTextContent(/Lia:.*Cego/);
  });
});

describe("releitura dos estados", () => {
  it("relê a cada 15 s, mantém a tela quando falha e para ao sair", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const load = vi.fn<() => Promise<SheetStates>>().mockResolvedValueOnce(states).mockRejectedValueOnce(new Error("rede")).mockResolvedValue({});
    const { result, unmount } = renderHook(() => useSheetStates(load, "c1"));
    await act(async () => undefined);
    expect(result.current).toEqual(states);
    await act(async () => { vi.advanceTimersByTime(STATES_REFRESH_MS); });
    expect(load).toHaveBeenCalledTimes(2);
    expect(result.current).toEqual(states);
    await act(async () => { vi.advanceTimersByTime(STATES_REFRESH_MS); });
    expect(result.current).toEqual({});
    unmount();
    vi.advanceTimersByTime(STATES_REFRESH_MS * 2);
    expect(load).toHaveBeenCalledTimes(3);
  });
  it("não lê nada sem pino de ficha", () => {
    expect(renderHook(() => useSheetStates(null, "c1")).result.current).toEqual({});
  });
});
