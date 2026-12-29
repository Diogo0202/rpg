import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SYSTEM_STARTERS } from "../../../shared/rules/system-starters";
import { Route } from "./fichas.nova";

const state = vi.hoisted(() => ({
  create: vi.fn(async (_type: string, _data: unknown, opts?: { id?: string }) => opts?.id ?? ""),
  store: vi.fn(async () => undefined),
  remove: vi.fn(async () => undefined),
}));
vi.mock("@/lib/nexus/store", () => ({
  useNexus: () => ({
    ready: true,
    error: null,
    mode: "local",
    accountId: "account",
    campaignId: "campaign",
    create: state.create,
    list: () => [],
  }),
}));
vi.mock("@/lib/nexus/portrait-store", () => ({
  storePortrait: state.store,
  deletePortrait: state.remove,
}));
vi.mock("../../../frontend/lib/portrait-prepare", () => ({
  preparePortrait: async () => new Blob(["foto"]),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  useNavigate: () => vi.fn(),
}));

describe("foto obrigatória no assistente", () => {
  it("blocks without a photo, then stores it before creating the sheet under the same id", async () => {
    const base = SYSTEM_STARTERS.find((item) => item.id === "hunter")!;
    const template = {
      ...base.template,
      fields: base.template.fields.filter((field) => field.id === "nome"),
      creation_rules: [],
    };
    vi.spyOn(SYSTEM_STARTERS, "map").mockReturnValue([
      { ...base, template, values: { nome: "Ana" }, templateId: null, systemKey: "custom" },
    ]);
    const Component = Route.options.component!;
    render(<Component />);
    fireEvent.click(screen.getByRole("button", { name: /Caçador/ }));
    fireEvent.click(screen.getByRole("button", { name: /Revis/ }));
    fireEvent.click(screen.getByRole("button", { name: "Criar personagem" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Envie a foto do personagem");
    expect(state.create).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Foto do personagem (obrigatória)"), {
      target: { files: [new File(["x"], "a.png", { type: "image/png" })] },
    });
    await screen.findByText("Foto pronta.");
    state.create.mockRejectedValueOnce(new Error("sem espaço"));
    fireEvent.click(screen.getByRole("button", { name: "Criar personagem" }));
    await waitFor(() => expect(state.remove).toHaveBeenCalledTimes(1));
    fireEvent.click(await screen.findByRole("button", { name: "Criar personagem" }));
    await waitFor(() => expect(state.create).toHaveBeenCalledTimes(2));
    const [, , options] = state.create.mock.calls[1]!;
    expect(state.store).toHaveBeenLastCalledWith(
      { accountId: "account", campaignId: "campaign" },
      options!.id,
      expect.any(Blob),
    );
    expect(state.store.mock.invocationCallOrder[1]!).toBeLessThan(
      state.create.mock.invocationCallOrder[1]!,
    );
    vi.restoreAllMocks();
  });
});
