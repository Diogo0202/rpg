import { companionSummary } from "../../shared/rules/companion.ts";
import { resolveFormulas } from "../../shared/rules/formula.ts";
import { ONE_RING_CATALOG } from "../../shared/one-ring/catalog.ts";
import { oneRingChoiceLabel } from "../../shared/one-ring/labels.ts";
import { ONE_RING_SKILL_GROUPS } from "../../shared/rules/one-ring-rules.ts";
import { SYSTEM_STARTERS, type SystemStarter } from "../../shared/rules/system-starters.ts";
import { creationSteps, type CreationStep } from "../../shared/rules/sheet-template.ts";
import { damageTypeLabel } from "./damage-types.ts";
import type { BackupEffect, BackupField, SheetBackup } from "./sheet-backup";
import { startersMatching } from "./universal-sheet.ts";

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

type SystemId = SystemStarter["id"];
export type PrintTheme = { accent: string; head: string; body: string; heading: string };

const SERIF = "Georgia,'Times New Roman',serif";
const BOOK = "'Palatino Linotype',Palatino,'Book Antiqua',serif";
const SANS = "'Segoe UI',Helvetica,Arial,sans-serif";
const MONO = "'Courier New',Courier,monospace";

/**
 * Um tema por modelo base: cor escura (legível em cinza), fontes do próprio sistema
 * operacional (a CSP bloqueia fonte externa) e um desenho de título. Sem marca nem arte.
 */
export const PRINT_THEMES: Record<SystemId | "neutral", PrintTheme> = {
  "vampire-v5": { accent: "#6e0d1c", head: "Garamond," + SERIF, body: SERIF, heading: "border-bottom:3px double var(--accent);letter-spacing:.08em;text-transform:uppercase" },
  "vampire-v3": { accent: "#3d1c4f", head: BOOK, body: BOOK, heading: "text-align:center;border-top:1px solid var(--accent);border-bottom:3px solid var(--accent);font-variant:small-caps" },
  hunter: { accent: "#6b3200", head: MONO, body: SANS, heading: "border:2px dashed var(--accent);padding:1mm 2mm;text-transform:uppercase" },
  "one-ring": { accent: "#1d4427", head: "'Book Antiqua'," + BOOK, body: BOOK, heading: "border-bottom:1px solid var(--accent);font-style:italic;font-variant:small-caps;letter-spacing:.06em" },
  "shadow-demon-lord": { accent: "#2b3347", head: "'Trebuchet MS'," + SANS, body: SANS, heading: "border-left:3mm solid var(--accent);padding-left:2mm" },
  "demon-the-fallen": { accent: "#5c0f4a", head: "Cambria," + SERIF, body: SERIF, heading: "border:1px solid var(--accent);border-width:1px 0;padding:.5mm 0;text-align:center;letter-spacing:.15em;text-transform:uppercase" },
  shadowlords: { accent: "#12335f", head: SERIF, body: SANS, heading: "background:var(--accent);color:#fff;padding:1mm 2mm" },
  "mutantes-malfeitores": { accent: "#0b4550", head: "'Arial Narrow','Roboto Condensed'," + SANS, body: SANS, heading: "border-bottom:5px solid var(--accent);font-weight:900;text-transform:uppercase" },
  "mork-borg": { accent: "#111111", head: "Impact,'Arial Black'," + SANS, body: MONO, heading: "border:3px solid var(--accent);padding:1mm 2mm;text-transform:uppercase" },
  neutral: { accent: "#262626", head: SANS, body: SANS, heading: "border-bottom:1px solid var(--accent)" },
};

const CATEGORY_LABELS = { weapon: "Arma", armor: "Armadura", equipment: "Equipamento", clothing: "Roupa", dwelling: "Moradia", vehicle: "Veículo", mount: "Montaria", animal: "Animal" };

const STEP_TITLES: Record<CreationStep, string> = {
  identity: "Identidade", attributes: "Atributos", skills: "Perícias", traits: "Traços",
  resources: "Recursos", story: "História", other: "Outros",
};
const COLUMNS: Record<CreationStep, number> = { identity: 2, attributes: 3, skills: 3, traits: 3, resources: 3, story: 1, other: 2 };

/** O sistema vem da origem guardada na cópia; sem ela, só quando os campos batem com um único starter. */
export function printableStarter(backup: SheetBackup, origin?: { id: string }): SystemStarter | undefined {
  if (origin) return SYSTEM_STARTERS.find((starter) => starter.id === origin.id);
  const matches = startersMatching(backup);
  return matches.length === 1 ? matches[0] : undefined;
}

/** Subgrupos que o próprio starter declara (perícias de O Um Anel, grupos dos pontos de criação). */
function groupLabels(starter: SystemStarter): Map<string, string> {
  const labels = new Map<string, string>();
  if (starter.id === "one-ring") {
    // O título é o rótulo do próprio atributo: o campo `corpo` aparece como Força.
    const attributes = new Map(starter.template.fields.map((field) => [field.id, field.label]));
    for (const group of ONE_RING_SKILL_GROUPS) for (const [id] of group.skills) labels.set(id, attributes.get(group.attribute)!);
    for (const { id } of ONE_RING_CATALOG.proficiencies) labels.set(id, "Proficiências de combate");
  }
  for (const rule of starter.template.creation_rules ?? []) {
    if (rule.type !== "priority_points") continue;
    for (const pool of rule.pools) for (const group of pool.groups) if (group.fields.length > 1) for (const id of group.fields) labels.set(id, group.label);
  }
  return labels;
}

type Labeller = (fieldId: string, code: string) => string;

function fieldHtml(field: BackupField, backup: SheetBackup, derived: ReturnType<typeof resolveFormulas>, labelOf: Labeller): string {
  const value = backup.values[field.id];
  let shown: string;
  let kind: string = field.kind;
  if (field.kind === "formula") {
    const result = derived[field.id];
    shown = result?.ok ? String(result.value) : "pendente";
  } else if (field.kind === "roll") shown = field.expression ?? "";
  else if (Array.isArray(value)) shown = value.map((item) => labelOf(field.id, item)).join(", ");
  else if (typeof value === "boolean") shown = value ? "Sim" : "Não";
  else shown = value === undefined ? "" : labelOf(field.id, String(value));
  if (kind === "text" && shown.length > 60 || kind === "collection") kind += " wide";
  return `<div class="f ${kind}" data-field="${escapeHtml(field.id)}"><dt>${escapeHtml(field.label)}${field.kind === "formula" ? " <small>calculado</small>" : ""}</dt><dd>${escapeHtml(shown)}</dd></div>`;
}

function sectionsHtml(backup: SheetBackup, starter: SystemStarter | undefined): string {
  const derived = resolveFormulas(backup.template.fields, backup.values);
  const labelOf: Labeller = starter?.id === "one-ring" ? (fieldId, code) => oneRingChoiceLabel(fieldId, code, backup.values.linhagem) : (_, code) => code;
  const list = (fields: BackupField[], columns: number) => `<dl style="--cols:${columns}">${fields.map((field) => fieldHtml(field, backup, derived, labelOf)).join("")}</dl>`;
  if (!starter) return backup.template.fields.length ? `<section><h2>Ficha</h2>${list(backup.template.fields, 2)}</section>` : "";
  const steps = new Map(starter.template.fields.map((field) => [field.id, field.creation_step ?? "other"]));
  const labels = groupLabels(starter);
  const order: CreationStep[] = [...creationSteps.filter((step) => step !== "other"), "other"];
  return order.map((step) => {
    const fields = backup.template.fields.filter((field) => (steps.get(field.id) ?? "other") === step);
    if (!fields.length) return "";
    const groups = new Map<string, BackupField[]>();
    for (const field of fields) {
      const label = labels.get(field.id) ?? "";
      groups.set(label, [...(groups.get(label) ?? []), field]);
    }
    // Campos sem subgrupo vêm antes dos títulos, para não parecerem parte do último grupo.
    const body = [...groups].sort(([a], [b]) => Number(Boolean(a)) - Number(Boolean(b))).map(([label, members]) => `${label ? `<h3>${escapeHtml(label)}</h3>` : ""}${list(members, COLUMNS[step])}`).join("");
    return `<section class="${step}"><h2>${STEP_TITLES[step]}</h2>${body}</section>`;
  }).join("");
}

/** Mesmas situações da prévia de modificadores da API: desativado, sem cenas ou valendo. */
function effectHtml(effect: BackupEffect): string {
  const state = !effect.enabled ? "inativo" : effect.remaining_scenes === 0 ? "expirado" : "ativo";
  const details = [
    state,
    effect.remaining_scenes ? `cenas restantes: ${effect.remaining_scenes}` : "",
    effect.applies_to_tags.length ? `vale em: ${effect.applies_to_tags.join(", ")}` : "",
    effect.exempt_tags.length ? `não vale em: ${effect.exempt_tags.join(", ")}` : "",
    effect.source_note ?? "",
  ].filter(Boolean).join("; ");
  return `<li>${escapeHtml(effect.label)} (${effect.delta >= 0 ? "+" : ""}${effect.delta}) <small>${escapeHtml(details)}</small></li>`;
}

function styles(theme: PrintTheme): string {
  return `@page{size:A4;margin:14mm}
:root{--accent:${theme.accent}}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font:10pt/1.35 ${theme.body};max-width:182mm;margin:8mm auto;padding:0 3mm;color:#141414;background:#fff}
h1,h2,h3{font-family:${theme.head};color:var(--accent);break-after:avoid}
h1{font-size:24pt;line-height:1.1;margin:0}
.sub{margin:1mm 0 0;color:#3a3a3a}
h2{font-size:13pt;margin:5mm 0 2mm;${theme.heading}}
h3{font-size:10.5pt;margin:2.5mm 0 1mm}
dl{display:grid;grid-template-columns:repeat(var(--cols),minmax(0,1fr));gap:1mm 5mm;margin:0}
.f{break-inside:avoid;border-bottom:1px solid #999;min-width:0;overflow-wrap:anywhere}
.wide{grid-column:1/-1}
dt{font-size:8pt;color:#3a3a3a}
dd{margin:0;min-height:1.35em;white-space:pre-wrap}
.number,.formula{display:flex;justify-content:space-between;align-items:baseline;gap:2mm}
.number dt,.formula dt{font-size:9.5pt}
.number dd,.formula dd{font-weight:700}
small{font-size:7.5pt;color:#3a3a3a;font-weight:400}
table{width:100%;border-collapse:collapse}
th,td{text-align:left;vertical-align:top;border-bottom:1px solid #999;padding:1mm 2mm 1mm 0;overflow-wrap:anywhere}
th{width:30%;color:#141414}
tr,li{break-inside:avoid}
ul{margin:0;padding-left:5mm}
@media print{body{margin:0 auto;padding:0}}`;
}

export function printableSheetHtml(backup: SheetBackup, origin?: { id: string }): string {
  const starter = printableStarter(backup, origin);
  const theme = starter ? starter.id : "neutral";
  const effects = backup.effects.map(effectHtml).join("");
  const inventory = (backup.inventory ?? []).map((item) => `<tr><th>${escapeHtml(item.name)}</th><td>${escapeHtml(CATEGORY_LABELS[item.category] ?? item.category)} · quantidade ${item.quantity} · custo ${item.resource_cost} · dano +${item.damage_bonus}${item.category === "weapon" ? ` (${escapeHtml(damageTypeLabel(item.damage_type))})` : ""} · proteção ${item.protection}${item.companion ? `<br>${escapeHtml(companionSummary(item.companion))}` : ""}<br>${escapeHtml(item.notes)}</td></tr>`).join("");
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-src 'none'"><title>${escapeHtml(backup.name)}</title><style>${styles(PRINT_THEMES[theme])}</style><body class="theme-${theme}"><h1>${escapeHtml(backup.name)}</h1><p class="sub">${escapeHtml(backup.template.name)} · versão ${backup.template.version}</p>${sectionsHtml(backup, starter)}<section><h2>Equipamento</h2><table>${inventory || "<tr><td>Nenhum item</td></tr>"}</table></section><section><h2>Efeitos</h2><ul>${effects || "<li>Nenhum efeito</li>"}</ul>${effects ? "<small>Efeitos ativos ajustam a parada de dados na rolagem e não mudam os campos calculados.</small>" : ""}</section></body></html>`;
}
