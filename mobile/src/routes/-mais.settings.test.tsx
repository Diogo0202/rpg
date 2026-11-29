import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SettingsPanel } from "./mais";

const nexus = vi.hoisted(() => ({
  state: { outbox: [{}, {}] },
  engine: { exportPendingDrafts: vi.fn() },
  ready: true,
  campaignId: "camp-a",
  campaignName: "Mesa de teste",
  list: () => [{ id: "ana", data: { name: "Ana" } }],
  wipeLocal: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("@/lib/nexus/store", () => ({
  useNexus: () => nexus,
  outboxSummary: (state: { outbox: unknown[] }) => ({
    total: state.outbox.length,
    queued: state.outbox.length,
    conflicts: 0,
    blocked: 0,
  }),
}));
vi.mock("@/components/nexus/ConnectionPanel", () => ({ ConnectionPanel: () => null }));
vi.mock("@/components/nexus/SheetImport", () => ({ SheetImport: () => null }));

describe("SettingsPanel local cache confirmation", () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
        removeItem: (key: string) => values.delete(key),
      },
    });
    document.documentElement.classList.remove("dark", "hunter", "demon-lord", "neon");
    nexus.wipeLocal.mockReset().mockResolvedValue(undefined);
    nexus.refresh.mockReset().mockResolvedValue(undefined);
    nexus.engine.exportPendingDrafts.mockReset().mockResolvedValue({ operations: [] });
  });

  it("persists Noite Neon and replaces its palette when switching theme", () => {
    const view = render(<SettingsPanel />);
    fireEvent.click(screen.getByRole("button", { name: "Noite Neon" }));
    expect(document.documentElement).toHaveClass("neon");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    view.unmount();
    render(<SettingsPanel />);
    expect(screen.getByRole("button", { name: "Noite Neon" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Padrão" }));
    expect(document.documentElement).not.toHaveClass("neon");
    expect(document.documentElement.style.colorScheme).toBe("light");
  });

  it("keeps the dark card theme after reopening settings", () => {
    const view = render(<SettingsPanel />);
    fireEvent.click(screen.getByRole("button", { name: "Escuro" }));
    expect(document.documentElement).toHaveClass("dark");
    expect(screen.getByRole("button", { name: "Escuro" })).toHaveAttribute("aria-pressed", "true");
    view.unmount();
    render(<SettingsPanel />);
    expect(screen.getByRole("button", { name: "Escuro" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Padrão" }));
    expect(document.documentElement).not.toHaveClass("dark");
  });

  it("keeps the hunter palette after reopening and clears it when returning to standard", () => {
    const view = render(<SettingsPanel />);
    fireEvent.click(screen.getByRole("button", { name: "Caçador" }));
    expect(document.documentElement).toHaveClass("hunter");
    expect(document.documentElement).not.toHaveClass("dark");
    view.unmount();
    render(<SettingsPanel />);
    expect(screen.getByRole("button", { name: "Caçador" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Padrão" }));
    expect(document.documentElement).not.toHaveClass("hunter");
  });

  it("keeps the Demon Lord palette after reopening and swaps cleanly with the hunter theme", () => {
    const view = render(<SettingsPanel />);
    fireEvent.click(screen.getByRole("button", { name: "Caçador" }));
    fireEvent.click(screen.getByRole("button", { name: "Demon Lord" }));
    expect(document.documentElement).toHaveClass("demon-lord");
    expect(document.documentElement).not.toHaveClass("hunter");
    view.unmount();
    render(<SettingsPanel />);
    expect(screen.getByRole("button", { name: "Demon Lord" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Padrão" }));
    expect(document.documentElement).not.toHaveClass("demon-lord");
  });

  it("offers the general wallpaper, the table photo and a character image", () => {
    render(<SettingsPanel />);
    expect(screen.getByText("Wallpaper geral")).toBeInTheDocument();
    expect(screen.getByText("Foto da mesa")).toBeInTheDocument();
    expect(screen.getByText("Campanha Mesa de teste")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Ficha" })).toHaveValue("ana");
    expect(screen.getByText("Imagem do personagem")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Importar imagem" })).toHaveLength(3);
  });

  it("allows cancel or Escape and only clears all account campaigns after manual confirmation", async () => {
    render(<SettingsPanel />);
    const trigger = screen.getByRole("button", { name: "Apagar cópias locais" });
    fireEvent.click(trigger);
    const dialog = screen.getByRole("alertdialog", { name: "Apagar cópias locais?" });
    expect(dialog).toHaveTextContent("todas as campanhas desta conta neste aparelho");
    expect(dialog).toHaveTextContent("somente a campanha aberta");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(nexus.wipeLocal).not.toHaveBeenCalled();
    expect(trigger).toHaveFocus();

    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: "Escape", code: "Escape" });
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(nexus.wipeLocal).not.toHaveBeenCalled();

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: "Confirmar e apagar" }));
    await waitFor(() => expect(nexus.wipeLocal).toHaveBeenCalledTimes(1));
    expect(nexus.refresh).toHaveBeenCalledTimes(1);
  });
});
