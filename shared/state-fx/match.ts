/** Turns condition labels and sheet fields into state effects. Pure: web, mobile and node import it. */
import { oneRingStates } from "../rules/one-ring-rules.ts";
import { MM_CONDITIONS } from "../rules/mm-conditions.ts";
import { MM_LABEL, MM_SYSTEM_KEY } from "../rules/mm-types.ts";
import { MORK_BORG_KEY, MORK_BORG_LABEL, sheetHealth } from "../rules/mork-borg/sheet.ts";
import { shadowlordsDerived } from "../rules/shadowlords-derived.ts";
import type { FieldValue } from "../rules/sheet-template.ts";
import { v3HealthPenalty } from "../rules/v3-rules.ts";
import { HUNGER_MAX } from "../rules/v5-blood.ts";
import type { ParticleFxId, SheetFxId, StateFxId } from "./types.ts";

export type SheetState = { id: StateFxId; label: string; source: "effect" | "sheet" };
export type StateEffect = { label: string; enabled?: boolean; remaining_scenes?: number | null };

// Regex sources over text without accents or punctuation; "@" is the gender and plural ending of an -o word.
// Sheets missing here are near repeats of a particle state: only the Mutantes & Malfeitores list names them.
export const TERMS: Record<ParticleFxId, string> & Partial<Record<SheetFxId, string>> = {
  sangrando: "sangrando|sangramentos?|sangrad@|bleed|bleeding",
  envenenado: "envenenad@|envenenamentos?|venenos?|intoxicad@|intoxicacao|poison|poisoned",
  doente: "doentes?|doencas?|enferm@|enfermidades?|febre|praga|sick|diseased?",
  ferido: "ferid@|ferimentos?|machucad@|lesionad@|wounded|wounds?|hurt|injured",
  debilitado: "debilitad@|enfraquecid@|fragilizad@|fraqueza|sem forcas|weakened|debilitated",
  cansado: "cansad@|cansaco|exaust@|exaustao|fatigad@|fadiga|tired|fatigued?|exhausted|exhaustion|weary",
  lento: "lent@|lentidao|retardad@|desacelerad@|slow|slowed",
  caido: "caid@|no chao|inconscientes?|desmaiad@|incapacitad@|prone|unconscious|knocked (?:down|out)|incapacitated",
  morrendo: "morrendo|moribund@|agonizando|agonizante|a beira da morte|quase mort@|dying",
  morto: "mort@|falecid@|obito|morte final|dead",
  curado: "curad@|cura|curando|regenerando|regeneracao|recuperando|healed|healing|cure",
  armadura_avariada: "armaduras? (?:avariad@|quebrad@|danificad@|destruid@|rachad@)|broken armou?r",
  membro_quebrado: "(?:membro|braco|perna|osso|pe|mao|costela)s? (?:quebrad@|fraturad@)|fraturas?|fraturad@|(?:broken|fractured) (?:limb|arm|leg|bone)|fracture",
  olho_perdido: "olhos? (?:perdid@|arrancad@)|perdeu (?:um|o) olho|caolh@|lost (?:an )?eye",
  surdo: "surd@|surdez|ensurdecid@|sem audicao|nao (?:ouve|pode ouvir)|deafened|deaf|deafness",
  sobrecarregado: "sobrecarregad@|sobrecarga|excesso de (?:carga|peso)|encumbered|overloaded|overburdened",
  alucinando: "alucinando|alucinad@|alucinacao|alucinacoes|hallucinating|hallucinations?",
  infeccionado: "infeccionad@|infectad@|infeccao|infeccoes|infected|infection",
  nauseado: "nausead@|nauseas?|enjoad@|enjoo|vomitando|vomitos?|nauseous|nauseated|nausea|vomiting",
  sufocando: "sufocando|sufocad@|sufocamento|asfixiad@|asfixia|asfixiando|afogando|afogad@|engasgad@|sem ar(?! condicionad@)|sem folego|suffocating|suffocated|choking|drowning",
  atordoado: "atordoad@|atordoamento|desorientad@|stunned|stun",
  assustado: "assustad@|assustador|amedrontad@|aterrorizad@|apavorad@|medo|panico|terror|frightened|feared|fear|scared|afraid",
  confuso: "confus@|confusao|perplex@|confused|confusion",
  enfeiticado: "enfeiticad@|encantad@|encantamento|fascinad@|seduzid@|dominad@|hipnotizad@|charmed|enchanted|dominated|mesmerized",
  enfurecido: "enfurecid@|furios@|furia|raiva|irad@|colera|berserk|enraged|raging|rage|angry",
  insano: "insan@|insanidade|louc@|loucura|enlouquecid@|delirio|delirando|insane|madness",
  adormecido: "adormecid@|dormindo|sono|sonolent@|sedad@|asleep|sleeping|sleep",
  cego: "ceg@|cegueira|sem visao|blinded|blind|blindness",
  silenciado: "silenciad@|silencio|emudecid@|mud@|sem voz|nao pode falar|silenced|silence|muted?",
  desesperado: "desesperad@|desespero|sem esperanca|miseravel|miseraveis|despair|desperate|miserable",
  em_chamas: "em chamas?|chamas?|fogo|pegando fogo|queimando|queimad@|queimaduras?|incendiad@|flamejantes?|burning|burned|burnt|on fire|ignited",
  congelado: "congelad@|congelamento|gelad@|gelo|congelando|frozen|freezing|chilled",
  eletrizado: "eletrizad@|eletrocutad@|eletrificad@|choque|eletricidade|shocked|electrified|electrocuted",
  enredado: "enredad@|enredamento|emaranhad@|amarrad@|agarrad@|pres@|acorrentad@|enraizad@|entangled|grappled|restrained|rooted",
  paralisado: "paralisad@|paralisia|paralisante|imobilizad@|paralyzed|paralysed|paralysis",
  petrificado: "petrificad@|petrificacao|empedrad@|virou pedra|petrified",
  amaldicoado: "amaldicoad@|maldicao|maldicoes|maldit@|azarad@|azar|cursed|curse|hexed|hex",
  abencoado: "abencoad@|bencao|bencaos|bencoes|inspirad@|blessed|bless",
  protegido: "protegid@|protecao|blindad@|escudad@|escudo|barreira|protected|shielded|warded",
  invisivel: "invisivel|invisiveis|invisibilidade|invisible|invisibility",
  fortalecido: "fortalecid@|fortificad@|reforcad@|revigorad@|potencializad@|empoderad@|strengthened|empowered|buffed",
  metamorfoseado: "metamorfosead@|metamorfose|transmorfad@|polimorfad@|polimorfia|transformad@|forma (?:animal|bestial)|polymorphed|shapeshifted|shapechanged",
  corrompido: "corrompid@|corrupcao|maculad@|profanad@|corrupted|corruption",
  apodrecendo: "apodrecendo|apodrecid@|apodrecimento|podridao|necrosad@|necrose|putrefacao|decompondo|rotting|decaying|necrotic",
  faminto: "famint@|fome|esfomead@|sedent@ de sangue|hungry|hunger|starving",
  frenesi: "frenesi|em frenesi|frenetic@|frenzy|frenzied",
  rotschreck: "rotschreck|medo vermelho|terror vermelho",
  torpor: "torpor|em torpor",
  atormentado: "atormentad@|tormento|assombrad@|tormented|torment|haunted",
  sombrio: "sombri@|sombra|sombras|trevas|surto de sombra|shadow|shadowed",
  ultimo_alento: "ultimo alento|ultimo suspiro|last breath|last stand",
  dazed: "zonz@|tont@|tontura|dazed|dizzy",
  hemorrhage: "hemorragias?|hemorrhage",
  prone: "derrubad@",
  restrained: "restrit@",
};

/** Longer phrases that name no state and hide the shorter word inside them. */
const NOT_A_STATE = "mort@ viv@|mort@s viv@s|(?:ver|detectar|enxergar) (?:o )?(?:invisivel|invisibilidade)";
/** After one of these, in the same clause, a condition is being denied, resisted or removed. */
const GUARDS = /(?<![a-z0-9])(?:sem(?! ar condicionad)|nao|nunca|imunes?|imunidade|resistentes?|resistencia|resiste|contra|anti|cura|curar|curad[oa]s?|remove|remover|fim|livre|prova|vulneravel|vulnerabilidade|immune|immunity|resistance|resistant|not|cure)(?![a-z0-9])/;

const compile = (source: string) => new RegExp(`(?<![a-z0-9])(?:${source.replace(/@/g, "(?:o|a|os|as)")})(?![a-z0-9])`, "g");
const PATTERNS: ReadonlyArray<readonly [StateFxId | null, RegExp]> = [
  ...(Object.entries(TERMS) as Array<[StateFxId, string]>).map(([id, source]) => [id, compile(source)] as const),
  [null, compile(NOT_A_STATE)],
];

const clauses = (label: string) => label.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
  .split(/[,;.:!?()[\]/|+]|(?<![a-z])(?:mas|porem)(?![a-z])/)
  .map((part) => part.replace(/[^a-z0-9]+/g, " ").trim()).filter(Boolean);

/** The state a free-text condition names, or null. The longest match wins, then the first one. */
export function stateFxForLabel(label: string): StateFxId | null {
  let best: { id: StateFxId | null; length: number } = { id: null, length: 0 };
  for (const clause of clauses(label)) {
    const guard = GUARDS.exec(clause)?.index ?? Infinity;
    const found = PATTERNS.flatMap(([id, pattern]) =>
      [...clause.matchAll(pattern)].map((match) => ({ id, at: match.index, length: match[0].length })))
      .filter((match) => match.at <= guard)
      .sort((a, b) => b.length - a.length || a.at - b.at)[0];
    if (found && found.length > best.length) best = found;
  }
  return best.id;
}

/** Most severe first: a portrait shows only the first two. */
export const SEVERITY: readonly StateFxId[] = [
  "morto", "morrendo", "dying", "torpor", "incapacitated", "caido", "petrificado", "paralisado", "sufocando", "hemorrhage", "atordoado", "reeling",
  "adormecido", "asleep", "ultimo_alento", "debilitated", "controlled", "defenseless", "bound", "staggered", "disabled",
  "frenesi", "rotschreck", "em_chamas", "congelado", "eletrizado", "sangrando", "envenenado", "apodrecendo", "infeccionado", "doente",
  "membro_quebrado", "olho_perdido", "ferido",
  "immobile", "restrained", "enredado", "transformed", "entranced", "compelled", "cego", "silenciado", "enfeiticado", "insano", "alucinando",
  "confuso", "assustado", "frightened", "desesperado", "enfurecido",
  "amaldicoado", "corrompido", "sombrio", "atormentado", "armadura_avariada", "nauseado", "exhausted",
  "debilitado", "weakened", "cansado", "dazed", "surdo", "prone", "surprised", "unaware", "vulnerable", "sobrecarregado", "lento",
  "faminto", "fatigued", "impaired", "hindered",
  "metamorfoseado", "invisivel", "protegido", "fortalecido", "abencoado", "curado",
];

/** `sistema` labels the starters write, for callers without the template's system_key. */
const SYSTEM_LABELS: Record<string, string> = {
  "Vampiro V5": "vampire-v5", "Vampiro V3": "vampire-v3", "Caçador: A Revanche": "hunter", "O Um Anel": "one-ring",
  "Shadow of the Demon Lord": "shadow-demon-lord", "Demônio: A Queda": "demon-the-fallen", "Shadowlords": "shadowlords",
  [MM_LABEL]: MM_SYSTEM_KEY,
  [MORK_BORG_LABEL]: MORK_BORG_KEY,
};

const plain = (label: string) => label.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
const MM_FX = new Map(MM_CONDITIONS.map((condition) => [plain(condition.name), condition.fx]));

/** Mutantes & Malfeitores names 28 conditions of its own; any other text follows the general terms. */
const fxInSystem = (system: string | undefined, label: string) =>
  (system === MM_SYSTEM_KEY ? MM_FX.get(plain(label)) : undefined) ?? stateFxForLabel(label);

const wholeName = (label: string) => label.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const WHOLE_NAMES = (Object.entries(TERMS) as Array<[StateFxId, string]>)
  .map(([id, source]) => [id, new RegExp(`^(?:${source.replace(/@/g, "(?:o|a|os|as)")})$`)] as const);

/**
 * The state other players may see for a condition: only when the whole label is the name of a state, so free
 * text never leaves the sheet. Mirrors private.public_state_id in supabase/migrations/20270120100000.
 */
export function publicStateId(system: string | null | undefined, label: string): StateFxId | null {
  const name = wholeName(label);
  const mm = system === MM_SYSTEM_KEY ? MM_CONDITIONS.find((condition) => wholeName(condition.name) === name) : undefined;
  return mm?.fx ?? WHOLE_NAMES.find(([, pattern]) => pattern.test(name))?.[0] ?? null;
}

const number = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : 0;

/** States a sheet declares through its own fields and the repository's rules. No invented thresholds. */
function sheetStates(system: string | undefined, values: Record<string, unknown>): Array<readonly [StateFxId, string]> {
  const found: Array<readonly [StateFxId, string]> = [];
  const flag = (field: string, id: StateFxId, label: string) => { if (values[field] === true) found.push([id, label]); };
  flag("torpor", "torpor", "Torpor");
  flag("em_frenesi", "frenesi", "Frenesi");
  flag("em_rotschreck", "rotschreck", "Rötschreck");
  flag("em_desespero", "desesperado", "Desespero");
  flag("ultimo_alento_usado", "ultimo_alento", "Último Alento");
  flag("ferido", "ferido", "Ferido");
  for (const list of [values.aflicoes, system === MM_SYSTEM_KEY ? values.condicoes : null]) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const id = typeof item === "string" ? fxInSystem(system, item) : null;
      if (id) found.push([id, item as string]);
    }
  }

  if (system === "vampire-v5" || system === "hunter") {
    if (system === "vampire-v5" && number(values.fome) >= HUNGER_MAX) found.push(["faminto", "Fome"]);
    // supabase 20261029100000: impaired when the track is full, incapacitated when it is all aggravated.
    const maximum = typeof values.vigor === "number" ? values.vigor + 3 : number(values.saude_max);
    const aggravated = number(values.saude_agravada);
    if (maximum > 0 && aggravated >= maximum) found.push(["caido", "Incapacitado"]);
    else if (maximum > 0 && number(values.saude_superficial) + aggravated >= maximum) found.push(["debilitado", "Debilitado"]);
  }
  if (system === "vampire-v3") {
    const marked = number(values.dano_contundente) + number(values.dano_letal) + number(values.dano_agravado);
    const penalty = v3HealthPenalty(marked);
    if (penalty === null) found.push(["caido", "Incapacitado"]);
    else if (penalty < 0) found.push(["ferido", "Ferido"]);
  }
  if (system === "one-ring") {
    const sheet = values as Record<string, FieldValue>;
    const states = oneRingStates(sheet);
    // A sheet without a culture has zeroed Endurance and Hope, which would read as exhausted and miserable.
    if (number(values.base_vigor) > 0 && typeof values.vigor_marcha === "number") {
      if (states.inconsciente) found.push(["caido", "Inconsciente"]);
      if (states.cansado) found.push(["cansado", "Cansado"]);
    }
    if (number(values.base_esperanca) > 0 && typeof values.esperanca === "number") {
      if (states.surto) found.push(["sombrio", "Surto de Sombra"]);
      if (states.miseravel) found.push(["desesperado", "Miserável"]);
    }
  }
  if (system === "shadowlords") {
    // pv_atual is a formula and may be missing or stale; derive it when the inputs are there.
    const derivable = typeof values.pv_dado === "number";
    if (derivable ? shadowlordsDerived(values).dead : typeof values.pv_atual === "number" && values.pv_atual <= 0) {
      found.push(["morto", "Morto"]);
    }
    if (Object.entries(values).some(([field, value]) => field.startsWith("maldicao_") && number(value) < 0)) {
      found.push(["amaldicoado", "Amaldiçoado"]);
    }
  }
  if (system === MORK_BORG_KEY && typeof values.pv_atual === "number") {
    const health = sheetHealth(values);
    if (health === "morto") found.push(["morto", "Morto"]);
    else if (health === "caido") found.push(["caido", "Caído"]);
    flag("infeccionado", "doente", "Infeccionado");
    flag("zonzo", "atordoado", "Zonzo");
    if (number(values.dias_fome) > 0) found.push(["faminto", "Sem comer"]);
  }
  return found;
}

/**
 * Active states of a character, one per id, most severe first. Disabled effects and effects with no
 * scenes left are ignored, as in backend/app/domain/modifiers.py; tags only scope the dice modifier.
 */
export function statesOf(
  systemKey: string | null | undefined,
  values: Record<string, unknown> | null | undefined,
  effects?: readonly StateEffect[] | null,
): SheetState[] {
  const byId = new Map<StateFxId, SheetState>();
  const sheet = values ?? {};
  const system = systemKey || SYSTEM_LABELS[String(sheet.sistema)];
  for (const [id, label] of sheetStates(system, sheet)) {
    if (!byId.has(id)) byId.set(id, { id, label, source: "sheet" });
  }
  for (const effect of effects ?? []) {
    if (effect.enabled === false || effect.remaining_scenes === 0) continue;
    const id = fxInSystem(system, effect.label);
    if (id && !byId.has(id)) byId.set(id, { id, label: effect.label, source: "effect" });
  }
  return [...byId.values()].sort((a, b) => SEVERITY.indexOf(a.id) - SEVERITY.indexOf(b.id));
}
