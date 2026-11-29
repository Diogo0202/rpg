import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConnectionPanel } from "./ConnectionPanel";

const nexus = vi.hoisted(() => ({
  mode: "connected" as "local" | "connected",
  accountId: "account-1",
  campaignId: "campaign-1",
  campaignName: "Crônica",
  user: { id: "account-1", email: "player@example.test" },
  campaigns: [] as { id: string; name: string }[],
  connectionMessage: "",
  connectionConfigured: true,
  state: { outbox: [{}, {}] },
  engine: null,
  signIn: vi.fn(), signOut: vi.fn(), refreshCampaigns: vi.fn(), connectCampaign: vi.fn(), syncNow: vi.fn(), setLocalMode: vi.fn(),
}));

vi.mock("@/lib/nexus/store", () => ({ useNexus: () => nexus }));
vi.mock("@/lib/nexus/auth", () => ({ getSupabaseConfigProblem: () => null }));

describe("ConnectionPanel sign-out confirmation", () => {
  beforeEach(() => {
    nexus.mode = "connected";
    nexus.campaigns = [];
    nexus.connectCampaign.mockReset().mockResolvedValue(undefined);
    nexus.signOut.mockReset().mockResolvedValue(undefined);
  });

  it("opens the campaign on the selected cover once its animation finishes", async () => {
    nexus.mode = "local";
    nexus.campaigns = [{ id: "one", name: "Biblioteca Lunar" }, { id: "two", name: "Farol de Vidro" }];
    render(<ConnectionPanel />);
    const book = screen.getByRole("button", { name: "Abrir campanha Farol de Vidro" });
    const cover = book.querySelector(".campaign-volume-cover")!;
    let finish!: () => void;
    const finished = new Promise<void>((resolve) => { finish = resolve; });
    Object.defineProperty(cover, "getAnimations", { value: () => [{ finished }] });

    fireEvent.click(book);
    expect(book).toHaveAttribute("data-opening", "true");
    expect(book).toBeDisabled();
    expect(nexus.connectCampaign).not.toHaveBeenCalled();

    finish();
    await waitFor(() => expect(nexus.connectCampaign).toHaveBeenCalledWith("two"));
    await waitFor(() => expect(book).not.toHaveAttribute("data-opening"));
    expect(nexus.connectCampaign).toHaveBeenCalledTimes(1);
  });

  it("cancels without signing out and confirms once after focusable alert dialog", async () => {
    render(<ConnectionPanel />);
    const trigger = screen.getByRole("button", { name: "Sair" });
    fireEvent.click(trigger);

    const dialog = screen.getByRole("alertdialog", { name: "Sair e apagar os dados locais?" });
    expect(dialog).toHaveTextContent("todas as campanhas e operações pendentes");
    expect(dialog).toHaveTextContent("2 operação(ões) pendentes");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(nexus.signOut).not.toHaveBeenCalled();
    expect(trigger).toHaveFocus();

    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: "Escape", code: "Escape" });
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(nexus.signOut).not.toHaveBeenCalled();
    expect(trigger).toHaveFocus();

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: "Sair e apagar cópias locais" }));
    await waitFor(() => expect(nexus.signOut).toHaveBeenCalledTimes(1));
  });
});
