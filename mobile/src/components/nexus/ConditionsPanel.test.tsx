import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STALE_RECORD } from "@/lib/nexus/live-draft";
import type { SheetData } from "@/lib/nexus/sheets";
import type { Entity } from "@/lib/nexus/store";
import { ConditionsPanel } from "./ConditionsPanel";

const env = vi.hoisted(() => ({ update: vi.fn(), mode: "connected", fields: ["effects"] as string[], error: vi.fn() }));
vi.mock("@/lib/nexus/store", () => ({
  useNexus: () => ({ update: env.update, mode: env.mode, capabilities: { entity_fields: { character_sheets: env.fields } } }),
}));
vi.mock("sonner", () => ({ toast: { error: env.error } }));
vi.mock("../../../../shared/state-fx/loop.ts", () => ({ mountFx: () => () => undefined }));

const cego = { id: "e1", label: "Cego", delta: -2, enabled: true, applies_to_tags: ["mira"], exempt_tags: [], remaining_scenes: 2, source_note: "p. 9" };
const sheet = (effects: unknown) => ({ id: "s1", type: "character_sheets", version: 1, pending: false, conflict: false,
  data: { name: "Lia", system_key: null, values: {}, effects } }) as unknown as Entity<SheetData>;
const sent = () => env.update.mock.calls.at(-1)![2][0];

beforeEach(() => { env.update.mockReset().mockResolvedValue(true); env.error.mockReset(); env.mode = "connected"; env.fields = ["effects"]; });
afterEach(cleanup);

describe("ConditionsPanel", () => {
  it("marca uma condição e grava a lista inteira", async () => {
    render(<ConditionsPanel sheet={sheet([cego])} />);
    fireEvent.change(screen.getByLabelText(/Nome da condição/), { target: { value: "Surdo" } });
    fireEvent.click(screen.getByRole("button", { name: "Marcar condição" }));
    await waitFor(() => expect(env.update).toHaveBeenCalledWith("character_sheets", "s1", expect.any(Array)));
    expect(sent().path).toEqual(["effects"]);
    expect(sent().from).toEqual([cego]);
    expect(sent().value).toEqual([cego, expect.objectContaining({ label: "Surdo", delta: 0, enabled: true, remaining_scenes: null })]);
    await waitFor(() => expect(screen.getByLabelText(/Nome da condição/)).toHaveValue(""));
  });

  it("desliga, encerra cena e remove sem perder as etiquetas", async () => {
    render(<ConditionsPanel sheet={sheet([cego])} />);
    fireEvent.click(screen.getByRole("checkbox"));
    await waitFor(() => expect(sent().value).toEqual([{ ...cego, enabled: false }]));
    await waitFor(() => expect(screen.getByRole("button", { name: "Encerrar uma cena" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Encerrar uma cena" }));
    await waitFor(() => expect(sent().value).toEqual([{ ...cego, remaining_scenes: 1 }]));
    await waitFor(() => expect(screen.getByRole("button", { name: "Remover Cego" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Remover Cego" }));
    await waitFor(() => expect(sent().value).toEqual([]));
  });

  it("fica travado quando o servidor não recebe condições, e livre no modo local", () => {
    env.fields = ["values"];
    const view = render(<ConditionsPanel sheet={sheet([cego])} />);
    expect(screen.getByRole("status")).toHaveTextContent(/ainda não recebe/);
    expect(screen.getByRole("checkbox")).toBeDisabled();
    env.mode = "local";
    view.rerender(<ConditionsPanel sheet={sheet([cego])} />);
    expect(screen.getByRole("checkbox")).toBeEnabled();
  });

  it("mostra o erro e mantém o texto quando a gravação falha", async () => {
    env.update.mockRejectedValue(new Error("Armazenamento local indisponível."));
    render(<ConditionsPanel sheet={sheet([])} />);
    fireEvent.change(screen.getByLabelText(/Nome da condição/), { target: { value: "Surdo" } });
    fireEvent.click(screen.getByRole("button", { name: "Marcar condição" }));
    await waitFor(() => expect(env.error).toHaveBeenCalledWith("Armazenamento local indisponível."));
    expect(screen.getByLabelText(/Nome da condição/)).toHaveValue("Surdo");
  });

  it("avisa quando a lista mudou em outra tela, sem gravar por cima", async () => {
    env.update.mockRejectedValue(new Error(STALE_RECORD));
    render(<ConditionsPanel sheet={sheet([cego])} />);
    fireEvent.click(screen.getByRole("button", { name: "Remover Cego" }));
    await waitFor(() => expect(env.error).toHaveBeenCalledWith(expect.stringMatching(/mudaram em outra tela/)));
  });

  it("edita a condição gravada sem os campos opcionais e manda a lista original como base", async () => {
    const short = { id: "a", label: "Cego", delta: 0 };
    render(<ConditionsPanel sheet={sheet([short])} />);
    fireEvent.click(screen.getByRole("checkbox"));
    await waitFor(() => expect(sent().from).toEqual([short]));
    expect(sent().value).toEqual([expect.objectContaining({ ...short, enabled: false })]);
  });

  it("não edita uma lista que não entende", () => {
    render(<ConditionsPanel sheet={sheet([{ label: "x" }])} />);
    expect(screen.getByRole("status")).toHaveTextContent(/versão web/);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
