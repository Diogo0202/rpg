"use client";

import { useState } from "react";

import type { FieldValue, SheetTemplate } from "../../shared/rules/sheet-template";
import { SYSTEM_STARTERS } from "../../shared/rules/system-starters";
import { V5_CONVICTION_RULE } from "../../shared/rules/v5-creation-data";
import { HomebrewClanEditor } from "./homebrew-clan-editor";
import { SheetCreationWizard } from "./sheet-creation-wizard";

/**
 * Development-only harness: the creation wizard on a Vampire (V5 or V3), Shadow of the Demon Lord, Demônio: A Queda,
 * Mutantes & Malfeitores or Shadowlords starter with in-memory values, so distribution modes, counters, priority points and ancestry grants
 * can be checked without Supabase. Served only by app/dev/sheet-wizard, which returns 404 outside `next dev`.
 */
const STARTERS = SYSTEM_STARTERS.filter((item) => item.id === "vampire-v5" || item.id === "vampire-v3" || item.id === "shadow-demon-lord" || item.id === "demon-the-fallen" || item.id === "mork-borg" || item.id === "mutantes-malfeitores" || item.id === "shadowlords");
const TEMPLATE_ID = "00000000-0000-4000-8000-0000000000d1";

/** `onlyConviction`: the V5 starter with the Conviction rule alone, so a browser test can reach the story step (test:fichas:ui). */
export function SheetCreationWizardFixture({ onlyConviction = false }: { onlyConviction?: boolean }) {
  const [starterId, setStarterId] = useState<string>("vampire-v5");
  const starter = STARTERS.find((item) => item.id === starterId)!;
  const [schema, setSchema] = useState<SheetTemplate>(onlyConviction ? { ...starter.template, creation_rules: [V5_CONVICTION_RULE] } : starter.template);
  const [values, setValues] = useState<Record<string, FieldValue>>({ ...starter.values });
  const [name, setName] = useState("Mara Quill");
  const stored = { id: TEMPLATE_ID, name: schema.name, version: 1, schema };
  function choose(id: string) {
    const next = STARTERS.find((item) => item.id === id)!;
    setStarterId(id);
    setSchema(next.template);
    setValues({ ...next.values });
  }
  return <main data-system-theme={schema.system_key === "demon-the-fallen" ? "demon-the-fallen" : undefined}
    className="content" style={{ maxWidth: 1180, margin: "0 auto", padding: "0 24px" }}>
    <div role="group" aria-label="Sistema do modelo" style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 24 }}>
      {STARTERS.map((item) => <button key={item.id} type="button" aria-pressed={starterId === item.id} onClick={() => choose(item.id)}
        style={{ minHeight: 40, padding: "8px 14px", border: "1px solid #425e4b", background: starterId === item.id ? "#425e4b" : "transparent", color: starterId === item.id ? "#fff" : "inherit", cursor: "pointer" }}>{item.label}</button>)}
    </div>
    <details style={{ marginTop: 16 }}><summary>Editor de modelo: clãs homebrew</summary><HomebrewClanEditor template={schema} onChange={setSchema} /></details>
    <SheetCreationWizard key={starterId}
      campaignId="00000000-0000-4000-8000-0000000000c1" templates={[stored]} templateId={TEMPLATE_ID} template={schema}
      values={values} name={name} calculated={{}} busy={false} canCreate={false} canGrantResources={false}
      loading={false} loadError="" feedback="" calculationError=""
      onChooseTemplate={() => undefined} onNameChange={setName}
      onValueChange={(id, value) => setValues((current) => {
        const next = { ...current };
        if (value === undefined) delete next[id]; else next[id] = value;
        return next;
      })}
      onSave={async () => undefined} viewerId="00000000-0000-4000-8000-0000000000a1" portraitPath="dev/fixture.webp" onPortraitChange={() => undefined}
    />
  </main>;
}
