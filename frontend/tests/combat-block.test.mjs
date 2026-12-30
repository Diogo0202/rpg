import assert from "node:assert/strict";
import { test } from "node:test";

import { combatBlockRows, provenanceText } from "../lib/combat-block.ts";

const base = {
  system: "shadowlords", system_label: "Shadowlords", tier: "fraco", tier_label: "Fraco", seed: 1,
  initiative: 0, initiative_rule: "Regra.", health: 6, health_label: "Pontos de Vida", defense: 12, defense_label: "Defesa",
  attack: "1 Mordida (2d6)", damage: "2d6", stats: {}, abilities: [], needs_book_check: true, review_note: "Nota.",
};
const checked = { status: "conferido", source: "Shadowlords Mini System, 3ª edição, ficha Lobo", page: 65, reason: null };
const open = { status: "pendente", source: null, page: null, reason: "O manual não define o valor." };

test("provenance text names the book and page, or says pending", () => {
  assert.equal(provenanceText(checked), "conferido, Shadowlords Mini System, 3ª edição, ficha Lobo p. 65");
  assert.equal(provenanceText(open), "pendente");
  assert.equal(provenanceText(undefined), "pendente");
});

test("block rows pair every number with its status and hide the Shadowlords initiative", () => {
  const rows = combatBlockRows({ ...base, provenance: { health: checked, initiative: open } });
  assert.deepEqual(rows.map((row) => row.key), ["health", "defense", "attack", "damage"]);
  assert.equal(rows[0].status, provenanceText(checked));
  assert.equal(rows[1].status, "pendente");
});

test("a block saved before provenance shows everything as pending", () => {
  const rows = combatBlockRows({ ...base, system: "v5", stats: { parada_ataque: 5 } });
  assert.deepEqual(rows.map((row) => row.key), ["initiative", "health", "defense", "attack", "damage", "stats.parada_ataque"]);
  assert.ok(rows.every((row) => row.status === "pendente" && row.reason));
  assert.equal(rows.at(-1).label, "parada ataque");
});

test("the bestiary effect shows as its own row with the sheet page", () => {
  const rows = combatBlockRows({ ...base, stats: { efeito: "Só armas mágicas ou feitiços ferem." }, provenance: { "stats.efeito": checked } });
  assert.deepEqual(rows.at(-1), {
    key: "stats.efeito", label: "efeito", value: "Só armas mágicas ou feitiços ferem.", status: provenanceText(checked), reason: "",
  });
});

const fan = { status: "conferido", source: "As Velhas Minas Anãs, ficha Besta de Angmar", page: 6, reason: null, unofficial: true };
const ring = { ...base, system: "one_ring", defense: 0, defense_label: "Bloqueio" };

test("an unofficial translation is labelled in the status", () => {
  assert.equal(provenanceText(fan), "conferido em tradução não oficial, As Velhas Minas Anãs, ficha Besta de Angmar p. 6");
  assert.equal(provenanceText({ ...checked, unofficial: false }), provenanceText(checked));
});

test("One Ring hides the initiative marker and shows a dash for a sheet without Parry", () => {
  const rows = combatBlockRows({ ...ring, provenance: { defense: fan } });
  assert.deepEqual(rows.map((row) => row.key), ["health", "defense", "attack", "damage"]);
  assert.equal(rows[1].value, "—");
  assert.equal(rows[1].status, provenanceText(fan));
});

test("a project zero and a legacy One Ring initiative stay as numbers", () => {
  assert.equal(combatBlockRows({ ...ring, provenance: { defense: open } })[1].value, "0");
  const legacy = combatBlockRows({ ...ring, initiative: 4 });
  assert.equal(legacy[0].value, "4");
  assert.equal(legacy[2].value, "0");
});
