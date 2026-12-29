"use client";

import { useState } from "react";

import { sotdlDice, sotdlFateDice } from "@dice3d/sotdl";
import { hunterDice } from "@dice3d/hunter";
import { v5Dice } from "@dice3d/v5";
import { morkBorgDice } from "@dice3d/mork-borg";
import { mmDice } from "@dice3d/mutantes-malfeitores";
import { shadowlordsDamageDice, shadowlordsDice } from "@dice3d/shadowlords";
import { expressionResult, mmResult, poolResult, shadowlordsResult, sotdlFateResult, sotdlResult } from "@dice3d/result";
import { resolveAttack, resolveCheck, resolveResistance } from "../../shared/rules/mm-rolls";
import type { MmRollResult } from "../../shared/rules/mm-types";
import { DiceTrayOverlay, type TrayRoll } from "./dice-tray";

/**
 * Development-only harness: throws dice with fixed values so the landed faces can be compared with
 * the text. Served only by app/dev/dice-tray outside production.
 */
const sotdl = (d20: number, modifier: number, boonValue: number, netBoons: number, target = 10) => {
  const total = d20 + modifier + boonValue;
  return sotdlResult({ d20, modifier, boonValue, netBoons, total, target, success: total >= target, critical: d20 === 20 || (total >= 20 && total >= target + 5) });
};
const pool = (dice: number[], difficulty: number) => {
  const criticalPairs = Math.floor(dice.filter((value) => value === 10).length / 2);
  const successes = dice.filter((value) => value >= 6).length + criticalPairs * 2;
  return poolResult({ dice, criticalPairs, successes, difficulty, verdict: successes >= difficulty ? (criticalPairs ? "Crítico" : "Sucesso") : "Falha", tone: successes >= difficulty ? (criticalPairs ? "critical" : "success") : "failure" });
};

/** One MÖRK BORG case from [sides, value] pairs. */
const morkBorg = (label: string, pairs: Array<[number, number]>, systemKey = "mork-borg") => {
  const { requests } = morkBorgDice(pairs.map(([sides, value]) => ({ sides, value, label: `d${sides}` })));
  const total = requests.reduce((sum, request) => sum + request.value, 0);
  return {
    label, requests, systemKey, summary: requests.map((request) => `${request.kind} ${request.value}`).join(" · "),
    result: expressionResult(requests.map((request) => ({ label: request.kind, subtotal: request.value })), total),
  };
};

const mm = (label: string, result: MmRollResult) => ({
  label, requests: mmDice(result), systemKey: "mutantes-malfeitores", summary: `${result.verdict} · d20 ${result.d20}`, result: mmResult(result),
});

const shadowlords = (dice: number[], modifier: number, skillBonus: number, situational: number, target: number, hitPoints = 0) => {
  const total = dice.reduce((sum, value) => sum + value, modifier + skillBonus + situational);
  const success = total + hitPoints >= target;
  return shadowlordsResult({ dice, modifier, skillBonus, situational, hitPoints, total, target, success, verdict: success ? "Sucesso" : "Falha" });
};

const CASES: Array<{ label: string; requests: TrayRoll["requests"]; summary: string; systemKey?: string; result?: TrayRoll["result"] }> = [
  { label: "1d20", requests: sotdlDice({ d20: 17, boonDice: [], netBoons: 0 }), summary: "d20 17", result: sotdl(17, 0, 0, 0) },
  { label: "1d20 + 2 dádivas", requests: sotdlDice({ d20: 9, boonDice: [2, 5], netBoons: 2 }), summary: "d20 9 · dádivas 2 e 5 (vale 5)", result: sotdl(9, 2, 5, 2, 14) },
  { label: "1d20 + 1 perdição", requests: sotdlDice({ d20: 20, boonDice: [4], netBoons: -1 }), summary: "d20 20 · perdição 4", result: sotdl(20, -1, -4, -1) },
  { label: "1d20 + 10 d6", requests: sotdlDice({ d20: 1, boonDice: [1, 2, 3, 4, 5, 6, 6, 5, 4, 3], netBoons: 10 }), summary: "d20 1 · 10 dádivas (vale 6)", result: sotdl(1, 1, 6, 10) },
  { label: "Teste de destino", requests: sotdlFateDice(6), summary: "destino 6", result: sotdlFateResult(6, "recovers", "Recupera-se") },
  { label: "Caçador 5 dados", requests: hunterDice([1, 6, 8, 10, 3], []).requests, summary: "Caçador · laranja 1, 6, 8, 10, 3", systemKey: "hunter", result: pool([1, 6, 8, 10, 3], 3) },
  { label: "Caçador com Desespero", requests: hunterDice([4, 6, 10, 2, 8], [1, 10, 5]).requests, summary: "Caçador · laranja 4, 6, 10, 2, 8 · preto 1, 10, 5", systemKey: "hunter", result: { ...pool([4, 6, 10, 2, 8, 1, 10, 5], 4), note: "1 dado(s) de Desespero em 1" } },
  { label: "V5 6 dados, Fome 2", requests: v5Dice([10, 3, 7, 1, 6, 9], 2), summary: "V5 · Fome 10, 3 · comuns 7, 1, 6, 9", systemKey: "vampire-v5", result: pool([10, 3, 7, 1, 6, 9], 5) },
  { label: "V5 15 dados, Fome 5", requests: v5Dice([1, 10, 4, 9, 2, 10, 8, 3, 7, 6, 5, 10, 1, 9, 2], 5), summary: "V5 · bandeja cheia", systemKey: "vampire-v5", result: pool([1, 10, 4, 9, 2, 10, 8, 3, 7, 6, 5, 10, 1, 9, 2], 6) },
  { label: "Shadowlords 3d6", requests: shadowlordsDice([4, 6, 5]), summary: "Shadowlords · 3d6 4, 6, 5", systemKey: "shadowlords", result: shadowlords([4, 6, 5], 1, 1, 1, 13) },
  { label: "Shadowlords falha e PV", requests: shadowlordsDice([1, 2, 3]), summary: "Shadowlords · 3d6 1, 2, 3 · 5 PV", systemKey: "shadowlords", result: shadowlords([1, 2, 3], 1, 1, 0, 13, 5) },
  { label: "Shadowlords com dano", requests: [...shadowlordsDice([6, 2, 4]), ...shadowlordsDamageDice([5, 1, 3])], summary: "Shadowlords · 3d6 6, 2, 4 · dano 5, 1, 3", systemKey: "shadowlords", result: shadowlords([6, 2, 4], 2, 0, -1, 13) },
  { label: "Só texto (sem soma)", requests: sotdlDice({ d20: 12, boonDice: [], netBoons: 0 }), summary: "d20 12 · sem painel de soma" },
  morkBorg("MÖRK BORG d4 · d8 · d12", [[4, 3], [8, 6], [12, 9]]),
  morkBorg("MÖRK BORG 4d4", [[4, 1], [4, 2], [4, 3], [4, 4]]),
  morkBorg("MÖRK BORG 8d8", [[8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 6], [8, 7], [8, 8]]),
  morkBorg("MÖRK BORG 12d12", [[12, 1], [12, 2], [12, 3], [12, 4], [12, 5], [12, 6], [12, 7], [12, 8], [12, 9], [12, 10], [12, 11], [12, 12]]),
  morkBorg("MÖRK BORG todos", [[4, 4], [6, 5], [8, 8], [10, 7], [12, 12], [20, 19]]),
  morkBorg("Ferro: d4 · d8 · d12", [[4, 2], [8, 5], [12, 6]], "shadow-demon-lord"),
  mm("M&M teste com ponto heroico", resolveCheck({ bonus: 8, dc: 20, circumstance: 2, hero_point: true }, 4)),
  mm("M&M ataque crítico", resolveAttack({ bonus: 10, defense: 22, rank: 8, effect: "damage" }, 20)),
  mm("M&M resistência falha", resolveResistance({ bonus: 6, rank: 10, effect: "damage", penalty: 2 }, 7)),
];

export function DiceTrayFixture() {
  const [roll, setRoll] = useState<TrayRoll | null>(null);
  const [count, setCount] = useState(0);
  const [hold, setHold] = useState(false);
  return <main style={{ maxWidth: 760, margin: "0 auto", padding: 24 }}>
    <h1>Bandeja de dados 3D</h1>
    <label style={{ display: "block", margin: "8px 0" }}><input type="checkbox" checked={hold} onChange={(event) => setHold(event.target.checked)} /> Manter a bandeja aberta</label>
    <div role="group" aria-label="Rolagens de teste" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {CASES.map((item) => <button key={item.label} type="button" onClick={() => {
        setCount((value) => value + 1);
        setRoll({ id: `dev-${count}-${item.label}`, systemKey: item.systemKey ?? "shadow-demon-lord", requests: item.requests, summary: item.summary, result: item.result, interactive: item.systemKey === "vampire-v5" || item.systemKey === "hunter" });
      }} style={{ minHeight: 40, padding: "8px 14px" }}>{item.label}</button>)}
    </div>
    <DiceTrayOverlay roll={roll} onDone={() => setRoll(null)} autoCloseMs={hold ? null : 8000} />
  </main>;
}
