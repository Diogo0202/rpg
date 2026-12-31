import { describe, expect, it } from "vitest";
import { addCondition, assertEffectsFit, endScene, hasTimedCondition, syncsEffects } from "./conditions";

const form = { label: " Envenenado ", delta: -1, scenes: "2", source: "" };

describe("condições no aplicativo", () => {
  it("cria a condição no formato que o banco aceita", () => {
    expect(addCondition([], form, "e1")).toEqual([
      { id: "e1", label: "Envenenado", delta: -1, enabled: true, applies_to_tags: [], exempt_tags: [], remaining_scenes: 2, source_note: null },
    ]);
  });
  it("recusa nome vazio, modificador fora do limite, duração inválida e a 31ª condição", () => {
    expect(() => addCondition([], { ...form, label: " " }, "e1")).toThrow(/nome/);
    expect(() => addCondition([], { ...form, delta: 11 }, "e1")).toThrow(/modificador/);
    expect(() => addCondition([], { ...form, scenes: "1.5" }, "e1")).toThrow(/cenas/);
    const full = Array.from({ length: 30 }, (_, index) => addCondition([], form, `e${index}`)[0]!);
    expect(() => addCondition(full, form, "x")).toThrow(/30/);
  });
  it("encerra uma cena só nas ativas com duração", () => {
    const [timed] = addCondition([], form, "a");
    const [open] = addCondition([], { ...form, scenes: "" }, "b");
    const off = { ...timed!, id: "c", enabled: false };
    expect(endScene([timed!, open!, off]).map((effect) => effect.remaining_scenes)).toEqual([1, null, 2]);
    expect(hasTimedCondition([open!, off])).toBe(false);
  });
  it("mede os bytes e respeita o que o servidor anuncia", () => {
    const [effect] = addCondition([], { ...form, source: "é".repeat(500) }, "a");
    expect(() => assertEffectsFit(Array.from({ length: 14 }, () => effect!))).toThrow(/tamanho/);
    expect(syncsEffects("local", null)).toBe(true);
    expect(syncsEffects("connected", null)).toBe(false);
    expect(syncsEffects("connected", { entity_fields: { character_sheets: ["name", "values"] } })).toBe(false);
    expect(syncsEffects("connected", { entity_fields: { character_sheets: ["effects"] } })).toBe(true);
  });
});
