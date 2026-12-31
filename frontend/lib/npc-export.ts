/**
 * ATL-08: exportação dos NPCs favoritos e de um dossiê em JSON, Markdown e HTML de impressão.
 * Todo texto vem de pessoas, então Markdown e HTML recebem escape.
 */
export type ExportNpc = { name: string; description: string; personalName: string; personalDescription: string; notes: string };
export type ExportDocument = {
  title: string;
  npcs: ExportNpc[];
  sections: { title: string; body: string }[];
};

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

/** Cada linha perde o recuo (que viraria bloco de código) e toda pontuação com efeito ganha barra. */
export function escapeMarkdown(text: string): string {
  return text.replace(/\r\n?/g, "\n").split("\n")
    .map((line) => line.replace(/^\s+/, "").replace(/[\\`*_{}[\]<>()#+\-.!|~=&:]/g, "\\$&"))
    .join("\n");
}

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();
const fields = (npc: ExportNpc) => [
  ["Registro da campanha", npc.description],
  ["Minha versão: nome", npc.personalName],
  ["Minha versão: descrição", npc.personalDescription],
  ["Minhas anotações", npc.notes],
].filter(([, value]) => value.trim() !== "");

export function toJson(document: ExportDocument): string {
  return JSON.stringify({ format: "rpg-nexus-narrator", version: 1, ...document }, null, 2);
}

export function toMarkdown(document: ExportDocument): string {
  const lines = [`# ${escapeMarkdown(oneLine(document.title))}`, ""];
  for (const section of document.sections) lines.push(`## ${escapeMarkdown(oneLine(section.title))}`, "", escapeMarkdown(section.body), "");
  for (const npc of document.npcs) {
    lines.push(`## ${escapeMarkdown(oneLine(npc.name))}`, "");
    for (const [label, value] of fields(npc)) lines.push(`### ${escapeMarkdown(label)}`, "", escapeMarkdown(value), "");
  }
  return lines.join("\n");
}

export function toPrintHtml(document: ExportDocument): string {
  const block = (text: string) => `<p>${escapeHtml(text)}</p>`;
  const sections = document.sections.map((section) => `<h2>${escapeHtml(section.title)}</h2>${block(section.body)}`);
  const npcs = document.npcs.map((npc) => `<h2>${escapeHtml(npc.name)}</h2>${fields(npc).map(([label, value]) => `<h3>${escapeHtml(label)}</h3>${block(value)}`).join("")}`);
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapeHtml(document.title)}</title>`
    + `<style>body{font:13pt/1.5 Georgia,serif;margin:2cm;color:#111}p{white-space:pre-wrap;overflow-wrap:anywhere}h2{break-after:avoid}</style></head>`
    + `<body><h1>${escapeHtml(document.title)}</h1>${sections.join("")}${npcs.join("")}</body></html>`;
}
