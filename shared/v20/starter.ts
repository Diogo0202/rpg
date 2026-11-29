import type { CreationRule, SheetField, SheetTemplate } from "../../frontend/lib/sheet-template.ts";
import { V20_LINEAGES, V20_OSIRIS } from "./lineages.ts";
import catalog from "./catalog.json" with { type: "json" };

export const V20_KEY = "vampire-v20";
export const V20_LABEL = "Vampiro: A Máscara 20 Anos";

const group = (label: string, fields: Record<string, string>) => ({ label, fields });
export const V20_ATTRIBUTES = [
  group("Físicos", { forca: "Força", destreza: "Destreza", vigor: "Vigor" }),
  group("Sociais", { carisma: "Carisma", manipulacao: "Manipulação", aparencia: "Aparência" }),
  group("Mentais", { percepcao: "Percepção", inteligencia: "Inteligência", raciocinio: "Raciocínio" }),
];
export const V20_ABILITIES = [
  group("Talentos", { prontidao: "Prontidão", esportes: "Esportes", presciencia: "Presciência", briga: "Briga", empatia: "Empatia", expressao: "Expressão", intimidacao: "Intimidação", lideranca: "Liderança", manha: "Manha", labia: "Lábia" }),
  group("Perícias", { empatia_animais: "Empatia com Animais", oficios: "Ofícios", conducao: "Condução", etiqueta: "Etiqueta", armas_de_fogo: "Armas de Fogo", furto: "Furto", armas_brancas: "Armas Brancas", performance: "Performance", furtividade: "Furtividade", sobrevivencia: "Sobrevivência" }),
  group("Conhecimentos", { academicos: "Acadêmicos", computador: "Computador", financas: "Finanças", investigacao: "Investigação", direito: "Direito", medicina: "Medicina", ocultismo: "Ocultismo", politica: "Política", ciencia: "Ciência", tecnologia: "Tecnologia" }),
];
const disciplines = Object.fromEntries([...catalog.disciplines, ...catalog.lineageDisciplines].map(({ id, label }) => ["disc_" + id, label]));
const backgrounds = { ant_aliados: "Aliados", ant_contatos: "Contatos", ant_dominio: "Domínio", ant_fama: "Fama", ant_geracao: "Geração", ant_rebanho: "Rebanho", ant_influencia: "Influência", ant_mentor: "Mentor", ant_recursos: "Recursos", ant_lacaios: "Lacaios", ant_status: "Status" };
const virtues = { consciencia: "Consciência", conviccao: "Convicção", autocontrole: "Autocontrole", instintos: "Instintos", coragem: "Coragem" };
const attributes = Object.assign({}, ...V20_ATTRIBUTES.map(({ fields }) => fields)) as Record<string, string>;
const abilities = Object.assign({}, ...V20_ABILITIES.map(({ fields }) => fields)) as Record<string, string>;

const lineages = V20_LINEAGES.map((profile) => {
  const entry = catalog.entries.find(({ id }) => id === "linhagem_" + profile.id)!;
  return { ...profile, label: entry.label };
});
const pander = { id: "panders", label: "Panders", disciplines: [], weakness: "A criação começa na 9ª geração ou acima. Confirme o perfil com o narrador." };
const profiles = [...catalog.clans, ...lineages, pander];
const unaffiliated = ["Caitiff", "Panders"];
const zeroAppearance = ["Nosferatu", "Gárgulas", "Precursores do Ódio", "Samedi"];
const commonDisciplines = catalog.disciplines.map(({ id }) => "disc_" + id);
const clanDisciplines = Object.fromEntries(profiles.map(({ label, disciplines: options }) => [
  label, unaffiliated.includes(label) ? commonDisciplines : options.map((item) => "disc_" + item),
]));
const rareDisciplines = catalog.lineageDisciplines.map(({ id }) => "disc_" + id).filter((id) => id !== "disc_bardo");
const unavailableRare = (available: string[]) => Object.fromEntries(
  rareDisciplines.filter((id) => !available.includes(id)).map((id) => [id, { min: 0, max: 0 }]),
);

const groups = (list: typeof V20_ATTRIBUTES) => list.map(({ label, fields }) => ({ label, fields: Object.keys(fields) }));
const pool = (id: string, label: string, fields: Record<string, string>, base: number, cost: number, budget: number) =>
  ({ id, label, base, cost, budgets: [budget], groups: groups([group(label, fields)]) });
const priority: Extract<CreationRule, { type: "priority_points" }> = {
  type: "priority_points", id: "criacao_v20", label: "Criação por prioridades", freebies: 15, exact: true, fields: [],
  freebie_items: { spend: ["meritos"], earn: { collection: "defeitos", max: 7 } },
  pools: [
    { id: "atributos", label: "Atributos", base: 1, cost: 5, budgets: [7, 5, 3], groups: groups(V20_ATTRIBUTES), base_overrides: { field: "cla", cases: Object.fromEntries(zeroAppearance.map((clan) => [clan, { aparencia: 0 }])) } },
    { id: "habilidades", label: "Habilidades", base: 0, cost: 2, budgets: [13, 9, 5], initial_max: 3, groups: groups(V20_ABILITIES) },
    { ...pool("disciplinas", "Disciplinas", disciplines, 0, 7, 3),
      allowed: { field: "cla", initial_only: true, cases: clanDisciplines, unaffiliated,
        extra: { field: "ordem_v20", cases: { [V20_OSIRIS]: ["disc_bardo"] } } },
      base_overrides: { field: "cla", cases: { Gárgulas: { disc_voo: 1 } } },
    },
    pool("antecedentes", "Antecedentes", backgrounds, 0, 1, 5),
    { ...pool("virtudes", "Virtudes", virtues, 1, 2, 7), allowed: { field: "trilha", cases: Object.fromEntries(
      catalog.paths.map(({ label, virtues: options }) => [label, [...new Set([...options, "coragem"])]]),
    ) }, base_overrides: { field: "trilha", cases: Object.fromEntries(catalog.paths.map(({ label, virtues: options }) =>
      [label, Object.fromEntries(options.filter((id) => id === "conviccao" || id === "instintos").map((id) => [id, 0]))],
    )) } },
    { ...pool("humanidade", "Humanidade / Trilha", { humanidade: "Humanidade / Trilha" }, -2, 1, 0),
      base_from: ["consciencia", "conviccao", "autocontrole", "instintos"] },
    { ...pool("vontade", "Força de Vontade", { forca_vontade: "Força de Vontade" }, 0, 1, 0), base_from: ["coragem"] },
  ],
};
priority.fields = [...new Set(priority.pools.flatMap((item) => [...item.groups.flatMap((entry) => entry.fields), ...(item.base_from ?? [])]))];

type Value = string | number | boolean | string[];
type Seed = [SheetField, Value?];
type Step = NonNullable<SheetField["creation_step"]>;
function field(id: string, label: string, creation_step: Step, kind: SheetField["kind"], value?: Value, options: Partial<SheetField> = {}): Seed {
  return [{ id, label, creation_step, kind, required: false, options: [], expression: null, ...options }, value];
}
const ratings = (traits: Record<string, string>, step: Step, min = 0, max = 5) =>
  Object.entries(traits).map(([id, label]) => field(id, label, step, "number", min, { min, max, required: min > 0 }));
const text = (id: string, label: string, step: Step = "identity") => field(id, label, step, "text", "");
const collection = (id: string, label: string) => field(id, label, "traits", "collection", []);
const status = (id: string, label: string) => field(id, label, "resources", "checkbox", false);
const formula = (id: string, label: string, expression: string) => field(id, label, "resources", "formula", undefined, { expression });
const seeds: Seed[] = [
  field("sistema", "Sistema", "other", "text", V20_LABEL),
  field("ativo_na_sessao", "Ativo na sessão", "other", "checkbox", true),
  field("nome", "Nome", "identity", "text", "", { required: true, character_name: true }),
  text("conceito", "Conceito"), text("natureza", "Natureza"), text("comportamento", "Comportamento"),
  text("cronica", "Crônica"), text("senhor", "Senhor"), text("refugio", "Refúgio"),
  field("seita", "Seita", "identity", "select", undefined, { options: ["Camarilla", "Sabá", "Independente", "Anarquista", "Sem seita"] }),
  field("cla", "Clã ou linhagem", "identity", "select", "", { required: true, identity_kind: "clan", options: profiles.map(({ label }) => label) }),
  field("ordem_v20", "Ordem", "identity", "select", undefined, {
    depends_on: { field_id: "cla", cases: profiles.filter(({ label }) => !unaffiliated.includes(label)).map(({ label }) =>
      ({ equals: label, options: ["Sem ordem", V20_OSIRIS] })) },
  }),
  field("fraqueza", "Fraqueza do clã", "identity", "select", undefined, {
    depends_on: { field_id: "cla", cases: profiles.map(({ label, weakness }) => ({ equals: label, options: [weakness] })) },
  }),
  field("trilha", "Trilha", "identity", "select", "Humanidade", { required: true, options: catalog.paths.map(({ label }) => label) }),
  ...ratings(attributes, "attributes", 1).map(([definition, value]): Seed => definition.id === "aparencia" ? [{ ...definition, min: 0 }, value] : [definition, value]), ...ratings(abilities, "skills"),
  ...ratings(disciplines, "traits"), ...ratings(backgrounds, "traits"), ...ratings(virtues, "traits", 1).map(([definition, value]): Seed => definition.id === "conviccao" || definition.id === "instintos" ? [{ ...definition, min: 0 }, value] : [definition, value]),
  collection("especialidades", "Especializações"), collection("meritos", "Qualidades"), collection("defeitos", "Defeitos"),
  collection("poderes", "Poderes"), collection("rituais", "Rituais"),
  text("nome_trilha_necromancia", "Nome da trilha secundária de Necromancia", "traits"),
  text("nome_trilha_taumaturgia", "Nome da trilha secundária de Taumaturgia", "traits"),
  ...ratings({ trilha_necromancia_secundaria: "Trilha secundária de Necromancia", trilha_taumaturgia_secundaria: "Trilha secundária de Taumaturgia" }, "traits"),
  field("humanidade", "Humanidade / Trilha", "resources", "number", 2, { min: 0, max: 10 }),
  field("forca_vontade", "Força de Vontade", "resources", "number", 1, { min: 0, max: 10 }),
  ...ratings({ vontade_gasta: "Força de Vontade gasta" }, "resources", 0, 10),
  ...ratings({ pontos_sangue: "Pontos de sangue" }, "resources", 0, 50),
  formula("geracao", "Geração", "13 - ant_geracao"),
  formula("sangue_max", "Pontos de sangue máximos", "10 + ant_geracao"),
  formula("sangue_por_turno", "Sangue por turno", "1 + (ant_geracao // 4) * (ant_geracao - 3)"),
  ...ratings({ dano_contundente: "Dano contundente", dano_letal: "Dano letal", dano_agravado: "Dano agravado" }, "resources", 0, 7),
  formula("vitalidade_dano", "Níveis de Vitalidade marcados", "dano_contundente + dano_letal + dano_agravado"),
  status("em_frenesi", "Em frenesi"), status("em_rotschreck", "Em Rötschreck"), status("torpor", "Em torpor"), status("morte_final", "Morte final"),
  ...ratings({ experiencia: "Experiência disponível" }, "resources", 0, 9999),
  text("historia", "História", "story"), text("notas", "Notas", "story"),
  field("segredos", "Segredos", "story", "text", "", { private: true }),
];
const catalogCosts = (kind: "qualidade" | "defeito") => catalog.entries.flatMap((entry) =>
  entry.kind === kind && "costs" in entry && entry.costs ? [{ name: entry.label, costs: entry.costs }] : []);
const specialtyTraits = Object.entries({ ...attributes, ...abilities });
const template: SheetTemplate = {
  name: V20_LABEL, version: 1, system_key: V20_KEY,
  fields: seeds.map(([definition]) => definition), experience_field: "experiencia",
  creation_rules: [
    priority,
    { type: "collection_points", id: "meritos_v20", label: "Qualidades", collection: "meritos", fields: [], points: 22, exact: false, catalog: catalogCosts("qualidade") },
    { type: "collection_points", id: "defeitos_v20", label: "Defeitos", collection: "defeitos", fields: [], points: 7, exact: false, catalog: catalogCosts("defeito") },
    { type: "select_ranges", id: "v20_perfis", label: "Clã ou linhagem", field: "cla", fields: [],
      cases: [
        { equals: catalog.clans.filter(({ label }) => !zeroAppearance.includes(label) && !unaffiliated.includes(label)).map(({ label }) => label), ranges: unavailableRare([]) },
        { equals: ["Caitiff"], ranges: { ...unavailableRare([]), disc_bardo: { min: 0, max: 0 } } },
        { equals: ["Panders"], ranges: { ...unavailableRare([]), disc_bardo: { min: 0, max: 0 }, ant_geracao: { min: 0, max: 4 } } },
        ...[...catalog.clans.filter(({ label }) => zeroAppearance.includes(label)), ...lineages].map(({ label }) => ({
          equals: [label], ranges: {
            ...unavailableRare(clanDisciplines[label]),
            ...(zeroAppearance.includes(label) ? { aparencia: { min: 0, max: 0 } } : {}),
          },
        })),
      ] },
    { type: "select_ranges", id: "v20_bardo", label: "Bardo", field: "ordem_v20", fields: [],
      cases: [{ equals: [V20_OSIRIS], ranges: { disc_bardo: { min: 0, max: 5 } } }],
      default: { ranges: { disc_bardo: { min: 0, max: 0 } } },
    },
    { type: "specialty_picks", id: "especialidades_v20", label: "Especializações", collection: "especialidades", fields: [],
      skills: specialtyTraits.map(([trait, label]) => ({ field: trait, label })), required: specialtyTraits.map(([trait]) => trait), free: 0, min_value: 4 },
  ],
  meta_currencies: [
    { id: "vontade", label: "Força de Vontade", field: "vontade_gasta", mode: "track", max_field: "forca_vontade" },
    { id: "sangue", label: "Pontos de sangue", field: "pontos_sangue", mode: "pool", max_field: "sangue_max" },
  ],
};
const values: Record<string, Value> = Object.fromEntries(seeds.flatMap(([definition, value]) => value === undefined ? [] : [[definition.id, value]]));
export const V20_STARTER = { id: V20_KEY as typeof V20_KEY, label: V20_LABEL, template, values };
export const V20_XP_TRAITS = { attributes: Object.keys(attributes), abilities: Object.keys(abilities), disciplines: Object.keys(disciplines), virtues: Object.keys(virtues) };

export function isV20Sheet(systemKey: string | null | undefined, values: Record<string, unknown>): boolean {
  return systemKey === V20_KEY || (!systemKey && values.sistema === V20_LABEL);
}

export function v20Defaults(fields: ReadonlyArray<{ id: string }>): Record<string, Value> {
  return Object.fromEntries(fields.flatMap(({ id }) => Object.hasOwn(values, id) ? [[id, values[id]]] : []));
}
