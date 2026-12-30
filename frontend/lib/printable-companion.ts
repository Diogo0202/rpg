import { COMPANION_NUMBERS, type CompanionProfile } from "../../shared/rules/companion.ts";
import { escapeHtml } from "./printable-sheet.ts";

export type PrintableCompanion = { name: string; category: string; owner: string; notes: string; companion: CompanionProfile };

const categories: Record<string, string> = { animal: "Animal", mount: "Montaria", vehicle: "Veículo" };

/** Página própria do companheiro, com a mesma CSP e o mesmo escape da ficha impressa. */
export function printableCompanionHtml({ name, category, owner, notes, companion }: PrintableCompanion): string {
  const row = (label: string, value: string) => `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`;
  const rows = [
    ...(companion.species ? [row("Espécie ou modelo", companion.species)] : []),
    ...COMPANION_NUMBERS.filter(([key]) => companion[key] !== undefined).map(([key, label]) => row(label, String(companion[key]))),
    ...(companion.speed ? [row("Deslocamento", companion.speed)] : []),
    ...(companion.attack ? [row("Ataque", companion.attack)] : []),
    ...(companion.traits?.length ? [row("Traços", companion.traits.join(", "))] : []),
  ].join("");
  // Uma caixa por ponto de vitalidade, já marcada até o dano sofrido, para usar no papel.
  const boxes = companion.health
    ? `<h2>Vitalidade</h2><p class="boxes">${Array.from({ length: companion.health }, (_, index) => index < (companion.damage_taken ?? 0) ? "☒" : "☐").join(" ")}</p>`
    : "";
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-src 'none'"><title>${escapeHtml(name)}</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:700px;margin:2rem auto;padding:0 1rem;color:#181818;overflow-wrap:anywhere}h1{margin-bottom:.2rem}p{color:#444}table{width:100%;border-collapse:collapse;margin:1rem 0}th,td{text-align:left;vertical-align:top;border-bottom:1px solid #bbb;padding:.55rem}th{width:35%;overflow-wrap:normal}.boxes{font-size:28px;color:#181818;letter-spacing:.1em}.notes{white-space:pre-wrap}@media print{body{margin:0 auto}}</style><h1>${escapeHtml(name)}</h1><p>${escapeHtml(categories[category] ?? category)} de ${escapeHtml(owner)}</p><table>${rows}</table>${boxes}${notes ? `<h2>Notas</h2><p class="notes">${escapeHtml(notes)}</p>` : ""}</html>`;
}
