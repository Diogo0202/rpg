import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SYSTEM_STARTERS } from "../../../../shared/rules/system-starters";
import type { GameRequest } from "@/lib/game/api";
import { ExperienceTablePanel } from "./ExperienceTablePanel";
import type { TableApi } from "./useTableApi";

const SHEET = "22222222-2222-4222-8222-222222222222";
const starter = SYSTEM_STARTERS.find((item) => item.id === "shadowlords")!;

describe("compra de XP de Shadowlords no mobile", () => {
  it("pede o custo ao servidor e confirma a compra com versão e operação", async () => {
    const calls: [string, string, Record<string, unknown> | undefined][] = [];
    const request = vi.fn(async (method: string, path: string, body?: Record<string, unknown>) => {
      calls.push([method, path, body]);
      if (method === "GET") return [];
      if (path.endsWith("/quote")) return { cost: 3, from_level: 0, to_level: 1, label: "Nova habilidade", xp_available: 20, requires_approval: false };
      return { advance: { status: "applied", cost: 3 } };
    });
    const refreshSheet = vi.fn();
    const api = {
      request: request as unknown as GameRequest, unavailable: "", online: true, queued: [], narrator: false, viewerId: "me", refreshSheet,
    } as unknown as TableApi;
    const template = { ...starter.template, system_key: "shadowlords" };
    render(<ExperienceTablePanel api={api} sheet={{ id: SHEET, name: "Kheng", version: 4, template, values: { ...starter.values, experiencia: 20, habilidades: [] } }} />);

    const trait = screen.getByLabelText("Traço") as HTMLSelectElement;
    const option = [...trait.options].find((item) => item.value === "habilidades")!;
    fireEvent.change(trait, { target: { value: option.value } });
    fireEvent.change(screen.getByLabelText("Nome do item"), { target: { value: "Cura" } });
    fireEvent.click(screen.getByRole("button", { name: "Ver custo no servidor" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar compra" }));

    await waitFor(() => expect(refreshSheet).toHaveBeenCalled());
    const posts = calls.filter(([method]) => method === "POST");
    expect(posts.map(([, path]) => path)).toEqual([`/api/v1/sheets/${SHEET}/advances/quote`, `/api/v1/sheets/${SHEET}/advances`]);
    expect(posts[0]![2]).toMatchObject({ trait: "habilidades", item_name: "Cura" });
    expect(posts[1]![2]).toMatchObject({ trait: "habilidades", item_name: "Cura", expected_version: 4, operation_id: expect.any(String) });
    expect(screen.getByText(/comprado por 3 XP/)).toBeInTheDocument();
  });
});
