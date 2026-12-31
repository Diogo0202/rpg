import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NexusContext, type NexusContextValue, type PathSet } from "@/lib/nexus/context";
import { DicePanel } from "../DicePanel";
import { trayRequests, trayResult } from "../DiceTray3D";
import { morkBorgRoll } from "@/lib/dice";

const prefs = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock("@/lib/nexus/prefs", () => ({ prefGet: prefs.get, prefSet: prefs.set }));

const VALUES = {
  sistema: "MÖRK BORG",
  nome: "Grin",
  classe: "Sem classe",
  agilidade: 0,
  presenca: 0,
  forca: 1,
  resistencia: 0,
  pv_max: 6,
  pv_atual: 6,
  pressagios: 1,
  prata: 50,
  armadura_original: 0,
  armadura_atual: 0,
  escudo: false,
  armas: ["Espada"],
  equipamento: [],
  notas: "fica",
};

/** Todo dado sai com a face 1 (0) ou com a mais alta. */
const faces = (high: boolean) =>
  vi.spyOn(crypto, "getRandomValues").mockImplementation((buffer) => {
    (buffer as unknown as Uint32Array).fill(high ? 0xffffffff : 0);
    return buffer;
  });

function Harness({
  start,
  save,
}: {
  start: Record<string, unknown>;
  save: (sets: PathSet[]) => boolean;
}) {
  const [values, setValues] = useState(start);
  const sheet = { id: "m1", version: 1, data: { name: "Grin", system_key: "mork-borg", values } };
  const nexus = {
    mode: "local",
    list: (type: string) => (type === "character_sheets" ? [sheet] : []),
    update: async (_type: string, _id: string, sets: PathSet[]) => {
      const ok = save(sets);
      if (ok) setValues(sets[0]!.value as Record<string, unknown>);
      return ok;
    },
  } as unknown as NexusContextValue;
  return (
    <NexusContext.Provider value={nexus}>
      <DicePanel />
    </NexusContext.Provider>
  );
}

async function open(start: Record<string, unknown> = VALUES, ok = true) {
  const save = vi.fn((_sets: PathSet[]) => ok);
  render(<Harness start={start} save={save} />);
  await screen.findByText("Nenhuma rolagem neste aparelho.");
  fireEvent.click(screen.getByRole("tab", { name: "d20 MÖRK BORG" }));
  return save;
}
const saved = (save: Awaited<ReturnType<typeof open>>) =>
  save.mock.calls.at(-1)![0][0]!.value as Record<string, unknown>;

describe("MorkBorgPanel", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    prefs.get.mockReset().mockResolvedValue([]);
    prefs.set.mockReset().mockResolvedValue(undefined);
  });

  it("takes defense damage off the sheet and undoes it with an omen", async () => {
    const save = await open();
    const random = faces(false);
    fireEvent.click(screen.getByRole("tab", { name: "Defesa" }));
    fireEvent.click(screen.getByRole("button", { name: "Defender" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    // Vexame dobra o dano: 1 vira 2.
    expect(saved(save)).toMatchObject({ pv_atual: 4, pressagios: 1, notas: "fica" });
    random.mockRestore();
    faces(true);
    fireEvent.click(await screen.findByRole("button", { name: "Presságio: rolar de novo" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(saved(save)).toMatchObject({ pv_atual: 6, pressagios: 0 });
  });

  it("breaks the weapon on a fumble and keeps the roll in the history", async () => {
    const save = await open();
    faces(false);
    fireEvent.click(screen.getByRole("tab", { name: "Ataque" }));
    fireEvent.click(screen.getByRole("button", { name: "Atacar" }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(saved(save).armas).toEqual(["Espada · quebrada"]);
    await waitFor(() => expect(prefs.set).toHaveBeenCalled());
    expect(screen.getByLabelText("Arma")).not.toHaveTextContent("Espada");
  });

  it("does not show a result when the sheet was not saved", async () => {
    await open(VALUES, false);
    faces(false);
    fireEvent.click(screen.getByRole("tab", { name: "Defesa" }));
    fireEvent.click(screen.getByRole("button", { name: "Defender" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("a ficha não foi gravada");
    expect(prefs.set).not.toHaveBeenCalled();
  });

  it("locks a dead character but lets the table correct the hit points", async () => {
    const save = await open({ ...VALUES, pv_atual: -1 });
    expect(screen.getByRole("button", { name: "Rolar teste" })).toBeDisabled();
    fireEvent.click(screen.getByRole("tab", { name: "Mesa e loja" }));
    fireEvent.change(screen.getByLabelText("Quantidade"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "Somar" }));
    await waitFor(() => expect(saved(save)).toMatchObject({ pv_atual: 2 }));
  });

  it("sends the dice to the tray in rolled order, without a sum when there is no check", () => {
    const roll = morkBorgRoll("Dia sem comida", "perdeu 3 PV.", [
      { sides: 4, value: 3, label: "fome" },
      { sides: 2, value: 1, label: "x" },
    ]);
    expect(trayRequests(roll)).toEqual([{ kind: "d4", value: 3, role: "main" }]);
    expect(trayResult(roll)).toMatchObject({ parts: [], note: "perdeu 3 PV." });
  });
});
