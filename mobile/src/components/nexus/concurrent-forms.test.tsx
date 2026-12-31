import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InventoryEditor } from "./InventoryEditor";
import { WorldPanel } from "./WorldPanel";
import { MusicPanel } from "./more/MusicPanel";

const nexus = vi.hoisted(() => ({ records: {} as Record<string, { id: string; data: Record<string, unknown> }[]>, update: vi.fn() }));
vi.mock("@/lib/nexus/store", () => ({
  useNexus: () => ({ list: (type: string) => nexus.records[type] ?? [], get: () => undefined, create: vi.fn(), update: nexus.update, remove: vi.fn(), mode: "connected" }),
}));
vi.mock("./MapPanel", () => ({ MapPanel: () => null }));

type Sent = { path: string[]; value: unknown }[];
const valueOf = (field: string) => (nexus.update.mock.calls[0]![2] as Sent).find((set) => set.path[0] === field)!.value;
const save = async (name: string) => { fireEvent.click(screen.getByRole("button", { name })); await waitFor(() => expect(nexus.update).toHaveBeenCalled()); };

const forms = [
  {
    title: "entidade", node: () => <WorldPanel />, type: "world_entities",
    record: { kind: "npc", name: "Guia", description: "velha", tags: ["rio"] },
    open: "Editar", submit: "Guardar entidade", field: "Descrição", key: "description", other: "Nome", otherKey: "name",
  },
  {
    title: "item", node: () => <InventoryEditor sheetId="ficha" />, type: "character_inventory",
    record: { sheet_id: "ficha", name: "Corda", category: "equipment", quantity: 1, resource_cost: 0, damage_bonus: 0, protection: 0, notes: "velha", acquired: true, equipped: false, sort_order: 0 },
    open: "Editar Corda", submit: "Salvar item", field: "Observações", key: "notes", other: "Nome do item", otherKey: "name",
  },
  {
    title: "link de música", node: () => <MusicPanel />, type: "music_links",
    record: { title: "Tema", url: "https://open.spotify.com/track/abc123" },
    open: "Editar", submit: "Salvar edição", field: "Título", key: "title", other: "Link Spotify", otherKey: "url",
  },
];

describe.each(forms)("formulário de $title aberto durante a sincronização", (form) => {
  const remote = (changes: Record<string, unknown>) => { nexus.records[form.type] = [{ id: "um", data: { ...form.record, ...changes } }]; };
  const theirs = form.otherKey === "url" ? "https://open.spotify.com/track/novo456" : "Nome novo";
  beforeEach(() => { nexus.records = {}; remote({}); nexus.update.mockReset().mockResolvedValue(true); });
  const openForm = () => {
    const view = render(form.node());
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${form.open}`) }));
    return view;
  };

  it("mantém o valor novo do campo que não foi tocado aqui", async () => {
    const view = openForm();
    fireEvent.change(screen.getByLabelText(form.field), { target: { value: "minha" } });
    remote({ [form.otherKey]: theirs });
    view.rerender(form.node());
    expect(screen.getByLabelText(form.other)).toHaveValue(theirs);
    await save(form.submit);
    expect(valueOf(form.otherKey)).toBe(theirs);
    expect(valueOf(form.key)).toBe("minha");
  });

  it("mostra os dois valores quando o mesmo campo mudou dos dois lados", async () => {
    const view = openForm();
    fireEvent.change(screen.getByLabelText(form.field), { target: { value: "minha" } });
    remote({ [form.key]: "deles" });
    view.rerender(form.node());
    expect(screen.getByLabelText(form.field)).toHaveValue("minha");
    expect(screen.getByRole("alert")).toHaveTextContent("minha");
    expect(screen.getByRole("alert")).toHaveTextContent("deles");
    fireEvent.click(screen.getByRole("button", { name: form.submit }));
    expect(nexus.update).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: `Manter o meu em ${form.field}` }));
    await save(form.submit);
    expect(valueOf(form.key)).toBe("minha");
  });
});

it("item aberto no celular leva o perfil de companheiro editado no site durante a edição", async () => {
  const item = { sheet_id: "ficha", name: "Pônei", category: "mount", quantity: 1, resource_cost: 0, damage_bonus: 0, protection: 0, notes: "", acquired: true, equipped: false, sort_order: 0 };
  nexus.records = { character_inventory: [{ id: "um", data: { ...item, companion: { health: 3 } } }] };
  nexus.update.mockReset().mockResolvedValue(true);
  const view = render(<InventoryEditor sheetId="ficha" />);
  fireEvent.click(screen.getByRole("button", { name: "Editar Pônei" }));
  fireEvent.change(screen.getByLabelText("Observações"), { target: { value: "minha" } });
  nexus.records = { character_inventory: [{ id: "um", data: { ...item, companion: { health: 5 } } }] };
  view.rerender(<InventoryEditor sheetId="ficha" />);
  await save("Salvar item");
  expect(valueOf("companion")).toEqual({ health: 5 });
  expect(valueOf("notes")).toBe("minha");
});
