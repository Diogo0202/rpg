/* Importação do Atlas no painel real do cofre. Supabase falso; toda saída de rede é bloqueada. */
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");
const { pathToFileURL } = require("node:url");
const root = path.resolve(__dirname, "..");
const frontend = path.join(root, "frontend");
const localRequire = createRequire(path.join(frontend, "package.json"));
const webpack = localRequire("next/dist/compiled/webpack/webpack").webpack;
const { chromium } = require(process.env.RPG_PLAYWRIGHT_MODULE || "playwright");

async function main() {
  const load = (file) => import(pathToFileURL(path.join(root, file)));
  const { vault } = await load("frontend/tests/atlas-fixtures.mjs");
  const { SYSTEM_STARTERS } = await load("shared/rules/system-starters.ts");
  const v5 = SYSTEM_STARTERS.find((item) => item.id === "vampire-v5").template;
  const template = { id: "template", name: v5.name, version: v5.version, schema: { fields: v5.fields } };
  const input = vault();
  input.records[0].sheet.history.push({ id: "h2", label: "<img src=x onerror=window.pwned=1>", recordedAt: 2 });

  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "rpg-atlas-ui-"));
  const source = path.join(scratch, "entry.tsx");
  const output = path.join(scratch, "bundle");
  fs.mkdirSync(output);
  fs.copyFileSync(path.join(frontend, "app/globals.css"), path.join(output, "globals.css"));
  fs.writeFileSync(path.join(scratch, "client.cjs"), `exports.createClient=()=>({from:(table)=>{const chain=new Proxy({}, {get:(_,key)=>key==='then'?(resolve)=>resolve({data:table==='system_templates'?[${JSON.stringify(template)}]:[],error:null}):()=>chain});return chain}});`);
  fs.writeFileSync(path.join(scratch, "tsx-loader.cjs"), `const ts=require(${JSON.stringify(localRequire.resolve("typescript"))});module.exports=function(s){return ts.transpileModule(s,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText;};`);
  fs.writeFileSync(path.join(scratch, "css-loader.cjs"), `const fs=require('node:fs');const path=require('node:path');module.exports=function(s){const prefix=path.basename(this.resourcePath).replace(/[^a-z]/g,'');const names={};const css=s.replace(/\\.([a-zA-Z_][\\w-]*)/g,(_,n)=>{names[n]=prefix+'_'+n;return '.'+names[n];});fs.writeFileSync(path.join(${JSON.stringify(output)},prefix+'.css'),css);return 'export default '+JSON.stringify(names);};`);
  fs.writeFileSync(source, `import React from 'react';import{createRoot}from'react-dom/client';import{LocalVaultPanel}from${JSON.stringify(path.join(frontend, "components/local-vault-panel.tsx").replaceAll("\\", "/"))};createRoot(document.getElementById('root')).render(<LocalVaultPanel campaignId="campaign" viewerId="viewer" canEditSheets={true} canManageTemplates={true}/>);`);
  const compiler = webpack({ mode: "development", devtool: false, entry: source,
    output: { path: output, filename: "app.js" },
    resolve: { extensions: [".tsx", ".ts", ".js", ".cjs"], modules: [path.join(frontend, "node_modules"), "node_modules"] },
    module: { rules: [{ test: /\.tsx?$/, use: path.join(scratch, "tsx-loader.cjs") }, { test: /\.module\.css$/, use: path.join(scratch, "css-loader.cjs") }] },
    plugins: [new webpack.NormalModuleReplacementPlugin(/[/\\]supabase[/\\]client$/, path.join(scratch, "client.cjs"))],
  });
  await new Promise((resolve, reject) => compiler.run((error, stats) => { compiler.close(() => {}); if (error || stats.hasErrors()) reject(error || new Error(stats.toString({ all: false, errors: true }))); else resolve(); }));
  const css = fs.readdirSync(output).filter((name) => name.endsWith(".css")).map((name) => `<link rel="stylesheet" href="/${name}">`).join("");
  const server = http.createServer((req, res) => {
    const basename = path.basename(new URL(req.url, "http://localhost").pathname);
    if (basename.endsWith(".js") || basename.endsWith(".css")) { res.setHeader("Content-Type", basename.endsWith(".js") ? "application/javascript" : "text/css"); res.end(fs.readFileSync(path.join(output, basename))); }
    else { res.setHeader("Content-Type", "text/html; charset=utf-8"); res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}<div id="root"></div><script src="/app.js"></script>`); }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true });
  const errors = [], screenshots = [];
  try {
    for (const width of [1440, 390]) {
      const context = await browser.newContext({ viewport: { width, height: 960 }, acceptDownloads: true });
      const page = await context.newPage();
      page.on("pageerror", (error) => errors.push(error.message));
      await page.route("**/*", (route) => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
      await page.goto(base);
      const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem("rpg-nexus:vault:v1:viewer") ?? "[]"));
      const shot = async (name) => {
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `overflow em ${name} ${width}`);
        const capture = path.join(scratch, `${name}-${width}.png`);
        await page.screenshot({ path: capture, fullPage: true });
        screenshots.push(capture);
      };
      await page.getByLabel("Selecionar arquivo JSON").setInputFiles({ name: "cofre.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(input)) });
      await page.getByRole("status").filter({ hasText: "Arquivo carregado" }).waitFor();
      await page.getByRole("button", { name: "Validar e importar para cofre local" }).click();
      await page.getByRole("heading", { name: "Relatório de compatibilidade do RPG Atlas" }).waitFor();
      const confirm = page.getByRole("button", { name: /ficha\(s\) do Atlas$/ });
      const accept = page.getByRole("checkbox", { name: /sem destino/ });
      assert.equal(await confirm.isDisabled(), true);
      assert.deepEqual(await stored(), []);
      await shot("relatorio");
      await accept.check();
      assert.equal(await confirm.isDisabled(), true, "faltam as escolhas do Caçador");
      for (const [label, value] of [["Vitalidade", "superficial"], ["Força de Vontade", "maximum"]]) {
        await page.locator(`label:has(strong:text-is("${label} (escolha obrigatória)")) select`).selectOption(value);
      }
      assert.equal(await accept.isChecked(), false, "mudar uma escolha exige nova confirmação");
      assert.equal(await confirm.isDisabled(), true);
      await accept.check();
      await shot("confirmado");
      await confirm.click();
      await page.getByRole("status").filter({ hasText: "3 ficha(s) do Atlas importada(s)" }).waitFor();
      const rows = await stored();
      assert.deepEqual(rows.map((row) => row.backup.name), ["Lívia", "João", "Eldar"]);
      assert.equal(rows[1].backup.values.saude_superficial, 2);
      assert.deepEqual(rows[0].metadata, { level: 3, tags: ["mesa"], concept: "Noite" });
      assert.equal(JSON.stringify(rows).includes("data:image"), false, "o retrato não entra no cofre");
      // Modelo aprovado idêntico: o botão de restaurar da ficha V5 já tem a foto do Atlas.
      const restore = (name) => page.locator("li").filter({ hasText: name }).getByRole("button", { name: "Restaurar cópia na campanha" });
      assert.deepEqual([await restore("Lívia").isEnabled(), await restore("João").isEnabled(), await restore("Eldar").isEnabled()], [true, false, false]);
      assert.equal(await page.evaluate(() => window.pwned), undefined);
      await shot("importado");

      // Formato universal: exporta o cofre, soma fichas guardadas e reimporta.
      const download = async (click) => {
        const [file] = await Promise.all([page.waitForEvent("download"), click()]);
        return JSON.parse(fs.readFileSync(await file.path(), "utf8"));
      };
      const paste = async (value) => {
        await page.getByLabel("Ou cole o conteúdo JSON").fill(JSON.stringify(value));
        await page.getByRole("button", { name: "Validar e importar para cofre local" }).click();
      };
      const exportAll = () => download(() => page.getByRole("button", { name: "Exportar cofre no formato universal" }).click());
      const vaultFile = await exportAll();
      assert.deepEqual(vaultFile.documents.map((document) => document.system.id).sort(), ["hunter", "one-ring", "vampire-v5"]);
      const dagger = (name, order, extra = {}) => ({ name, category: "weapon", quantity: 1, notes: "", acquired: true, equipped: true, sort_order: order, data: { hands_used: 1 }, ...extra });
      const dnd = (name, items) => ({ format: "rpg-nexus-universal", format_version: 1, name, system: { id: "dnd5e", block_version: 1 }, inventory: items, effects: [], block: { edition: "srd-5.2.1", futuro: { a: [1, null] } } });
      const two = dnd("Duas armas", [dagger("Adaga", 0), dagger("Espada", 1)]);
      const three = dnd("Três mãos", [dagger("Adaga", 0), dagger("Espada", 1), dagger("Machado", 2)]);
      const other = { ...dnd("Estranho", []), system: { id: "outro-jogo", block_version: 4 } };
      await paste({ format: "rpg-nexus-universal-vault", format_version: 1, documents: [two, three, other] });
      const status = page.getByRole("status").filter({ hasText: "3 guardada(s) sem alteração" });
      await status.waitFor();
      assert.match(await status.textContent(), /Três mãos: Os itens equipados ocupam 3 mãos/);
      assert.doesNotMatch(await status.textContent(), /Duas armas:/);
      const kept = (name) => page.getByRole("article", { name: `Ficha guardada ${name}` });
      assert.equal(await kept("Três mãos").getByText(/ocupam 3 mãos/).count(), 1);
      assert.equal(await kept("Duas armas").getByText(/mãos/).count(), 0);
      assert.deepEqual(await download(() => kept("Estranho").getByRole("button", { name: "Exportar ficha guardada" }).click()), other);
      await shot("universal");
      await page.reload();
      await kept("Estranho").waitFor();
      const mixed = await exportAll();
      assert.deepEqual(mixed.documents.slice(-3), [two, three, other]);
      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await page.getByRole("heading", { name: "Minhas cópias" }).or(page.getByText("O cofre ainda não tem cópias.")).first().waitFor();
      await paste(mixed);
      await page.getByRole("status").filter({ hasText: "3 ficha(s) aberta(s) e 3 guardada(s)" }).waitFor();
      assert.deepEqual(await exportAll(), mixed);
      await paste({ ...two, format_version: 2 });
      await page.getByRole("status").filter({ hasText: "Versão 2 do formato universal não é conhecida" }).waitFor();
      await kept("Estranho").getByRole("button", { name: "Excluir ficha guardada" }).click();
      assert.equal(await kept("Estranho").count(), 0);
      await context.close();
    }
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ result: "passed", viewports: [1440, 390], screenshots, environment: "Componente real, Supabase falso, rede externa bloqueada" }, null, 2));
  } finally { await browser.close(); await new Promise((resolve) => server.close(resolve)); }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
