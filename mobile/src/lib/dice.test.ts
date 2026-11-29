import { describe, expect, it } from "vitest";
import { DICE_LIMITS, cprSheetBody, cprSheetEffects, parseDice, randomInt, rollCprDeathSave, rollCyberpunkRed, rollExpression, rollHunter, rollPool, rollSotdl, type DiceTerm } from "./dice";

describe("parseDice", () => {
  it("returns the real dice/constant union for valid terms", () => {
    const terms: DiceTerm[] = parseDice("2d6-3+d8");
    expect(terms).toEqual([
      { sign: 1, count: 2, faces: 6 },
      { sign: -1, constant: 3 },
      { sign: 1, count: 1, faces: 8 },
    ]);
  });

  it("enforces term, count, face, and modifier limits", () => {
    expect(() => parseDice("1d6+1d6+1d6+1d6+1d6+1d6+1d6+1d6+1d6+1d6+1")).toThrow();
    expect(() => parseDice("101d6")).toThrow();
    expect(() => parseDice("1d1001")).toThrow();
    expect(() => parseDice("100000000000000000000d6")).toThrow();
    expect(() => parseDice("1d6+1001")).toThrow();
    expect(() => parseDice("1d6-1001")).toThrow();
    expect(DICE_LIMITS.maxTerms).toBe(10);
  });

  it("rejects malformed and non-string input", () => {
    expect(() => parseDice("1d6/2")).toThrow();
    expect(() => parseDice("1d6".repeat(20))).toThrow();
    expect(() => parseDice(null as unknown as string)).toThrow();
  });
});

describe("randomInt and rolling", () => {
  it("uses rejection sampling for an unbiased bounded result", () => {
    const values = [0xffff_fffc, 7];
    let calls = 0;
    const result = randomInt(6, (buffer) => {
      buffer[0] = values[calls++]!;
    });
    expect(calls).toBe(2);
    expect(result).toBe(2);
  });

  it("stops after a broken source repeatedly returns rejected values", () => {
    expect(() =>
      randomInt(3, (buffer) => {
        buffer[0] = 0xffff_ffff;
      }),
    ).toThrow("número aleatório válido");
  });

  it("calculates terms and validates modifiers before rolling", () => {
    const roll = rollExpression("1d6+2", 3);
    expect(roll.total).toBeGreaterThanOrEqual(6);
    expect(roll.total).toBeLessThanOrEqual(11);
    expect(() => rollExpression("1d6", Number.POSITIVE_INFINITY)).toThrow("Modificador inválido");
  });

  it("rejects non-finite pool values", () => {
    expect(() => rollPool(3, Number.NaN)).toThrow("fome inválidos");
    expect(() => rollPool(3, Number.POSITIVE_INFINITY)).toThrow("fome inválidos");
    expect(() => rollPool(6, 6)).toThrow("fome inválidos");
    expect(() => rollPool(3, 1.5)).toThrow("fome inválidos");
  });
});

describe("rollSotdl", () => {
  it("adds the attribute modifier and only the highest leftover boon die", () => {
    for (let index = 0; index < 50; index++) {
      const roll = rollSotdl(12, 3, 1, 10);
      const [d20, modifier, boons] = roll.terms;
      expect(modifier!.subtotal).toBe(2);
      expect(boons!.rolls).toHaveLength(2);
      expect(boons!.subtotal).toBe(Math.max(...boons!.rolls));
      expect(roll.total).toBe(d20!.subtotal + 2 + boons!.subtotal);
      expect(roll.sotdl!.success).toBe(roll.total >= 10);
    }
  });

  it("subtracts banes, skips the d6 when they cancel and validates bounds", () => {
    const bane = rollSotdl(10, 0, 2);
    expect(bane.terms[2]!.subtotal).toBe(-Math.max(...bane.terms[2]!.rolls));
    expect(rollSotdl(10, 2, 2).terms).toHaveLength(2);
    expect(() => rollSotdl(21)).toThrow("atributo");
    expect(() => rollSotdl(10, 11)).toThrow("Dádivas");
    expect(() => rollSotdl(10, 0, 0, 0)).toThrow("alvo");
  });
});

describe("rollCyberpunkRed", () => {
  it("adds STAT, skill and modifier; a 10 adds one more d10 and a 1 subtracts one", () => {
    for (let index = 0; index < 200; index++) {
      const roll = rollCyberpunkRed(5, 3, -1, 12);
      const d10 = roll.terms[0]!.rolls[0]!;
      const extra = roll.terms[1]?.rolls[0];
      expect(roll.cpr!.critical).toBe(d10 === 10);
      expect(roll.cpr!.fumble).toBe(d10 === 1);
      const swing = d10 === 10 ? extra! : d10 === 1 ? -extra! : 0;
      if (d10 !== 10 && d10 !== 1) expect(roll.terms[1]!.rolls).toEqual([]);
      expect(roll.total).toBe(d10 + swing + 8 - 1);
      expect(roll.cpr!.success).toBe(roll.total > 12);
    }
  });

  it("rolls without a DV and validates bounds", () => {
    expect(rollCyberpunkRed(4).cpr!.success).toBeNull();
    expect(() => rollCyberpunkRed(11)).toThrow("atributo");
    expect(() => rollCyberpunkRed(5, 11)).toThrow("perícia");
    expect(() => rollCyberpunkRed(5, 0, 11)).toThrow("modificador");
    expect(() => rollCyberpunkRed(5, 0, 0, 41)).toThrow("DV");
  });

  it("passes the death save only under BODY", () => {
    for (let index = 0; index < 50; index++) {
      const save = rollCprDeathSave(6, 2);
      const die = save.terms[0]!.rolls[0]!;
      expect(save.total).toBe(die + 2);
      expect(save.cpr!.success).toBe(die + 2 < 6);
    }
    expect(rollCprDeathSave(14).cpr!.deathSave!.body).toBe(14);
    expect(() => rollCprDeathSave(15)).toThrow("COR");
  });
});

describe("cprSheetEffects and cprSheetBody", () => {
  it("keeps enabled effects that meet the roll tags and skips the rest", () => {
    const effects = [
      { label: "Escâner", delta: 2, enabled: true, applies_to_tags: ["armeiro"], exempt_tags: [], remaining_scenes: null },
      { label: "Desligado", delta: 3, enabled: false, applies_to_tags: ["armeiro"], exempt_tags: [] },
      { label: "Acabou", delta: 1, enabled: true, applies_to_tags: ["armeiro"], exempt_tags: [], remaining_scenes: 0 },
      { label: "Isento", delta: 1, enabled: true, applies_to_tags: ["tec"], exempt_tags: ["armeiro"] },
      { label: "Outro", delta: 1, enabled: true, applies_to_tags: ["ref"] },
      "lixo", null, { enabled: true, delta: 1.5, applies_to_tags: ["armeiro"] },
    ];
    expect(cprSheetEffects(effects, ["tec", "armeiro"])).toEqual([{ label: "Escâner", delta: 2 }]);
    expect(cprSheetEffects("nada", ["tec"])).toEqual([]);
  });

  it("uses COR total, else COR plus implants, capped at 14", () => {
    expect(cprSheetBody({ cor_total: 12, cor: 6 })).toBe(12);
    expect(cprSheetBody({ cor: 6, cor_implantes: 2 })).toBe(8);
    expect(cprSheetBody({ cor: 13, cor_implantes: 4 })).toBe(14);
    expect(cprSheetBody({})).toBeNull();
  });
});

describe("rollHunter", () => {
  it("separates orange and Desperation dice and counts the resolved faces", () => {
    for (let index = 0; index < 20; index++) {
      const roll = rollHunter(5, 3, true, 4);
      const normal = roll.terms[0]!.rolls;
      const desperate = roll.terms[1]!.rolls;
      const all = [...normal, ...desperate];
      expect(normal).toHaveLength(5);
      expect(desperate).toHaveLength(3);
      expect(roll.total).toBe(all.filter((value) => value >= 6).length + Math.floor(all.filter((value) => value === 10).length / 2) * 2);
      expect(roll.hunter!.success).toBe(roll.total >= 4);
      expect(roll.hunter!.desperationOnes).toBe(desperate.filter((value) => value === 1).length);
    }
    expect(rollHunter(5, 3, false, 4).terms[1]!.rolls).toHaveLength(0);
    expect(() => rollHunter(31, 0, false, 1)).toThrow();
    expect(() => rollHunter(1, 6, true, 1)).toThrow();
  });
});
