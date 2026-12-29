import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AdvantagePicker } from "./AdvantagePicker";
import { itemPoints } from "../../../../../shared/rules/creation-grants.ts";
import type { SheetField } from "../../../../../shared/rules/sheet-template.ts";

const field: SheetField = { id: "vantagens", label: "Vantagens", kind: "collection", required: false, options: [], expression: null, max_length: 300 };

let saved: string[] = [];
function Form() {
  const [items, setItems] = useState<string[]>([]);
  saved = items;
  return <AdvantagePicker id="v" field={field} value={items} onChange={(_, next) => setItems(next)} />;
}

const change = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const add = () => fireEvent.click(screen.getByRole("button", { name: "Adicionar vantagem" }));

describe("AdvantagePicker", () => {
  it("writes each item with its cost, rank and detail", () => {
    render(<Form />);
    change("Vantagens", "Ataque Poderoso");
    add();
    change("Vantagens", "Iniciativa Aprimorada");
    change("Graduação", "2");
    add();
    change("Vantagens", "Benefício");
    change("Graduação", "3");
    change(/Detalhe/, "Riqueza •");
    add();
    change("Vantagens", "__livre");
    change("Nome", "Sexto sentido 9");
    change("Custo (PP)", "4");
    add();
    expect(saved).toEqual(["Ataque Poderoso (1)", "Iniciativa Aprimorada 2 (2)", "Benefício (Riqueza) 3 (3)", "Sexto sentido 9 (4)"]);
    expect(saved.map(itemPoints)).toEqual([1, 2, 3, 4]);
  });

  it("refuses a rank above the cap and a repeated item", () => {
    render(<Form />);
    change("Vantagens", "Evasão");
    change("Graduação", "3");
    expect(screen.getByText("A graduação vai de 1 a 2.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Adicionar vantagem" })).toBeDisabled();
    change("Vantagens", "Ataque Poderoso");
    add();
    change("Vantagens", "Ataque Poderoso");
    expect(screen.getByText("Essa vantagem já está na lista.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remover Ataque Poderoso (1)" }));
    expect(saved).toEqual([]);
  });
});
