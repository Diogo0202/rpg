import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FieldInput } from "../FieldInput";
import { SYSTEM_STARTERS } from "../../../../../shared/rules/system-starters.ts";

const template = SYSTEM_STARTERS.find((starter) => starter.id === "mutantes-malfeitores")!.template;
const field = template.fields.find((item) => item.id === "poderes")!;

let saved: string[] = [];
function Form({ initial = [] }: { initial?: string[] }) {
  const [items, setItems] = useState(initial);
  saved = items;
  return <FieldInput template={template} field={field} values={{ poderes: items }} onChange={(_, value) => setItems(value as string[])} />;
}

const change = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

describe("PowerEditor", () => {
  it("shows the live cost and stores the formatted power", () => {
    render(<Form />);
    press("Adicionar poder");
    expect(screen.getByRole("button", { name: "Salvar poder" })).toBeDisabled();
    expect(screen.getByText("Dê um nome ao poder.")).toBeInTheDocument();
    change("Nome do poder", "Voo");
    change("Buscar efeito", "voo");
    expect(screen.queryByRole("option", { name: "Dano" })).toBeNull();
    change("Efeito", "Voo");
    change("Graduação", "5");
    expect(screen.getByText("Custo: 10 PP")).toBeInTheDocument();
    press("Salvar poder");
    expect(saved).toEqual(["Voo: Voo 5 (10)"]);
  });

  it("applies a partial extra, then reopens the power and turns it into an alternate effect", () => {
    render(<Form />);
    press("Adicionar poder");
    change("Nome do poder", "Rajada");
    change("Efeito", "Dano");
    change("Graduação", "10");
    change("Extra ou falha", "extra:Área");
    expect(screen.getByText("Custo: 20 PP")).toBeInTheDocument();
    change("Só em N graduações", "5");
    expect(screen.getByText("Custo: 15 PP")).toBeInTheDocument();
    press("Salvar poder");
    press("Editar Rajada");
    expect(screen.getByLabelText("Só em N graduações")).toHaveValue(5);
    change("Efeito Alternativo", "static");
    expect(screen.getByText("Custo: 1 PP (custo cheio 15)")).toBeInTheDocument();
    press("Salvar poder");
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatch(/^Rajada: Dano 10 \[Área \+1 em 5\] \| Efeito Alternativo \(1\)$/);
  });

  it("asks for the base cost of a variable effect and reports a partial beyond the ranks", () => {
    render(<Form />);
    press("Adicionar poder");
    change("Nome do poder", "Miragem");
    change("Efeito", "Ilusão");
    change("Graduação", "4");
    change("Custo base", "3");
    expect(screen.getByText("Custo: 12 PP")).toBeInTheDocument();
    change("Extra ou falha", "extra:Área");
    change("Só em N graduações", "6");
    expect(screen.getByText("Área passa da graduação de Ilusão.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvar poder" })).toBeDisabled();
  });

  it("keeps text it cannot read, removable but not editable", () => {
    render(<Form initial={["Poder antigo (7)", "Voo: Voo 5 (10)"]} />);
    expect(screen.getByText("Poder antigo (7)")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Editar/ })).toHaveLength(1);
    press("Remover Poder antigo (7)");
    expect(saved).toEqual(["Voo: Voo 5 (10)"]);
  });
});
