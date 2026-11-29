import { OneRingCharacterBuilder } from "@/components/nexus/OneRingCharacterBuilder";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { SYSTEM_STARTERS, type SystemStarter } from "@/lib/system-starters.ts";
import type { FieldValue, SheetField, SheetTemplate } from "@/lib/sheet-template.ts";
import { creationGroups, creationStepLabel, identityFields, masterGrantedFieldIds, reconcileDependentValues, validateFields, characterNameField } from "@/lib/sheet-creation.ts";
import { FieldInput } from "@/components/nexus/FieldInput";
import { GrimoireShelf } from "@/components/nexus/GrimoireShelf";
import { GrantPicker, GrantSummary, PowerPicker } from "@/components/nexus/CreationGrants";
import { applyGrants, creationRuleViolations, grantChoiceFieldIds, grantedItems, grantedNumbers, grantProblems, grantRules, powerRules, ruleMessage, selectedCase, staleGrantChoices } from "@/lib/creation-grants.ts";
import { Btn, LocalGate, PageHeader, Panel, Tag } from "@/components/nexus/ui";
import { computeFormulas, focusSheetError, IDENTITY_LABELS, prepareSheetValues, wizardTransition } from "@/lib/nexus/sheets";
import { useNexus } from "@/lib/nexus/store";
import type { JsonValue } from "@/lib/mobile-sync/index.ts";
import { makeSheetStarter } from "@/lib/nexus/remote-adapter";
import { DistributionControls, distributionProblems } from "@/components/nexus/DistributionControls";
import { distributionRulesFor, matchingDistribution } from "@/lib/creation-distributions";
import { stepHelp } from "@/lib/step-help";
import { hunterTemplateCreationProblems } from "@/lib/nexus/hunter-creation";
import { choosePriority, freebieItemPoints, lockedFieldIds, priorityPatch, priorityRules, tallyPriority, type PriorityChoices } from "@/lib/priority-points";
import { cyberwarePatch, cyberwareRules, weightedBudgetSpent } from "@/lib/cyberware.ts";
import { CyberwarePicker } from "@/components/nexus/CyberwarePicker";
import { SheetPortrait } from "@/components/nexus/SheetPortrait";
import { cprStartingInventory } from "@/lib/cpr-creation-data.ts";
import { v20PowerReferences } from "../../../shared/v20/power-references";

export const Route = createFileRoute("/fichas/nova")({
  head: () => ({
    meta: [
      { title: "Nova ficha guiada | RPG-Atlas Mobile" },
      { name: "description", content: "Criação guiada de fichas de Vampiro V5, Caçador, O Um Anel, Shadow of the Demon Lord, Demônio: A Queda e Cyberpunk RED." },
      { property: "og:title", content: "Nova ficha guiada | RPG-Atlas Mobile" },
      { property: "og:description", content: "Criação guiada de fichas de Vampiro V5, Caçador, O Um Anel, Shadow of the Demon Lord, Demônio: A Queda e Cyberpunk RED." },
    ],
  }),
  component: NewSheet,
});

function NewSheet() {
  const { mode, list } = useNexus();
  const [starter, setStarter] = useState<WizardStarter | null>(null);
  const templates = useMemo(() => {
    if (mode === "local") return SYSTEM_STARTERS.map((item) => ({ ...item, templateId: null as string | null, systemKey: item.id }));
    return list<Record<string, JsonValue>>("system_templates")
      .filter((row) => row.data.status === "approved" && typeof row.data.name === "string" && typeof row.data.version === "number")
      .map((row) => makeSheetStarter({ id: row.id, name: String(row.data.name), version: Number(row.data.version), schema: row.data.schema ?? {} }))
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [list, mode]);
  return (
    <div data-system-theme={starter?.systemKey === "demon-the-fallen" ? "demon-the-fallen" : undefined} className="sheet-system-theme space-y-4">
      <PageHeader title="Nova ficha" subtitle="Criação guiada com modelos-base parciais. Consulte as fontes oficiais para as regras completas." />
      <LocalGate>
        {starter ? (starter.template.system_key === "one-ring" && starter.template.rules_profile_version === 3 ? <OneRingNewCharacter starter={starter} onCancel={()=>setStarter(null)} /> : <Wizard starter={starter} onCancel={() => setStarter(null)} />) : templates.length > 0 ? (
          <GrimoireShelf
            label="Estante de sistemas"
            openLabel="Criar personagem"
            books={templates.map((s) => ({ id: s.id, title: s.label, subtitle: `${s.template.name} · ${s.template.fields.length} campos`, systemKey: s.systemKey, art: true }))}
            onOpen={(book) => { const chosen = templates.find((s) => s.id === book.id); if (chosen) setStarter(chosen); }}
          />
        ) : <p className="parchment p-4 text-sm text-ink-muted">{mode === "connected" ? "Esta campanha não tem modelos aprovados compatíveis para criar fichas." : "Nenhum modelo local está disponível."}</p>
        }
      </LocalGate>
    </div>
  );
}

type WizardStarter = { id: string; label: string; systemKey: string; templateId: string | null; template: SheetTemplate; values: Record<string, FieldValue> };

function OneRingNewCharacter({starter,onCancel}:{starter:WizardStarter;onCancel:()=>void}) {
  const {create,mode,accountId,campaignId}=useNexus();
  const navigate=useNavigate();
  const [portrait, setPortrait] = useState<string | null>(null);
  const [portraitBusy, setPortraitBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  return <><Btn variant="outline" onClick={onCancel} disabled={saving}>Trocar modelo</Btn>
    <Panel><SheetPortrait src={portrait} onChange={setPortrait} onBusyChange={setPortraitBusy} disabled={saving} /></Panel>
    <OneRingCharacterBuilder accountId={accountId} campaignId={campaignId} templateId={starter.templateId ?? "local-one-ring-v3"} initialValues={starter.values} busy={portraitBusy} saveMode={mode==="connected" ? "queued" : "local"} onSave={async(values)=>{
    setSaving(true);
    const payload:Record<string,JsonValue>=mode==="connected" ? {template_id:starter.templateId!,name:String(values.nome),values} : {name:String(values.nome),system_key:"one-ring",template_name:starter.template.name,template_version:3,values,effects:[]};
    if (portrait) payload.portrait_data = portrait;
    try {
      const id=await create("character_sheets",payload);
      toast.success(mode==="connected" ? "Ficha enviada para confirmação pelo servidor." : "Ficha criada apenas no modo local.");
      await navigate({to:"/fichas",search:{ficha:id}});
    } finally {
      setSaving(false);
    }
  }}/></>;
}

function Wizard({ starter, onCancel }: { starter: WizardStarter; onCancel: () => void }) {
  const template = starter.template;
  const [priorityChoices, setPriorityChoices] = useState<PriorityChoices>({});
  const { create, mode } = useNexus();
  const navigate = useNavigate();
  // Templates from the server start empty; the base grants (Humanity 7, disciplines at 0) land at once.
  // XP and pool meta currencies start at zero in a campaign; only the master grants them (the database refuses otherwise).
  const masterGranted = useMemo(() => mode === "connected" ? masterGrantedFieldIds(template) : new Set<string>(), [mode, template]);
  const [values, setValues] = useState<Record<string, FieldValue>>(() => {
    const initial = { ...starter.values, ...applyGrants(template, starter.values, starter.values) };
    for (const id of masterGranted) if (template.fields.some((field) => field.id === id && field.kind === "number")) initial[id] = 0;
    return { ...initial, ...cyberwarePatch(template, initial, grantedItems(template, initial)) };
  });
  const [problems, setProblems] = useState<string[]>([]);
  const [picker, setPicker] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [removed, setRemoved] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [portrait, setPortrait] = useState<string | null>(null);
  const [portraitBusy, setPortraitBusy] = useState(false);
  const [distributionChoices, setDistributionChoices] = useState<Record<string, number>>({});
  const nameField = characterNameField(template);
  const choiceFieldIds = useMemo(() => grantChoiceFieldIds(template), [template]);
  const idFields = identityFields(template).filter((field) => !choiceFieldIds.has(field.id));
  const labels = useMemo(() => new Map(template.fields.map((field) => [field.id, field.label])), [template]);
  const pickRules = useMemo(() => new Map(powerRules(template).map((rule) => [rule.collection, rule])), [template]);
  const implantRules = useMemo(() => new Map(cyberwareRules(template).map((rule) => [rule.collection, rule])), [template]);
  const humanityFields = useMemo(() => new Set(cyberwareRules(template).map((rule) => rule.humanity_field)), [template]);
  const enforced = grantedNumbers(template, values).enforced;
  const lockedPriority = lockedFieldIds(template, values);
  const lockedItems = grantedItems(template, values);
  const groups = creationGroups(template);
  const steps = useMemo(() => [
    { key: "identity", label: creationStepLabel("identity"), fields: [...(nameField ? [nameField] : []), ...idFields] },
    ...groups.map((g) => ({ key: g.step, label: creationStepLabel(g.step), fields: g.fields })),
    { key: "review", label: "Revisão", fields: [] },
  ], [template]); // eslint-disable-line react-hooks/exhaustive-deps
  const [step, setStep] = useState(0);
   const current = steps[step] ?? steps[0];
   if (!current) return null;
  const formulas = computeFormulas(template, values);
  const currentIds = current.fields.map((field) => field.id);
  const pendingDistributionIds = new Set(distributionRulesFor(template, currentIds)
    .filter((rule) => rule.options.length > 1 && (distributionChoices[rule.id] ?? matchingDistribution(rule, values)) < 0)
    .flatMap((rule) => rule.fields));

  const onChange = (id: string, v: FieldValue | undefined) => {
    const next = { ...values };
    if (v === undefined) delete next[id]; else next[id] = v;
    const r = reconcileDependentValues(template, next);
    // Clan and predator packages land on the sheet at once; the picks they offer open in a picker.
    const granted = { ...r.values, ...applyGrants(template, values, r.values) };
    Object.assign(granted, priorityPatch(template, values, granted));
    for (const stale of staleGrantChoices(template, granted)) delete granted[stale];
    // Humanity follows the implants (Cyberpunk RED); the player never types it.
    Object.assign(granted, cyberwarePatch(template, granted, grantedItems(template, granted)));
    setRemoved(r.removedIds.filter((rid) => values[rid] !== undefined && r.values[rid] === undefined));
    setValues(granted);
    // A paired field (Convicção / Pedra de Toque) answers its partner's "fill both" error too.
    setErrors((e) => { const n = { ...e }; delete n[id]; for (const f of template.fields) if (f.paired_with === id) delete n[f.id]; return n; });
    setProblems([]);
    const opened = grantRules(template).find((rule) => rule.field === id && values[id] !== v && (selectedCase(rule, granted)?.choices?.length ?? 0) > 0);
    if (opened) setPicker(opened.id);
  };

  const focusProblems = () => requestAnimationFrame(() => document.getElementById("nova-regras")?.focus());

  /** Clan, predator and power checks plus the point distributions that live on these fields. */
  const stepProblems = (fields: SheetField[]) => {
    const ids = new Set(fields.map((field) => field.id));
    const priority = priorityRules(template).flatMap((rule) => {
      const tally = tallyPriority(template, rule, values, priorityChoices);
      const touched = tally.pools.filter((pool) => pool.groups.some((group) => group.fieldIds.some((id) => ids.has(id))));
      // Merits spend and Flaws add bonus points, so those collections also answer for the budget.
      const itemsHere = [...(rule.freebie_items?.spend ?? []), ...(rule.freebie_items?.earn ? [rule.freebie_items.earn.collection] : [])].some((id) => ids.has(id));
      return [
        ...touched.flatMap((pool) => [
          ...pool.problems,
          ...(pool.shortfall ? [`${pool.pool.label}: faltam ${pool.shortfall} pontos da distribuição inicial`] : []),
        ]),
        ...((touched.length || itemsHere) && tally.remaining < 0 ? [`Bônus: ${-tally.remaining} a mais que os ${tally.remaining + tally.bonus} disponíveis.`] : []),
      ];
    });
    return [
      ...priority,
      ...distributionProblems(template, values, ids, distributionChoices),
      ...grantProblems(template, values, ids, labels),
      ...creationRuleViolations(template, values)
        .filter((rule) => rule.type !== "select_grants" && rule.type !== "power_picks" && rule.type !== "priority_points" && rule.type !== "collection_points"
          && (rule.fields.some((fieldId) => ids.has(fieldId)) || (rule.type === "cyberware_picks" && ids.has(rule.collection))))
        .map(ruleMessage),
    ];
  };

  const goTo = (target: number) => {
    const result = wizardTransition(steps, step, target, values, template);
    if (target > step && !Object.keys(result.errors).length) {
      for (let i = 0; i < Math.min(target, steps.length - 1); i++) {
        const found = stepProblems(steps[i]?.fields ?? []);
        if (found.length) { setErrors({}); setProblems(found); setStep(i); focusProblems(); return; }
      }
    }
    setProblems([]);
    setErrors(result.errors);
    setStep(result.step);
    focusSheetError("nova", result.errors);
  };

  const save = async () => {
    const prepared = prepareSheetValues(template, values, "");
    const all = prepared.errors;
    if (Object.keys(all).length) {
      setErrors(all);
      const invalidStep = steps.findIndex((s) => s.fields.some((f) => all[f.id]));
      if (invalidStep >= 0) setStep(invalidStep);
      focusSheetError("nova", all); toast.error("Há campos para revisar."); return;
    }
    // The database refuses a sheet that breaks a creation rule; say why before it syncs.
    const violations = creationRuleViolations(template, prepared.values);
    const hunterProblems = hunterTemplateCreationProblems(template, prepared.values);
    if (violations.length || hunterProblems.length) {
      setProblems([...violations.map(ruleMessage), ...hunterProblems]);
      const invalidStep = steps.findIndex((s) => s.fields.some((f) => violations.some((rule) => rule.fields.includes(f.id) || ("field" in rule && rule.field === f.id) || ("collection" in rule && rule.collection === f.id))));
      if (invalidStep >= 0) setStep(invalidStep);
      focusProblems(); toast.error("A ficha não segue as regras de criação."); return;
    }
    setSaving(true);
    try {
      const stored = mode === "connected" ? prepared.values : { ...prepared.values, ativo_na_sessao: true };
      const name = prepared.name;
      const payload: Record<string, JsonValue> = mode === "connected"
        ? { template_id: starter.templateId!, name, values: stored as Record<string, JsonValue> }
        : { name, system_key: starter.systemKey, template_name: template.name, template_version: template.version, values: stored as Record<string, JsonValue>, effects: [] };
      if (portrait) payload.portrait_data = portrait;
      const id = await create("character_sheets", payload);
      // Starting items (e.g. the Nomad vehicle). A failure here must not undo the created sheet.
      let inventoryFailed = false;
      for (const row of cprStartingInventory(template.system_key, prepared.values)) {
        try {
          await create("character_inventory", { ...row, quantity: 1, resource_cost: 0, damage_bonus: 0, protection: 0, acquired: true, equipped: false, sort_order: 0, sheet_id: id }, { dependsOnEntities: [["character_sheets", id]] });
        } catch { inventoryFailed = true; }
      }
      if (inventoryFailed) toast.warning("Ficha criada, mas o veículo inicial não entrou no inventário. Adicione-o manualmente.");
      toast.success(mode === "connected" ? "Ficha na fila local; a API confirma após sincronização." : "Ficha salva neste aparelho e selecionada na sessão.");
      void navigate({ to: "/fichas", search: { ficha: id } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally { setSaving(false); }
  };

  const identityKinds = current.key === "identity"
    ? Object.entries(IDENTITY_LABELS).filter(([k]) => idFields.some((f) => f.identity_kind === k)).map(([, l]) => l) : [];

  return (
    <div className="space-y-4">
      <ol className="flex gap-1 overflow-x-auto pb-1" aria-label="Etapas">
        {steps.map((s, i) => (
          <li key={s.key}>
            <Btn variant="ghost" onClick={() => goTo(i)}
              aria-current={i === step ? "step" : undefined}
              className={`tap whitespace-nowrap rounded-full px-3 text-xs font-semibold ${i === step ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"}`}>
              {i + 1}. {s.label}
            </Btn>
          </li>
        ))}
      </ol>
      <Panel title={`${starter.label} · ${current.label}`} actions={identityKinds.map((k) => <Tag key={k} tone="gold">{k}</Tag>)}>
        {(current.key === "identity" || current.key === "review") && <SheetPortrait src={portrait} onChange={setPortrait} onBusyChange={setPortraitBusy} disabled={saving} />}
        {stepHelp(template.system_key, current.key) && <p className="mb-3 text-sm text-ink-muted">{stepHelp(template.system_key, current.key)}</p>}
        {template.system_key === "vampire-v5" && currentIds.some((id) => id === "vantagens" || id === "defeitos") && (
          <p className="mb-3 text-sm text-ink-muted">Vantagens e Defeitos são opcionais. Deixe em branco para pular a compra.</p>
        )}
        {removed.length > 0 && (
          <p className="parchment-inset mb-3 p-3 text-sm text-ink" role="status">Algumas escolhas dependentes foram limpas por incompatibilidade: {removed.join(", ")}. Revise.</p>
        )}
        {problems.length > 0 && (
          <div id="nova-regras" tabIndex={-1} className="parchment-inset mb-3 p-3 text-sm text-ink" role="alert">
            <p className="font-semibold">Regras de criação</p>
            <ul className="mt-1 list-disc pl-5">{problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>
          </div>
        )}
        <DistributionControls template={template} values={values} ids={currentIds} choices={distributionChoices}
          onChoose={(id, option) => { setDistributionChoices((previous) => ({ ...previous, [id]: option })); setProblems([]); }} />
        {priorityRules(template).map((rule) => {
          const tally = tallyPriority(template, rule, values, priorityChoices);
          const pools = tally.pools.filter((pool) => current.key === "review" || pool.groups.some((group) => group.fieldIds.some((id) => currentIds.includes(id))));
          const spec = rule.freebie_items;
          const itemsHere = current.key === "review" || [...(spec?.spend ?? []), ...(spec?.earn ? [spec.earn.collection] : [])].some((id) => currentIds.includes(id));
          const items = freebieItemPoints(rule, values);
          // Flaws add bonus points up to their cap, so the total moves with them.
          const available = tally.remaining + tally.bonus;
          return pools.length || (spec && itemsHere) ? <div key={rule.id} className="parchment-inset mb-3 p-3 text-sm text-ink" role="status" aria-live="polite">
            <p className={`font-semibold ${tally.remaining < 0 ? "text-destructive" : ""}`}>{tally.remaining < 0
              ? `Bônus: ${-tally.remaining} a mais que os ${available} disponíveis`
              : `Pontos bônus: restam ${tally.remaining} de ${available}`}</p>
            {spec && (items.spent || items.earned) ? <p>Qualidades custam {items.spent}; Defeitos somam {items.earned}{spec.earn ? ` (até ${spec.earn.max})` : ""}.</p> : null}
            {pools.map((pool) => <fieldset key={pool.pool.id} className="mt-2">
              <legend className="font-semibold">{pool.pool.label}</legend>
              {pool.groups.map((group, index) => <div key={group.label} className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-1">
                <span>{group.label}</span>
                {template.system_key === "vampire-v3" && pool.pool.id === "atributos" && current.key !== "review" && <select
                  className="field-input w-auto"
                  aria-label={`Pontos iniciais para ${group.label}`}
                  value={priorityChoices[pool.pool.id] ? group.free : ""}
                  onChange={(event) => {
                    const points = Number(event.target.value);
                    setPriorityChoices((previous) => ({
                      ...previous,
                      [pool.pool.id]: choosePriority(previous[pool.pool.id] ?? pool.groups.map((entry) => entry.free), index, points),
                    }));
                    setProblems([]);
                  }}
                >
                  <option value="" disabled>Automático ({group.free})</option>
                  {pool.pool.budgets.map((points) => <option key={points} value={points}>{points} pontos</option>)}
                </select>}
                <strong>{group.spent} de {group.free}</strong>
              </div>)}
            </fieldset>)}
          </div> : null;
        })}
        {current.key !== "review" && (template.creation_rules ?? []).map((rule) => {
          if (rule.type !== "group_sum" && rule.type !== "weighted_budget") return null;
          if (!rule.fields.some((id) => currentIds.includes(id))) return null;
          const spent = rule.type === "weighted_budget" ? weightedBudgetSpent(rule, values) ?? 0
            : rule.fields.reduce((sum, id) => sum + (typeof values[id] === "number" ? values[id] as number : 0), 0);
          const target = rule.type === "weighted_budget" ? rule.budget : rule.max ?? rule.min ?? 0;
          return <p key={rule.id} className={`parchment-inset mb-3 p-3 text-sm font-semibold ${spent === target ? "text-ink" : "text-destructive"}`} role="status" aria-live="polite">
            {rule.label}: {spent} de {target} pontos{rule.type === "weighted_budget" ? " (algumas custam 2 por nível)" : ""}
          </p>;
        })}
        {current.key === "identity" && cprStartingInventory(template.system_key, values).map((row) => <p key={row.name} className="parchment-inset mb-3 p-3 text-sm text-ink" role="status">A Moto do Nômade entra no inventário: {row.name}</p>)}
        {current.key === "review" ? <Review starter={starter} values={values} formulas={formulas} /> : (
          <div className="grid gap-3 sm:grid-cols-2">
            {current.fields.map((f) => {
              if (pendingDistributionIds.has(f.id)) return null;
              // V3: disciplines outside the clan and virtues outside the chosen Path stay off the step.
              if (lockedPriority.has(f.id)) return null;
              if (masterGranted.has(f.id) && f.kind === "number") {
                return <FieldInput key={f.id} template={template} field={f} values={values} onChange={onChange} idPrefix="nova" fixed={0} fixedNote="Concedido pelo Mestre durante a crônica" />;
              }
              const fixed = f.kind === "number" ? enforced.get(f.id) : undefined;
              // Disciplines the clan and predator leave at zero stay off the step.
              if (fixed === 0 && f.creation_step === "traits") return null;
              if (template.system_key === "vampire-v20" && f.kind === "collection" && !f.item_options && !pickRules.has(f.id) && (f.id === "poderes" || f.id === "rituais")) {
                const stored = values[f.id];
                const selected = Array.isArray(stored) ? stored : [];
                const choices = v20PowerReferences(f.id, values).filter((item) => !selected.includes(item));
                const update = (items: string[]) => onChange(f.id, items);
                return <fieldset key={f.id} disabled={saving}>
                  <legend>{f.label}</legend>
                  <label>Referência do livro básico <select value="" onChange={(event) => {
                    if (event.target.value) update([...selected, event.target.value]);
                  }}>
                    <option value="">{choices.length ? "Adicionar referência" : "Nenhuma referência disponível para os níveis atuais"}</option>
                    {choices.map((item) => <option key={item} value={item}>{item}</option>)}
                  </select></label>
                  <FieldInput template={template} field={f} values={values} error={errors[f.id]} onChange={onChange} idPrefix="nova" />
                </fieldset>;
              }
              const implantRule = f.kind === "collection" ? implantRules.get(f.id) : undefined;
              if (implantRule) return <CyberwarePicker key={f.id} field={f} rule={implantRule} values={values} granted={lockedItems.get(f.id) ?? []} error={errors[f.id]} onChange={onChange} />;
              if (humanityFields.has(f.id)) return <FieldInput key={f.id} template={template} field={f} values={values} onChange={onChange} idPrefix="nova" fixed={typeof values[f.id] === "number" ? values[f.id] as number : 0} fixedNote="Calculada pelos implantes" />;
              const pickRule = f.kind === "collection" ? pickRules.get(f.id) : undefined;
              if (pickRule) return <PowerPicker key={f.id} field={f} rule={pickRule} values={values} error={errors[f.id]} onChange={onChange} idPrefix="nova" />;
              const owners = fixed === undefined ? [] : grantRules(template).filter((rule) => rule.fields.includes(f.id)).map((rule) => rule.label);
              return <FieldInput key={f.id} template={template} field={f} values={values} error={errors[f.id]} formula={formulas[f.id]} onChange={onChange} idPrefix="nova" fixed={fixed}
                fixedNote={owners.length ? `Definido por ${owners.join(" e ")}` : undefined} lockedItems={lockedItems.get(f.id)} />;
            })}
            {current.key === "identity" && <GrantSummary template={template} values={values} onPick={setPicker} />}
          </div>
        )}
      </Panel>
      {picker && (() => {
        const rule = grantRules(template).find((item) => item.id === picker);
        return rule ? <GrantPicker rule={rule} values={values} onChange={onChange} onClose={() => setPicker(null)} /> : null;
      })()}
      <div className="flex flex-wrap justify-between gap-2">
        <Btn variant="forest" onClick={step === 0 ? onCancel : () => setStep(step - 1)}>{step === 0 ? "Trocar sistema" : "Voltar"}</Btn>
        {current.key === "review"
          ? <Btn onClick={() => void save()} disabled={saving || portraitBusy}>{saving ? "Salvando…" : "Criar personagem"}</Btn>
           : <Btn onClick={() => goTo(step + 1)}>Avançar</Btn>}
      </div>
    </div>
  );
}

function Review({ starter, values, formulas }: { starter: WizardStarter; values: Record<string, FieldValue>; formulas: ReturnType<typeof computeFormulas> }) {
  const shown = starter.template.fields.filter((f) => values[f.id] !== undefined && values[f.id] !== "" && !(Array.isArray(values[f.id]) && (values[f.id] as string[]).length === 0));
  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-muted">Nenhuma rolagem acontece ao salvar. Valores calculados são somente leitura.</p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
        {shown.map((f) => (
          <div key={f.id} className="min-w-0"><dt className="text-ink-muted">{f.label}</dt><dd className="truncate font-semibold text-ink">{Array.isArray(values[f.id]) ? (values[f.id] as string[]).join(", ") : String(values[f.id])}</dd></div>
        ))}
        {Object.entries(formulas).map(([id, r]) => (
          <div key={id}><dt className="text-ink-muted">{starter.template.fields.find((f) => f.id === id)?.label}</dt><dd className="font-semibold text-ink">{r.ok ? r.value : "…"}</dd></div>
        ))}
      </dl>
    </div>
  );
}

