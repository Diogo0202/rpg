import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SYSTEM_STARTERS } from "../../../shared/rules/system-starters";
import { Route } from "./fichas.nova";

const state = vi.hoisted(() => ({
  create: vi.fn(async (_type: string, _data: unknown, opts?: { id?: string }) => opts?.id ?? "id"),
  rows: [] as unknown[],
}));
vi.mock("@/lib/nexus/store", () => ({
  useNexus: () => ({
    ready: true,
    error: null,
    mode: "connected",
    accountId: "account",
    campaignId: "campaign",
    create: state.create,
    list: () => state.rows,
  }),
}));
vi.mock("@/lib/nexus/portrait-store", () => ({
  storePortrait: vi.fn(async () => undefined),
  deletePortrait: vi.fn(async () => undefined),
}));
vi.mock("../../../frontend/lib/portrait-prepare", () => ({
  preparePortrait: async () => new Blob(["foto"]),
}));
// O construtor de O Um Anel tem fluxo próprio; aqui interessa o que a rota grava ao receber a ficha.
vi.mock("@/components/nexus/OneRingCharacterBuilder", () => ({
  OneRingCharacterBuilder: ({ onSave }: { onSave: (values: Record<string, unknown>) => Promise<void> }) => (
    <button onClick={() => void onSave({ nome: "Ana" })}>Salvar herói</button>
  ),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  useNavigate: () => vi.fn(),
}));

describe("a criação grava `sistema` sem ninguém digitar", () => {
  beforeEach(() => state.create.mockClear());

  it.each(SYSTEM_STARTERS.map((starter) => [starter.id, starter] as const))("%s", async (_id, starter) => {
    // Modelo como o banco devolve: só campos, sem valores iniciais; o resto do fluxo não interessa aqui.
    const schema = {
      ...starter.template,
      fields: starter.template.fields.filter((field) => field.id === "nome" || field.id === "sistema"),
      creation_rules: [],
    };
    state.rows = [{ id: "modelo", data: { status: "approved", name: starter.template.name, version: starter.template.version, schema } }];
    const Component = Route.options.component!;
    render(<Component />);
    fireEvent.click(screen.getByRole("button", { name: new RegExp(starter.template.name.slice(0, 12)) }));
    if (starter.template.rules_profile_version === 3) {
      fireEvent.click(screen.getByRole("button", { name: "Salvar herói" }));
    } else {
      fireEvent.change(screen.getByRole("textbox", { name: /Nome/ }), { target: { value: "Ana" } });
      fireEvent.change(screen.getByLabelText("Foto do personagem (obrigatória)"), {
        target: { files: [new File(["x"], "a.png", { type: "image/png" })] },
      });
      await screen.findByText("Foto pronta.");
      fireEvent.click(screen.getByRole("button", { name: /Revis/ }));
      fireEvent.click(screen.getByRole("button", { name: "Criar personagem" }));
    }
    await waitFor(() => expect(state.create).toHaveBeenCalled());
    const payload = state.create.mock.calls[0]![1] as { values: Record<string, unknown> };
    expect(payload.values.sistema).toBe(starter.label);
  });
});
