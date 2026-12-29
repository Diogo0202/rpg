import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DicePanel } from "./DicePanel";
import { NexusContext, type NexusContextValue } from "@/lib/nexus/context";

const prefs = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
const api = vi.hoisted(() => ({ fetch: vi.fn(), auth: vi.fn(), token: vi.fn() }));

vi.mock("@/lib/nexus/prefs", () => ({ prefGet: prefs.get, prefSet: prefs.set }));
vi.mock("@/lib/nexus/auth", () => ({ getSupabaseAuth: api.auth, accessTokenProvider: api.token }));
vi.mock("@/lib/nexus/v5-sheet-probability", () => ({ fetchSheetProbabilities: api.fetch }));

describe("DicePanel", () => {
  afterEach(() => vi.unstubAllEnvs());
  beforeEach(() => {
    prefs.get.mockReset().mockResolvedValue([]);
    prefs.set.mockReset().mockResolvedValue(undefined);
    api.fetch.mockReset();
    api.auth.mockReset().mockReturnValue({});
    api.token.mockReset().mockReturnValue(vi.fn().mockResolvedValue("jwt"));
  });

  it("validates a dice expression and saves a successful local roll", async () => {
    render(<DicePanel />);
    await screen.findByText("Nenhuma rolagem neste aparelho.");

    fireEvent.change(screen.getByLabelText(/Expressão/), { target: { value: "2d6+" } });
    fireEvent.click(screen.getByRole("button", { name: "Rolar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Use apenas termos NdM");
    expect(prefs.set).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Expressão/), { target: { value: "2d6" } });
    fireEvent.change(screen.getByLabelText(/Rótulo opcional/), { target: { value: "Ataque" } });
    fireEvent.click(screen.getByRole("button", { name: "Rolar" }));

    await waitFor(() =>
      expect(prefs.set).toHaveBeenCalledWith(
        "dice-roll-history-v1",
        expect.arrayContaining([
          expect.objectContaining({
            label: "Ataque",
            expression: "2d6",
            terms: expect.any(Array),
            total: expect.any(Number),
          }),
        ]),
      ),
    );
    await waitFor(() => expect(document.querySelector("ol")?.textContent).toContain("Ataque"));
    expect(screen.getByTestId("dice-stage-live")).toHaveTextContent(/Ataque: Total \d+/);
    expect(await screen.findByRole("status")).toHaveTextContent("Rolagem local registrada");
  });

  it("keeps V5 pools labeled local and rejects a hunger count above the pool", async () => {
    render(<DicePanel />);
    await screen.findByText("Nenhuma rolagem neste aparelho.");
    fireEvent.click(screen.getByRole("tab", { name: "Parada V5 local" }));
    fireEvent.change(screen.getByLabelText("Dados na parada"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText("Dados de fome"), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: "Rolar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Dados de fome não podem exceder a parada",
    );
    expect(prefs.set).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Dados de fome"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Rolar" }));
    await waitFor(() => expect(prefs.set).toHaveBeenCalled());
    const saved = prefs.set.mock.calls.at(-1)?.[1] as {
      label?: string;
      pool?: { successes: number };
    }[];
    expect(saved[0]).toMatchObject({ label: "V5 local", pool: { successes: expect.any(Number) } });
    expect(document.querySelector("ol")?.textContent).toContain("sucessos");
  });

  it("shows V5 chances before rolling and updates them with the pool", async () => {
    render(<DicePanel />);
    fireEvent.click(screen.getByRole("tab", { name: "Parada V5 local" }));
    const probability = screen.getByLabelText("Probabilidades V5 locais");
    expect(probability).toHaveTextContent("Risco antes da rolagem");
    expect(probability).toHaveTextContent("Sem Vontade");
    expect(probability).toHaveTextContent("Com Vontade, até 3 dados");

    fireEvent.change(screen.getByLabelText("Dados na parada"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("Dados de fome"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Dificuldade da ação"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Dados comuns para Vontade"), {
      target: { value: "1" },
    });
    expect(probability).toHaveTextContent("75.0%");
    expect(probability).toHaveTextContent("87.5%");
    expect(prefs.set).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Dados de fome"), { target: { value: "3" } });
    expect(probability).toHaveTextContent("Informe parada de 0 a 30");
    expect(probability).not.toHaveTextContent("75.0%");
  });

  it("shows server conditions for a selected connected sheet", async () => {
    vi.stubEnv("VITE_NEXUS_API_URL", "http://localhost:8000");
    api.fetch.mockResolvedValue({
      without_reroll: { success: 0.4, messy_critical: 0.05, bestial_failure: 0.2 },
      with_reroll: { success: 0.6, messy_critical: 0.08, bestial_failure: 0.1 },
      reroll_limit: 3,
      hunger_dice: 2,
      modifier_preview: {
        base_pool: 5,
        adjusted_pool: 3,
        total_delta: -2,
        applied: [{ id: "condition", label: "Paranoia", delta: -2 }],
      },
    });
    const sheet = {
      type: "character_sheets",
      id: "10000000-0000-4000-8000-000000000001",
      version: 1,
      data: {
        name: "Mara",
        system_key: "vampire-v5",
        template_name: "V5",
        template_version: 1,
        values: { fome: 2 },
        effects: [],
      },
      pending: true,
      conflict: false,
    };
    const context = {
      mode: "connected",
      user: { id: "user-1", email: null },
      list: () => [sheet],
    } as unknown as NexusContextValue;
    const view = render(
      <NexusContext.Provider value={context}>
        <DicePanel />
      </NexusContext.Provider>,
    );
    fireEvent.click(screen.getByRole("tab", { name: "Parada V5 local" }));
    fireEvent.change(screen.getByLabelText("Ficha V5 conectada"), { target: { value: sheet.id } });
    expect(screen.getByLabelText("Dados de fome")).toHaveValue(2);
    expect(screen.getByText(/última versão confirmada/)).toBeInTheDocument();
    await waitFor(() =>
      expect(api.fetch).toHaveBeenCalledWith(
        expect.objectContaining({
          sheetId: sheet.id,
          pool: 5,
          difficulty: 3,
          willpowerDice: 3,
          contextTags: [],
        }),
      ),
    );
    expect(await screen.findByText("Paranoia: -2 dado(s)")).toBeInTheDocument();
    expect(screen.getByLabelText("Probabilidades da ficha no servidor")).toHaveTextContent("40.0%");
    expect(screen.getByRole("button", { name: "Rolar sem condições (local)" })).toBeInTheDocument();
    expect(
      screen.getByText(/não aplica as condições calculadas pelo servidor/),
    ).toBeInTheDocument();

    view.rerender(
      <NexusContext.Provider
        value={
          {
            ...context,
            list: () => [{ ...sheet, version: 2, pending: false }],
          } as NexusContextValue
        }
      >
        <DicePanel />
      </NexusContext.Provider>,
    );
    await waitFor(() => expect(api.fetch).toHaveBeenCalledTimes(2));
    expect(screen.queryByText(/última versão confirmada/)).not.toBeInTheDocument();
  });

  const hero = {
    id: "mm-1",
    version: 1,
    data: {
      name: "Herói",
      values: {
        sistema: "Mutantes & Malfeitores", agilidade: 3, aum_agilidade: 1, per_acrobacia: 4, outros_per_acrobacia: 2,
        vigor: 6, outros_resistencia: 3, dano_penalidade: 2, ataque_1_nome: "Rajada", ataque_1_bonus: 9, ataque_1_efeito: 10,
      },
    },
  };
  const other = { id: "x", data: { name: "Outra", values: { sistema: "Vampiro" } } };
  const renderMm = () => {
    const context = { mode: "local", user: null, list: () => [hero, other] } as unknown as NexusContextValue;
    render(
      <NexusContext.Provider value={context}>
        <DicePanel />
      </NexusContext.Provider>,
    );
    fireEvent.click(screen.getByRole("tab", { name: "d20 M&M" }));
  };
  const choose = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

  it("preenche teste e resistência de M&M com os totais da ficha, sem conexão", () => {
    renderMm();
    expect(screen.queryByRole("option", { name: "Outra" })).not.toBeInTheDocument();
    choose("Ficha M&M", "mm-1");
    choose("Característica da ficha", "acrobacia");
    expect(screen.getByLabelText("Bônus")).toHaveValue(10);
    choose("Ação", "resistance");
    choose("Defesa da ficha", "resistencia");
    expect(screen.getByLabelText("Bônus")).toHaveValue(9);
    expect(screen.getByLabelText("Penalidade de dano")).toHaveValue(2);
  });

  it("leva graduação e crítico do ataque ao salvamento sem somar 5 duas vezes", async () => {
    vi.spyOn(crypto, "getRandomValues").mockImplementation((array) => {
      (array as Uint32Array)[0] = 19;
      return array;
    });
    renderMm();
    choose("Ficha M&M", "mm-1");
    choose("Ação", "attack");
    choose("Ataque da ficha", "ataque_1");
    expect(screen.getByLabelText("Bônus de ataque")).toHaveValue(9);
    fireEvent.click(screen.getByRole("button", { name: "Rolar" }));
    expect(screen.getByTestId("dice-stage-live")).toHaveTextContent("Salvamento do alvo: CD 30");
    fireEvent.click(screen.getByRole("button", { name: "Preparar salvamento do alvo" }));
    expect(screen.getByLabelText("Graduação do efeito")).toHaveValue(10);
    expect(screen.getByLabelText("Sofreu acerto crítico (CD +5)")).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Rolar" }));
    expect(screen.getByTestId("dice-stage-live")).toHaveTextContent("contra CD 30");
    await waitFor(() => expect(prefs.set).toHaveBeenCalled());
    vi.restoreAllMocks();
  });

  it("rolls a Shadowlords test with the sheet prefill and hides the Curse until the failure is accepted", async () => {
    // Every d6 comes up 1.
    const random = vi.spyOn(crypto, "getRandomValues").mockImplementation((buffer) => {
      (buffer as Uint32Array)[0] = 0;
      return buffer;
    });
    const sheet = {
      id: "s1",
      version: 1,
      data: {
        name: "Ayla",
        system_key: "shadowlords",
        values: {
          sistema: "Shadowlords",
          forca: 16,
          mod_xp_forca: 0,
          maldicao_forca: 0,
          habilidades: ["Luta"],
          pv_dado: 8,
          pv_xp: 0,
          pv_perdidos: 0,
          agilidade: 9,
          saude: 9,
          inteligencia: 9,
          sabedoria: 9,
          personalidade: 9,
          mod_xp_agilidade: 0,
          mod_xp_saude: 0,
          mod_xp_inteligencia: 0,
          mod_xp_sabedoria: 0,
          mod_xp_personalidade: 0,
          maldicao_agilidade: 0,
          maldicao_saude: 0,
          maldicao_inteligencia: 0,
          maldicao_sabedoria: 0,
          maldicao_personalidade: 0,
        },
      },
    };
    const nexus = {
      mode: "local",
      list: (type: string) => (type === "character_sheets" ? [sheet] : []),
    } as unknown as NexusContextValue;
    render(
      <NexusContext.Provider value={nexus}>
        <DicePanel />
      </NexusContext.Provider>,
    );
    await screen.findByText("Nenhuma rolagem neste aparelho.");
    fireEvent.click(screen.getByRole("tab", { name: "3d6 Shadowlords" }));
    fireEvent.change(screen.getByLabelText("Ficha Shadowlords"), { target: { value: "s1" } });
    fireEvent.change(screen.getByLabelText("Atributo da ficha"), { target: { value: "forca" } });
    fireEvent.change(screen.getByLabelText("Habilidade da ficha"), { target: { value: "Luta" } });
    expect(screen.getByLabelText("Modificador (-6 a 10)")).toHaveValue(2);
    expect(screen.getByLabelText("Habilidade apropriada (+1)")).toBeChecked();

    fireEvent.change(screen.getByLabelText("Tipo de rolagem"), { target: { value: "spell" } });
    fireEvent.click(screen.getByRole("button", { name: "Rolar" }));
    const after = await screen.findByLabelText("Depois da rolagem");
    // 3 + 2 + 1 = 6 against 13; PV = 8 + 2 from Força.
    expect(after).toHaveTextContent("Faltam 7. Gaste 7 PV para passar. PV atual: 10.");
    expect(after).not.toHaveTextContent("Maldição 11");
    fireEvent.click(screen.getByRole("button", { name: "Aceitar a falha e ver a Maldição" }));
    expect(after).toHaveTextContent("Maldição 11:");

    fireEvent.change(screen.getByLabelText("Tipo de rolagem"), { target: { value: "yes_no" } });
    fireEvent.click(screen.getByRole("button", { name: "Rolar" }));
    expect(await screen.findByTestId("dice-stage-live")).toHaveTextContent(
      "Oráculo Sim ou Não: Sim.",
    );
    fireEvent.change(screen.getByLabelText("Tipo de rolagem"), { target: { value: "test" } });
    fireEvent.change(screen.getByLabelText("Dados de dano (d6)"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Rolar" }));
    const attack = screen.getByLabelText("Depois da rolagem");
    await waitFor(() => expect(attack).toHaveTextContent("Dano se gastar os PV: 2"));
    fireEvent.click(screen.getByRole("button", { name: "Gastei 7 PV" }));
    expect(attack).toHaveTextContent("Sucesso com 7 PV.");
    expect(attack).toHaveTextContent("Dano: 2");
    random.mockRestore();
  });
});
