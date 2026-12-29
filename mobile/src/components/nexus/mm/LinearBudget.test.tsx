import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LinearBudget, linearBudgetProblems } from "./LinearBudget";
import { SYSTEM_STARTERS } from "../../../../../shared/rules/system-starters.ts";

const starter = SYSTEM_STARTERS.find((item) => item.id === "mutantes-malfeitores")!;
const template = starter.template;
// 20 PP of abilities, 1 skill rank (half a point), 1 + 10 PP of items.
const values = { ...starter.values, forca: 10, per_atletismo: 1, vantagens: ["Ataque Poderoso (1)"], poderes: ["Voo: Voo 5 (10)"] };

describe("LinearBudget", () => {
  it("tells the budget in real power points and waits for the whole budget before refusing it", () => {
    render(<LinearBudget template={template} values={values} fieldIds={["vantagens", "poderes"]} />);
    expect(screen.getByText("Total de pontos de poder: 31,5 de 150 · restam 118,5")).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("shows a broken cap on the step that holds one of its fields only", () => {
    const over = { ...values, per_atletismo: 12 };
    const { unmount } = render(<LinearBudget template={template} values={over} fieldIds={["per_atletismo"]} />);
    expect(screen.getByText("Atletismo: passou 2 do limite.")).toBeInTheDocument();
    unmount();
    render(<LinearBudget template={template} values={over} fieldIds={["nome"]} />);
    expect(screen.queryByText(/Atletismo/)).toBeNull();
  });

  it("charges the whole rule in the review, in real points", () => {
    expect(linearBudgetProblems(template, values)).toEqual(["Total de pontos de poder: 31,5 de 150 · restam 118,5."]);
    const exact = { ...starter.values, poderes: ["A (99)", "B (51)"] };
    expect(linearBudgetProblems(template, exact)).toEqual([]);
    expect(linearBudgetProblems(template, { ...exact, poderes: ["A (99)", "B (52)"] })).toEqual(["Total de pontos de poder: 151 de 150 · passou 1."]);
    render(<LinearBudget template={template} values={{ ...exact, poderes: ["Sem custo"] }} />);
    expect(screen.getByText(/está sem custo/)).toBeInTheDocument();
  });
});
