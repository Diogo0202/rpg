import { ONE_RING_CATALOG as C } from "./catalog.ts";

const ATTRIBUTES: Record<string, string> = { corpo: "Força", coracao: "Coração", astucia: "Astúcia" };
const skill = (id: string) => C.skills.find((item) => item.id === id)?.label;
const proficiency = (id: string) => C.proficiencies.find((item) => item.id === id)?.label;
const named = (list: ReadonlyArray<{ id: string; name: string }>) => (id: string) => list.find((item) => item.id === id)?.name;
const gear = named([...C.weapons, ...C.armor, C.helmet, ...C.shields]);

// Só chave própria: "toString" e "constructor" não são atributos.
const attribute = (code: string) => Object.prototype.hasOwnProperty.call(ATTRIBUTES, code) ? ATTRIBUTES[code] : undefined;

/** Rótulo de cada código que a criação v3 grava, por campo. */
const BY_FIELD: Record<string, (code: string) => string | undefined> = {
  anel_bonus_atributo: attribute,
  anel_dom_atributo: attribute,
  anel_favorecida_cultura: skill,
  anel_favorecidas_chamado: skill,
  anel_maestria: skill,
  anel_combate_principal: proficiency,
  anel_combate_secundario: proficiency,
  anel_virtude: named(C.virtues),
  anel_recompensa: named(C.rewards),
  anel_recompensa_alvo: gear,
  anel_armas: named(C.weapons),
  anel_armadura: named(C.armor),
  anel_escudo: named(C.shields),
  // Guardado como "perícia: descrição".
  anel_itens_uteis: (code) => {
    const [id, ...rest] = code.split(":");
    const label = rest.length ? skill(id!) : undefined;
    return label && `${label}: ${rest.join(":").trim()}`;
  },
  // A ficha guarda o nome antigo da perícia; o campo numérico usa o atual.
  pericias_favorecidas: (name) => C.skills.find((item) => item.legacy_label === name)?.label,
};

/** Código sem rótulo conhecido volta como está. `culture` descreve o conjunto de atributos escolhido. */
export function oneRingChoiceLabel(fieldId: string, code: string, culture?: unknown): string {
  if (fieldId === "anel_atributos") {
    const set = C.cultures.find((item) => item.name === culture)?.attributes[Number(code) - 1];
    return set ? `${code}: Força ${set[0]}, Coração ${set[1]}, Astúcia ${set[2]}` : code;
  }
  return Object.prototype.hasOwnProperty.call(BY_FIELD, fieldId) ? BY_FIELD[fieldId]!(code) ?? code : code;
}
