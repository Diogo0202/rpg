import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DICE_LIMITS,
  parseDice,
  randomInt,
  rollExpression,
  rollHunter,
  rollMm,
  rollPool,
  rollShadowlords,
  rollShadowlordsOracle,
  rollSotdl,
  type DiceTerm,
} from "./dice";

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

describe("rollMm", () => {
  const fix = (face: number) => vi.spyOn(crypto, "getRandomValues").mockImplementation((array) => {
    (array as Uint32Array)[0] = face - 1;
    return array;
  });
  afterEach(() => vi.restoreAllMocks());

  it("aplica as regras ao d20 sorteado e guarda as parcelas que somam o total", () => {
    fix(8);
    const roll = rollMm({ kind: "check", request: { bonus: 5, dc: 15, circumstance: -2, hero_point: true } });
    expect(roll.mm).toMatchObject({ d20: 8, total: 21, success: true, degrees: 2 });
    expect(roll.terms[0]!.rolls).toEqual([8]);
    expect(roll.terms.reduce((sum, term) => sum + term.subtotal, 0)).toBe(21);
  });

  it("na rotina vale 10, sem dado", () => {
    fix(20);
    const roll = rollMm({ kind: "attack", request: { bonus: 7, defense: 17, rank: 6, effect: "damage", routine: true } });
    expect(roll.mm).toMatchObject({ total: 17, hit: true, critical: false, resistance_dc: 21 });
    expect(roll.terms.flatMap((term) => term.rolls)).toEqual([]);
  });

  it("desconta a penalidade no salvamento contra Dano", () => {
    fix(10);
    const roll = rollMm({ kind: "resistance", request: { bonus: 4, rank: 5, effect: "damage", penalty: 3 } });
    expect(roll.mm).toMatchObject({ total: 11, dc: 20, conditions: ["tonto"] });
    expect(roll.terms.reduce((sum, term) => sum + term.subtotal, 0)).toBe(11);
  });
});

/** Feeds d6 faces to randomInt, in order. */
function faces(...values: number[]) {
  return vi.spyOn(crypto, "getRandomValues").mockImplementation((buffer) => {
    (buffer as Uint32Array)[0] = values.shift()! - 1;
    return buffer;
  });
}

describe("rollShadowlords", () => {
  afterEach(() => vi.restoreAllMocks());

  it("adds modifier, skill, boons and banes and reports what is missing", () => {
    faces(2, 3, 4);
    const roll = rollShadowlords({ modifier: 1, skilled: true, boons: 2, banes: 1, target: 13 });
    expect(roll.total).toBe(12);
    expect(roll.shadowlords).toMatchObject({
      skill_bonus: 1,
      situational: 1,
      success: false,
      missing: 1,
      curse: null,
      damage_total: null,
      potential_damage: null,
      damage_dice: [],
    });
    faces(4, 4, 4);
    expect(rollShadowlords({ modifier: 1 }).shadowlords).toMatchObject({
      success: true,
      missing: 0,
    });
    faces(6, 6, 5);
    expect(rollShadowlords({ target: 18 }).shadowlords).toMatchObject({
      success: false,
      missing: 1,
    });
  });

  it("rolls damage with the attack, keeps it outside the total and never below 1", () => {
    faces(1, 1, 1, 2, 3);
    const failed = rollShadowlords({ target: 13, damageDice: 2, damageModifier: 1 });
    expect(failed.total).toBe(3);
    expect(failed.shadowlords).toMatchObject({
      damage_dice: [2, 3],
      damage_total: null,
      potential_damage: 6,
    });
    faces(6, 6, 6, 1);
    expect(rollShadowlords({ damageDice: 1, damageModifier: -6 }).shadowlords).toMatchObject({
      damage_total: 1,
      potential_damage: 1,
    });
  });

  it("draws a d66 Curse only on a failed spell, without damage", () => {
    faces(1, 1, 1, 6, 6);
    const failed = rollShadowlords({ spell: true, damageDice: 3 });
    expect(failed.shadowlords).toMatchObject({
      kind: "spell",
      potential_damage: null,
      curse: { roll: 66, min: 65, max: 66 },
    });
    faces(6, 6, 6);
    expect(rollShadowlords({ spell: true }).shadowlords).toMatchObject({
      success: true,
      curse: null,
    });
  });

  it("validates the API limits", () => {
    expect(() => rollShadowlords({ modifier: 11 })).toThrow("modificador");
    expect(() => rollShadowlords({ boons: 4 })).toThrow("Dádivas");
    expect(() => rollShadowlords({ target: 0 })).toThrow("alvo");
    expect(() => rollShadowlords({ damageDice: 7 })).toThrow("dano");
  });

  it("answers the oracle: 1 to 3 is yes, the Golden Rule only shows the face", () => {
    faces(3);
    expect(rollShadowlordsOracle("yes_no").shadowlords).toMatchObject({
      die: 3,
      verdict: "Sim",
      outcome: "yes",
    });
    faces(4);
    expect(rollShadowlordsOracle("yes_no").shadowlords).toMatchObject({
      verdict: "Não",
      outcome: "no",
    });
    faces(5);
    expect(rollShadowlordsOracle("golden").shadowlords).toMatchObject({
      verdict: "Saiu 5",
      outcome: "face",
    });
  });
});
