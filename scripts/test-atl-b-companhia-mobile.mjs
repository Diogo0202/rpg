// SIS-06 (e o avanço da SIS-04) no celular: app móvel real (Vite) contra a API e o banco locais, login por senha e conflito de versão.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";

import { SYSTEM_STARTERS } from "../shared/rules/system-starters.ts";
import { apiClient, createWorld, environment, PASSWORD, portraitPath, root, startApi, waitFor, stopOnExit } from "./lib/fichas-local.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.RPG_PLAYWRIGHT_MODULE || "playwright");
const config = environment();
const world = createWorld(config, "cel");
const mobilePort = process.env.FICHAS_MOBILE_PORT || "4391";
const mobileBase = `http://127.0.0.1:${mobilePort}`;
const results = [];
let mobileServer; let apiServer; let browser;

// A API recusa com 429 acima de 10 pedidos simultâneos. O teste repete, para não ler erro como resposta
// nem aceitar o 429 como se fosse a recusa de permissão.
const patient = (call) => async (...args) => {
  for (let attempt = 0; ; attempt += 1) {
    const response = await call(...args);
    if (response.status !== 429 || attempt === 20) return response;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
};

async function check(label, run) {
  try { await run(); results.push(true); console.log(`ok - ${label}`); }
  catch (error) { results.push(false); console.log(`FALHOU - ${label}\n      ${error.message.split("\n").slice(0, 10).join("\n      ")}`); }
}
const until = async (run, message) => {
  for (let attempt = 0; attempt < 75; attempt += 1) {
    if (await run()) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  assert.fail(message);
};
const settled = async (read, expected, label) => {
  let last;
  await until(async () => isDeepStrictEqual(last = await read(), expected), label).catch(() => assert.deepEqual(last, expected, `${label} não chegou inteira`));
};

async function startMobile(apiBase) {
  const mobile = join(root, "mobile");
  const child = spawn(process.execPath, [join(mobile, "node_modules", "vite", "bin", "vite.js"), "dev", "--port", mobilePort, "--strictPort", "--host", "127.0.0.1"], {
    cwd: mobile, stdio: "ignore", detached: true,
    env: { ...process.env, RPG_MOBILE_LOCAL_BUILD: "1", VITE_SUPABASE_URL: config.url, VITE_SUPABASE_PUBLISHABLE_KEY: config.publishable, VITE_NEXUS_API_URL: apiBase, SUPABASE_SERVICE_ROLE_KEY: "" },
  });
  // Encerra só o grupo de processos que este teste abriu.
  const stop = stopOnExit(() => { try { process.kill(-child.pid); } catch { child.kill(); } });
  try { await waitFor(`${mobileBase}/mais`, 150000); } catch (error) { stop(); throw error; }
  return { stop };
}

/** Navegação pelo roteador do app: a sessão e a campanha aberta continuam na memória. */
async function go(page, path) {
  await page.evaluate((target) => { window.history.pushState({}, "", target); window.dispatchEvent(new PopStateEvent("popstate")); }, path);
}

async function connect(account, campaignName) {
  const context = await browser.newContext({ viewport: { width: 390, height: 900 } });
  context.setDefaultTimeout(20000);
  const page = await context.newPage();
  page.on("dialog", (dialog) => void dialog.accept());
  await page.goto(`${mobileBase}/mais`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /^Configurações/ }).first().click();
  await page.getByLabel("E-mail").fill(account.email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByRole("button", { name: "Carregar campanhas" }).click();
  await page.locator("label", { hasText: /^Campanha/ }).locator("select").selectOption({ label: campaignName })
    .catch(async (error) => { console.log((await page.locator("body").innerText()).slice(-900)); throw error; });
  await page.getByRole("button", { name: "Abrir campanha" }).click();
  await page.getByRole("button", { name: "Sincronizar agora" }).waitFor();
  return page;
}

async function syncNow(page) {
  await go(page, "/mais");
  await page.getByRole("button", { name: /^Configurações/ }).first().click();
  await page.getByRole("button", { name: "Sincronizar agora" }).click();
  await page.getByRole("button", { name: "Sincronizar agora" }).waitFor();
}

async function main() {
  const accounts = await world.createAccounts(["dono", "mestre", "jogador", "jogador2", "convidado", "fora"]);
  const { dono, mestre, jogador, jogador2, convidado } = accounts;
  const campaign = await world.createCampaign("anel", "dono", { mestre: "master", jogador: "player", jogador2: "player", convidado: "guest" });
  apiServer = await startApi(config, { webOrigin: mobileBase });
  mobileServer = await startMobile(apiServer.base);
  browser = await chromium.launch();
  const api = patient(apiClient(apiServer.base));
  const fixture = JSON.parse(readFileSync(join(root, "backend", "tests", "fixtures", "one_ring_v3_starter.json"), "utf8"));
  const [template] = await world.must(dono.token, "system_templates", { method: "POST", body: {
    campaign_id: campaign.id, owner_id: dono.id, name: fixture.template.name, version: 3, status: "approved", approved_at: new Date().toISOString(), schema: fixture.template,
  } });
  const sheets = () => world.must(dono.token, `character_sheets?campaign_id=eq.${campaign.id}&select=*&order=name`);
  const stored = async (id) => (await world.must(dono.token, `character_sheets?id=eq.${id}&select=*`))[0];
  const company = async () => (await api(dono.token, `/api/v1/campaigns/${campaign.id}/one-ring/company`)).body;
  const command = (account, kind, expected_version, payload) => api(account.token, `/api/v1/campaigns/${campaign.id}/one-ring/company/commands`,
    { method: "POST", body: { operation_id: crypto.randomUUID(), expected_version, kind, payload } });

  const page = await connect(jogador, campaign.name);
  let hero;

  await check("celular: o jogador cria o herói v3 pelo construtor e a sincronização o confirma", async () => {
    await go(page, "/fichas/nova");
    await page.getByRole("button", { name: /O Um Anel 2ª edição v3/ }).click();
    const pick = (label, value) => page.getByLabel(label, { exact: true }).selectOption(value);
    const group = (title) => page.getByText(title).locator("..");
    await page.getByLabel("Nome", { exact: true }).fill("Lindir");
    await page.getByLabel("Idade", { exact: true }).fill("125");
    await pick("Cultura heroica", "Elfos de Lindon");
    await pick("Conjunto cultural", "1");
    await pick("Perícia favorecida da cultura", "song");
    await group("Características notáveis").getByLabel("Ágil", { exact: true }).check();
    await group("Características notáveis").getByLabel("Alegre", { exact: true }).check();
    await pick("Chamado", "Erudito");
    const { RING_CATALOG } = await import("../shared/one-ring/creation.ts");
    for (const id of RING_CATALOG.callings.find((item) => item.name === "Erudito").favoured.slice(0, 2)) {
      await group("Perícias favorecidas do Chamado").getByLabel(RING_CATALOG.skills.find((item) => item.id === id).label, { exact: true }).check();
    }
    await pick("Proficiência cultural (2)", "arcos");
    await pick("Outra proficiência (1)", "espadas");
    await page.getByLabel("Arco · carga 2", { exact: true }).check();
    await pick("Virtude inicial", "resilience");
    await pick("Recompensa inicial", "keen");
    await pick("Item que recebe a Recompensa", "bow");
    await page.getByText("Escolhas válidas.").waitFor();
    await page.getByRole("button", { name: "Criar ficha e inventário" }).click();
    await page.waitForURL(/\/fichas\?ficha=/);
    await syncNow(page);
    await until(async () => (await sheets()).length === 1, "a ficha do celular não chegou ao banco");
    [hero] = await sheets();
    assert.equal(hero.owner_id, jogador.id);
    const inventory = await world.must(dono.token, `character_inventory?sheet_id=eq.${hero.id}&select=id`);
    assert.ok(inventory.length > 0, "ficha sem inventário");
  });

  const notes = () => page.getByLabel(/^Notas/).first();
  const openHero = async () => { await go(page, `/fichas?ficha=${hero.id}`); await notes().waitFor(); };

  await check("celular: o jogador edita a própria ficha e a gravação chega ao servidor", async () => {
    await openHero();
    await notes().fill("Partiu de Lindon");
    await page.getByRole("button", { name: "Salvar ficha" }).click();
    await syncNow(page);
    await until(async () => (await stored(hero.id)).values.notas === "Partiu de Lindon", "a edição não chegou");
  });
  await check("celular: conflito de versão vai para a fila e só passa quando o jogador escolhe o rascunho", async () => {
    await openHero();
    const before = await stored(hero.id);
    await page.context().setOffline(true);
    await notes().fill("Texto do celular");
    await page.getByRole("button", { name: "Salvar ficha" }).click();
    await page.getByText("Ficha salva neste aparelho.").first().waitFor();
    await world.must(dono.token, `character_sheets?id=eq.${hero.id}`, { method: "PATCH", body: { values: { ...before.values, notas: "Texto do dono" }, version: before.version + 1 } });
    await page.context().setOffline(false);
    await syncNow(page);
    await go(page, "/sincronizacao");
    const keep = page.getByRole("button", { name: "Manter meu rascunho" });
    await keep.waitFor();
    assert.equal((await stored(hero.id)).values.notas, "Texto do dono");
    await keep.click();
    await keep.waitFor({ state: "detached" })
      .catch(async (error) => { console.log((await page.locator("body").innerText()).slice(-1500), (await stored(hero.id)).values.notas, (await stored(hero.id)).version); throw error; });
    await syncNow(page);
    await until(async () => (await stored(hero.id)).values.notas === "Texto do celular", "o rascunho escolhido não chegou");
  });

  await check("celular: subir o nível de SotDL soma os números da trilha (SIS-04)", async () => {
    const sotdl = SYSTEM_STARTERS.find((item) => item.id === "shadow-demon-lord").template;
    const [model] = await world.must(dono.token, "system_templates", { method: "POST", body: {
      campaign_id: campaign.id, owner_id: dono.id, name: "cel-sotdl", version: 1, status: "approved", approved_at: new Date().toISOString(), schema: { ...sotdl, name: "cel-sotdl", system_key: "shadow-demon-lord" },
    } });
    const born = { nome: "Clara", sistema: "Shadow of the Demon Lord", ancestralidade: "Humano", ancestralidade_atributo: "Força +1", nivel: 0,
      forca: 11, agilidade: 10, intelecto: 10, vontade: 10, bonus_saude: 0, bonus_defesa: 0, bonus_percepcao: 0, deslocamento: 10, poder: 0, corrupcao: 0, talentos: [] };
    const [row] = await world.must(dono.token, "character_sheets", { method: "POST", body: { campaign_id: campaign.id, template_id: model.id, owner_id: jogador.id, name: "Clara",
      portrait_path: portraitPath(campaign.id, jogador.id), values: born } });
    await world.must(dono.token, `character_sheets?id=eq.${row.id}`, { method: "PATCH", body: { values: { ...born, nivel: 2, trilha_novato: "Guerreira", trilha_especialista: "Elementalist", bonus_saude: 4 } } });
    await until(async () => { await syncNow(page); await go(page, "/fichas"); return (await page.getByText("Clara", { exact: true }).count()) > 0; }, "a ficha de SotDL não desceu para o celular");
    await go(page, `/fichas?ficha=${row.id}`);
    await page.getByLabel(/^Nível/).first().fill("3");
    await page.getByRole("button", { name: "Salvar ficha" }).click();
    await page.getByRole("list", { name: "Avisos do avanço" }).getByText(/Escolha 2 atributos/).waitFor();
    await syncNow(page);
    // Cada número do avanço sobe num pedido próprio: espera a ficha inteira, não só o nível.
    const advance = async () => { const v = (await stored(row.id)).values; return [v.nivel, v.bonus_saude, v.poder, v.talentos, v.forca]; };
    await settled(advance, [3, 6, 1, ["Elemental Attunement"], 11], "a subida");
    await go(page, `/fichas?ficha=${row.id}`);
    await page.getByLabel(/^Nível/).first().fill("2");
    await page.getByRole("button", { name: "Salvar ficha" }).click();
    await page.getByRole("list", { name: "Avisos do avanço" }).getByText(/desfiz a soma do nível 3/).waitFor();
    await syncNow(page);
    await settled(advance, [2, 4, 0, [], 11], "a descida");
    await world.must(dono.token, `character_sheets?id=eq.${row.id}`, { method: "DELETE" });
  });

  // Revisão do lote 3: a sincronização chega com o editor aberto (vale para a ficha de qualquer sistema).
  await check("celular: editor aberto acompanha o que outra pessoa gravou e mostra o conflito com os dois valores", async () => {
    await openHero();
    const patch = async (values) => {
      const now = await stored(hero.id);
      await world.must(dono.token, `character_sheets?id=eq.${hero.id}`, { method: "PATCH", body: { values: { ...now.values, ...values }, version: now.version + 1 } });
    };
    await notes().fill("Digitado com o editor aberto");
    await patch({ conceito: "Arauto" });
    await until(async () => (await page.getByLabel(/^Conceito/).first().inputValue()) === "Arauto", "o campo intocado não acompanhou o valor novo");
    await page.getByRole("button", { name: "Salvar ficha" }).click();
    await page.getByText("Ficha salva neste aparelho.").first().waitFor();
    await syncNow(page);
    await settled(async () => { const v = (await stored(hero.id)).values; return [v.conceito, v.notas]; }, ["Arauto", "Digitado com o editor aberto"], "a gravação");

    await openHero();
    await notes().fill("Minha versão");
    await patch({ notas: "Versão do dono" });
    const conflict = page.getByRole("alert").filter({ hasText: "Outra pessoa mudou" });
    await conflict.waitFor();
    assert.match(await conflict.innerText(), /Minha versão[\s\S]*Versão do dono/);
    assert.equal(await notes().inputValue(), "Minha versão");
    await page.getByRole("button", { name: "Salvar ficha" }).click();
    assert.equal((await stored(hero.id)).values.notas, "Versão do dono");
    await conflict.getByRole("button", { name: /^Usar o novo/ }).click();
    assert.equal(await notes().inputValue(), "Versão do dono");
  });

  // Segundo companheiro, criado pela API com as mesmas escolhas.
  const second = await api(jogador2.token, `/api/v1/campaigns/${campaign.id}/sheets`, { method: "POST", body: { template_id: template.id, name: "Haleth", values: { ...(await stored(hero.id)).values, nome: "Haleth" } } });
  assert.equal(second.status, 201, JSON.stringify(second.body));

  const narrator = await connect(mestre, campaign.name);
  const openCompany = async (who) => { await go(who, "/mais"); await who.getByRole("button", { name: "O Um Anel", exact: true }).click(); };
  const panel = (who) => who.locator('section[aria-labelledby="one-ring-company-title"]');

  await check("celular: o mestre forma a Companhia com as duas fichas", async () => {
    await openCompany(narrator);
    await narrator.getByLabel("Nome da Companhia").fill("Companhia do Norte");
    await narrator.getByRole("button", { name: "Criar Companhia" }).click();
    await narrator.getByRole("heading", { name: "Companhia do Norte" }).waitFor();
    for (const name of ["Lindir", "Haleth"]) {
      await panel(narrator).getByLabel("Ficha aprovada").selectOption({ label: name });
      await panel(narrator).getByRole("button", { name: "Adicionar ficha" }).click();
      await panel(narrator).getByLabel(`Foco de ${name}`).waitFor();
    }
    assert.equal((await company()).members.length, 2);
  });
  await check("celular: o jogador escolhe só o Foco da própria ficha; o convidado não altera", async () => {
    await openCompany(page);
    const own = panel(page).getByLabel("Foco de Lindir");
    await own.waitFor();
    assert.equal(await own.isDisabled(), false);
    assert.equal(await panel(page).getByLabel("Foco de Haleth").isDisabled(), true);
    assert.equal(await panel(page).getByRole("button", { name: /Gastar|Restaurar|Remover|Adicionar ficha|Encerrar/ }).count(), 0);
    await own.selectOption({ label: "Haleth" });
    await until(async () => (await company()).focuses.length === 1, "o Foco não chegou");
    const guest = await connect(convidado, campaign.name);
    await openCompany(guest);
    await panel(guest).getByLabel("Foco de Lindir").waitFor();
    for (const select of await panel(guest).getByRole("combobox", { name: /^Foco de/ }).all()) assert.equal(await select.isDisabled(), true);
    assert.equal(await panel(guest).getByRole("button", { name: /Gastar|Restaurar|Remover|Adicionar ficha|Encerrar/ }).count(), 0);
    await guest.context().close();
  });
  await check("celular: gasto offline sobre versão antiga vira conflito e pode ser reaplicado", async () => {
    await openCompany(narrator);
    await panel(narrator).getByLabel("Motivo").waitFor();
    const start = (await company()).company;
    await narrator.context().setOffline(true);
    await panel(narrator).getByLabel("Motivo").fill("Gasto do mestre");
    await panel(narrator).getByRole("button", { name: "Gastar" }).click();
    await narrator.getByText("1 operação(ões) pendentes").waitFor();
    const other = await command(dono, "spend", start.version, { amount: 1, reason: "Gasto do dono" });
    assert.equal(other.status, 200, JSON.stringify(other.body));
    await narrator.context().setOffline(false);
    const conflict = narrator.getByRole("alert").filter({ hasText: "alteração em conflito" });
    await conflict.waitFor();
    assert.equal((await company()).company.society_current, start.society_current - 1);
    await conflict.getByRole("button", { name: "Reaplicar" }).click();
    await conflict.waitFor({ state: "detached" });
    const sync = narrator.getByRole("button", { name: "Sincronizar", exact: true });
    if (await sync.count()) await sync.click();
    await until(async () => (await company()).company.society_current === start.society_current - 2, "o gasto reaplicado não chegou");
  });
  await check("celular: a ficha de Demônio registra forma, pacto e ritual (SIS-05)", async () => {
    const starter = SYSTEM_STARTERS.find((item) => item.id === "demon-the-fallen").template;
    const [demon] = await world.must(dono.token, "system_templates", { method: "POST", body: {
      campaign_id: campaign.id, owner_id: dono.id, name: "cel-demonio", version: 1, status: "approved", approved_at: new Date().toISOString(),
      schema: { ...starter, name: "cel-demonio" },
    } });
    const values = JSON.parse(execFileSync(process.env.FICHAS_PYTHON || "python3", [join(root, "scripts", "lib", "valid-sheets.py")],
      { cwd: join(root, "backend"), env: { ...process.env, PYTHONPATH: join(root, "backend") } }).toString())["demon-the-fallen"];
    const [row] = await world.must(dono.token, "character_sheets", { method: "POST", body: { campaign_id: campaign.id, template_id: demon.id,
      owner_id: jogador.id, name: "Mara", portrait_path: portraitPath(campaign.id, jogador.id), values } });
    await until(async () => { await syncNow(page); await go(page, "/fichas"); return (await page.getByText("Mara", { exact: true }).count()) > 0; }, "a ficha de Demônio não desceu");
    await go(page, `/fichas?ficha=${row.id}`);
    for (const [label, item] of [["Forma apocalíptica", "Zaltu"], ["Pactos", "Pacto de Fé"], ["Rituais", "Ritual de reverência"]]) {
      await page.getByRole("textbox", { name: label, exact: true }).fill(item);
      await page.getByRole("button", { name: `Adicionar em ${label}` }).click();
    }
    await page.getByRole("button", { name: "Salvar ficha" }).click();
    await syncNow(page);
    await until(async () => (await stored(row.id)).values.forma_apocaliptica?.length === 1, "a anotação não chegou");
    const saved = (await stored(row.id)).values;
    assert.deepEqual([saved.forma_apocaliptica, saved.pactos, saved.rituais], [["Zaltu"], ["Pacto de Fé"], ["Ritual de reverência"]]);
  });
}

try { await main(); }
catch (error) { console.error(error.message.split("\n").slice(0, 20).join("\n")); results.push(false); }
finally {
  await browser?.close();
  mobileServer?.stop();
  apiServer?.stop();
  for (const failure of await world.cleanup()) console.error(`limpeza: ${failure}`);
  console.log(`${results.filter(Boolean).length}/${results.length}`);
  process.exitCode = results.every(Boolean) ? 0 : 1;
}
