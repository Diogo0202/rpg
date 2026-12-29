"use client";

import { useId, useRef, useState, type ReactNode } from "react";

import { MM_EFFECTS, MM_MODIFIERS } from "../../../shared/rules/mm-power-data";
import { emptyPower, formatPower, parsePower, powerCost } from "../../../shared/rules/mm-powers";
import type { MmComponent, MmModifier, MmPickedModifier, MmPower } from "../../../shared/rules/mm-types";
import styles from "./mm-editors.module.css";

export type MmEditorProps = {
  id: string;
  label: ReactNode;
  items: string[];
  busy: boolean;
  errorNode: ReactNode;
  onChange: (items: string[]) => void;
};

export const searchable = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

type ModifierOption = { key: string; entry: MmModifier; mode: MmPickedModifier["mode"] };

const MODIFIER_OPTIONS: ModifierOption[] = MM_MODIFIERS.flatMap((entry) => (["perRank", "flat"] as const)
  .filter((mode) => entry[mode]?.length)
  .map((mode) => ({ key: `${entry.kind}|${entry.name}|${mode}`, entry, mode })));

function optionLabel({ entry, mode }: ModifierOption): string {
  return entry.perRank?.length && entry.flat?.length ? `${entry.name} (${mode === "flat" ? "fixo" : "por graduação"})` : entry.name;
}

/** Base 0 é a perícia aumentada por poder: 1 PP compra 2 graduações. */
const costLabel = (cost: number) => cost ? String(cost) : "½";

const toNumber = (text: string) => text === "" ? 0 : Math.trunc(Number(text));

function ModifierRow({ modifier, busy, onChange, onRemove }: { modifier: MmPickedModifier; busy: boolean; onChange: (next: MmPickedModifier) => void; onRemove: () => void }) {
  const entry = MM_MODIFIERS.find((item) => item.name === modifier.name && item.kind === modifier.kind);
  const values = (modifier.mode === "flat" ? entry?.flat : entry?.perRank) ?? [modifier.value];
  const flat = modifier.mode === "flat";
  const setRanks = (text: string) => {
    const { ranks: _, ...rest } = modifier;
    onChange(text === "" ? rest : { ...rest, ranks: toNumber(text) });
  };
  return <li className={styles.modifier}>
    <span className={styles.modifierName}>{modifier.name}<small>{modifier.kind === "flaw" ? "Falha" : "Extra"}, {flat ? "valor fixo" : "por graduação"}</small></span>
    {values.length > 1 && <label className={`${styles.control} ${styles.narrow}`}>Valor
      <select aria-label={`Valor de ${modifier.name}`} disabled={busy} value={modifier.value} onChange={(event) => onChange({ ...modifier, value: Number(event.target.value) })}>
        {values.map((value) => <option key={value} value={value}>{value}</option>)}
      </select>
    </label>}
    {(!flat || entry?.ranked) && <label className={`${styles.control} ${styles.narrow}`}>{flat ? "Graduações" : "Aplica a N graduações"}
      <input type="number" min={1} inputMode="numeric" disabled={busy} aria-label={flat ? `Graduações de ${modifier.name}` : `${modifier.name}: aplica a quantas graduações`}
        placeholder={flat ? "1" : "Todas"} value={modifier.ranks ?? ""} onChange={(event) => setRanks(event.target.value)} />
    </label>}
    <button type="button" className={styles.button} disabled={busy} aria-label={`Remover ${modifier.name}`} onClick={onRemove}>Remover</button>
  </li>;
}

function ComponentFields({ component, index, busy, canRemove, onChange, onRemove }: {
  component: MmComponent; index: number; busy: boolean; canRemove: boolean; onChange: (next: MmComponent) => void; onRemove: () => void;
}) {
  const [effectQuery, setEffectQuery] = useState("");
  const [modifierQuery, setModifierQuery] = useState("");
  const [picked, setPicked] = useState("");
  const effect = MM_EFFECTS.find((item) => item.name === component.effect);
  const matches = MM_EFFECTS.filter((item) => searchable(item.name).includes(searchable(effectQuery)));
  const effectOptions = effect && !matches.includes(effect) ? [effect, ...matches] : matches;
  const used = new Set(component.modifiers.map((item) => `${item.kind}|${item.name}|${item.mode}`));
  const modifierOptions = MODIFIER_OPTIONS.filter((option) => !used.has(option.key) && searchable(option.entry.name).includes(searchable(modifierQuery)));
  const selected = modifierOptions.find((option) => option.key === picked) ?? (modifierQuery ? modifierOptions[0] : undefined);

  function chooseEffect(name: string) {
    const next = MM_EFFECTS.find((item) => item.name === name);
    onChange({ ...component, effect: name, baseCost: next?.costs[0] ?? 0 });
  }

  function addModifier() {
    if (!selected) return;
    const { entry, mode } = selected;
    onChange({ ...component, modifiers: [...component.modifiers, { name: entry.name, kind: entry.kind, mode, value: entry[mode]![0] }] });
    setPicked("");
    setModifierQuery("");
  }

  return <fieldset className={styles.component}>
    <legend>Efeito {index + 1}</legend>
    <div className={styles.row}>
      <label className={styles.control}>Buscar efeito
        <input type="search" disabled={busy} value={effectQuery} placeholder="Ex.: voo" onChange={(event) => setEffectQuery(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter" && matches[0]) { event.preventDefault(); chooseEffect(matches[0].name); setEffectQuery(""); } }} />
      </label>
      <label className={`${styles.control} ${styles.main}`}>Efeito
        <select disabled={busy} value={component.effect} onChange={(event) => chooseEffect(event.target.value)}>
          <option value="">Selecione ({matches.length})</option>
          {effectOptions.map((item) => <option key={item.name} value={item.name}>{item.name} ({item.costs.map(costLabel).join("/")} PP)</option>)}
        </select>
      </label>
      <label className={`${styles.control} ${styles.narrow}`}>Graduação
        <input type="number" inputMode="numeric" min={1} max={effect?.maxRank} disabled={busy} value={component.ranks || ""} onChange={(event) => onChange({ ...component, ranks: toNumber(event.target.value) })} />
      </label>
      {effect && effect.costs.length > 1 && <label className={`${styles.control} ${styles.narrow}`}>Custo base
        <select disabled={busy} value={component.baseCost} onChange={(event) => onChange({ ...component, baseCost: Number(event.target.value) })}>
          {effect.costs.map((cost) => <option key={cost} value={cost}>{cost ? `${cost} PP por graduação` : "1 PP por 2 graduações"}</option>)}
        </select>
      </label>}
    </div>
    {component.modifiers.length > 0 && <ul className={styles.list} aria-label={`Extras e falhas do efeito ${index + 1}`}>
      {component.modifiers.map((modifier, position) => <ModifierRow key={`${modifier.kind}-${modifier.name}-${modifier.mode}`} modifier={modifier} busy={busy}
        onChange={(next) => onChange({ ...component, modifiers: component.modifiers.map((item, other) => other === position ? next : item) })}
        onRemove={() => onChange({ ...component, modifiers: component.modifiers.filter((_, other) => other !== position) })} />)}
    </ul>}
    <div className={styles.row}>
      <label className={styles.control}>Buscar extra ou falha
        <input type="search" disabled={busy} value={modifierQuery} onChange={(event) => { setModifierQuery(event.target.value); setPicked(""); }}
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addModifier(); } }} />
      </label>
      <label className={styles.control}>Extra ou falha
        <select disabled={busy} value={selected?.key ?? ""} onChange={(event) => setPicked(event.target.value)}>
          <option value="">Selecione ({modifierOptions.length})</option>
          {(["extra", "flaw"] as const).map((kind) => <optgroup key={kind} label={kind === "extra" ? "Extras" : "Falhas"}>
            {modifierOptions.filter((option) => option.entry.kind === kind).map((option) => <option key={option.key} value={option.key}>{optionLabel(option)}</option>)}
          </optgroup>)}
        </select>
      </label>
      <button type="button" className={styles.button} disabled={busy || !selected} onClick={addModifier}>Adicionar modificador</button>
    </div>
    {canRemove && <div><button type="button" className={styles.button} disabled={busy} onClick={onRemove}>Remover efeito {index + 1}</button></div>}
  </fieldset>;
}

/** Item que a calculadora não lê: continua como texto, com o custo digitado à mão. */
function withManualCost(item: string, cost: number): string {
  const text = item.replaceAll("•", "").replace(/\s*\(\d*\)\s*$/, "").trim();
  return cost > 0 ? `${text} (${Math.min(cost, 99)})` : text;
}

/** Só o custo entre parênteses aparece no campo; um número solto no fim é parte do nome. */
const manualCost = (item: string) => /\((\d+)\)\s*$/.exec(item)?.[1] ?? "";

/** Calculadora de poderes: cada poder salvo vira um item de texto com o custo no fim. */
export function MmPowerEditor({ id, label, items, busy, errorNode, onChange }: MmEditorProps) {
  const [draft, setDraft] = useState<MmPower | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const result = draft ? powerCost(draft) : null;

  function open(power: MmPower, index: number | null) {
    setDraft(power);
    setEditing(index);
  }

  function close() {
    setDraft(null);
    setEditing(null);
    // O botão só volta a existir depois que o formulário sai da tela.
    requestAnimationFrame(() => addRef.current?.focus());
  }

  function save() {
    if (!draft || result?.problems.length) return;
    const item = formatPower(draft);
    onChange(editing === null ? [...items, item] : items.map((current, index) => index === editing ? item : current));
    close();
  }

  const setComponents = (components: MmComponent[]) => setDraft((current) => current && { ...current, components });

  return <fieldset className={styles.editor} id={id} tabIndex={-1}>
    <legend>{label}</legend>
    {items.length === 0 ? <p className={styles.hint}>Nenhum poder comprado.</p> : <ul className={styles.list} aria-label="Poderes comprados">
      {items.map((item, index) => {
        const power = parsePower(item);
        const name = power?.name ?? item;
        return <li className={styles.item} key={`${index}-${item.length}`}>
          <span className={styles.itemText}>{item}</span>
          <span className={styles.itemActions}>
            {power ? <button type="button" className={styles.button} disabled={busy || draft !== null} aria-label={`Editar ${name}`} onClick={() => open(power, index)}>Editar</button>
              : <label className={`${styles.control} ${styles.narrow}`}>Custo (PP)
                <input type="number" inputMode="numeric" min={1} max={99} disabled={busy} aria-label={`Custo de ${name}`} value={manualCost(item)}
                  onChange={(event) => onChange(items.map((current, other) => other === index ? withManualCost(current, toNumber(event.target.value)) : current))} />
              </label>}
            <button type="button" className={styles.button} disabled={busy || draft !== null} aria-label={`Remover ${name}`} onClick={() => { onChange(items.filter((_, other) => other !== index)); close(); }}>Remover</button>
          </span>
        </li>;
      })}
    </ul>}

    {draft === null ? <div><button ref={addRef} type="button" className={styles.primary} disabled={busy} onClick={() => open(emptyPower(), null)}>Adicionar poder</button></div>
      : <div className={styles.panel} role="group" aria-labelledby={titleId}>
        <strong id={titleId}>{editing === null ? "Novo poder" : "Editar poder"}</strong>
        <label className={styles.control}>Nome do poder
          <input autoFocus maxLength={80} disabled={busy} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
        </label>
        {draft.components.map((component, index) => <ComponentFields key={`${draft.components.length}-${index}`} component={component} index={index} busy={busy}
          canRemove={draft.components.length > 1}
          onChange={(next) => setComponents(draft.components.map((item, other) => other === index ? next : item))}
          onRemove={() => setComponents(draft.components.filter((_, other) => other !== index))} />)}
        <div><button type="button" className={styles.button} disabled={busy} onClick={() => setComponents([...draft.components, ...emptyPower().components])}>Adicionar efeito ligado</button></div>
        <div className={styles.row}>
          <label className={styles.control}>Efeito Alternativo
            <select disabled={busy} value={draft.alternate ?? ""} onChange={(event) => setDraft({ ...draft, alternate: (event.target.value || null) as MmPower["alternate"] })}>
              <option value="">Não</option><option value="static">Estático (1 PP)</option><option value="dynamic">Dinâmico (2 PP)</option>
            </select>
          </label>
          <label className={styles.control}>Removível
            <select disabled={busy} value={draft.removable ?? ""} onChange={(event) => setDraft({ ...draft, removable: (event.target.value || null) as MmPower["removable"] })}>
              <option value="">Não</option><option value="removable">Removível</option><option value="easily">Facilmente Removível</option>
            </select>
          </label>
        </div>
        <div role="status" aria-live="polite">
          <p className={styles.cost}>Custo: {result!.cost} PP{result!.cost !== result!.fullCost ? ` (custo cheio ${result!.fullCost})` : ""}</p>
          {result!.problems.length > 0 && <ul className={styles.problems}>{result!.problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>}
        </div>
        <div className={styles.row}>
          <button type="button" className={styles.primary} disabled={busy || result!.problems.length > 0} onClick={save}>Salvar poder</button>
          <button type="button" className={styles.button} disabled={busy} onClick={close}>Cancelar</button>
        </div>
      </div>}
    {errorNode}
  </fieldset>;
}
