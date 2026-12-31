/**
 * INV-05: perfil tipado de animal, montaria e veículo. Espelha
 * private.valid_companion no banco (20270114112000): chaves fechadas, todas
 * opcionais, e dano sofrido nunca acima da vitalidade.
 */
export type CompanionProfile = {
  species?: string;
  strength?: number;
  dexterity?: number;
  stamina?: number;
  health?: number;
  damage_taken?: number;
  speed?: string;
  attack?: string;
  traits?: string[];
};

export const COMPANION_CATEGORIES = ["animal", "mount", "vehicle"] as const;
export const COMPANION_NUMBERS = [["strength", "Força"], ["dexterity", "Destreza"], ["stamina", "Vigor"], ["health", "Vitalidade"], ["damage_taken", "Dano sofrido"]] as const;
export const COMPANION_TEXTS = [["species", "Espécie ou modelo", 120], ["speed", "Deslocamento", 160], ["attack", "Ataque", 300]] as const;
export const COMPANION_MAX_NUMBER = 100;
export const COMPANION_MAX_TRAITS = 20;
export const COMPANION_MAX_TRAIT_LENGTH = 160;
/** `octet_length(companion::text)` aceito pelo banco. */
export const COMPANION_MAX_BYTES = 8192;

export function isCompanionCategory(category: unknown): boolean {
  return (COMPANION_CATEGORIES as readonly unknown[]).includes(category);
}

/** Conta pontos de código, como o char_length do Postgres. */
const length = (text: string) => [...text].length;

const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** Lança com a razão em português; devolve uma cópia do perfil aceito. */
export function validateCompanion(value: unknown, label = "Perfil"): CompanionProfile {
  if (!isRecord(value) || !Object.keys(value).length) throw new Error(`${label}: perfil vazio ou inválido.`);
  const numbers = new Set<string>(COMPANION_NUMBERS.map(([key]) => key));
  const texts = new Map<string, number>(COMPANION_TEXTS.map(([key, , limit]) => [key, limit]));
  for (const [key, item] of Object.entries(value)) {
    if (numbers.has(key)) {
      if (!Number.isInteger(item) || (item as number) < 0 || (item as number) > COMPANION_MAX_NUMBER) throw new Error(`${label}: ${key} deve ser um inteiro de 0 a ${COMPANION_MAX_NUMBER}.`);
    } else if (texts.has(key)) {
      if (typeof item !== "string" || length(item) > texts.get(key)!) throw new Error(`${label}: ${key} deve ser um texto de até ${texts.get(key)} caracteres.`);
    } else if (key === "traits") {
      if (!Array.isArray(item) || item.length > COMPANION_MAX_TRAITS || item.some((trait) => typeof trait !== "string" || !trait.length || length(trait) > COMPANION_MAX_TRAIT_LENGTH)) throw new Error(`${label}: traços inválidos (até ${COMPANION_MAX_TRAITS}).`);
    } else throw new Error(`${label}: campo ${key.slice(0, 40)} não existe no perfil.`);
  }
  if (((value.damage_taken as number | undefined) ?? 0) > ((value.health as number | undefined) ?? 0)) throw new Error(`${label}: o dano sofrido passa da vitalidade.`);
  // O texto do jsonb é o JSON compacto mais um espaço depois de cada ":" e de cada ",".
  const traits = (value.traits as string[] | undefined)?.length ?? 0;
  const spaces = Object.keys(value).length * 2 - 1 + Math.max(0, traits - 1);
  if (new TextEncoder().encode(JSON.stringify(value)).length + spaces > COMPANION_MAX_BYTES) throw new Error(`${label}: o perfil passa de 8.192 bytes.`);
  return structuredClone(value) as CompanionProfile;
}

/** Perfil do arsenal ou do Atlas; o preço de referência não faz parte do perfil. */
export function companionFromProfile(profile: unknown): { companion: CompanionProfile; priceLabel: string } | null {
  if (!isRecord(profile) || typeof profile.species !== "string") return null;
  const { price_label: price, ...rest } = profile;
  if (price !== undefined && typeof price !== "string") return null;
  try { return { companion: validateCompanion(rest), priceLabel: price ?? "" }; } catch { return null; }
}

/** Fim (exclusivo) do objeto JSON que começa em `start`, ou -1. */
function objectEnd(text: string, start: number): number {
  let depth = 0;
  let quoted = false;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) { if (char === "\\") index += 1; else if (char === '"') quoted = false; }
    else if (char === '"') quoted = true;
    else if (char === "{") depth += 1;
    else if (char === "}" && --depth === 0) return index + 1;
  }
  return -1;
}

/**
 * Converte o perfil que versões antigas guardavam como JSON nas notas. Só
 * converte quando há um único bloco reconhecido, sozinho nas suas linhas; o
 * resto do texto volta sem alteração.
 */
export function companionFromNotes(notes: string): { companion: CompanionProfile; notes: string } | null {
  const found: { start: number; end: number; companion: CompanionProfile; priceLabel: string }[] = [];
  const opening = /^(?:Perfil animal: )?\{/gm;
  for (let match = opening.exec(notes); match; match = opening.exec(notes)) {
    const brace = match.index + match[0].length - 1;
    const end = objectEnd(notes, brace);
    if (end < 0 || (end < notes.length && notes[end] !== "\n")) continue;
    let parsed: unknown;
    try { parsed = JSON.parse(notes.slice(brace, end)) as unknown; } catch { continue; }
    const profile = companionFromProfile(parsed);
    if (profile) found.push({ start: match.index, end, ...profile });
    opening.lastIndex = end;
  }
  if (found.length !== 1) return null;
  const [{ start, end, companion, priceLabel }] = found;
  const before = notes.slice(0, start);
  const after = notes.slice(end);
  const rest = priceLabel
    ? `${before}Preço de referência: ${priceLabel}${after}`
    // Sai o bloco e uma única quebra de linha: a que o separava do restante.
    : after ? before + after.slice(1) : before.replace(/\n$/, "");
  return rest.length <= 4000 ? { companion, notes: rest } : null;
}

export function companionSummary(companion: CompanionProfile): string {
  const numbers = (["strength", "dexterity", "stamina"] as const)
    .flatMap((key) => companion[key] === undefined ? [] : [`${COMPANION_NUMBERS.find(([id]) => id === key)![1]} ${companion[key]}`]);
  if (companion.health !== undefined) numbers.push(`Vitalidade ${companion.health - (companion.damage_taken ?? 0)}/${companion.health}`);
  return [companion.species, ...numbers, companion.speed, companion.attack, companion.traits?.join(", ")].filter(Boolean).join(" · ");
}
