import { StrictMode } from "react";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sheetStatesOf, StateFxBadge, StateFxList, StateFxPortrait } from "./StateFx";
import type { SheetData } from "@/lib/nexus/sheets";

const loop = vi.hoisted(() => ({ mounted: [] as string[], mountFx: vi.fn() }));
vi.mock("../../../../shared/state-fx/loop.ts", () => ({ mountFx: loop.mountFx }));

beforeEach(() => {
  loop.mounted.length = 0;
  loop.mountFx.mockReset().mockImplementation((_target, id: string) => {
    loop.mounted.push(id);
    return () => {
      loop.mounted.splice(loop.mounted.indexOf(id), 1);
    };
  });
});

const sheet = (effects: unknown[]) =>
  ({ name: "Ana", system_key: null, values: {}, effects }) as unknown as SheetData;

describe("StateFx", () => {
  it("escreve o nome da condição e esconde o canvas", () => {
    const { container } = render(<StateFxBadge id="envenenado" />);
    expect(screen.getByText("Envenenado")).toBeInTheDocument();
    expect(container.querySelector("canvas")).toHaveAttribute("aria-hidden", "true");
    expect(loop.mounted).toEqual(["envenenado"]);
  });

  it("deixa condição desconhecida sem animação", () => {
    const states = sheetStatesOf(
      sheet([{ label: "Favor do barão" }, { label: "Sangrando" }, null, { delta: 1 }]),
    );
    expect(states.map((state) => state.id)).toEqual(["sangrando"]);
    const { container } = render(<StateFxBadge id={"favor" as never} label="Favor do barão" />);
    expect(screen.getByText("Favor do barão")).toBeInTheDocument();
    expect(container.querySelector("canvas")).toBeNull();
    expect(loop.mountFx).not.toHaveBeenCalled();
  });

  it("toca no máximo dois efeitos no retrato", () => {
    const states = [
      { id: "morto", label: "Morto" },
      { id: "sangrando", label: "Sangrando" },
      { id: "cego", label: "Cego" },
    ] as const;
    const { container } = render(
      <StateFxPortrait states={states} size={96}>
        <img alt="retrato" />
      </StateFxPortrait>,
    );
    expect([...loop.mounted].sort()).toEqual(["morto", "sangrando"]);
    expect(container.querySelectorAll("canvas")).toHaveLength(4);
    expect(screen.getByAltText("retrato")).toBeInTheDocument();
  });

  it("desmonta todos os efeitos, inclusive em StrictMode", () => {
    const view = render(
      <StrictMode>
        <StateFxList
          states={[
            { id: "cego", label: "Cego" },
            { id: "torpor", label: "Torpor" },
          ]}
        />
      </StrictMode>,
    );
    expect([...loop.mounted].sort()).toEqual(["cego", "torpor"]);
    view.unmount();
    expect(loop.mounted).toEqual([]);
  });
});
