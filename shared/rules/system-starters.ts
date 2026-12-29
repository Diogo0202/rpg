import { oneRingV3Fields, ONE_RING_INVENTORY_SCHEMA } from "../one-ring/creation.ts";
import { HUNTER_ADVANTAGE_RULES, HUNTER_SKILLS, HUNTER_SKILL_DISTRIBUTIONS, HUNTER_DRIVES, HUNTER_SPECIALTY_RULE } from "./hunter-creation-data.ts";
import { HUNTER_EDGE_NAMES, HUNTER_LIMITS, HUNTER_PERKS } from "./hunter-traits.ts";
import { ONE_RING_META_CURRENCIES, ONE_RING_STEPS } from "./one-ring-rules.ts";
import type { GrantCase, MetaCurrency, SheetField, SheetTemplate } from "./sheet-template.ts";
import { V5_SHEET_EXTRA_IDS, v5SheetFields } from "./v5-sanguine.ts";
import { V5_ADVANTAGE_RULES, V5_CLAN_CASES, V5_CLAN_GENERATION_RULE, V5_CONVICTION_RULE, V5_DISCIPLINES, V5_INITIAL_DISCIPLINE_CASES, V5_POTENCY_BY_GENERATION, V5_POWER_SOURCES, V5_PREDATOR_CASES, V5_PREDATOR_NAMES, V5_RITUAL_SOURCES, v5SpecialtyRule, withV5CompanionPoints } from "./v5-creation-data.ts";
import { V3_ABILITY_GROUPS, V3_ATTRIBUTE_GROUPS, V3_BACKGROUNDS, V3_CLAN_WEAKNESSES, V3_CLANS, V3_DISCIPLINES, V3_MERIT_FLAW_RULES, V3_PATH_NAMES, V3_PATH_VIRTUES, V3_PRIORITY_RULE, V3_SECTS, V3_SPECIALTY_RULE } from "./v3-creation-data.ts";
import { SOTDL_AFFLICTIONS, SOTDL_ANCESTRIES, SOTDL_ANCESTRY_BASE, SOTDL_ANCESTRY_CASES, SOTDL_ANCESTRY_CHOICE_FIELD, SOTDL_ANCESTRY_FIELDS, SOTDL_ATTRIBUTES, SOTDL_FAITHS } from "./sotdl-creation-data.ts";
import { SHADOWLORDS_ATTRIBUTES, SHADOWLORDS_OCCUPATIONS, SHADOWLORDS_ORIGINS, SHADOWLORDS_SKILLS } from "./shadowlords-creation-data.ts";
import { SHADOWLORDS_INVENTORY_SCHEMA } from "./shadowlords-catalog.ts";
import { DEMON_ABILITY_GROUPS, DEMON_ATTRIBUTE_GROUPS, DEMON_BACKGROUNDS, DEMON_HOUSES, DEMON_LORES, DEMON_PRIMARY_LORE_CASES, DEMON_PRIORITY_RULE, DEMON_TORMENT_CASES, DEMON_VIRTUES } from "./demon-fallen-creation-data.ts";
import { MM_CREATION_RULES, MM_EXPERIENCE_LABEL, MM_FIELDS, MM_META_CURRENCIES, MM_STEPS, MM_TEMPLATE_NAME } from "./mm-creation-data.ts";
import { MM_LABEL, MM_SYSTEM_KEY } from "./mm-types.ts";
import { ABILITY_IDS as MB_ABILITIES, ABILITY_LABELS as MB_ABILITY_LABELS } from "./mork-borg/abilities.ts";
import { BEST_PAIRS as MB_BEST_PAIRS } from "./mork-borg/creation-rolls.ts";
import { CLASS_NAMES as MB_CLASS_NAMES, MORK_BORG_KEY, MORK_BORG_LABEL, NO_CLASS as MB_NO_CLASS, SPECIALTY_NAMES as MB_SPECIALTIES } from "./mork-borg/sheet.ts";

/**
 * Proveniência: contratos estruturados no RPG Atlas, checkout local
 * D:\rpg-atlas-reference, HEAD fb34a5bb6d4d1177c45f2cf64d63533fc8b21b5c.
 * Referências: shared/rpg-systems.ts, shared/vampire-v5.ts,
 * shared/hunter.ts e shared/reference-archive.ts.
 * Foram transportados IDs, rótulos, opções curtas e expressões solicitadas.
 * Nenhuma descrição de poder, efeito de regra ou prosa de livro foi copiada.
 * O ID Atlas `determinacao` mapeia para o ID Nexus `resolucao` nos dois modelos V5.
 * No Um Anel, o recurso Atlas `endurance` é o campo editável Nexus `vigor_marcha`.
 * Caçador usa as 27 habilidades e as distribuições das pp. 54, 57 e 61 do livro indicado pelo usuário.
 * O Um Anel usa as seis habilidades listadas no contrato Atlas. Vigor,
 * Esperança, Sombra e Carga ficam editáveis, sem fórmula de máximo presumida.
 */

export type StarterValue = string | number | boolean | string[];
export type StarterField = SheetField;
export type SystemStarter = {
  id: "vampire-v5" | "vampire-v3" | "hunter" | "one-ring" | "shadow-demon-lord" | "demon-the-fallen" | "shadowlords" | "mutantes-malfeitores" | "mork-borg";
  label: string;
  template: SheetTemplate;
  values: Record<string, StarterValue>;
};

type FieldSeed = StarterField & { initial?: StarterValue };

function field(
  id: string,
  label: string,
  kind: StarterField["kind"],
  initial?: StarterValue,
  options: string[] = [],
  expression: string | null = null,
  required = false,
): FieldSeed {
  return { id, label, kind, initial, options, expression, required };
}

function text(id: string, label: string, initial = "", required = false) {
  return field(id, label, "text", initial, [], null, required);
}

function number(id: string, label: string, initial = 0, required = false) {
  return field(id, label, "number", initial, [], null, required);
}

function select(id: string, label: string, options: string[]) {
  return field(id, label, "select", "", options);
}

function collection(id: string, label: string) {
  return field(id, label, "collection", []);
}

function formula(id: string, label: string, expression: string) {
  return field(id, label, "formula", undefined, [], expression);
}

function makeStarter(
  id: SystemStarter["id"],
  label: string,
  templateName: string,
  seeds: FieldSeed[],
  metaCurrencies: MetaCurrency[] = [],
): SystemStarter {
  seeds=[field("sistema","Sistema","text",label),field("ativo_na_sessao","Ativo na sessão","checkbox",true),...seeds,number("experiencia","Experiência disponível")];
  const values: Record<string, StarterValue> = {};
  for (const seed of seeds) if (seed.initial !== undefined) values[seed.id] = seed.initial;
  return {
    id,
    label,
    template: {
      name: templateName,
      version: 1,
      fields: seeds.map(({ initial: _initial, ...definition }) => definition),
      experience_field: "experiencia",
      meta_currencies: metaCurrencies,
    },
    values,
  };
}

const willpower: MetaCurrency = { id: "vontade", label: "Força de Vontade", field: "vontade_superficial", mode: "track", max_field: "vontade_max" };

const v5Attributes: Array<[string, string]> = [
  ["forca", "Força"], ["destreza", "Destreza"], ["vigor", "Vigor"],
  ["carisma", "Carisma"], ["manipulacao", "Manipulação"], ["autocontrole", "Autocontrole"],
  ["inteligencia", "Inteligência"], ["raciocinio", "Raciocínio"], ["resolucao", "Determinação"],
];

const v5Skills: Array<[string, string]> = [
  ["atletismo", "Atletismo"], ["briga", "Briga"], ["conducao", "Condução"],
  ["furtividade", "Furtividade"], ["ladroagem", "Ladroagem"], ["oficios", "Ofícios"],
  ["sobrevivencia", "Sobrevivência"], ["armas_brancas", "Armas Brancas"], ["armas_de_fogo", "Armas de Fogo"],
  ["etiqueta", "Etiqueta"], ["empatia", "Empatia"], ["intimidacao", "Intimidação"],
  ["lideranca", "Liderança"], ["manha", "Manha"], ["performance", "Performance"],
  ["persuasao", "Persuasão"], ["subterfugio", "Subterfúgio"], ["trato_com_animais", "Trato com Animais"],
  ["academicos", "Acadêmicos"], ["ciencia", "Ciência"], ["consciencia", "Consciência"],
  ["financas", "Finanças"], ["investigacao", "Investigação"], ["medicina", "Medicina"],
  ["ocultismo", "Ocultismo"], ["percepcao", "Percepção"], ["tecnologia", "Tecnologia"],
];

const v5Clans = [
  "Banu Haqim", "Brujah", "Gangrel", "Hecata", "Lasombra", "Malkaviano", "Ministério",
  "Nosferatu", "Ravnos", "Salubri", "Toreador", "Tremere", "Tzimisce", "Ventrue", "Caitiff", "Sangue-Ralo",
];

const v5Predators = V5_PREDATOR_NAMES;

/** Select holding a pick a clan or predator grants; its options follow the controlling select. */
function grantChoiceField(fieldId: string, label: string, controller: string, cases: GrantCase[]): FieldSeed {
  const options = cases.flatMap((item) => (item.choices ?? []).filter((choice) => choice.field === fieldId)
    .map((choice) => ({ equals: item.equals, options: choice.options.map((option) => option.label) })));
  return { ...field(fieldId, label, "select"), depends_on: { field_id: controller, cases: options } };
}

const vampire = makeStarter("vampire-v5", "Vampiro V5", "Vampiro V5 essencial", [
  text("nome", "Nome", "", true), text("conceito", "Conceito"), text("cronica", "Crônica"),
  select("cla", "Clã", v5Clans), select("predador", "Tipo de predador", v5Predators),
  { ...field("disciplina_inicial", "Par inicial de Disciplinas", "select"), depends_on: { field_id: "cla", cases: V5_INITIAL_DISCIPLINE_CASES.map((item) => ({ equals: item.equals, options: item.choices?.[0].options.map((option) => option.label) ?? [] })) } },
  grantChoiceField("predador_disciplina", "Disciplina bônus do predador", "predador", V5_PREDATOR_CASES),
  grantChoiceField("predador_especialidade", "Especialização do predador", "predador", V5_PREDATOR_CASES),
  ...v5Attributes.map(([id, label]) => number(id, label, 1, true)),
  ...v5Skills.map(([id, label]) => number(id, label)),
  ...V5_DISCIPLINES.map(([id, label]) => number(id, label)),
  number("fome", "Fome", 1), number("humanidade", "Humanidade", 7), number("manchas","Manchas"), number("geracao", "Geração", 13),
  number("potencia_sangue", "Potência de Sangue", 1), number("recursos", "Recursos"),
  formula("saude_max", "Vitalidade máxima", "vigor + 3"),
  formula("vontade_max", "Força de Vontade máxima", "autocontrole + resolucao"),
  number("saude_superficial", "Dano superficial na Vitalidade"), number("saude_agravada", "Dano agravado na Vitalidade"),
  number("vontade_superficial", "Dano superficial na Força de Vontade"), number("vontade_agravada", "Dano agravado na Força de Vontade"),
  collection("disciplinas", "Poderes de Disciplina"), collection("rituais", "Rituais"), collection("especialidades", "Especialidades"),
  collection("vantagens", "Vantagens"), collection("defeitos", "Defeitos"),
  text("ambicao", "Ambição"), text("desejo", "Desejo"), text("apoiadores", "Apoiadores"),
  // F2: Convicções e Pedras de Toque, Princípios, Perdição e Ressonância (shared/rules/v5-sanguine.ts).
  ...v5SheetFields(v5Clans).map((item): FieldSeed => item.kind === "text" ? { ...item, initial: "" }
    : item.kind === "collection" ? { ...item, initial: [] }
      : item.id === "ressonancia_atual" || item.id === "intensidade_ressonancia" ? { ...item, initial: "Nenhuma" } : item),
  { ...select("compulsao_atual", "Compulsão atual", ["Nenhuma", "Fome", "Dominação", "Destruição", "Paranoia", "Compulsão do clã"]), initial: "Nenhuma", private: true },
  { ...text("segredos", "Segredos"), private: true },
  // F1: Torpor is written by the v5_set_torpor RPC (Blood panel).
  field("torpor", "Em Torpor", "checkbox", false),
], [willpower]);
// Version 3 lowers Humanity for the ancilla generations (Companion p. 66); version 2 brought the
// two-discipline starting pair. Templates already saved keep their own rules.
vampire.template.version = 3;

const hunterCreeds = ["Empreendedor", "Devoto", "Inquisitivo", "Marcial", "Clandestino"];
const hunterArchetypes = [
  "Trabalhador de Jornada Dupla", "Negociador de Contratos", "Influenciador", "Promoter de Boates",
  "Absolvedor", "Convertido de Última Hora", "Espécime Físico", "Apóstata",
  "Libertador de Dados", "Especialista em Sinistros", "Professor Substituto", "Motorista de Rota",
  "Desistente", "Engenheiro", "Ativo Comprometido", "Atirador de Elite",
  "Pistoleiro", "Dono de Galeria", "Contrabandista", "Infiltrado",
];

const hunter = makeStarter("hunter", "Caçador: A Revanche", "Caçador modular", [
  text("nome", "Nome", "", true), text("conceito", "Conceito"), { ...select("credo", "Credo", hunterCreeds), required: true },
  { ...select("impulso", "Ímpeto", HUNTER_DRIVES), required: true }, { ...text("celula", "Célula"), max_length: HUNTER_LIMITS.celula },
  text("ambicao", "Ambição"), text("desejo", "Desejo"),
  // v5 stores up to three free-text Pilares, matching the printed sheet.
  { ...collection("pilares", "Pilares"), max_items: 3, max_length: 160 },
  // v4 (F4): Desesperação and Perigo live in the cell (hunter_cells); the sheet keeps only the Despair state.
  { ...text("redencao", "Redenção"), max_length: HUNTER_LIMITS.redencao }, field("em_desespero", "Em Desespero (Despair)", "checkbox", false),
  ...v5Attributes.map(([id, label]) => number(id, label, 1, true)),
  ...HUNTER_SKILLS.map(([id, label]) => number(id, label)),
  formula("saude_max", "Vitalidade máxima", "vigor + 3"),
  formula("vontade_max", "Força de Vontade máxima", "autocontrole + resolucao"),
  number("recursos", "Recursos"),
  number("saude_superficial","Dano superficial na Vitalidade"),number("saude_agravada","Dano agravado na Vitalidade"),
  number("vontade_superficial","Dano superficial na Vontade"),number("vontade_agravada","Dano agravado na Vontade"),
  collection("arquetipos", "Arquétipos"), collection("vantagens", "Vantagens"),
  collection("especialidades", "Especialidades"), collection("defeitos", "Defeitos"),
  { ...collection("triunfos", "Triunfos (Edges)"), item_options: HUNTER_EDGE_NAMES },
  { ...collection("distincoes", "Distinções (Perks)"), item_options: HUNTER_PERKS },
  collection("equipamento", "Equipamento"), text("notas", "Notas"),
], [willpower]);

// v5 uses the book's free Pilares field. Saved v4 schemas remain intact in existing campaigns.
hunter.template.version = 5;
const pillarsField = hunter.template.fields.find((item) => item.id === "pilares");
if (!pillarsField) hunter.template.fields.push({ ...collection("pilares", "Pilares"), max_items: 3, max_length: 160 });
else { pillarsField.max_items = 3; pillarsField.max_length = 160; }
hunter.template.fields = hunter.template.fields.filter((item) => !/^conviccao_[1-3]$|^pedra_toque_[1-3]$/.test(item.id));
const hunterAttributeIds = new Set(v5Attributes.map(([id]) => id));
const hunterSkillIds = new Set(HUNTER_SKILLS.map(([id]) => id));
hunter.template.fields = hunter.template.fields.map((item) => hunterAttributeIds.has(item.id)
  ? { ...item, min: 1, max: 5 }
  : hunterSkillIds.has(item.id) ? { ...item, min: 0, max: 5 }
    : item.id === "recursos" ? { ...item, min: 0, max: 5 } : item);
hunter.template.creation_rules = [
  { type: "group_distribution", id: "atributos", label: "Atributos", fields: v5Attributes.map(([id]) => id),
    options: [{ label: "Distribuição de atributos", counts: { 4: 1, 3: 3, 2: 4, 1: 1 } }] },
  { type: "group_distribution", id: "habilidades", label: "Habilidades", fields: HUNTER_SKILLS.map(([id]) => id),
    options: HUNTER_SKILL_DISTRIBUTIONS },
  HUNTER_SPECIALTY_RULE,
  ...HUNTER_ADVANTAGE_RULES,
];

// O Um Anel 2ª edição, ficha v2: Corpo/Coração/Astúcia with TN = 20 - attribute, culture bases for
// Endurance, Hope and Parry, 18 skills, proficiencies, Valour/Wisdom and Shadow (shared/rules/one-ring-rules.ts).
const oneRing = makeStarter("one-ring", "O Um Anel", "O Um Anel 2ª edição v3", oneRingV3Fields(), ONE_RING_META_CURRENCIES);
oneRing.template.version = 3;
oneRing.template.rules_profile_version = 3;
oneRing.template.creation_rules = [];
oneRing.template.inventory_schema = ONE_RING_INVENTORY_SCHEMA;

// V5 creation arithmetic: numbers only, no rules text. Attributes 4/3/3/3/2/2/2/2/1;
// skills follow one of three distributions (the rest stay at 0).
const v5Limits: Record<string, [number, number]> = {
  ...Object.fromEntries(v5Attributes.map(([id]) => [id, [1, 5] as [number, number]])),
  ...Object.fromEntries(v5Skills.map(([id]) => [id, [0, 5] as [number, number]])),
  ...Object.fromEntries(V5_DISCIPLINES.map(([id]) => [id, [0, 5] as [number, number]])),
  fome: [0, 5], humanidade: [0, 10], manchas: [0, 10], geracao: [4, 16], potencia_sangue: [0, 10], recursos: [0, 5],
  saude_superficial: [0, 15], saude_agravada: [0, 15], vontade_superficial: [0, 15], vontade_agravada: [0, 15], experiencia: [0, 9999],
};
vampire.template.fields = vampire.template.fields.map((item) => v5Limits[item.id] ? { ...item, min: v5Limits[item.id][0], max: v5Limits[item.id][1] } : item);
vampire.template.creation_rules = [
  { type: "group_distribution", id: "atributos", label: "Atributos", fields: v5Attributes.map(([id]) => id),
    options: [{ label: "Distribuição de atributos", counts: { 4: 1, 3: 3, 2: 4, 1: 1 } }] },
  { type: "group_distribution", id: "habilidades", label: "Habilidades", fields: v5Skills.map(([id]) => id), options: [
    { label: "Especialista", counts: { 4: 1, 3: 3, 2: 3, 1: 3 } },
    { label: "Pau para toda obra", counts: { 3: 1, 2: 8, 1: 10 } },
    { label: "Equilibrado", counts: { 3: 3, 2: 5, 1: 7 } },
  ] },
  // Disciplines are fully decided by the clan and the predator pick, so they are enforced exactly;
  // Humanity starts at 7 and Blood Potency follows the generation, and both move only with the predator.
  { type: "select_grants", id: "cla_disciplinas", label: "Disciplinas iniciais", field: "cla",
    fields: V5_DISCIPLINES.map(([id]) => id), cases: V5_INITIAL_DISCIPLINE_CASES },
  { type: "select_grants", id: "predador_bonus", label: "Bônus do predador", field: "predador",
    fields: ["humanidade", "potencia_sangue", ...V5_DISCIPLINES.map(([id]) => id)], base: { humanidade: 7 },
    base_by: V5_POTENCY_BY_GENERATION, cases: V5_PREDATOR_CASES },
  { type: "power_picks", id: "poderes", label: "Poderes de Disciplina", collection: "disciplinas",
    fields: V5_DISCIPLINES.map(([id]) => id), sources: V5_POWER_SOURCES },
  { type: "power_picks", id: "rituais_iniciais", label: "Rituais", collection: "rituais",
    fields: ["disc_feiticaria"], sources: V5_RITUAL_SOURCES },
  ...withV5CompanionPoints(V5_ADVANTAGE_RULES),
  V5_CONVICTION_RULE,
  V5_CLAN_GENERATION_RULE,
  v5SpecialtyRule(v5Skills),
];

// Vampire V3 (Revisado), ficha v2: priorities (7/5/3 attributes, 13/9/5 abilities) plus 15 freebie points in one
// priority_points rule, which also limits disciplines to the clan's and virtues to the chosen Path's; Merits cost
// freebies and Flaws add up to 7. Blood pool and blood per turn follow the generation; the seven health levels
// take bashing, lethal and aggravated damage. Play actions (blood, healing, frenzy, Rötschreck, degeneration)
// go through the v3_* RPCs of supabase/migrations/20261029120000_vampire_v3_complete.sql.
// The V5 predator type is gone; old sheets keep it in Notas after the migration in the API.
const v3Attributes = V3_ATTRIBUTE_GROUPS.flatMap((group) => group.fields);
const v3Abilities = V3_ABILITY_GROUPS.flatMap((group) => group.fields);
const v3WeaknessCases = V3_CLANS.map((clan) => ({ equals: clan, options: [V3_CLAN_WEAKNESSES[clan]!] }));
const vampireV3 = makeStarter("vampire-v3", "Vampiro V3", "Vampiro V3 essencial", [
  text("nome", "Nome", "", true), text("conceito", "Conceito"), text("natureza", "Natureza"), text("comportamento", "Comportamento"),
  select("seita", "Seita", V3_SECTS), text("cronica", "Crônica"), text("senhor", "Senhor"), text("refugio", "Refúgio"),
  select("cla", "Clã", V3_CLANS),
  { ...field("fraqueza", "Fraqueza do clã", "select"), depends_on: { field_id: "cla", cases: v3WeaknessCases } },
  { ...select("trilha", "Trilha", V3_PATH_NAMES), initial: "Humanidade", required: true },
  ...v3Attributes.map(([id, label]) => number(id, label, 1, true)),
  ...v3Abilities.map(([id, label]) => number(id, label)),
  ...V3_DISCIPLINES.map(([id, label]) => number(id, label)),
  ...V3_BACKGROUNDS.map(([id, label]) => number(id, label)),
  ...V3_PATH_VIRTUES.map(([id, label]) => number(id, label, 1, true)),
  collection("especialidades", "Especializações"), collection("meritos", "Qualidades"), collection("defeitos", "Defeitos"),
  number("humanidade", "Humanidade / Trilha", 2), number("forca_vontade", "Força de Vontade", 1), number("vontade_gasta", "Força de Vontade gasta"),
  number("pontos_sangue", "Pontos de sangue"),
  formula("geracao", "Geração", "13 - ant_geracao"),
  formula("sangue_max", "Pontos de sangue máximos", "10 + ant_geracao"),
  formula("sangue_por_turno", "Sangue por turno", "1 + (ant_geracao // 4) * (ant_geracao - 3)"),
  number("dano_contundente", "Dano contundente"), number("dano_letal", "Dano letal"), number("dano_agravado", "Dano agravado"),
  formula("vitalidade_dano", "Níveis de Vitalidade marcados", "dano_contundente + dano_letal + dano_agravado"),
  field("em_frenesi", "Em frenesi", "checkbox", false), field("em_rotschreck", "Em Rötschreck", "checkbox", false),
  text("notas", "Notas"), { ...text("segredos", "Segredos"), private: true },
], [
  { id: "vontade", label: "Força de Vontade", field: "vontade_gasta", mode: "track", max_field: "forca_vontade" },
  { id: "sangue", label: "Pontos de sangue", field: "pontos_sangue", mode: "pool", max_field: "sangue_max" },
]);

// New starter only: approved campaign templates are never rewritten automatically.
vampireV3.template.version = 3;
const v3Limits: Record<string, [number, number]> = {
  ...Object.fromEntries(v3Attributes.map(([id]) => [id, [1, 5] as [number, number]])),
  ...Object.fromEntries([...v3Abilities, ...V3_DISCIPLINES, ...V3_BACKGROUNDS].map(([id]) => [id, [0, 5] as [number, number]])),
  ...Object.fromEntries(V3_PATH_VIRTUES.map(([id]) => [id, [1, 5] as [number, number]])),
  humanidade: [0, 10], forca_vontade: [0, 10], vontade_gasta: [0, 10], pontos_sangue: [0, 50], experiencia: [0, 9999],
  dano_contundente: [0, 7], dano_letal: [0, 7], dano_agravado: [0, 7],
};
vampireV3.template.fields = vampireV3.template.fields.map((item) => v3Limits[item.id] ? { ...item, min: v3Limits[item.id][0], max: v3Limits[item.id][1] } : item);
vampireV3.template.creation_rules = [V3_PRIORITY_RULE, ...V3_MERIT_FLAW_RULES, V3_SPECIALTY_RULE];

const demon = makeStarter("demon-the-fallen", "Demônio: A Queda", "Demônio: A Queda básico", [
  text("nome", "Nome", "", true), text("conceito", "Conceito"), text("cronica", "Crônica"),
  { ...select("casa", "Casa", DEMON_HOUSES), required: true },
  { ...field("doutrina_principal", "Doutrina principal", "select"), required: true,
    depends_on: { field_id: "casa", cases: DEMON_PRIMARY_LORE_CASES } },
  text("faccao", "Facção"), text("natureza", "Natureza"), text("comportamento", "Comportamento"),
  text("hospedeiro", "Hospedeiro mortal"),
  ...DEMON_ATTRIBUTE_GROUPS.flatMap((group) => group.fields.map(([id, label]) => number(id, label, 1, true))),
  ...DEMON_ABILITY_GROUPS.flatMap((group) => group.fields.map(([id, label]) => number(id, label))),
  ...DEMON_BACKGROUNDS.map(([id, label]) => number(id, label)),
  ...DEMON_LORES.map(([id, label]) => number(id, label)),
  ...DEMON_VIRTUES.map(([id, label]) => number(id, label, 1, true)),
  number("fe_permanente", "Fé permanente", 3), number("fe_atual", "Fé atual", 3),
  field("tormento_permanente", "Tormento permanente", "number", undefined, [], null, true), number("tormento_temporario", "Tormento temporário"),
  number("vontade_max", "Força de Vontade máxima", 2), number("vontade_atual", "Força de Vontade atual", 2),
  collection("forma_apocaliptica", "Forma apocalíptica"), collection("rituais", "Rituais"),
  collection("pactos", "Pactos"), collection("vitalidade", "Vitalidade"),
  text("historia", "História"), text("notas", "Notas"), { ...text("segredos", "Segredos"), private: true },
], [
  { id: "fe", label: "Fé", field: "fe_atual", mode: "pool", max_field: "fe_permanente" },
  { id: "vontade", label: "Força de Vontade", field: "vontade_atual", mode: "pool", max_field: "vontade_max" },
]);
const demonLimits: Record<string, [number, number]> = {
  ...Object.fromEntries(DEMON_ATTRIBUTE_GROUPS.flatMap((group) => group.fields.map(([id]) => [id, [1, 5] as [number, number]]))),
  ...Object.fromEntries([...DEMON_ABILITY_GROUPS.flatMap((group) => group.fields), ...DEMON_BACKGROUNDS, ...DEMON_LORES]
    .map(([id]) => [id, [0, 5] as [number, number]])),
  ...Object.fromEntries(DEMON_VIRTUES.map(([id]) => [id, [1, 5] as [number, number]])),
  fe_permanente: [3, 10], fe_atual: [0, 10], tormento_permanente: [0, 10], tormento_temporario: [0, 10],
  vontade_max: [0, 10], vontade_atual: [0, 10], experiencia: [0, 9999],
};
demon.template.fields = demon.template.fields.map((item) => demonLimits[item.id]
  ? { ...item, min: demonLimits[item.id][0], max: demonLimits[item.id][1] } : item);
demon.template.creation_rules = [DEMON_PRIORITY_RULE,
  { type: "select_grants", id: "tormento_inicial", label: "Tormento inicial da Casa", field: "casa",
    fields: ["tormento_permanente"], cases: DEMON_TORMENT_CASES },
];

// Shadow of the Demon Lord (Trench Crusade campaign): level 0 attributes, speed and the Defense,
// Health and Perception bonuses are fixed by the ancestry through one select_grants rule.
// Fervor, faith and Último Alento are the campaign's house rules.
const sotdl = makeStarter("shadow-demon-lord", "Shadow of the Demon Lord", "Shadow of the Demon Lord nível 0", [
  text("nome", "Nome", "", true), { ...select("ancestralidade", "Ancestralidade", SOTDL_ANCESTRIES), required: true },
  grantChoiceField(SOTDL_ANCESTRY_CHOICE_FIELD, "Atributo da ancestralidade", "ancestralidade", SOTDL_ANCESTRY_CASES),
  select("fe", "Fé", SOTDL_FAITHS), number("nivel", "Nível"),
  text("trilha_novato", "Trilha de novato"), text("trilha_especialista", "Trilha de especialista"), text("trilha_mestre", "Trilha de mestre"),
  ...SOTDL_ATTRIBUTES.map(([id, label]) => number(id, label, 10, true)),
  ...SOTDL_ATTRIBUTES.map(([id, label]) => formula(`mod_${id}`, `Modificador de ${label}`, `${id} - 10`)),
  number("bonus_defesa", "Bônus de Defesa"), number("bonus_saude", "Bônus de Saúde"), number("bonus_percepcao", "Bônus de Percepção"),
  formula("defesa", "Defesa", "agilidade + bonus_defesa"), formula("saude", "Saúde", "forca + bonus_saude"),
  formula("percepcao", "Percepção", "intelecto + bonus_percepcao"), formula("cura", "Taxa de cura", "saude // 4"),
  number("deslocamento", "Deslocamento", 10), text("tamanho", "Tamanho", "1"), number("poder", "Poder"),
  number("dano", "Dano"), number("corrupcao", "Corrupção"), number("insanidade", "Insanidade"),
  number("fervor", "Pontos de Fervor"), number("fervor_max", "Fervor máximo"),
  { ...field("ultimo_alento_usado", "Último Alento usado", "checkbox", false) },
  { ...collection("aflicoes", "Aflições"), options: SOTDL_AFFLICTIONS },
  collection("talentos", "Talentos"), collection("equipamento", "Equipamento"), collection("magias", "Magias"),
  text("historia", "História"), text("notas", "Notas"),
], [{ id: "fervor", label: "Pontos de Fervor", field: "fervor", mode: "pool", max_field: "fervor_max" }]);

const sotdlLimits: Record<string, [number, number]> = {
  ...Object.fromEntries(SOTDL_ATTRIBUTES.map(([id]) => [id, [1, 20] as [number, number]])),
  nivel: [0, 10], bonus_defesa: [-10, 20], bonus_saude: [-10, 50], bonus_percepcao: [-10, 10], deslocamento: [0, 30],
  poder: [0, 10], dano: [0, 200], corrupcao: [0, 20], insanidade: [0, 20], fervor: [0, 99], fervor_max: [0, 99], experiencia: [0, 9999],
};
sotdl.template.fields = sotdl.template.fields.map((item) => sotdlLimits[item.id] ? { ...item, min: sotdlLimits[item.id][0], max: sotdlLimits[item.id][1] } : item);
sotdl.template.creation_rules = [
  { type: "select_grants", id: "ancestralidade", label: "Ancestralidade", field: "ancestralidade",
    fields: SOTDL_ANCESTRY_FIELDS, base: SOTDL_ANCESTRY_BASE, cases: SOTDL_ANCESTRY_CASES },
];

// Mutantes & Malfeitores 3ª edição: tudo sai de um orçamento de pontos e os limites seguem o Nível de Poder.
const mm = makeStarter(MM_SYSTEM_KEY, MM_LABEL, MM_TEMPLATE_NAME, MM_FIELDS, MM_META_CURRENCIES);
// Aqui o campo de avanço guarda o total ganho e nunca é descontado.
mm.template.fields = mm.template.fields.map((item) => item.id === "experiencia"
  ? { ...item, label: MM_EXPERIENCE_LABEL, min: 0, max: 9999 } : item);
mm.template.creation_rules = MM_CREATION_RULES;

// Shadowlords Mini System 3ª Edição (shared/rules/shadowlords-creation-data.ts, CC BY-NC-SA 4.0).
// Occupation and origin grant skills and weapons; the origin gives 1 + Sabedoria modifier picks;
// XP purchases, damage and curses are locked at 0 at creation.
const slAttributes = SHADOWLORDS_ATTRIBUTES.map(([id]) => id);
const slNone = "Nenhuma";
const slPicks = ["origem_hab_1", "origem_hab_2", "origem_hab_3"] as const;
const slPickOptions = (index: number, skills: string[]) => index ? [slNone, ...skills] : skills;
const slXpModifiers = slAttributes.map((id) => `mod_xp_${id}`);
const slCurses = slAttributes.map((id) => `maldicao_${id}`);

const shadowlords = makeStarter("shadowlords", "Shadowlords", "Shadowlords 3ª edição", [
  text("nome", "Nome", "", true), text("conceito", "Conceito"),
  ...SHADOWLORDS_ATTRIBUTES.map(([id, label]) => number(id, label, 9, true)),
  ...SHADOWLORDS_ATTRIBUTES.map(([id, label]) => formula(`mod_${id}`, `Modificador de ${label}`, `${id} // 13 + ${id} // 16 + mod_xp_${id} + maldicao_${id}`)),
  { ...select("ocupacao", "Ocupação", SHADOWLORDS_OCCUPATIONS.map((item) => item.name)), required: true },
  { ...select("origem", "Origem", SHADOWLORDS_ORIGINS.map((item) => item.name)), required: true },
  ...slPicks.map((id, index): FieldSeed => ({ ...field(id, `Habilidade de origem ${index + 1}`, "select"),
    depends_on: { field_id: "origem", cases: SHADOWLORDS_ORIGINS.map((item) => ({ equals: item.name, options: slPickOptions(index, item.skills) })) } })),
  { ...collection("habilidades", "Habilidades"), item_options: SHADOWLORDS_SKILLS },
  collection("armas", "Armas"), number("armadura_bonus", "Bônus de armadura"), number("escudo_bonus", "Bônus de escudo"),
  collection("equipamento", "Equipamento"), collection("feiticos", "Feitiços"), { ...collection("bencaos", "Bênçãos"), max_items: 3 },
  number("moedas", "Moedas"),
  number("pv_dado", "PV do dado (1d6+6)", 7, true), number("pv_xp", "PV comprado com XP"),
  formula("pv_max", "PV máximo", `pv_dado + pv_xp + ${slAttributes.map((id) => `mod_${id}`).join(" + ")}`),
  number("pv_perdidos", "PV perdidos"), formula("pv_atual", "PV atual", "pv_max - pv_perdidos"),
  number("defesa_xp", "Defesa comprada com XP"), formula("defesa", "Defesa", "10 + mod_agilidade + armadura_bonus + escudo_bonus + defesa_xp"),
  ...SHADOWLORDS_ATTRIBUTES.map(([id, label]) => number(`mod_xp_${id}`, `${label}: modificador comprado com XP`)),
  ...SHADOWLORDS_ATTRIBUTES.map(([id, label]) => number(`maldicao_${id}`, `${label}: ajuste de Maldição`)),
  text("historia", "História"), text("notas", "Notas"),
], [{ id: "pv", label: "Pontos de Vida", field: "pv_perdidos", mode: "track", max_field: "pv_max" }]);

const shadowlordsLimits: Record<string, [number, number]> = {
  ...Object.fromEntries(slAttributes.map((id) => [id, [9, 20] as [number, number]])),
  ...Object.fromEntries(slXpModifiers.map((id) => [id, [0, 5] as [number, number]])),
  ...Object.fromEntries(slCurses.map((id) => [id, [-6, 0] as [number, number]])),
  armadura_bonus: [0, 5], escudo_bonus: [0, 2], moedas: [0, 999999], pv_dado: [7, 12], pv_xp: [0, 20], pv_perdidos: [0, 200],
  defesa_xp: [0, 10], experiencia: [0, 9999],
};
shadowlords.template.fields = shadowlords.template.fields.map((item) => shadowlordsLimits[item.id]
  ? { ...item, min: shadowlordsLimits[item.id][0], max: shadowlordsLimits[item.id][1] } : item);
shadowlords.template.inventory_schema = SHADOWLORDS_INVENTORY_SCHEMA;

const slZero = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, 0]));
/** The 2nd and 3rd origin picks exist only from the Sabedoria that pays for them, without repeating an earlier pick. */
const slExtraPick = (index: 1 | 2, noneMax: number) => ({
  type: "select_ranges" as const, id: `origem_hab_${index + 1}`, label: `${index + 1}ª habilidade de origem`, field: slPicks[index], fields: [],
  cases: [
    { equals: [slNone], ranges: { sabedoria: { min: 9, max: noneMax } } },
    ...SHADOWLORDS_SKILLS.map((skill) => ({ equals: [skill], ranges: { sabedoria: { min: noneMax + 1, max: 18 } },
      exclude: Object.fromEntries(slPicks.slice(0, index).map((id) => [id, [skill]])) })),
  ],
});
shadowlords.template.creation_rules = [
  { type: "select_grants", id: "ocupacao", label: "Ocupação", field: "ocupacao",
    fields: ["defesa_xp", ...slXpModifiers], base: slZero(["defesa_xp", ...slXpModifiers]),
    cases: SHADOWLORDS_OCCUPATIONS.map((item) => ({ equals: item.name, add: {},
      items: { habilidades: item.skills, ...(item.weapons.length ? { armas: item.weapons } : {}) } })) },
  { type: "select_grants", id: "origem", label: "Origem", field: "origem",
    fields: ["pv_xp", "pv_perdidos", ...slCurses], base: slZero(["pv_xp", "pv_perdidos", ...slCurses]),
    cases: SHADOWLORDS_ORIGINS.map((item) => ({ equals: item.name, add: {},
      choices: slPicks.map((id, index) => ({ field: id, label: `Habilidade ${index + 1}`,
        options: slPickOptions(index, item.skills).map((skill) => skill === slNone ? { label: skill } : { label: skill, items: { habilidades: [skill] } }) })) })) },
  // Zero points: only the skills granted above; more come later with XP.
  { type: "collection_points", id: "habilidades", label: "Habilidades extras", collection: "habilidades", fields: [], points: 0 },
  { type: "select_ranges", id: "sem_repetir_ocupacao", label: "Origem não repete Ocupação", field: "ocupacao", fields: [],
    cases: SHADOWLORDS_OCCUPATIONS.map((item) => ({ equals: [item.name], exclude: Object.fromEntries(slPicks.map((id) => [id, item.skills])) })) },
  { type: "select_ranges", id: "atributos_iniciais", label: "Atributos iniciais", field: "origem", fields: [], cases: [],
    default: { ranges: Object.fromEntries(slAttributes.map((id) => [id, { min: 9, max: 18 }])) } },
  slExtraPick(1, 12), slExtraPick(2, 15),
];

/** MÖRK BORG não tem XP: a melhoria é uma rolagem que o mestre libera (p. 33). */
const morkBorg = makeStarter(MORK_BORG_KEY, MORK_BORG_LABEL, "MÖRK BORG", [
  text("nome", "Nome", "", true),
  { ...select("classe", "Classe", [...MB_CLASS_NAMES]), initial: MB_NO_CLASS, required: true },
  number("origem", "Origem (número na tabela da classe)"),
  { ...field("habilidades_4d6", "Habilidades com 4d6 sem o menor", "select"),
    depends_on: { field_id: "classe", cases: [{ equals: MB_NO_CLASS, options: MB_BEST_PAIRS.map((item) => item.label) }] } },
  ...MB_ABILITIES.map((id) => number(id, MB_ABILITY_LABELS[id], 0, true)),
  { ...collection("especialidades", "Especialidades"), item_options: [...MB_SPECIALTIES] },
  collection("armas", "Armas"), collection("equipamento", "Equipamento"), collection("pergaminhos", "Pergaminhos"),
  number("armadura_original", "Armadura: grau original (0 a 3)"), number("armadura_atual", "Armadura: grau atual (0 a 3)"),
  field("escudo", "Escudo", "checkbox", false), number("dias_comida", "Dias de comida"),
  number("pv_max", "PV máximo", 1, true), number("pv_atual", "PV atual", 1, true),
  number("prata", "Prata"), number("pressagios", "Presságios"), number("poderes_restantes", "Poderes restantes hoje"),
  field("infeccionado", "Infeccionado", "checkbox", false), field("zonzo", "Zonzo", "checkbox", false),
  number("dias_fome", "Dias sem comer"), text("caido", "Resultado de Caído"),
  text("historia", "História"), text("notas", "Notas"),
]);
const morkBorgLimits: Record<string, [number, number]> = {
  ...Object.fromEntries(MB_ABILITIES.map((id) => [id, [-3, 6] as [number, number]])),
  origem: [0, 8], armadura_original: [0, 3], armadura_atual: [0, 3], dias_comida: [0, 999_999], pv_max: [1, 999], pv_atual: [-200, 999],
  prata: [0, 999_999], pressagios: [0, 999_999], poderes_restantes: [0, 10], dias_fome: [0, 999],
};
morkBorg.template.fields = morkBorg.template.fields.filter((item) => item.id !== "experiencia").map((item) => morkBorgLimits[item.id]
  ? { ...item, min: morkBorgLimits[item.id][0], max: morkBorgLimits[item.id][1] } : item);
morkBorg.template.experience_field = null;
delete morkBorg.values.experiencia;
morkBorg.template.creation_rules = [
  { type: "select_ranges", id: "habilidades_iniciais", label: "Habilidades iniciais", field: "classe", fields: [], cases: [],
    default: { ranges: Object.fromEntries(MB_ABILITIES.map((id) => [id, { min: -3, max: 3 }])) } },
];

export const SYSTEM_STARTERS: SystemStarter[] = [vampire, vampireV3, hunter, oneRing, sotdl, demon, shadowlords, mm, morkBorg];

type StarterMetadata = {
  identity: string[];
  attributes: string[];
  skills: string[];
  traits: string[];
  resources: string[];
  story: string[];
  identities: Record<string, "race" | "clan" | "predator" | "creed" | "lineage" | "origin" | "archetype">;
};

const starterMetadata: Record<SystemStarter["id"], StarterMetadata> = {
  "vampire-v5": {
    identity: ["nome", "conceito", "cronica", "cla", "perdicao", "predador", "disciplina_inicial", "predador_disciplina", "predador_especialidade"],
    attributes: ["forca", "destreza", "vigor", "carisma", "manipulacao", "autocontrole", "inteligencia", "raciocinio", "resolucao"],
    skills: ["atletismo", "briga", "conducao", "furtividade", "ladroagem", "oficios", "sobrevivencia", "armas_brancas", "armas_de_fogo", "etiqueta", "empatia", "intimidacao", "lideranca", "manha", "performance", "persuasao", "subterfugio", "trato_com_animais", "academicos", "ciencia", "consciencia", "financas", "investigacao", "medicina", "ocultismo", "percepcao", "tecnologia"],
    traits: [...V5_DISCIPLINES.map(([id]) => id), "disciplinas", "rituais", "especialidades", "vantagens", "defeitos"],
    resources: ["fome", "humanidade", "manchas", "geracao", "potencia_sangue", "recursos", "saude_max", "vontade_max", "saude_superficial", "saude_agravada", "vontade_superficial", "vontade_agravada", "experiencia", "compulsao_atual", "torpor",
      "severidade_perdicao", "ressonancia_atual", "intensidade_ressonancia", "discrasia"],
    story: ["ambicao", "desejo", "apoiadores", ...V5_SHEET_EXTRA_IDS.filter((id) => /^(conviccao|pedra_toque)_|^principios_cronica$/.test(id)), "segredos"],
    identities: { cla: "clan", predador: "predator" },
  },
  "vampire-v3": {
    identity: ["nome", "conceito", "natureza", "comportamento", "seita", "cronica", "senhor", "refugio", "cla", "fraqueza", "trilha"],
    attributes: V3_ATTRIBUTE_GROUPS.flatMap((group) => group.fields.map(([id]) => id)),
    skills: V3_ABILITY_GROUPS.flatMap((group) => group.fields.map(([id]) => id)),
    traits: [...V3_DISCIPLINES.map(([id]) => id), ...V3_BACKGROUNDS.map(([id]) => id), ...V3_PATH_VIRTUES.map(([id]) => id), "especialidades", "meritos", "defeitos"],
    resources: ["humanidade", "forca_vontade", "vontade_gasta", "pontos_sangue", "geracao", "sangue_max", "sangue_por_turno",
      "dano_contundente", "dano_letal", "dano_agravado", "vitalidade_dano", "em_frenesi", "em_rotschreck", "experiencia"],
    story: ["notas", "segredos"],
    identities: { cla: "clan" },
  },
  hunter: {
    identity: ["nome", "conceito", "credo", "impulso", "celula", "arquetipos"],
    attributes: ["forca", "destreza", "vigor", "carisma", "manipulacao", "autocontrole", "inteligencia", "raciocinio", "resolucao"],
    skills: HUNTER_SKILLS.map(([id]) => id),
    traits: ["vantagens", "especialidades", "defeitos", "triunfos", "distincoes", "equipamento"],
    resources: ["saude_max", "vontade_max", "em_desespero", "recursos", "saude_superficial", "saude_agravada", "vontade_superficial", "vontade_agravada", "experiencia"],
    story: ["ambicao", "desejo", "pilares", "redencao", "notas"],
    identities: { credo: "creed" },
  },
  "one-ring": { ...ONE_RING_STEPS, identities: { linhagem: "lineage" } },
  "shadow-demon-lord": {
    identity: ["nome", "ancestralidade", SOTDL_ANCESTRY_CHOICE_FIELD, "fe", "nivel", "trilha_novato", "trilha_especialista", "trilha_mestre"],
    attributes: [...SOTDL_ATTRIBUTES.map(([id]) => id), ...SOTDL_ATTRIBUTES.map(([id]) => `mod_${id}`)],
    skills: [],
    traits: ["talentos", "magias", "equipamento"],
    resources: ["bonus_defesa", "bonus_saude", "bonus_percepcao", "defesa", "saude", "percepcao", "cura", "deslocamento", "tamanho", "poder", "dano", "corrupcao", "insanidade", "aflicoes", "fervor", "fervor_max", "ultimo_alento_usado", "experiencia"],
    story: ["historia", "notas"],
    identities: { ancestralidade: "race" },
  },
  "demon-the-fallen": {
    identity: ["nome", "conceito", "cronica", "casa", "faccao", "natureza", "comportamento", "hospedeiro"],
    attributes: DEMON_ATTRIBUTE_GROUPS.flatMap((group) => group.fields.map(([id]) => id)),
    skills: DEMON_ABILITY_GROUPS.flatMap((group) => group.fields.map(([id]) => id)),
    traits: ["doutrina_principal", ...[...DEMON_BACKGROUNDS, ...DEMON_LORES, ...DEMON_VIRTUES].map(([id]) => id)],
    resources: ["fe_permanente", "fe_atual", "tormento_permanente", "tormento_temporario", "vontade_max", "vontade_atual", "vitalidade", "experiencia"],
    story: ["forma_apocaliptica", "rituais", "pactos", "historia", "notas", "segredos"],
    identities: { casa: "clan" },
  },
  "mutantes-malfeitores": { ...MM_STEPS, identities: {} },
  "mork-borg": {
    identity: ["nome", "classe", "origem"],
    attributes: ["habilidades_4d6", ...MB_ABILITIES],
    skills: [],
    traits: ["especialidades", "armas", "equipamento", "pergaminhos", "armadura_original", "armadura_atual", "escudo", "dias_comida"],
    resources: ["pv_max", "pv_atual", "prata", "pressagios", "poderes_restantes", "infeccionado", "zonzo", "dias_fome", "caido"],
    story: ["historia", "notas"],
    identities: { classe: "archetype" },
  },
  shadowlords: {
    identity: ["nome", "conceito"],
    attributes: [...SHADOWLORDS_ATTRIBUTES.map(([id]) => id), ...SHADOWLORDS_ATTRIBUTES.map(([id]) => `mod_${id}`)],
    skills: ["ocupacao", "origem", "origem_hab_1", "origem_hab_2", "origem_hab_3", "habilidades"],
    traits: ["armas", "armadura_bonus", "escudo_bonus", "equipamento", "feiticos", "bencaos", "moedas"],
    resources: ["pv_dado", "pv_xp", "pv_max", "pv_perdidos", "pv_atual", "defesa_xp", "defesa", ...slXpModifiers, ...slCurses, "experiencia"],
    story: ["historia", "notas"],
    identities: { ocupacao: "archetype", origem: "origin" },
  },
};

for (const starter of SYSTEM_STARTERS) {
  const metadata = starterMetadata[starter.id];
  starter.template.system_key = starter.id;
  starter.template.fields = starter.template.fields.map((item) => {
    const creation_step = metadata.identity.includes(item.id) ? "identity"
      : metadata.attributes.includes(item.id) ? "attributes"
        : metadata.skills.includes(item.id) ? "skills"
          : metadata.traits.includes(item.id) ? "traits"
            : metadata.resources.includes(item.id) ? "resources"
              : metadata.story.includes(item.id) ? "story"
                : "other";
    return {
      ...item,
      creation_step,
      ...(item.id === "nome" ? { character_name: true } : {}),
      ...(metadata.identities[item.id] ? { identity_kind: metadata.identities[item.id] } : {}),
    };
  });
}
