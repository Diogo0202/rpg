/** Restauração real (PGlite com todas as migrations) de backups Nexus e de fichas convertidas do Atlas. */
import assert from "node:assert/strict";

import { convertAtlasText } from "../frontend/lib/atlas-import.ts";
import { createSheetBackup, toBackupFields } from "../frontend/lib/sheet-backup.ts";
import { envelope, hunterSheet, oneRingSheet, v5Sheet } from "../frontend/tests/atlas-fixtures.mjs";
import { ringInput } from "../frontend/tests/one-ring-fixture.mjs";
import { evaluateOneRing } from "../shared/one-ring/creation.ts";
import { SYSTEM_STARTERS } from "../shared/rules/system-starters.ts";
import { createTestDatabase } from "./test-db.mjs";

const { db, migrations } = await createTestDatabase();
const owner = "81000000-0000-4000-8000-000000000001";
const camp = "82000000-0000-4000-8000-000000000001";
let cases = 0;

try {
  const starters = SYSTEM_STARTERS.filter((item) => ["vampire-v5", "vampire-v3", "mork-borg", "hunter", "one-ring"].includes(item.id));
  await db.query("insert into auth.users(id) values($1)", [owner]);
  await db.query("insert into public.campaigns(id,owner_id,name) values($1,$2,'Importação de fichas')", [camp, owner]);
  const templates = {};
  for (const [index, item] of starters.entries()) {
    templates[item.id] = `83000000-0000-4000-8000-00000000000${index}`;
    await db.query("insert into public.system_templates(id,campaign_id,owner_id,name,version,status,schema) values($1,$2,$3,$4,$5,'approved',$6::jsonb)",
      [templates[item.id], camp, owner, item.template.name, item.template.version, JSON.stringify(item.template)]);
  }
  await db.exec("set role authenticated");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [owner]);

  const restore = async (id, backup) => (await db.query("select * from public.restore_character_backup($1,$2,$3::jsonb)", [camp, templates[id], JSON.stringify(backup)])).rows[0];
  const inventoryOf = async (sheet) => (await db.query("select name,category,quantity,resource_cost,damage_bonus,damage_type,protection,notes,acquired,equipped,sort_order,custom_values from public.character_inventory where sheet_id=$1 order by sort_order", [sheet])).rows;
  const limitKeys = ["min", "max", "max_length", "min_items", "max_items", "item_options", "paired_with", "private"];
  /** O formato que o cofre gravava antes, sem limites de campo. */
  const stripped = (backup) => ({ ...backup, template: { ...backup.template, fields: backup.template.fields.map((field) => Object.fromEntries(Object.entries(field).filter(([key]) => !limitKeys.includes(key)))) } });

  async function roundTrip(id, backup) {
    const row = await restore(id, backup);
    assert.deepEqual(row.values, backup.values, `${id}: valores`);
    assert.deepEqual(row.effects, backup.effects, `${id}: efeitos`);
    const expected = (backup.inventory ?? []).map((item) => ({ ...item, damage_type: item.damage_type ?? "superficial", custom_values: item.custom_values ?? {} }));
    assert.deepEqual(await inventoryOf(row.id), expected, `${id}: inventário`);
    cases += 1;
  }

  // Ida e volta do formato Nexus, com valores, efeito e inventário.
  const filled = {
    "vampire-v5": {}, "vampire-v3": {}, "mork-borg": {},
    hunter: { credo: "Devoto", impulso: "Orgulho", triunfos: ["Arsenal", "Frota"] },
  };
  for (const [id, extra] of Object.entries(filled)) {
    const { template, values } = starters.find((item) => item.id === id);
    const backup = createSheetBackup({
      name: "Ida e volta", template: { name: template.name, version: template.version, fields: toBackupFields(template.fields) },
      values: Object.fromEntries(Object.entries({ ...values, nome: "Ida e volta", ...extra }).filter(([, value]) => value !== "")),
      effects: [{ id: "e1", label: "Ferido", delta: -2, enabled: true, applies_to_tags: ["fisico"], exempt_tags: [], remaining_scenes: 1, source_note: null }],
      inventory: [{ name: "Estaca", category: "weapon", quantity: 2, resource_cost: 1, damage_bonus: 2, damage_type: "aggravated", protection: 0, notes: "n", acquired: true, equipped: true, sort_order: 0 }],
    });
    await roundTrip(id, backup);
    await roundTrip(id, stripped(backup));

    const divergent = structuredClone(backup);
    const limited = divergent.template.fields.find((field) => typeof field.max === "number" || typeof field.max_length === "number");
    if (typeof limited.max === "number") limited.max += 1; else limited.max_length += 1;
    await assert.rejects(restore(id, divergent), /identical approved campaign template/, `${id}: limite divergente`);
    cases += 1;
  }

  // O Um Anel: herói criado pelo banco, exportado como o cofre faz e restaurado.
  const ring = starters.find((item) => item.id === "one-ring").template;
  for (const [index, extra] of [{ anel_elmo: true, anel_escudo: "buckler", anel_itens_uteis: ["awe:Amuleto de família"] }, { anel_elmo: false }].entries()) {
    const created = (await db.query("select * from public.create_one_ring_sheet($1,$2,$3,$4::jsonb)",
      [camp, templates["one-ring"], `Herói ${index}`, JSON.stringify(evaluateOneRing({ ...ringInput(), nome: `Herói ${index}`, ...extra }).values)])).rows[0];
    const inventory = await inventoryOf(created.id);
    const worn = inventory.filter((item) => item.equipped && item.category === "armor").length;
    assert.equal(worn, extra.anel_elmo ? 2 : 1, "armadura e elmo entram os dois como armadura equipada");
    const backup = createSheetBackup({ name: created.name, template: { name: ring.name, version: ring.version, fields: toBackupFields(ring.fields) }, values: created.values, effects: created.effects, inventory });
    await roundTrip("one-ring", backup);
    await roundTrip("one-ring", stripped(backup));
  }

  // Fichas convertidas do Atlas.
  const convert = (system, sheet, answers) => convertAtlasText(JSON.stringify(envelope(system, sheet)), answers && { 0: answers })[0].backup;
  const capped = (id, backup) => ({ ...backup, template: { ...backup.template, fields: toBackupFields(starters.find((item) => item.id === id).template.fields) } });
  const tracks = { "track:saude_superficial": "superficial", "track:vontade_superficial": "maximum" };
  await roundTrip("vampire-v5", capped("vampire-v5", convert("vampiro-v5", v5Sheet())));
  await roundTrip("hunter", convert("cacador-a-vinganca", hunterSheet(), { ...tracks, "edge:1": "Arsenal", "edge:2": "Frota" }));

  // Restrições que o relatório anuncia.
  await assert.rejects(restore("hunter", convert("cacador-a-vinganca", hunterSheet(), tracks)), /./);
  await assert.rejects(restore("one-ring", convert("o-um-anel", oneRingSheet())), /invalid One Ring/);
  cases += 2;

  console.log(JSON.stringify({ environment: "PGlite descartável", migrations: migrations.length, cases }));
} finally {
  await db.close();
}
