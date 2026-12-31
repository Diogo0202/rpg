"use client";

import { useState, type FormEvent } from "react";
import {
  COMPANION_MAX_NUMBER, COMPANION_NUMBERS, COMPANION_TEXTS, companionFromNotes, companionSummary, validateCompanion, type CompanionProfile,
} from "../../shared/rules/companion";
import { printableCompanionHtml } from "../lib/printable-companion";

type Draft = Record<string, string>;

const toDraft = (companion: CompanionProfile | null | undefined): Draft => Object.fromEntries(
  Object.entries(companion ?? {}).map(([key, value]) => [key, Array.isArray(value) ? value.join("\n") : String(value)]),
);

/** Campos vazios ficam de fora: um veículo pode não ter atributos. */
export function profileFromDraft(draft: Draft): CompanionProfile | null {
  const profile: Record<string, unknown> = {};
  for (const [key] of COMPANION_TEXTS) if (draft[key]?.trim()) profile[key] = draft[key].trim();
  for (const [key] of COMPANION_NUMBERS) if (draft[key]?.trim()) profile[key] = Number(draft[key]);
  const traits = (draft.traits ?? "").split("\n").map((trait) => trait.trim()).filter(Boolean);
  if (traits.length) profile.traits = traits;
  return Object.keys(profile).length ? validateCompanion(profile) : null;
}

export function CompanionPanel({ item, owner, canEdit, busy, onSave }: {
  item: { name: string; category: string; notes: string; version: number; companion?: CompanionProfile | null };
  owner: string;
  canEdit: boolean;
  busy: boolean;
  /** Grava com a versão lida do item; a recusa aparece no inventário e devolve `false`. */
  onSave: (patch: { companion: CompanionProfile | null; notes?: string }, message: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  // Versão do item quando o rascunho foi aberto: o rascunho não vale para outra.
  const [draftVersion, setDraftVersion] = useState(0);
  const [error, setError] = useState("");
  const companion = item.companion ?? null;
  const conversion = companion ? null : companionFromNotes(item.notes);
  const health = companion?.health ?? 0;
  const damage = companion?.damage_taken ?? 0;
  const blocked = busy || !canEdit;
  const stale = draft !== null && item.version !== draftVersion;

  function setDamage(next: number) {
    if (blocked || !companion || next < 0 || next > health) return;
    void onSave({ companion: { ...companion, damage_taken: next } }, `Vitalidade de ${item.name}: ${health - next} de ${health}.`);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || stale) return;
    try {
      const profile = profileFromDraft(draft);
      setError("");
      if (await onSave({ companion: profile }, `Perfil de ${item.name} salvo.`)) setDraft(null);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Perfil inválido."); }
  }

  function print() {
    if (!companion) return;
    const html = printableCompanionHtml({ name: item.name, category: item.category, owner, notes: item.notes, companion });
    const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
    window.open(url, "_blank", "noopener,noreferrer");
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  return <section className="companion-panel" aria-label={`Companheiro ${item.name}`}>
    {companion ? <p>{companionSummary(companion)}</p> : <p>Sem perfil cadastrado.</p>}
    {health > 0 && <div className="companion-vitality" role="group" aria-label={`Vitalidade de ${item.name}`}>
      <button type="button" className="quiet" aria-disabled={blocked || damage >= health} onClick={() => setDamage(damage + 1)}>Sofrer 1 de dano</button>
      <button type="button" className="quiet" aria-disabled={blocked || damage <= 0} onClick={() => setDamage(damage - 1)}>Curar 1</button>
      <span>{health - damage} de {health}</span>
    </div>}
    <div className="actions">
      <button type="button" className="quiet" disabled={blocked} aria-expanded={draft !== null} onClick={() => { setDraft(draft ? null : toDraft(companion)); setDraftVersion(item.version); setError(""); }}>Editar perfil de {item.name}</button>
      {companion && <button type="button" className="quiet" onClick={print}>Imprimir {item.name}</button>}
      {conversion && <button type="button" className="quiet" disabled={blocked} onClick={() => void onSave(conversion, `Perfil das notas de ${item.name} convertido.`)}>Converter perfil das notas</button>}
    </div>
    {draft && <form className="inventory-form" onSubmit={save}>
      {COMPANION_TEXTS.map(([key, label, limit]) => <label key={key}>{label}<input maxLength={limit} value={draft[key] ?? ""} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} /></label>)}
      <div className="companion-numbers">{COMPANION_NUMBERS.map(([key, label]) => <label key={key}>{label}<input type="number" min={0} max={COMPANION_MAX_NUMBER} step={1} value={draft[key] ?? ""} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} /></label>)}</div>
      <label>Traços, um por linha<textarea rows={3} value={draft.traits ?? ""} onChange={(event) => setDraft({ ...draft, traits: event.target.value })} /></label>
      {stale && <p role="alert" className="notice">O item mudou depois que a edição começou. Cancele e abra o perfil de novo para não apagar a mudança.</p>}
      {error && <p role="alert" className="notice">{error}</p>}
      <div className="actions">
        <button type="submit" className="primary" disabled={blocked || stale}>Salvar perfil</button>
        <button type="button" className="quiet" onClick={() => setDraft(null)}>Cancelar</button>
      </div>
    </form>}
  </section>;
}
