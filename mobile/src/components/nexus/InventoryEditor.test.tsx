import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InventoryEditor } from "./InventoryEditor";

const fixture = vi.hoisted(() => ({
  update: vi.fn(),
  hasTemplate: true,
  systemKey: undefined as string | undefined,
  create: vi.fn(),
  custom: { peso: 2, material: "Ferro" },
}));

vi.mock("@/lib/nexus/store", () => ({
  useNexus: () => ({
    get: (type: string) => type === "character_sheets"
      ? { data: { template_id: "template" } }
      : fixture.hasTemplate ? { data: { schema: { system_key: fixture.systemKey, inventory_schema: [
        { id: "custo", label: "Custo em moedas", kind: "number" },
        { id: "peso", label: "Peso", kind: "number", min: 0, max: 10 },
        { id: "material", label: "Material", kind: "select", options: ["Ferro", "Madeira"] },
      ] } } } : undefined,
    list: () => [{ id: "item", data: {
      sheet_id: "sheet", name: "Corda", category: "equipment", quantity: 1,
      resource_cost: 0, damage_bonus: 0, protection: 0, notes: "", acquired: true,
      equipped: false, sort_order: 0, custom_values: fixture.custom,
    } }],
    update: fixture.update,
    create: fixture.create,
    remove: vi.fn(),
  }),
}));

describe("InventoryEditor custom fields", () => {
  beforeEach(() => {
    fixture.hasTemplate = true;
    fixture.systemKey = undefined;
    fixture.create.mockReset().mockResolvedValue(undefined);
    fixture.update.mockReset().mockResolvedValue(undefined);
  });

  it("preserves declared item attributes when editing and queues their changed values", async () => {
    render(<InventoryEditor sheetId="sheet" />);
    fireEvent.click(screen.getByRole("button", { name: "Editar Corda" }));
    const weight = screen.getByLabelText("Peso");
    expect(weight).toHaveValue(2);
    expect(weight).toHaveAttribute("min", "0");
    expect(weight).toHaveAttribute("max", "10");
    fireEvent.change(weight, { target: { value: "3.5" } });
    fireEvent.change(screen.getByLabelText(/Material/), { target: { value: "Madeira" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar item" }));
    await waitFor(() => expect(fixture.update).toHaveBeenCalledWith(
      "character_inventory", "item", expect.arrayContaining([
        { path: ["custom_values"], value: { peso: 3.5, material: "Madeira" } },
      ]),
    ));
  });

  it("keeps imported item attributes visible and intact when its template is unavailable", async () => {
    fixture.hasTemplate = false;
    render(<InventoryEditor sheetId="sheet" />);
    expect(screen.getByText("peso: 2")).toBeInTheDocument();
    expect(screen.getByText("material: Ferro")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Editar Corda" }));
    fireEvent.change(screen.getByLabelText("Nome do item"), { target: { value: "Corda longa" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar item" }));
    await waitFor(() => expect(fixture.update).toHaveBeenCalledWith(
      "character_inventory", "item", expect.arrayContaining([
        { path: ["custom_values"], value: { peso: 2, material: "Ferro" } },
      ]),
    ));
  });

  it("lets weapons declare aggravated damage, defaulting older items to superficial", async () => {
    render(<InventoryEditor sheetId="sheet" />);
    fireEvent.click(screen.getByRole("button", { name: "Editar Corda" }));
    expect(screen.queryByLabelText("Tipo de dano")).toBeNull();
    fireEvent.change(screen.getByLabelText("Categoria"), { target: { value: "weapon" } });
    const kind = screen.getByLabelText("Tipo de dano");
    expect(kind).toHaveValue("superficial");
    fireEvent.change(kind, { target: { value: "aggravated" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar item" }));
    await waitFor(() => expect(fixture.update).toHaveBeenCalledWith(
      "character_inventory", "item", expect.arrayContaining([
        { path: ["category"], value: "weapon" },
        { path: ["damage_type"], value: "aggravated" },
      ]),
    ));
  });

  it("fills the form from the system catalog, keeping only declared attributes", async () => {
    fixture.systemKey = "shadowlords";
    render(<InventoryEditor sheetId="sheet" />);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar item" }));
    fireEvent.change(screen.getByLabelText("Adicionar do catálogo"), { target: { value: "Espada Curta" } });
    expect(screen.getByLabelText("Nome do item")).toHaveValue("Espada Curta");
    fireEvent.click(screen.getByRole("button", { name: "Salvar item" }));
    await waitFor(() => expect(fixture.create).toHaveBeenCalledWith(
      "character_inventory", expect.objectContaining({ name: "Espada Curta", category: "weapon", custom_values: { custo: 15 } }), expect.anything(),
    ));
  });

  it("shows no catalog picker for systems without presets", () => {
    render(<InventoryEditor sheetId="sheet" />);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar item" }));
    expect(screen.queryByLabelText("Adicionar do catálogo")).toBeNull();
  });
});
