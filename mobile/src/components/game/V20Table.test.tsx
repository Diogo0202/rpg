import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { GameApiError, type GameRequest } from "@/lib/game/api";
import { GameActionQueue, makeQueuedAction, memoryStorage } from "@/lib/game/action-queue";
import { V20Table } from "./V20Table";
import { V20_STARTER } from "../../../../shared/v20/starter";

const sheet = { id: "test-sheet", name: "Joana", version: 1, values: V20_STARTER.values };

function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

describe("Mesa V20", () => {
  it("manda acordar com a identificação da noite", async () => {
    const post = vi.fn().mockResolvedValue({ state: "active" });
    render(<V20Table sheet={sheet} post={post} />);
    change("Ação", "acordar");
    change("Turno", "noite-3");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar ação" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith(
      "/api/v1/system-rolls/vampire-v20/sheets/test-sheet/actions",
      expect.objectContaining({ action: "acordar", turn: "noite-3", operation_id: expect.any(String) }),
    ));
  });

  it("enfileira cura agravada com nota e turno sem rede", async () => {
    const queue = vi.fn().mockResolvedValue({ status: "queued" });
    render(<V20Table sheet={sheet} queue={queue} />);
    change("Ação", "cura");
    change("Tipo de dano", "agravado");
    change("Turno", "noite-4");
    change("Registro do narrador", "Repousou a noite toda.");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar ação" }));
    await waitFor(() => expect(queue).toHaveBeenCalledWith(
      "/api/v1/system-rolls/vampire-v20/sheets/test-sheet/actions", "Curar ferimentos",
      { action: "cura", turn: "noite-4", kind: "agravado", amount: 1, note: "Repousou a noite toda." },
    ));
    expect(screen.getByRole("status").textContent).toContain("na fila");
  });

  it("despacha o gasto V20 após perda de rede com o mesmo identificador", async () => {
    const storage = memoryStorage();
    const queue = new GameActionQueue(storage);
    const sheetId = "22222222-2222-4222-8222-222222222222";
    const operationId = "00000000-0000-4000-8000-000000000042";
    const path = "/api/v1/system-rolls/vampire-v20/sheets/" + sheetId + "/actions";
    const payment = { action: "sangue", turn: "noite-4", amount: 1 };
    await queue.enqueue(makeQueuedAction({ sheetId, label: "Gastar sangue", path, body: payment, operationId, now: 1 }));
    const offline: GameRequest = vi.fn(async () => { throw new GameApiError("Sem conexão", 0); });
    expect((await queue.flush(offline)).remaining).toHaveLength(1);

    const reopened = new GameActionQueue(storage);
    const reconnected: GameRequest = vi.fn(async () => ({ state: "active" }));
    const sent = await reopened.flush(reconnected);
    expect(reconnected).toHaveBeenCalledExactlyOnceWith("POST", path, { ...payment, operation_id: operationId });
    expect(sent.remaining).toEqual([]);
    await reopened.flush(reconnected);
    expect(reconnected).toHaveBeenCalledTimes(1);
  });

  it("reabre o torpor e permite ao narrador registrar o despertar", async () => {
    const readState = vi.fn().mockResolvedValue({ state: "torpor" });
    const post = vi.fn().mockResolvedValue({ state: "active" });
    render(<V20Table sheet={sheet} readState={readState} post={post} narrator />);
    await screen.findByText("Em torpor");
    change("Ação", "despertar");
    change("Registro do narrador", "A cena permite despertar.");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar ação" }));
    await waitFor(() => expect(screen.queryByText("Em torpor")).toBeNull());
  });

  it("envia outro personagem, noite e nota ao registrar laço", async () => {
    const post = vi.fn().mockResolvedValue({ state: "active", blood_bond: 2 });
    render(<V20Table sheet={sheet} post={post} narrator />);
    change("Ação", "laco_sangue");
    change("Turno", "noite-2");
    change("Outro personagem", "Lia");
    change("Registro do narrador", "Registrado nesta cena.");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar ação" }));
    await waitFor(() => expect(post.mock.calls[0][1]).toMatchObject({ action: "laco_sangue", turn: "noite-2", subject: "Lia" }));
    expect(screen.getByRole("status").textContent).toContain("grau 2");
  });

  it("envia a decisão de geração para diablerie", async () => {
    const post = vi.fn().mockResolvedValue({ state: "active", generation_before: 12, generation_after: 11, generation_applied: true });
    render(<V20Table sheet={sheet} post={post} narrator />);
    change("Ação", "diablerie");
    change("Outro personagem", "Lia");
    change("Registro do narrador", "Registrado nesta cena.");
    change("Geração da vítima", "10");
    change("Geração resultante", "11");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar ação" }));
    await waitFor(() => expect(post.mock.calls[0][1]).toMatchObject({ action: "diablerie", subject: "Lia", victim_generation: 10, target_generation: 11 }));
    expect(screen.getByRole("status").textContent).toContain("12 → 11");
  });
});
