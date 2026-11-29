import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CyberwarePicker } from "./CyberwarePicker";
import { SYSTEM_STARTERS } from "@/lib/system-starters.ts";
import type { CyberwarePicksRule, FieldValue, SheetField } from "@/lib/sheet-template.ts";

const starter = SYSTEM_STARTERS.find((item) => item.id === "cyberpunk-red")!;
const rule = starter.template.creation_rules!.find((item): item is CyberwarePicksRule => item.type === "cyberware_picks")!;
const field = starter.template.fields.find((item) => item.id === "implantes") as SheetField;

function setup(values: Record<string, FieldValue>, granted: string[] = []) {
  const onChange = vi.fn();
  render(<CyberwarePicker field={field} rule={rule} values={values} granted={granted} onChange={onChange} />);
  return onChange;
}

describe("CyberwarePicker (Cyberpunk RED)", () => {
  it("suggests the role's implants and appends the chosen one", () => {
    const onChange = setup({ papel: "Solo", emp: 6, humanidade: 60, implantes: [] });
    expect(screen.getByText("Implantes do papel Solo")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "+ Conector Neural" }));
    expect(onChange).toHaveBeenCalledWith("implantes", ["Conector Neural"]);
  });

  it("marks suggestions already on the list instead of offering them again", () => {
    setup({ papel: "Solo", emp: 6, humanidade: 53, implantes: ["Conector Neural"] });
    expect(screen.getByText("Conector Neural ✓")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "+ Conector Neural" })).toBeNull();
  });

  it("blocks Sandevistan until the Conector Neural is on the list", () => {
    setup({ papel: "Solo", emp: 6, humanidade: 60, implantes: [] });
    expect(screen.getByRole("button", { name: /^Sandevistan/ })).toBeDisabled();
  });

  it("enables Sandevistan once its foundation is present", () => {
    const onChange = setup({ papel: "Solo", emp: 6, humanidade: 53, implantes: ["Conector Neural"] });
    const button = screen.getByRole("button", { name: /^Sandevistan/ });
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(onChange).toHaveBeenCalledWith("implantes", ["Conector Neural", "Sandevistan"]);
  });

  it("filters the catalog by the category select", () => {
    setup({ papel: "Solo", emp: 6, humanidade: 60, implantes: [] });
    expect(screen.queryByRole("button", { name: /^Ciberbraço/ })).toBeNull();
    fireEvent.change(screen.getAllByLabelText("Categoria")[0]!, { target: { value: "membros" } });
    expect(screen.getByRole("button", { name: /^Ciberbraço/ })).toBeEnabled();
    expect(screen.queryByRole("button", { name: /^Sandevistan/ })).toBeNull();
  });

  it("shows Humanity as EMP x 10 minus the implants' loss", () => {
    setup({ papel: "Solo", emp: 6, humanidade: 53, implantes: ["Conector Neural"] });
    expect(screen.getByRole("status")).toHaveTextContent("Humanidade 53 (perda 7)");
  });

  it("shows granted package items as Pacote with no remove button", () => {
    setup({ papel: "Solo", emp: 6, humanidade: 53, implantes: ["Conector Neural"] }, ["Conector Neural"]);
    expect(screen.getByText("Pacote")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remover Conector Neural" })).toBeNull();
  });

  it("lets the player remove an item they added themselves", () => {
    const onChange = setup({ papel: "Solo", emp: 6, humanidade: 53, implantes: ["Conector Neural"] });
    fireEvent.click(screen.getByRole("button", { name: "Remover Conector Neural" }));
    expect(onChange).toHaveBeenCalledWith("implantes", []);
  });

  it("creates a homebrew implant in the Nome (PH, eb, categoria, requer) format", () => {
    const onChange = setup({ papel: "Solo", emp: 6, humanidade: 60, implantes: [] });
    const form = within(screen.getByText("Criar implante").closest("details")!);
    fireEvent.change(form.getByLabelText("Nome"), { target: { value: "Remendo-19" } });
    fireEvent.change(form.getByLabelText("Requer (fundação)"), { target: { value: "Ciberbraço" } });
    fireEvent.click(form.getByRole("button", { name: "Adicionar à ficha" }));
    expect(onChange).toHaveBeenCalledWith("implantes", ["Remendo-19 (PH 7, 500eb, membros, requer Ciberbraço)"]);
  });

  it("rejects a homebrew name with a comma", () => {
    const onChange = setup({ papel: "Solo", emp: 6, humanidade: 60, implantes: [] });
    const form = within(screen.getByText("Criar implante").closest("details")!);
    fireEvent.change(form.getByLabelText("Nome"), { target: { value: "Remendo, 19" } });
    fireEvent.click(form.getByRole("button", { name: "Adicionar à ficha" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Use um nome sem vírgulas ou parênteses.");
    expect(onChange).not.toHaveBeenCalled();
  });
});
