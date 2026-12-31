import { useState } from "react";
import {
  SHADOWLORDS_ATTRIBUTES,
  SHADOWLORDS_OCCUPATIONS,
} from "../../../../../shared/rules/shadowlords-creation-data.ts";
import { isShadowlordsValues } from "../../../../../shared/rules/sheet-system.ts";
import type { DiceRoll } from "@/lib/dice";
import type { Entity } from "@/lib/nexus/context";
import { computeFormulas, templateFor, type SheetData } from "@/lib/nexus/sheets";
import { Btn } from "../ui";
import type { DiceInputs, ShadowlordsKind } from "./dice-model";
import type { InputSetter } from "./dice-views";

export function isShadowlordsSheet(sheet: { data: SheetData }): boolean {
  return sheet.data.system_key === "shadowlords" || isShadowlordsValues(sheet.data.values ?? {});
}

function numberValue(sheet: Entity<SheetData>, id: string): number | null {
  const stored = sheet.data.values[id];
  if (typeof stored === "number") return stored;
  const result = computeFormulas(templateFor(sheet.data), sheet.data.values)[id];
  return result?.ok ? result.value : null;
}

/** Skills from the sheet: the collection, the Origin picks and the two of the Occupation. */
function sheetSkills(sheet: Entity<SheetData>): string[] {
  const { values } = sheet.data;
  const owned = [
    ...(Array.isArray(values.habilidades) ? values.habilidades : []),
    ...[values.origem_hab_1, values.origem_hab_2, values.origem_hab_3],
    ...(SHADOWLORDS_OCCUPATIONS.find((item) => item.name === values.ocupacao)?.skills ?? []),
  ];
  return [
    ...new Set(
      owned.filter(
        (item): item is string => typeof item === "string" && item !== "" && item !== "Nenhuma",
      ),
    ),
  ].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

const KINDS: Array<[ShadowlordsKind, string]> = [
  ["test", "Teste ou ataque"],
  ["spell", "Feitiço"],
  ["yes_no", "Oráculo: Sim ou Não"],
  ["golden", "Regra de Ouro"],
];

type FieldsProps = {
  inputs: DiceInputs;
  set: InputSetter;
  sheets: Entity<SheetData>[];
  selectedSheetId: string;
  onSelectSheet: (id: string) => void;
};

function Field({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: string;
  min: number;
  max: number;
  onChange: (value: string) => void;
}) {
  return (
    <label className="text-sm font-semibold text-ink">
      {label}
      <input
        className="field-input mt-1"
        type="number"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

export function ShadowlordsFields({
  inputs,
  set,
  sheets,
  selectedSheetId,
  onSelectSheet,
}: FieldsProps) {
  const [attribute, setAttribute] = useState("");
  const [skill, setSkill] = useState("");
  const sheet = sheets.find((item) => item.id === selectedSheetId);
  const rolls = inputs.slKind === "test" || inputs.slKind === "spell";

  // Choosing on the sheet only fills the fields; the player may still change them.
  const chooseSheet = (id: string) => {
    onSelectSheet(id);
    setAttribute("");
    setSkill("");
    set("slModifier", "0");
    set("slSkilled", false);
  };
  const chooseAttribute = (id: string) => {
    setAttribute(id);
    const modifier = sheet && id ? numberValue(sheet, `mod_${id}`) : null;
    if (modifier !== null) set("slModifier", String(modifier));
  };
  const chooseSkill = (name: string) => {
    setSkill(name);
    set("slSkilled", name !== "");
  };

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm font-semibold text-ink sm:col-span-2">
        Tipo de rolagem
        <select
          className="field-input mt-1"
          value={inputs.slKind}
          onChange={(event) => set("slKind", event.target.value as ShadowlordsKind)}
        >
          {KINDS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {!rolls && (
        <p className="text-xs text-ink-muted sm:col-span-2">
          {inputs.slKind === "yes_no"
            ? "1d6: 1 a 3 é Sim, 4 a 6 é Não (p. 30)."
            : "Estime a chance em faces do d6, depois role (p. 43)."}
        </p>
      )}
      {rolls && (
        <>
          {sheets.length > 0 && (
            <label className="text-sm font-semibold text-ink sm:col-span-2">
              Ficha Shadowlords
              <select
                className="field-input mt-1"
                value={sheet?.id ?? ""}
                onChange={(event) => chooseSheet(event.target.value)}
              >
                <option value="">Sem ficha</option>
                {sheets.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.data.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {sheet && (
            <>
              <label className="text-sm font-semibold text-ink">
                Atributo da ficha
                <select
                  className="field-input mt-1"
                  value={attribute}
                  onChange={(event) => chooseAttribute(event.target.value)}
                >
                  <option value="">Escolha</option>
                  {SHADOWLORDS_ATTRIBUTES.map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold text-ink">
                Habilidade da ficha
                <select
                  className="field-input mt-1"
                  value={skill}
                  onChange={(event) => chooseSkill(event.target.value)}
                >
                  <option value="">Nenhuma</option>
                  {sheetSkills(sheet).map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <Field
            label="Modificador (-6 a 10)"
            value={inputs.slModifier}
            min={-6}
            max={10}
            onChange={(value) => set("slModifier", value)}
          />
          <Field
            label="Alvo (13 a 18 ou a Defesa)"
            value={inputs.slTarget}
            min={1}
            max={40}
            onChange={(value) => set("slTarget", value)}
          />
          <Field
            label="Dádivas (+1 cada)"
            value={inputs.boons}
            min={0}
            max={3}
            onChange={(value) => set("boons", value)}
          />
          <Field
            label="Perdições (−1 cada)"
            value={inputs.banes}
            min={0}
            max={3}
            onChange={(value) => set("banes", value)}
          />
          <label className="flex items-center gap-2 text-sm font-semibold text-ink sm:col-span-2">
            <input
              type="checkbox"
              checked={inputs.slSkilled}
              onChange={(event) => set("slSkilled", event.target.checked)}
            />
            Habilidade apropriada (+1)
          </label>
          {inputs.slKind === "test" ? (
            <>
              <Field
                label="Dados de dano (d6)"
                value={inputs.damageDice}
                min={0}
                max={6}
                onChange={(value) => set("damageDice", value)}
              />
              <Field
                label="Modificador de dano"
                value={inputs.damageModifier}
                min={-6}
                max={10}
                onChange={(value) => set("damageModifier", value)}
              />
              <p className="text-xs text-ink-muted sm:col-span-2">
                No corpo a corpo, o dano soma o modificador de Força.
              </p>
            </>
          ) : (
            <p className="text-xs text-ink-muted sm:col-span-2">
              Pague o custo do feitiço em PV antes de rolar.
            </p>
          )}
        </>
      )}
    </div>
  );
}

/** What the player needs after the dice: PV to pass, damage and, on an accepted failed spell, the Curse. */
export function ShadowlordsAftermath({
  roll,
  sheet,
}: {
  roll: DiceRoll;
  sheet?: Entity<SheetData>;
}) {
  const [accepted, setAccepted] = useState("");
  const [paidRoll, setPaidRoll] = useState("");
  const outcome = roll.shadowlords;
  if (!outcome || !("success" in outcome)) return null;
  const hitPoints = sheet ? numberValue(sheet, "pv_atual") : null;
  // Paying turns the failure: the damage rolled with the test counts and there is no Curse.
  const paid = paidRoll === roll.id;
  const passed = outcome.success || paid;
  return (
    <div
      className="parchment-inset mt-3 space-y-2 p-3 text-sm text-ink"
      aria-label="Depois da rolagem"
    >
      {!passed && accepted !== roll.id && (
        <>
          <p className="font-semibold">
            Faltam {outcome.missing}. Gaste {outcome.missing} PV para passar.
            {hitPoints !== null && ` PV atual: ${hitPoints}.`}
            {hitPoints !== null &&
              outcome.missing >= hitPoints &&
              " Esse gasto leva a 0 PV: morte."}
          </p>
          <p className="text-xs text-ink-muted">
            Anote o gasto na ficha. O rolador não altera os PV.
          </p>
          <Btn type="button" variant="outline" size="sm" onClick={() => setPaidRoll(roll.id)}>
            Gastei {outcome.missing} PV
          </Btn>
        </>
      )}
      {paid && (
        <p className="font-semibold" role="status">
          Sucesso com {outcome.missing} PV. Anote o gasto na ficha.
        </p>
      )}
      {outcome.potential_damage !== null && (
        <p className="font-semibold">
          {passed ? "Dano" : "Dano se gastar os PV"}: {outcome.potential_damage}
        </p>
      )}
      {!paid &&
        outcome.curse &&
        (accepted === roll.id ? (
          <p role="status">
            Maldição {outcome.curse.roll}: {outcome.curse.effect} (p. 61)
          </p>
        ) : (
          <Btn type="button" variant="outline" size="sm" onClick={() => setAccepted(roll.id)}>
            Aceitar a falha e ver a Maldição
          </Btn>
        ))}
    </div>
  );
}
