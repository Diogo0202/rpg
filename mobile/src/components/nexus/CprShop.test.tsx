import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CprShop } from "./CprShop";

const fixture = vi.hoisted(() => ({
  update: vi.fn(),
  create: vi.fn(),
  values: {} as Record<string, unknown>,
  effects: [] as unknown[],
}));

vi.mock("@/lib/nexus/store", () => ({
  useNexus: () => ({
    // No template_id: the shop falls back to the local Cyberpunk RED starter by system_key.
    get: () => ({ id: "sheet", data: { system_key: "cyberpunk-red", name: "V", values: fixture.values, effects: fixture.effects } }),
    list: () => [],
    update: fixture.update,
    create: fixture.create,
  }),
}));

function openRegion(label: string) {
  fireEvent.click(screen.getByRole("button", { name: `Ver implantes de ${label}` }));
  return screen.getByRole("dialog");
}

describe("CprShop", () => {
  beforeEach(() => {
    fixture.values = { cor: 6, emp: 6, humanidade: 60, eurodolares: 5000, implantes: [], cor_implantes: 0, sp_cabeca: 0, sp_corpo: 0 };
    fixture.effects = [];
    fixture.update.mockReset().mockResolvedValue(undefined);
    fixture.create.mockReset().mockResolvedValue(undefined);
  });

  it("lists only the implants allowed in the region, with blocked ones disabled", () => {
    render(<CprShop sheetId="sheet" />);
    const dialog = openRegion("Braço esquerdo");
    expect(within(dialog).getByRole("button", { name: "Instalar Ciberbraço" })).toBeEnabled();
    expect(within(dialog).getByRole("button", { name: "Instalar Soco Inglês Embutido" })).toBeDisabled();
    expect(within(dialog).getAllByText("Instale Ciberbraço primeiro").length).toBeGreaterThan(0);
    expect(within(dialog).queryByText("Kerenzikov")).toBeNull();
    expect(within(dialog).queryByText("Ciberolho")).toBeNull();
  });

  it("installs Ciberbraço in the left arm, charging Humanity and eurodólares", async () => {
    const cyberarm = { cost: 500 };
    render(<CprShop sheetId="sheet" />);
    const dialog = openRegion("Braço esquerdo");
    fireEvent.click(within(dialog).getByRole("button", { name: "Instalar Ciberbraço" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar instalação" }));
    await waitFor(() => expect(fixture.update).toHaveBeenCalledTimes(1));
    const [type, id, changes] = fixture.update.mock.calls[0] as [string, string, Array<{ path: string[]; value: Record<string, unknown> }>];
    expect(type).toBe("character_sheets");
    expect(id).toBe("sheet");
    const written = changes.find((change) => change.path[0] === "values")!.value;
    expect(written.implantes).toEqual(["Ciberbraço @ braco_esq"]);
    // 2d6 loses between 2 and 12 points.
    expect(60 - (written.humanidade as number)).toBeGreaterThanOrEqual(2);
    expect(60 - (written.humanidade as number)).toBeLessThanOrEqual(12);
    expect(written.eurodolares).toBe(5000 - cyberarm.cost);
    expect(changes.some((change) => change.path[0] === "effects")).toBe(true);
  });

  it("sets cor_implantes when Músculo Enxertado is installed", async () => {
    render(<CprShop sheetId="sheet" />);
    const dialog = openRegion("Corpo interno");
    fireEvent.click(within(dialog).getByRole("button", { name: "Instalar Músculo Enxertado e Ossos Reforçados" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar instalação" }));
    await waitFor(() => expect(fixture.update).toHaveBeenCalled());
    const changes = fixture.update.mock.calls[0]![2] as Array<{ path: string[]; value: Record<string, unknown> }>;
    expect(changes.find((change) => change.path[0] === "values")!.value.cor_implantes).toBe(2);
  });

  it("refuses an install when the sheet cannot pay", async () => {
    fixture.values.eurodolares = 100;
    render(<CprShop sheetId="sheet" />);
    const dialog = openRegion("Braço esquerdo");
    fireEvent.click(within(dialog).getByRole("button", { name: "Instalar Ciberbraço" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar instalação" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Faltam 400 eb");
    expect(fixture.update).not.toHaveBeenCalled();
  });

  it("buys a weapon as a weapon inventory item and deducts its price", async () => {
    render(<CprShop sheetId="sheet" />);
    fireEvent.click(screen.getByRole("tab", { name: /Armas e armaduras/ }));
    fireEvent.click(screen.getByRole("button", { name: "Comprar Pistola pesada" }));
    await waitFor(() => expect(fixture.create).toHaveBeenCalledWith(
      "character_inventory",
      expect.objectContaining({ name: "Pistola pesada", category: "weapon", quantity: 1, sheet_id: "sheet", acquired: true, equipped: false }),
      { dependsOnEntities: [["character_sheets", "sheet"]] },
    ));
    await waitFor(() => expect(fixture.update).toHaveBeenCalledWith("character_sheets", "sheet",
      [{ path: ["values"], value: expect.objectContaining({ eurodolares: 4900 }) }]));
  });
});
