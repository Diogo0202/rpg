import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SheetEditor } from "./SheetEditor";
import type { SheetData } from "@/lib/nexus/sheets";

const nexus = vi.hoisted(() => ({ update: vi.fn() }));
vi.mock("@/lib/nexus/store", () => ({
  useNexus: () => ({ update: nexus.update, list: () => [], mode: "connected", accountId: "conta", campaignId: "campanha" }),
}));
vi.mock("@/lib/nexus/portraits", () => ({ useSheetPortraits: () => () => ({ status: "ready" }), portraitOptional: () => true }));
vi.mock("@/lib/nexus/portrait-store", () => ({ storePortrait: vi.fn() }));
vi.mock("./InventoryEditor", () => ({ InventoryEditor: () => null }));

const field = (id: string, label: string, kind: "text" | "number") => ({ id, label, kind, required: false, options: [], expression: null });
const sheet = (values: Record<string, string | number>, name = "Clara") => ({
  id: "ficha", type: "character_sheets", version: 1, pending: false, conflict: false,
  data: {
    name, system_key: null, template_name: "Modelo livre", template_version: 1, effects: [],
    template_fields: [field("lema", "Lema", "text"), field("vigor", "Vigor", "number"), field("nota", "Anotação", "text")],
    values,
  } as SheetData,
});
const save = () => fireEvent.click(screen.getByRole("button", { name: "Salvar ficha" }));
const sent = () => nexus.update.mock.calls[0]![2] as { path: string[]; value: unknown; from?: unknown }[];
const sentValues = () => sent().find((set) => set.path[0] === "values")!.value as Record<string, unknown>;

describe("SheetEditor com outra pessoa editando a mesma ficha", () => {
  beforeEach(() => { nexus.update.mockReset().mockResolvedValue(true); });

  it("campo que ninguém tocou aqui acompanha o valor novo e não volta ao antigo", async () => {
    const view = render(<SheetEditor sheet={sheet({ lema: "velho", vigor: 4 })} />);
    fireEvent.change(screen.getByLabelText("Anotação"), { target: { value: "minha" } });
    view.rerender(<SheetEditor sheet={sheet({ lema: "novo", vigor: 6 }, "Clara Nova")} />);
    expect(screen.getByLabelText("Lema")).toHaveValue("novo");
    expect(screen.getByLabelText("Vigor")).toHaveValue(6);
    expect(screen.getByLabelText("Nome da ficha")).toHaveValue("Clara Nova");
    expect(screen.getByLabelText("Anotação")).toHaveValue("minha");
    save();
    await waitFor(() => expect(nexus.update).toHaveBeenCalled());
    expect(sentValues()).toEqual({ lema: "novo", vigor: 6, nota: "minha" });
    expect(sent().find((set) => set.path[0] === "name")!.value).toBe("Clara Nova");
  });

  it("campo tocado pelos dois lados mostra os dois valores, segura o salvar e guarda o que foi digitado", async () => {
    const view = render(<SheetEditor sheet={sheet({ lema: "velho" })} />);
    fireEvent.change(screen.getByLabelText("Lema"), { target: { value: "o meu" } });
    view.rerender(<SheetEditor sheet={sheet({ lema: "o deles" })} />);
    expect(screen.getByLabelText("Lema")).toHaveValue("o meu");
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Lema");
    expect(alert).toHaveTextContent("o meu");
    expect(alert).toHaveTextContent("o deles");
    save();
    expect(nexus.update).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Manter o meu em Lema" }));
    expect(screen.queryByRole("alert")).toBeNull();
    save();
    await waitFor(() => expect(nexus.update).toHaveBeenCalled());
    expect(sentValues().lema).toBe("o meu");
  });

  it("aceita o valor da outra pessoa", async () => {
    const view = render(<SheetEditor sheet={sheet({ vigor: 4 })} />);
    fireEvent.change(screen.getByLabelText("Vigor"), { target: { value: "5" } });
    view.rerender(<SheetEditor sheet={sheet({ vigor: 8 })} />);
    fireEvent.click(screen.getByRole("button", { name: "Usar o novo em Vigor" }));
    expect(screen.getByLabelText("Vigor")).toHaveValue(8);
    save();
    await waitFor(() => expect(nexus.update).toHaveBeenCalled());
    expect(sentValues().vigor).toBe(8);
  });
});
