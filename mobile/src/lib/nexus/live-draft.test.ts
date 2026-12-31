import { describe, expect, it } from "vitest";
import { applyEditorBase, rebaseDraft, STALE_RECORD } from "./live-draft";

// Última barreira: o registro local já andou e a tela ainda não redesenhou.
describe("applyEditorBase", () => {
  const record = { name: "Clara", values: { lema: "novo", vigor: 6, nota: "" } };

  it("grava só o que a pessoa mudou e mantém o resto como está no registro", () => {
    const sets = applyEditorBase(record, [
      { path: ["name"], value: "Antiga", from: "Antiga" },
      { path: ["values"], value: { lema: "velho", vigor: 4, nota: "minha" }, from: { lema: "velho", vigor: 4, nota: "" } },
    ]);
    expect(sets).toEqual([expect.objectContaining({ path: ["values"], value: { lema: "novo", vigor: 6, nota: "minha" } })]);
  });

  it("recusa o campo mudado dos dois lados", () => {
    expect(() => applyEditorBase(record, [{ path: ["values"], value: { lema: "meu" }, from: { lema: "velho" } }])).toThrow(STALE_RECORD);
    expect(() => applyEditorBase(record, [{ path: ["values"], value: { vigor: 5 }, from: { vigor: 4 } }])).toThrow(STALE_RECORD);
    expect(() => applyEditorBase(record, [{ path: ["name"], value: "Meu nome", from: "Antiga" }])).toThrow(STALE_RECORD);
  });

  it("recusa a lista de condições que mudou depois que a tela desenhou", () => {
    const a = { id: "a" }, b = { id: "b" }, c = { id: "c" };
    expect(() => applyEditorBase({ effects: [a, b] }, [{ path: ["effects"], value: [a, c], from: [a] }])).toThrow(STALE_RECORD);
    expect(applyEditorBase({ effects: [a] }, [{ path: ["effects"], value: [a, c], from: [a] }])).toHaveLength(1);
  });

  it("deixa passar quem não informa a base", () => {
    const sets = [{ path: ["values", "ativo_na_sessao"], value: true }];
    expect(applyEditorBase(record, sets)).toEqual(sets);
  });
});

describe("rebaseDraft", () => {
  it("esquece o conflito quando o outro lado volta ao valor digitado", () => {
    const start = { seen: { a: 1 }, base: { a: 1 }, draft: { a: 2 }, conflicts: [] as string[] };
    const first = rebaseDraft(start, { a: 3 });
    expect(first.conflicts).toEqual(["a"]);
    expect(rebaseDraft(first, { a: 2 }).conflicts).toEqual([]);
  });
});
