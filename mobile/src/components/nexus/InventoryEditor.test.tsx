import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InventoryEditor } from "./InventoryEditor";
import { CPR_INVENTORY_SCHEMA, CPR_VEHICLES } from "@/lib/cpr-creation-data.ts";

const fixture = vi.hoisted(() => ({
  update: vi.fn(),
  create: vi.fn(),
  hasTemplate: true,
  custom: { peso: 2, material: "Ferro" },
  cpr: false,
}));

vi.mock("@/lib/nexus/store", () => ({
  useNexus: () => ({
    get: (type: string) => type === "character_sheets"
      ? { data: { template_id: "template" } }
      : fixture.cpr ? { data: { schema: { system_key: "cyberpunk-red", inventory_schema: CPR_INVENTORY_SCHEMA } } }
      : fixture.hasTemplate ? { data: { schema: { inventory_schema: [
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
    fixture.cpr = false;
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
});

describe("InventoryEditor Cyberpunk RED vehicles", () => {
  beforeEach(() => {
    fixture.hasTemplate = true;
    fixture.cpr = true;
    fixture.update.mockReset().mockResolvedValue(undefined);
    fixture.create.mockReset().mockResolvedValue(undefined);
  });

  it("prefills name and cp_* stats from a book vehicle and saves them", async () => {
    const vehicle = CPR_VEHICLES.find((item) => item.name === "Carro compacto")!;
    render(<InventoryEditor sheetId="sheet" />);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar item" }));
    expect(screen.queryByLabelText("Partir de um veículo do livro")).toBeNull();
    fireEvent.change(screen.getByLabelText("Categoria"), { target: { value: "vehicle" } });
    fireEvent.change(screen.getByLabelText("Partir de um veículo do livro"), { target: { value: vehicle.name } });
    expect(screen.getByLabelText("Nome do item")).toHaveValue(vehicle.name);
    expect(screen.getByLabelText("SDP atual")).toHaveValue(vehicle.sdp);
    expect(screen.getByLabelText("SDP máximo")).toHaveValue(vehicle.sdp);
    expect(screen.getByLabelText("Assentos")).toHaveValue(vehicle.seats);
    fireEvent.click(screen.getByRole("button", { name: "Salvar item" }));
    await waitFor(() => expect(fixture.create).toHaveBeenCalledWith(
      "character_inventory",
      expect.objectContaining({
        name: vehicle.name, category: "vehicle",
        custom_values: expect.objectContaining({ cp_sdp: vehicle.sdp, cp_sdp_max: vehicle.sdp, cp_assentos: vehicle.seats, cp_custo_eb: vehicle.cost }),
      }),
      expect.anything(),
    ));
  });

  it("hides the vehicle stats and the prefill select for non-vehicle items", () => {
    render(<InventoryEditor sheetId="sheet" />);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar item" }));
    expect(screen.queryByLabelText("SDP atual")).toBeNull();
    expect(screen.queryByLabelText("Assentos")).toBeNull();
    expect(screen.queryByLabelText("Partir de um veículo do livro")).toBeNull();
    fireEvent.change(screen.getByLabelText("Categoria"), { target: { value: "vehicle" } });
    expect(screen.getByLabelText("SDP atual")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Categoria"), { target: { value: "weapon" } });
    expect(screen.queryByLabelText("SDP atual")).toBeNull();
  });
});
