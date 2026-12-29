import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SHADOWLORDS_NAMES, SHADOWLORDS_OCCUPATIONS } from "../../../shared/rules/shadowlords-creation-data";
import { Route } from "./fichas.nova";

vi.mock("@/lib/nexus/store", () => ({
  useNexus: () => ({ ready: true, error: null, mode: "local", create: vi.fn(), list: () => [] }),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  useNavigate: () => vi.fn(),
}));

/** Todos os dados saem com a mesma face: 1 com tudo zero, 6 com tudo no máximo. */
function loadedDice(raw: number) {
  vi.spyOn(crypto, "getRandomValues").mockImplementation((array) => {
    (array as Uint32Array).fill(raw);
    return array;
  });
}

function start(system: RegExp) {
  const Component = Route.options.component!;
  render(<Component />);
  fireEvent.click(screen.getByRole("button", { name: system }));
}

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

afterEach(() => vi.restoreAllMocks());

describe("botão Rolar no assistente mobile", () => {
  it("preenche nome, atributos e ocupação com o que ela concede", () => {
    loadedDice(0);
    start(/^Shadowlords/);
    click("Rolar nome");
    expect(screen.getByDisplayValue(SHADOWLORDS_NAMES[0]!)).toBeInTheDocument();
    expect(screen.getByText(`d66 11: ${SHADOWLORDS_NAMES[0]}`)).toHaveAttribute("aria-live", "polite");

    click(/\d\. Atributos/);
    click("Rolar atributos (3d6)");
    expect(screen.getByText(/^Força 1\+1\+1 = 3, vira 9;/)).toHaveAttribute("aria-live", "polite");
    expect(screen.getByLabelText(/^Força/)).toHaveValue(9);

    click(/\d\. Habilidades/);
    click("Rolar ocupação");
    const occupation = SHADOWLORDS_OCCUPATIONS[0]!;
    expect(screen.getByLabelText(/^Ocupação/)).toHaveValue(occupation.name);
    for (const skill of occupation.skills) expect(screen.getByText(skill, { selector: "li, li *" })).toBeInTheDocument();
  });

  it("não aparece em sistema sem rolagens", () => {
    start(/Caçador/);
    expect(screen.queryByRole("button", { name: /^Rolar/ })).not.toBeInTheDocument();
  });
});
