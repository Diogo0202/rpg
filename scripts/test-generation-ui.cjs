/* GER-06: painéis Geração e Mundo renderizados, com API e Supabase simulados. Sem rede nem banco. */
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '..');
const front = path.join(root, 'frontend');
const req = createRequire(path.join(front, 'package.json'));
const webpack = req('next/dist/compiled/webpack/webpack').webpack;
let playwright;
try { playwright = require(process.env.RPG_PLAYWRIGHT_MODULE || 'playwright'); }
catch { playwright = require('C:/Users/digme/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'); }

/* Cliente Supabase em memória: o suficiente para os repositórios usados pelos dois painéis. */
const FAKE_CLIENT = `
const db = window.__db = { combat_sessions: [], world_entities: [], world_relations: [], maps: [], campaign_event_entity_links: [], campaign_events: [] };
let next = 0;
function from(table) {
  const q = { op: 'select', filters: [], one: false };
  const run = () => {
    const rows = db[table];
    const match = (row) => q.filters.every(([key, value]) => row[key] === value);
    if (q.op === 'insert') {
      const row = { id: 'row-' + (++next), version: 1, ...structuredClone(q.value) };
      if (rows.some((item) => item.id === row.id)) return { data: null, error: { code: '23505', message: 'duplicate key' } };
      if (window.__failNextWrite) { window.__failNextWrite = false; return { data: null, error: { message: 'Failed to fetch' } }; }
      rows.push(row);
      // Gravou, mas a resposta se perdeu.
      if (window.__loseNextWrite) { window.__loseNextWrite = false; return { data: null, error: { message: 'Failed to fetch' } }; }
      return { data: q.one ? { ...row } : [{ ...row }], error: null };
    }
    if (q.op === 'update') {
      const changed = rows.filter(match);
      changed.forEach((row) => Object.assign(row, structuredClone(q.value), { version: row.version + 1 }));
      return { data: changed.map((row) => ({ id: row.id })), error: null };
    }
    const found = structuredClone(rows.filter(match));
    return { data: q.one ? found[0] ?? null : found, error: null };
  };
  const chain = {
    select: () => chain, order: () => chain, limit: () => chain, in: () => chain,
    eq: (key, value) => { q.filters.push([key, value]); return chain; },
    insert: (value) => { q.op = 'insert'; q.value = value; return chain; },
    update: (value) => { q.op = 'update'; q.value = value; return chain; },
    single: () => { q.one = true; return chain; }, maybeSingle: () => { q.one = true; return chain; },
    then: (resolve, reject) => Promise.resolve().then(run).then(resolve, reject),
  };
  return chain;
}
export const createClient = () => ({ from, auth: { getSession: async () => ({ data: { session: { access_token: 'fixture-token' } } }) } });
`;

const BLOCK = { system: 'v5', system_label: 'Vampiro V5', tier: 'padrao', tier_label: 'Padrão', seed: 1, initiative: 6, initiative_rule: 'Regra.', health: 7, health_label: 'Vitalidade', defense: 3, defense_label: 'Defesa', attack: '5 dados', damage: '2', stats: {}, abilities: ['Habilidade de exemplo com um nome comprido para quebrar a linha'], needs_book_check: true, review_note: 'Conferir os números pendentes.',
  provenance: { health: { status: 'conferido', source: 'Livro de exemplo, edição de teste', page: 12 }, initiative: { status: 'pendente', reason: 'Página não lida.' } } };

// Bloco real da API: O Um Anel, Chefe, com o efeito longo da Besta de Angmar.
const BEAST = require('../backend/tests/fixtures/content_roundtrip.json')
  .find(({ request }) => request.combat_system === 'one_ring' && request.difficulty === 'chefe').response.details.combat_block;

async function main() {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'rpg-generation-ui-'));
  const out = path.join(scratch, 'bundle');
  fs.mkdirSync(out);
  const source = (name) => JSON.stringify(path.join(front, name).replaceAll('\\', '/'));
  fs.writeFileSync(path.join(scratch, 'tsx.cjs'), `const ts=require(${JSON.stringify(req.resolve('typescript'))});module.exports=s=>ts.transpileModule(s,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;`);
  fs.writeFileSync(path.join(scratch, 'css.cjs'), 'module.exports=()=>"export default {}";');
  fs.writeFileSync(path.join(scratch, 'client.js'), FAKE_CLIENT);
  fs.writeFileSync(path.join(scratch, 'entry.tsx'), `
    import React,{useState}from'react';import{createRoot}from'react-dom/client';
    import{GenerationPanel}from${source('components/generation-panel.tsx')};
    import{WorldLibraryPanel}from${source('components/world-library-panel.tsx')};
    const props={campaignId:'camp-1',viewerId:'master-1',canManage:true};
    function Demo(){const[area,setArea]=useState('geracao');return<><button type="button" onClick={()=>setArea(area==='geracao'?'mundo':'geracao')}>Trocar área</button>{area==='geracao'?<GenerationPanel {...props}/>:<WorldLibraryPanel {...props}/>}</>;}
    createRoot(document.getElementById('root')).render(<Demo/>);`);
  const compiler = webpack({ mode: 'development', devtool: false, entry: path.join(scratch, 'entry.tsx'), output: { path: out, filename: 'app.js' },
    plugins: [new webpack.DefinePlugin({ 'process.env.NEXT_PUBLIC_API_URL': JSON.stringify('https://api.example.test') }),
      new webpack.NormalModuleReplacementPlugin(/[/\\]supabase[/\\]client$/, path.join(scratch, 'client.js'))],
    resolve: { extensions: ['.tsx', '.ts', '.js'], modules: [path.join(front, 'node_modules'), 'node_modules'] },
    module: { rules: [{ test: /\.tsx?$/, use: path.join(scratch, 'tsx.cjs') }, { test: /\.module\.css$/, use: path.join(scratch, 'css.cjs') }] } });
  await new Promise((resolve, reject) => compiler.run((err, stats) => {
    compiler.close(() => {}); err || stats.hasErrors() ? reject(err || new Error(stats.toString({ all: false, errors: true }))) : resolve();
  }));
  const server = http.createServer((request, response) => {
    if (request.url === '/globals.css') { response.setHeader('Content-Type', 'text/css'); response.end(fs.readFileSync(path.join(front, 'app', 'globals.css'))); }
    else if (request.url === '/app.js') { response.setHeader('Content-Type', 'application/javascript'); response.end(fs.readFileSync(path.join(out, 'app.js'))); }
    else { response.setHeader('Content-Type', 'text/html; charset=utf-8'); response.end('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/globals.css"><div id="root" style="padding:16px"></div><script src="/app.js"></script></html>'); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await playwright.chromium.launch({ headless: true }).catch(async error => {
    await new Promise(resolve => server.close(resolve)); throw error;
  });

  const errors = [];
  const applies = [];
  const applied = new Map();
  let fault = null;
  // 429 das rotas de geração: { detail, retryAfter }.
  let quota = null;
  let seed = 100;
  let scenarios = 0;
  const contentOf = (body) => {
    const actual = body.seed ?? ++seed;
    const details = body.kind === 'item' ? { item_type: 'ferramenta' } : { role: 'guardião', weakness: 'luz intensa' };
    if (body.combat_system) details.combat_block = body.combat_system === 'one_ring' && body.difficulty === 'chefe' ? BEAST : BLOCK;
    return { kind: body.kind, name: `${body.kind} ${actual}`, summary: `Resumo ${actual}.`, seed: actual, details,
      system: body.system || body.system_fields ? { name: body.system ?? 'Personalizado', fields: body.system_fields ?? {} } : null };
  };
  try {
    const page = await browser.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.route('https://api.example.test/**', async route => {
      const request = route.request(); const pathname = new URL(request.url()).pathname;
      const body = request.postDataJSON();
      const json = (status, result) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(result) });
      if (pathname.endsWith('/ai/config')) return json(200, { enabled: false });
      if (quota && pathname.endsWith('/generate')) return route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ detail: quota.detail }),
        headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'Retry-After', ...(quota.retryAfter ? { 'retry-after': quota.retryAfter } : {}) } });
      if (pathname.endsWith('/maps/generate')) return json(200, { seed: 5, width: 2, height: 1, layers: [{ id: 'terrain', cells: [{ x: 0, y: 0, kind: 'room' }] }] });
      if (pathname.endsWith('/content/generate')) return json(200, contentOf(body));
      applies.push(body);
      if (fault === 'lost') { fault = null; return route.abort('failed'); }
      if (fault === 'invalid') { fault = null; return json(422, { detail: 'nome de campo do sistema inválido' }); }
      const combatOpen = await page.evaluate((id) => window.__db.combat_sessions.some((row) => row.id === id && row.active), body.combat_id);
      // Como na RPC, a repetição é reconhecida antes de conferir se o combate segue aberto.
      if (!combatOpen && !applied.has(body.idempotency_key)) return json(409, { detail: 'o combate já foi encerrado' });
      if (!applied.has(body.idempotency_key)) {
        const content = contentOf({ ...body, combat_system: body.combat_system });
        const name = content.name;
        applied.set(body.idempotency_key, { participant_name: name, entity_id: body.save_entity ? 'applied-' + body.idempotency_key : null });
        await page.evaluate(({ body, content, block }) => {
          const combat = window.__db.combat_sessions.find((row) => row.id === body.combat_id);
          combat.state.participants.push({ name: content.name, initiative: block.initiative, health: block.health, kind: content.kind });
          const { combat_block: _block, weakness: _weakness, ...details } = content.details;
          if (body.save_entity) window.__db.world_entities.push({
            id: 'applied-' + body.idempotency_key, campaign_id: 'camp-1', version: 1, kind: 'npc', name: content.name,
            body: { description: content.summary, role: 'antagonist', source: 'Gerador original RPG-Atlas', origin: { source_kind: 'generator' },
              generated: { kind: content.kind, name: content.name, summary: content.summary, details, seed: content.seed, system: content.system } },
          });
        }, { body, content, block: BLOCK });
      }
      if (fault === 'drop') { fault = null; return route.abort('failed'); }
      return json(201, { application: applied.get(body.idempotency_key) });
    });

    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    const status = page.getByRole('status');
    const says = (text) => status.filter({ hasText: text }).waitFor();
    const autoBox = page.getByLabel('Inserir no combate assim que gerar');
    const manual = page.getByRole('button', { name: 'Inserir no combate', exact: true });
    const generate = async () => {
      const done = page.waitForResponse(response => response.url().endsWith('/content/generate'));
      await page.getByRole('button', { name: 'Gerar', exact: true }).click();
      const content = await (await done).json();
      await page.getByRole('heading', { name: content.name }).waitFor();
      await page.waitForFunction(() => !document.querySelector('#content-kind ~ button').disabled);
      return content;
    };
    const combatState = () => page.evaluate(() => window.__db.combat_sessions.map((row) => row.state.participants));
    const entities = () => page.evaluate(() => window.__db.world_entities);
    const addCombat = (id) => page.evaluate((id) => window.__db.combat_sessions.push({ id, campaign_id: 'camp-1', title: `Cena ${id}`, active: true, state: { participants: [] } }), id);

    // Desligada por padrão: gerar não insere.
    assert.equal(await autoBox.isChecked(), false);
    await page.locator('#content-kind').selectOption('enemy');
    await page.locator('#combat-system').selectOption('v5');
    await generate();
    assert.equal(applies.length, 0); scenarios++;

    // Sem combate ativo, o painel diz o motivo.
    await autoBox.check();
    await generate();
    await says('Nenhum combate ativo');
    await page.getByText('Abra uma cena em Modo cena para inserir este bloco no combate.').waitFor(); scenarios++;

    // Combate aberto depois da montagem: a lista é atualizada e o narrador confere antes.
    await addCombat('c1');
    await generate();
    await says('Há um combate aberto agora');
    assert.equal(applies.length, 0); scenarios++;

    // Inserção automática com os números da prévia.
    const shown = await generate();
    await says(`${shown.name} entrou no combate e foi salvo no mundo.`);
    assert.equal(applies.length, 1);
    assert.deepEqual([applies[0].seed, applies[0].combat_id, applies[0].combat_system, applies[0].difficulty], [shown.seed, 'c1', 'v5', 'padrao']);
    assert.equal('health' in applies[0] || 'initiative' in applies[0], false);
    assert.deepEqual((await combatState())[0], [{ name: shown.name, initiative: 6, health: 7, kind: 'enemy' }]); scenarios++;

    // "Salvar no mundo" depois da inserção não cria outro registro.
    await page.getByRole('button', { name: 'Salvar no mundo', exact: true }).click();
    await says('já está salvo');
    assert.equal((await entities()).length, 1); scenarios++;

    // Queda de rede depois da gravação: a repetição usa a mesma chave.
    fault = 'drop';
    await generate();
    await says('não foi confirmada');
    const lost = applies.at(-1);
    await manual.click();
    await says('entrou no combate');
    assert.equal(applies.at(-1).idempotency_key, lost.idempotency_key);
    assert.equal((await combatState())[0].length, 2); scenarios++;

    // Ação nova depois da confirmação: chave nova, segundo inimigo de propósito.
    await manual.click();
    await page.waitForFunction(() => window.__db.combat_sessions[0].state.participants.length === 3);
    assert.notEqual(applies.at(-1).idempotency_key, lost.idempotency_key); scenarios++;

    // Sem bloco, o painel explica.
    await page.locator('#combat-system').selectOption('');
    let count = applies.length;
    await generate();
    await says('Sem bloco de combate');
    assert.equal(applies.length, count); scenarios++;

    // Campos editados vão junto com a inserção manual.
    await autoBox.uncheck();
    await page.locator('#combat-system').selectOption('v5');
    await generate();
    await page.locator('#entry-fields-add').click();
    const editor = page.locator('fieldset', { has: page.locator('#entry-fields-add') });
    await editor.getByLabel('Nome do campo 1').fill('Nível');
    await editor.getByLabel('Valor do campo 1').fill('3');
    await manual.click();
    await says('entrou no combate');
    assert.deepEqual(applies.at(-1).system_fields, { Nível: 3 });
    assert.deepEqual((await entities()).at(-1).body.generated.system, { name: 'Personalizado', fields: { Nível: 3 } }); scenarios++;

    // Combate encerrado depois da leitura: mensagem clara e lista atualizada.
    await page.evaluate(() => { window.__db.combat_sessions[0].active = false; });
    await addCombat('c2');
    await manual.click();
    await says('A lista de combates foi atualizada.');
    assert.equal(await page.locator('#generation-combat').inputValue(), 'c2'); scenarios++;
    await page.evaluate(() => { window.__db.combat_sessions[1].active = false; });
    await addCombat('c3');
    await autoBox.check();
    count = applies.length;
    await generate();
    await says('foi encerrado');
    assert.equal(applies.length, count); scenarios++;

    // Item nunca entra; salvar com resposta perdida não duplica.
    await page.locator('#content-kind').selectOption('item');
    assert.equal(await autoBox.count(), 0);
    const item = await generate();
    assert.equal(applies.length, count);
    const save = page.getByRole('button', { name: 'Salvar no mundo', exact: true });
    const before = (await entities()).length;
    await page.evaluate(() => { window.__loseNextWrite = true; });
    await save.click();
    await says('Falha ao gravar');
    await save.click();
    await says('Conteúdo salvo na biblioteca do mundo.');
    await save.click();
    await says('já está salvo');
    assert.equal((await entities()).length, before + 1); scenarios++;

    // NPC e mapa salvos uma vez, mesmo com cliques repetidos.
    await page.locator('#content-kind').selectOption('npc');
    await autoBox.uncheck();
    await page.locator('#combat-system').selectOption('');
    const npc = await generate();
    await save.dblclick();
    await says(/salvo/);
    await page.getByRole('button', { name: 'Gerar mapa tático' }).click();
    const saveMap = page.getByRole('button', { name: 'Salvar mapa na campanha' });
    await saveMap.click();
    await says('Mapa salvo.');
    await saveMap.click();
    await says('já foi salvo');
    assert.equal((await entities()).filter((row) => row.name === npc.name).length, 1);
    assert.equal(await page.evaluate(() => window.__db.maps.length), 1); scenarios++;

    // Painel Mundo: reaparecem, e a edição não inventa ameaça nem criatura.
    await page.getByRole('button', { name: 'Trocar área' }).click();
    for (const name of [item.name, npc.name, shown.name]) await page.getByRole('heading', { name, exact: true }).first().waitFor();
    await page.getByRole('button', { name: `Editar ${shown.name}`, exact: true }).first().click();
    assert.equal(await page.getByLabel('Ameaça').last().inputValue(), '');
    assert.equal(await page.getByLabel('Criatura').last().inputValue(), '');
    await page.getByLabel('Nome', { exact: true }).fill('Vigia renomeado');
    await page.getByRole('button', { name: 'Adicionar campo' }).click();
    await page.getByLabel('Nome do campo 1').fill('Nível');
    await page.getByLabel('Valor do campo 1').fill('4');
    await page.getByRole('button', { name: 'Salvar registro' }).click();
    await says('Registro salvo no mundo.');
    const edited = (await entities()).find((row) => row.name === 'Vigia renomeado');
    assert.equal('threat' in edited.body || 'creature' in edited.body, false);
    assert.equal(edited.body.generated.name, 'Vigia renomeado');
    assert.deepEqual(edited.body.generated.system.fields, { Nível: 4 });
    assert.equal(edited.body.origin.source_kind, 'generator');
    await page.getByText('Ameaça: não definida · Criatura: não definida').first().waitFor(); scenarios++;

    // Versão velha continua recusada.
    await page.getByRole('button', { name: 'Editar Vigia renomeado', exact: true }).click();
    await page.evaluate(() => { window.__db.world_entities.find((row) => row.name === 'Vigia renomeado').version += 1; });
    await page.getByRole('button', { name: 'Salvar registro' }).click();
    await says('conflito'); scenarios++;

    // Um conteúdo vira um só registro no Mundo, em qualquer ordem de botões.
    await page.getByRole('button', { name: 'Trocar área' }).click();
    await page.evaluate(() => { window.__db.combat_sessions.forEach((row) => { row.active = false; }); });
    await addCombat('d1');
    const combatOf = () => page.evaluate(() => window.__db.combat_sessions.find((row) => row.id === 'd1').state.participants);
    const named = async (name) => (await entities()).filter((row) => row.name === name).length;
    const participantsNamed = async (name) => (await combatOf()).filter((row) => row.name === name).length;
    const toEnemy = async () => {
      await page.locator('#content-kind').selectOption('enemy');
      await page.locator('#combat-system').selectOption('v5');
    };
    const generateSeed = async (value) => {
      await page.locator('#generation-seed').fill(String(value));
      const content = await generate();
      if (await page.locator('#generation-combat option[value=d1]').count()) await page.locator('#generation-combat').selectOption('d1');
      return content;
    };
    await toEnemy();
    await generateSeed(500);
    await page.getByRole('button', { name: 'Atualizar combates' }).click();
    await page.waitForFunction(() => document.querySelector('#generation-combat')?.value === 'd1');

    // a) salvar e depois inserir.
    const a = await generateSeed(501);
    await save.click();
    await says('Conteúdo salvo na biblioteca do mundo.');
    await manual.click();
    await says('O registro já estava no mundo.');
    assert.equal(applies.at(-1).save_entity, false);
    assert.equal(await named(a.name), 1); scenarios++;

    // b) inserir duas vezes: dois participantes, um registro.
    const b = await generateSeed(502);
    await manual.click();
    await says('foi salvo no mundo');
    await manual.click();
    await says('O registro já estava no mundo.');
    assert.equal(applies.at(-1).save_entity, false);
    assert.deepEqual([await participantsNamed(b.name), await named(b.name)], [2, 1]); scenarios++;

    // c) inserção sem confirmação, gravada ou não: o botão pede a repetição, mesmo após trocar de aba.
    for (const [seedValue, kindOfFault] of [[503, 'drop'], [504, 'lost']]) {
      const c = await generateSeed(seedValue);
      fault = kindOfFault;
      await manual.click();
      await says('não foi confirmada');
      const original = applies.at(-1);
      await page.getByRole('button', { name: 'Trocar área' }).click();
      await page.getByRole('button', { name: 'Trocar área' }).click();
      await toEnemy();
      await generateSeed(seedValue);
      await save.click();
      await says('Repita a inserção antes de salvar.');
      assert.equal(await named(c.name), kindOfFault === 'drop' ? 1 : 0);
      // A repetição leva a chave e o corpo originais, mesmo com a opção trocada.
      await page.getByLabel('Também salvar no mundo').uncheck();
      await page.getByRole('button', { name: 'Repetir inserção pendente' }).click();
      await says('aguardava confirmação');
      assert.deepEqual(applies.at(-1), original);
      await page.getByLabel('Também salvar no mundo').check();
      assert.deepEqual([await participantsNamed(c.name), await named(c.name)], [1, 1]); scenarios++;
    }

    // Sem combate na tela, a repetição continua disponível.
    const stuck = await generateSeed(505);
    fault = 'drop';
    await manual.click();
    await says('não foi confirmada');
    await page.evaluate(() => { window.__db.combat_sessions.forEach((row) => { row.active = false; }); });
    await page.getByRole('button', { name: 'Atualizar combates' }).click();
    await manual.waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'Repetir inserção pendente' }).click();
    await says('aguardava confirmação');
    assert.equal(await named(stuck.name), 1); scenarios++;
    await page.evaluate(() => { window.__db.combat_sessions.find((row) => row.id === 'd1').active = true; });
    await page.getByRole('button', { name: 'Atualizar combates' }).click();
    await manual.waitFor();

    // d) gravação pelo botão sem confirmação, gravada ou não: resolve com o mesmo id antes de inserir.
    for (const [seedValue, flag] of [[506, '__loseNextWrite'], [507, '__failNextWrite']]) {
      const d = await generateSeed(seedValue);
      await page.evaluate((name) => { window[name] = true; }, flag);
      await save.click();
      await says('Falha ao gravar');
      await manual.click();
      await says('O registro já estava no mundo.');
      assert.equal(applies.at(-1).save_entity, false);
      assert.deepEqual([await participantsNamed(d.name), await named(d.name)], [1, 1]); scenarios++;
    }

    // Registro excluído no Mundo pode ser salvo de novo.
    await page.evaluate((name) => { window.__db.world_entities = window.__db.world_entities.filter((row) => row.name !== name); }, a.name);
    await generateSeed(501);
    await save.click();
    await says('Conteúdo salvo na biblioteca do mundo.');
    assert.equal(await named(a.name), 1); scenarios++;

    // A causa da recusa chega à tela.
    await generateSeed(508);
    fault = 'invalid';
    await manual.click();
    await says('nome de campo do sistema inválido'); scenarios++;

    // Nome do sistema digitado antes ou depois de gerar chega à entidade pelos dois caminhos.
    const systemField = page.locator('#generation-system');
    const systemOf = async (name) => (await entities()).find((row) => row.name === name).body.generated.system;
    let seedValue = 600;
    for (const [when, button] of [['antes', save], ['antes', manual], ['depois', save], ['depois', manual]]) {
      await systemField.fill(when === 'antes' ? 'Casa das Brumas' : '');
      const content = await generateSeed(seedValue += 1);
      if (when === 'depois') await systemField.fill('Casa das Brumas');
      await button.click();
      await says(button === save ? 'Conteúdo salvo na biblioteca do mundo.' : 'entrou no combate');
      assert.equal((await systemOf(content.name)).name, 'Casa das Brumas', `${when} de gerar`);
      scenarios++;
    }

    // O cartão mostra a procedência de cada número.
    const card = page.getByLabel('Bloco de combate', { exact: true }).last();
    await card.getByText('(conferido, Livro de exemplo, edição de teste p. 12)').waitFor();
    assert.ok(await card.getByText('(pendente)').count() >= 4);
    await card.getByRole('button', { name: 'Inserir no combate', exact: true }).waitFor(); scenarios++;

    // 390 px: nada passa da largura, na Geração nem no Mundo.
    await page.setViewportSize({ width: 390, height: 844 });
    const overflow = () => page.evaluate(() => [document.documentElement.scrollWidth, ...[...document.querySelectorAll('#root *')]
      .filter((node) => !node.closest('.map-preview') && node.getBoundingClientRect().right > 390.5)
      .map((node) => `${node.tagName} ${node.id || node.className}`)]);
    await autoBox.check();
    await page.locator('#entry-fields-add').click();
    await generateSeed(700);
    await page.locator('#generation-fields-add').click();
    fault = 'drop';
    await manual.click();
    await says('não foi confirmada');
    assert.deepEqual(await overflow(), [390]);
    await page.getByRole('button', { name: 'Trocar área' }).click();
    await page.getByRole('button', { name: /^Editar / }).first().click();
    await page.getByRole('button', { name: 'Adicionar campo' }).click();
    assert.deepEqual(await overflow(), [390]); scenarios++;

    // O Um Anel Chefe em 390 px: tradução não oficial, "—", ordem de ação, sem iniciativa nem habilidades.
    await page.getByRole('button', { name: 'Trocar área' }).click();
    await autoBox.uncheck();
    await page.locator('#content-kind').selectOption('enemy');
    await page.locator('#combat-system').selectOption('one_ring');
    await page.locator('#combat-tier').selectOption('chefe');
    await generateSeed(701);
    await card.getByText('conferido em tradução não oficial, As Velhas Minas Anãs, ficha Besta de Angmar p. 6').first().waitFor();
    const terms = await card.locator('dt').allTextContents();
    assert.equal(terms.includes('Iniciativa'), false);
    assert.match(await card.locator('dt', { hasText: 'Bloqueio' }).locator('+ dd').textContent(), /^— \(conferido em tradução não oficial/);
    await card.getByText(BEAST.initiative_rule).waitFor();
    await card.getByText('O Um Anel, 2ª edição, beta 2.1 p. 97').waitFor();
    await card.getByText(BEAST.stats.efeito).waitFor();
    assert.equal(await card.getByText('Habilidades').count(), 0);
    assert.equal(await card.locator('ul, li').count(), 0);
    assert.deepEqual(await overflow(), [390]); scenarios++;

    // 429: o aviso explica a cota comum a mapa e conteúdo, e o que já saiu continua na tela.
    const drawMap = page.getByRole('button', { name: 'Gerar mapa tático' });
    await drawMap.click();
    await page.getByLabel(/Mapa gerado de 2 por 1/).waitFor();
    const kept = await page.locator('.generated-name').textContent();
    const rule = 'Limite de gerações atingido. Cada conta faz até 8 gerações por minuto, somando mapas e conteúdo.';
    const busy = 'O servidor está com pedidos demais agora.';
    for (const [detail, retryAfter, expected] of [
      ['limite de requisicoes excedido', '37', `${rule} Tente de novo em 37 segundos.`],
      ['limite de requisicoes excedido', null, `${rule} Espere até um minuto e tente de novo.`],
      ['limite de requisicoes simultaneas atingido', '1', `${busy} Tente de novo em 1 segundo.`],
    ]) {
      for (const button of [page.getByRole('button', { name: 'Gerar', exact: true }), drawMap]) {
        quota = { detail, retryAfter };
        await button.click();
        await says(expected);
        assert.equal(await status.filter({ hasText: expected }).textContent(), expected);
        assert.equal(await page.locator('.generated-name').textContent(), kept);
        assert.equal(await page.getByLabel(/Mapa gerado de 2 por 1/).count(), 1);
        assert.deepEqual(await overflow(), [390]);
        // Um sucesso limpa o aviso antes do próximo caso.
        quota = null;
        await drawMap.click();
        await status.filter({ hasText: expected }).waitFor({ state: 'detached' });
      }
    }
    scenarios++;

    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ scenarios, pageErrors: errors, environment: 'Chromium local with real panels and simulated API/Supabase; no hosted validation' }, null, 2));
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); fs.rmSync(scratch, { recursive: true, force: true }); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
