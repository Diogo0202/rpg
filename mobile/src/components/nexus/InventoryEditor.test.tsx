import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InventoryEditor } from "./InventoryEditor";

const fixture = vi.hoisted(() => ({
  update: vi.fn(),
  hasTemplate: true,
  systemKey: undefined as string | undefined,
  version: undefined as number | undefined,
  worn: [] as Record<string, unknown>[],
  create: vi.fn(),
  custom: { peso: 2, material: "Ferro" },
}));

vi.mock("@/lib/nexus/store", () => ({
  useNexus: () => ({
    get: (type: string) => type === "character_sheets"
      ? { data: { template_id: "template" } }
      : fixture.hasTemplate ? { data: { schema: { system_key: fixture.systemKey, version: fixture.version, inventory_schema: [
        { id: "custo", label: "Custo em moedas", kind: "number" },
        { id: "peso", label: "Peso", kind: "number", min: 0, max: 10 },
        { id: "material", label: "Material", kind: "select", options: ["Ferro", "Madeira"] },
      ] } } } : undefined,
    list: () => [{ id: "item", data: {
      sheet_id: "sheet", name: "Corda", category: "equipment", quantity: 1,
      resource_cost: 0, damage_bonus: 0, protection: 0, notes: "", acquired: true,
      equipped: false, sort_order: 0, custom_values: fixture.custom,
    } }, ...fixture.worn.map((data, index) => ({ id: `worn-${index}`, data: { sheet_id: "sheet", ...data } }))],
    update: fixture.update,
    create: fixture.create,
    remove: vi.fn(),
  }),
}));

describe("InventoryEditor custom fields", () => {
  beforeEach(() => {
    fixture.hasTemplate = true;
    fixture.systemKey = undefined;
    fixture.version = undefined;
    fixture.worn = [];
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
        expect.objectContaining({ path: ["custom_values"], value: { peso: 3.5, material: "Madeira" } }),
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
        expect.objectContaining({ path: ["custom_values"], value: { peso: 2, material: "Ferro" } }),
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
        expect.objectContaining({ path: ["category"], value: "weapon" }),
        expect.objectContaining({ path: ["damage_type"], value: "aggravated" }),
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

  const armor = (name: string, order: number) => ({ name, category: "armor", quantity: 1, resource_cost: 0, damage_bonus: 0, protection: 1, notes: "", acquired: true, equipped: true, sort_order: order });

  it("lets a One Ring hero wear armour and helmet and equip any category", async () => {
    fixture.systemKey = "one-ring";
    fixture.version = 3;
    fixture.worn = [armor("Camisa de couro", 1), armor("Elmo", 2)];
    render(<InventoryEditor sheetId="sheet" />);
    fireEvent.click(screen.getByRole("button", { name: "Editar Corda" }));
    fireEvent.click(screen.getByLabelText("Equipado"));
    fireEvent.click(screen.getByRole("button", { name: "Salvar item" }));
    await waitFor(() => expect(fixture.update).toHaveBeenCalledWith(
      "character_inventory", "item", expect.arrayContaining([expect.objectContaining({ path: ["equipped"], value: true })]),
    ));
  });

  it("keeps one equipped item per category in other systems", async () => {
    fixture.systemKey = "vampire-v5";
    fixture.version = 2;
    fixture.worn = [armor("Colete", 1), armor("Elmo", 2)];
    render(<InventoryEditor sheetId="sheet" />);
    fireEvent.click(screen.getByRole("button", { name: "Editar Corda" }));
    expect(screen.getByLabelText("Equipado")).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Salvar item" }));
    expect(await screen.findByText(/único por categoria/)).toBeInTheDocument();
    expect(fixture.update).not.toHaveBeenCalled();
  });

  it("shows no catalog picker for systems without presets", () => {
    render(<InventoryEditor sheetId="sheet" />);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar item" }));
    expect(screen.queryByLabelText("Adicionar do catálogo")).toBeNull();
  });
});

describe("InventoryEditor companion profile", () => {
  const wolf = { species: "Canino", health: 5, damage_taken: 2 };
  beforeEach(() => {
    fixture.hasTemplate = true;
    fixture.systemKey = undefined;
    fixture.version = undefined;
    fixture.worn = [{ name: "Lobo", category: "animal", quantity: 1, resource_cost: 0, damage_bonus: 0, protection: 0, notes: "", acquired: true, equipped: false, sort_order: 1, companion: wolf }];
    fixture.update.mockReset().mockResolvedValue(undefined);
  });

  const sent = () => Object.fromEntries((fixture.update.mock.calls[0][2] as { path: string[]; value: unknown }[]).map((change) => [change.path[0], change.value]));

  it("shows the profile and keeps it when the item is edited", async () => {
    render(<InventoryEditor sheetId="sheet" />);
    expect(screen.getByText("Canino · Vitalidade 3/5")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Editar Lobo" }));
    fireEvent.change(screen.getByLabelText("Nome do item"), { target: { value: "Lobo velho" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar item" }));
    await waitFor(() => expect(fixture.update).toHaveBeenCalled());
    expect(sent().name).toBe("Lobo velho");
    expect(sent().companion).toEqual(wolf);
  });

  it("clears the profile together with a category that cannot hold it", async () => {
    render(<InventoryEditor sheetId="sheet" />);
    fireEvent.click(screen.getByRole("button", { name: "Editar Lobo" }));
    fireEvent.change(screen.getByLabelText("Categoria"), { target: { value: "equipment" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar item" }));
    await waitFor(() => expect(fixture.update).toHaveBeenCalled());
    expect(sent().companion).toBeNull();
  });
});
