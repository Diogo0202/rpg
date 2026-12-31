import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SYSTEM_STARTERS } from "../../../shared/rules/system-starters";
import { V5_CONVICTION_RULE } from "../../../shared/rules/v5-creation-data";
import { Route } from "./fichas.nova";

const state = vi.hoisted(() => ({ create: vi.fn(async () => "id"), rows: [] as unknown[] }));
vi.mock("@/lib/nexus/store", () => ({
  useNexus: () => ({ ready: true, error: null, mode: "connected", accountId: "account", campaignId: "campaign", create: state.create, list: () => state.rows }),
}));
vi.mock("@/lib/nexus/portrait-store", () => ({ storePortrait: vi.fn(async () => undefined), deletePortrait: vi.fn(async () => undefined) }));
vi.mock("../../../frontend/lib/portrait-prepare", () => ({ preparePortrait: async () => new Blob(["foto"]) }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => ({ options }), useNavigate: () => vi.fn() }));

describe("criação V5 sem Convicção", () => {
  it("para na etapa da história com a mensagem da regra", async () => {
    const starter = SYSTEM_STARTERS.find((item) => item.id === "vampire-v5")!;
    // Só os campos e a regra que interessam; a regra entra aqui enquanto o modelo base não a carrega.
    const schema = {
      ...starter.template,
      fields: starter.template.fields.filter((field) => field.id === "nome" || /^(conviccao|pedra_toque)_/.test(field.id)),
      creation_rules: [V5_CONVICTION_RULE],
    };
    state.rows = [{ id: "modelo", data: { status: "approved", name: starter.template.name, version: starter.template.version, schema } }];
    const Component = Route.options.component!;
    render(<Component />);
    fireEvent.click(screen.getByRole("button", { name: new RegExp(starter.template.name.slice(0, 12)) }));
    fireEvent.change(screen.getByRole("textbox", { name: /Nome/ }), { target: { value: "Ana" } });
    fireEvent.click(screen.getByRole("button", { name: /Revis/ }));
    expect(await screen.findByText("Convicções: preencha ao menos 1.")).toBeTruthy();
    expect(screen.getByRole("textbox", { name: /Convicção 1/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Criar personagem" })).toBeNull();
  });
});
