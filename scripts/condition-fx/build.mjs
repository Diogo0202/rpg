/**
 * Gera as animações de Estado: uma folha WebP por módulo de effects/ e o catálogo em shared/condition-fx.
 * Uso: node scripts/condition-fx/build.mjs [--only id,id] [--preview pasta]
 * --only confere e desenha só os ids dados, sem gravar no projeto. --preview salva PNGs ampliados.
 * O sharp vem de frontend/node_modules (dependência do Next).
 */
import { createRequire } from "node:module";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Canvas, FRAME } from "./engine.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const sharp = createRequire(path.join(root, "frontend/package.json"))("sharp");
const MAX_BYTES = 45 * 1024;
const option = (name) => { const at = process.argv.indexOf(name); return at < 0 ? null : process.argv[at + 1]; };
const only = option("--only")?.split(",");
const preview = option("--preview");

/** Quanto dois quadros diferem, de 0 a 1 por canal somado. */
function difference(a, b) {
  let sum = 0;
  for (let index = 0; index < a.length; index++) sum += Math.abs(a[index] - b[index]);
  return sum / 255;
}

function check(effect, frames) {
  const problems = [];
  if (!/^[a-z][a-z-]{0,39}$/.test(effect.id)) problems.push("id fora do formato");
  if (!(effect.frames >= 12 && effect.frames <= 30)) problems.push("use de 12 a 30 quadros");
  if (!(effect.still >= 0 && effect.still < effect.frames)) problems.push("quadro parado inexistente");
  const steps = frames.map((frame, index) => difference(frame, frames[(index + 1) % frames.length]));
  const seam = steps.at(-1);
  const largest = Math.max(...steps.slice(0, -1));
  if (largest === 0) problems.push("animação parada");
  if (seam > largest * 1.1) problems.push(`emenda do loop salta (${seam.toFixed(0)} contra ${largest.toFixed(0)})`);
  const [cx, cy] = FRAME.pivot;
  let covered = 0; let inside = 0;
  const colors = new Set();
  const area = [];
  for (const frame of frames) {
    let painted = 0;
    for (let y = 0; y < FRAME.height; y++) for (let x = 0; x < FRAME.width; x++) {
      const at = (y * FRAME.width + x) * 4;
      if (frame[at + 3]) { painted += frame[at + 3] / 255; colors.add(`${frame[at]},${frame[at + 1]},${frame[at + 2]}`); }
      if (Math.hypot(x - cx, y - cy) <= 15) { inside++; covered += frame[at + 3] / 255; }
    }
    area.push(painted);
  }
  const cover = covered / inside;
  const limit = effect.coversPortrait ? 0.6 : 0.35;
  if (cover > limit) problems.push(`cobre ${(cover * 100).toFixed(0)}% do rosto (limite ${limit * 100}%)`);
  if (Math.min(...area) < 60) problems.push("algum quadro quase vazio: o Estado some da tela");
  // Fotossensibilidade: conta viradas grandes de área pintada; mais de 3 por segundo é lampejo.
  let turns = 0; let last = 0;
  const mean = area.reduce((sum, value) => sum + value, 0) / area.length;
  area.forEach((value, index) => { const jump = value - area[(index + 1) % area.length]; if (Math.abs(jump) > mean * 0.35 && Math.sign(jump) !== last) { turns++; last = Math.sign(jump); } });
  if (turns / 2 / (effect.frames / FRAME.fps) > 3) problems.push("pisca mais de 3 vezes por segundo");
  return { problems, cover, seam, largest, colors: colors.size };
}

const files = (await readdir(path.join(here, "effects"))).filter((name) => name.endsWith(".mjs")).sort();
const effects = [];
for (const file of files) {
  const id = file.slice(0, -4);
  if (only && !only.includes(id)) continue;
  const effect = (await import(pathToFileURL(path.join(here, "effects", file)).href)).default;
  if (effect.id !== id) throw new Error(`${file}: o id tem de ser ${id}`);
  effects.push(effect);
}
if (only && effects.length !== only.length) throw new Error("algum id de --only não existe");

let failed = false;
const catalog = [];
const sheets = [];
for (const effect of effects) {
  const render = () => Array.from({ length: effect.frames }, (_, frame) => {
    const canvas = new Canvas();
    effect.draw(canvas, frame, effect.frames);
    return canvas.data;
  });
  const frames = render();
  const report = check(effect, frames);
  if (render().some((frame, index) => difference(frame, frames[index]) > 0)) report.problems.push("duas renderizações diferem");
  const sheet = new Uint8ClampedArray(FRAME.width * effect.frames * FRAME.height * 4);
  frames.forEach((frame, index) => {
    for (let y = 0; y < FRAME.height; y++) sheet.set(frame.subarray(y * FRAME.width * 4, (y + 1) * FRAME.width * 4), (y * FRAME.width * effect.frames + index * FRAME.width) * 4);
  });
  const raw = () => sharp(sheet, { raw: { width: FRAME.width * effect.frames, height: FRAME.height, channels: 4 } });
  const webp = await raw().webp({ lossless: true, effort: 6 }).toBuffer();
  if (webp.length > MAX_BYTES) report.problems.push(`${(webp.length / 1024).toFixed(1)} KiB passa de 45`);
  sheets.push([effect.id, webp]);
  catalog.push({ id: effect.id, label: effect.label, frames: effect.frames, still: effect.still, severity: effect.severity });
  console.log(`${report.problems.length ? "FALHA" : "ok"} ${effect.id}: ${effect.frames} quadros, ${(webp.length / 1024).toFixed(1)} KiB, ${report.colors} cores, rosto ${(report.cover * 100).toFixed(0)}%, emenda ${report.seam.toFixed(0)}/${report.largest.toFixed(0)}${report.problems.map((problem) => `\n  - ${problem}`).join("")}`);
  failed ||= report.problems.length > 0;
  if (preview) await savePreview(effect, frames);
}
if (failed) process.exit(1);

if (!only) {
  for (const target of ["frontend/public/condition-fx", "mobile/public/condition-fx"]) {
    const folder = path.join(root, target);
    await mkdir(folder, { recursive: true });
    for (const name of await readdir(folder)) if (name.endsWith(".webp") && !sheets.some(([id]) => `${id}.webp` === name)) await rm(path.join(folder, name));
    for (const [id, webp] of sheets) await writeFile(path.join(folder, `${id}.webp`), webp);
  }
  const rows = catalog.map((entry) => `  { id: ${JSON.stringify(entry.id)}, label: ${JSON.stringify(entry.label)}, src: "/condition-fx/${entry.id}.webp", frameW: ${FRAME.width}, frameH: ${FRAME.height}, frames: ${entry.frames}, fps: ${FRAME.fps}, pivot: [${FRAME.pivot.join(", ")}], still: ${entry.still}, severity: ${entry.severity} },`);
  await mkdir(path.join(root, "shared/condition-fx"), { recursive: true });
  await writeFile(path.join(root, "shared/condition-fx/catalog.ts"), `// Gerado por scripts/condition-fx/build.mjs. Não edite à mão.\nimport type { ConditionFx } from "./types.ts";\n\nexport const CONDITION_FX = [\n${rows.join("\n")}\n] as const satisfies readonly ConditionFx[];\n`);
  const total = sheets.reduce((sum, [, webp]) => sum + webp.length, 0);
  console.log(`${sheets.length} animações, ${(total / 1024).toFixed(0)} KiB por pasta`);
}

/** Folha com todos os quadros sobre um retrato neutro, em fundo escuro e claro, e o tamanho real de mesa. */
async function savePreview(effect, frames) {
  await mkdir(preview, { recursive: true });
  const zoom = 3;
  const columns = 6;
  const cell = { w: FRAME.width * zoom, h: FRAME.height * zoom };
  const lines = Math.ceil(frames.length / columns);
  const parts = [];
  const portrait = (background) => {
    const canvas = new Canvas();
    canvas.data.fill(0);
    for (let y = 0; y < FRAME.height; y++) for (let x = 0; x < FRAME.width; x++) canvas.px(x, y, background);
    canvas.disc(...FRAME.pivot, FRAME.portraitRadius, "#8a7f72");
    canvas.disc(FRAME.pivot[0], FRAME.pivot[1] - 5, 8, "#d9b99b");
    canvas.ellipse(FRAME.pivot[0], FRAME.pivot[1] + 13, 12, 8, "#4b5a78");
    return canvas;
  };
  for (const [side, background] of ["#1b1d22", "#ece7dc"].entries()) for (const [index, frame] of frames.entries()) {
    const canvas = portrait(background);
    const top = new Canvas();
    top.data.set(frame);
    canvas.paste(top);
    const png = await sharp(canvas.data, { raw: { width: FRAME.width, height: FRAME.height, channels: 4 } }).resize(cell.w, cell.h, { kernel: "nearest" }).png().toBuffer();
    parts.push({ input: png, left: (index % columns) * cell.w + side * columns * cell.w, top: Math.floor(index / columns) * cell.h });
  }
  await sharp({ create: { width: cell.w * columns * 2, height: cell.h * lines, channels: 4, background: "#000" } }).composite(parts).png().toFile(path.join(preview, `${effect.id}.png`));
}
