// Catálogos prontos para a importação em lote do compêndio. Só preenchem a prévia; nada é salvo sozinho.
import { SHADOWLORDS_BESTIARY } from "../../shared/rules/shadowlords-bestiary.ts";
import { SHADOWLORDS_SPELLS, SHADOWLORDS_WEAPONS } from "../../shared/rules/shadowlords-catalog.ts";
import { SHADOWLORDS_CREDIT } from "../../shared/rules/shadowlords-creation-data.ts";
import { COMPENDIUM_IMPORT_MAX, type CompendiumImportEntry } from "./compendium-import.ts";

export type CompendiumPreset = { label: string; notice: string; build: () => CompendiumImportEntry[] };

const { title, authors, license, licenseUrl } = SHADOWLORDS_CREDIT;
const CREDIT = `Crédito: ${authors}. Licença ${license} (${licenseUrl}).`;
const MANUAL = `${title} (${authors}), ${license}`;
const HOUSE = `Material da casa para ${title}, ${license}`;

type Draft = Pick<CompendiumImportEntry, "title" | "entry_type" | "description"> & { tags: string[]; cost?: string; page: number; house?: boolean };

const entry = ({ page, house, cost = "", tags, description, ...draft }: Draft): CompendiumImportEntry => ({
  ...draft,
  level: 0,
  tags: ["shadowlords", ...tags.map((tag) => tag.toLocaleLowerCase("pt-BR"))],
  cost,
  pool: "",
  duration: "",
  description: `${description}\n${CREDIT}`,
  source_title: house ? HOUSE : MANUAL,
  source_page: page,
  source_kind: house ? "homebrew" : "licensed",
});

function shadowlordsEntries(): CompendiumImportEntry[] {
  return [
    ...SHADOWLORDS_BESTIARY.map((creature) => {
      const attacks = creature.attacks.map(({ name, damage, count }) => `${count ? `${count} ` : ""}${name} (${damage}${count && count > 1 ? " cada" : ""})`).join(" ou ");
      return entry({
        title: creature.name, entry_type: "rule", tags: ["criatura", creature.category], page: creature.page,
        description: `Defesa ${creature.defense}. Pontos de Vida ${creature.hitPoints}. Ataque: ${attacks}.${creature.special ? `\n${creature.special}` : ""}`,
      });
    }),
    ...SHADOWLORDS_SPELLS.map((spell) => entry({
      title: spell.name, entry_type: "spell", tags: ["feitiço"], cost: `${spell.cost} PV`, page: spell.page, description: spell.effect,
    })),
    ...SHADOWLORDS_WEAPONS.map((weapon) => entry({
      title: weapon.name, entry_type: "item", tags: ["arma"], cost: `${weapon.cost} moedas`, page: weapon.page, house: weapon.source === "casa",
      description: [
        `Arma ${weapon.ranged ? "de ataque à distância" : "corpo a corpo"}. Dano ${weapon.dice}d6.`,
        `Habilidade: ${weapon.skills.join(" ou ")}.`,
        weapon.types.length ? `Tipo: ${weapon.types.join(", ")}.` : "",
        weapon.properties?.length ? `Propriedades: ${weapon.properties.join(", ")}.` : "",
      ].filter(Boolean).join(" "),
    })),
  ];
}

export const COMPENDIUM_PRESETS: Record<string, CompendiumPreset> = {
  shadowlords: {
    label: "Carregar catálogo do Shadowlords",
    notice: `${SHADOWLORDS_CREDIT.notice} Para aprovar um verbete licenciado, cite a licença na nota da revisão.`,
    build: shadowlordsEntries,
  },
};

/** Divide o catálogo em lotes que o RPC aceita. */
export function presetBatches<T>(entries: T[], size = COMPENDIUM_IMPORT_MAX): T[][] {
  return Array.from({ length: Math.ceil(entries.length / size) }, (_, index) => entries.slice(index * size, (index + 1) * size));
}
