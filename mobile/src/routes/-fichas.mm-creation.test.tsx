import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Route } from "./fichas.nova";

const create = vi.hoisted(() => vi.fn(async () => "sheet-created"));
vi.mock("@/lib/nexus/store", () => ({
  useNexus: () => ({ ready: true, error: null, mode: "local", create, list: () => [] }),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  useNavigate: () => vi.fn(),
}));

// The wizard file has a mis-encoded "Avançar" label, so it is matched by its start.
const change = (label: RegExp | string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

describe("Mutantes & Malfeitores no assistente", () => {
  it("summarises the budget on the way and charges the exact total in the review", () => {
    const Page = (Route as unknown as { options: { component: () => React.ReactElement } }).options.component;
    render(<Page />);
    press(/Mutantes/);
    change(/^Nome/, "Vigia");
    press(/^Avan/);
    fireEvent.change(document.getElementById("nova-forca")!, { target: { value: "2" } });
    expect(screen.getByText("Total de pontos de poder: 4 de 150 · restam 146")).toBeInTheDocument();
    // An unspent budget does not block a partial step.
    press(/^Avan/);
    press(/^Avan/);
    expect(screen.getByRole("button", { name: "Adicionar poder" })).toBeInTheDocument();
    press(/^Avan/);
    press(/^Avan/);
    change(/^Motivação/, "Justiça");
    change(/^Complicações/, "Identidade secreta");
    press("Adicionar em Complicações");
    // The model may keep a last "Outros" step before the review.
    while (screen.queryByRole("button", { name: /^Avan/ })) press(/^Avan/);
    press("Criar personagem");
    expect(screen.getByRole("alert").textContent).toContain("Total de pontos de poder: 4 de 150 · restam 146.");
    expect(screen.getByRole("alert").textContent).not.toContain("não fecha");
    expect(create).not.toHaveBeenCalled();
  });
});
