/** Classes opcionais (p. 46 a 57): nomes, páginas e números. Nenhum texto do livro. */
import type { AbilityId, ClassData, ClassId, DecoctionData, SpecialtyData, WeaponData } from "./contracts.ts";

/** Sem classe (p. 19, 26 e 38). */
export const CLASSLESS = { hpDie: 8, silver: { count: 2, sides: 6, times: 10 }, omenDie: 2, weaponDie: 10, armorDie: 4 } as const;

// Mãos, alcance e preço das armas de especialidade não vêm no livro: [nossa] uma mão, sem preço.
function weapon(id: string, name: string, page: number, count: number, sides: number, rest: Partial<WeaponData> = {}): WeaponData {
  return { id, name, page, damage: { count, sides }, attack: "corpo", hands: 1, price: null, ...rest };
}

const DESERTOR_BITE: WeaponData = weapon("desertor-mordida", "Mordida", 46, 1, 6, { fixedDc: { attack: 10 } });

type Extra = Omit<SpecialtyData, "id" | "number" | "name" | "page">;

/** O número de cada especialidade é a posição na lista, a partir de 1. */
function table(page: number, rows: readonly (readonly [id: string, name: string, extra?: Extra])[]): SpecialtyData[] {
  return rows.map(([id, name, extra], index) => ({ id, number: index + 1, name, page, ...extra }));
}

const check = (ability: AbilityId, dc: number) => ({ ability, dc });
const mod = (label: string, value: number) => ({ label, value });

const DESERTOR = table(47, [
  ["desertor-mascara-de-monstro", "Máscara de Monstro Amassada"],
  ["desertor-cimitarra-marrom", "A Cimitarra Marrom de Galgenbeck", {
    weapon: weapon("desertor-cimitarra-marrom", "Cimitarra Marrom de Galgenbeck", 47, 1, 6, { fixedDc: { attack: 10, defense: 10 } }),
    modifiers: [mod("Sepse no ferido: chance em 6", 1)],
  }],
  ["desertor-dentes-feiticeiros", "Dentes Feiticeiros", {
    modifiers: [mod("Dentes: um d6 cada antes da luta", 4), mod("Face que dá dano máximo", 6)],
  }],
  ["desertor-funda-de-sigurd", "Funda do velho Sigûrd", {
    weapon: weapon("desertor-funda-de-sigurd", "Funda do velho Sigûrd", 47, 2, 4, { attack: "distancia" }),
  }],
  ["desertor-velho-cao-carnagem", "Velho Cão-Carnagem", {
    modifiers: [mod("CD de ataque do cão", 10), mod("Dano do cão: lados do dado", 6), mod("CD de defesa do cão", 12), mod("PV do cão", 10)],
  }],
  ["desertor-ferradura-da-morte", "A Ferradura do Cavalo da Morte", {
    weapon: weapon("desertor-ferradura-da-morte", "Ferradura do Cavalo da Morte", 47, 1, 4, { attack: "distancia", fixedDc: { attack: 10 } }),
    modifiers: [mod("Morte instantânea: chance em 6", 1)],
  }],
]);

const ESCORIA = table(48, [
  ["escoria-golpe-covarde", "Golpe Covarde", { check: check("agilidade", 10), modifiers: [mod("Dano extra no golpe de surpresa", 3)] }],
  ["escoria-dedos-imundos", "Dedos Imundos", { check: check("agilidade", 8), item: "Gazuas" }],
  ["escoria-cuspidor-de-gosma", "Abominável Cuspidor de Gosma", {
    uses: { per: "combate", count: { count: 1, sides: 2 } },
    check: check("presenca", 8),
    modifiers: [mod("CD de Resistência dos PJs", 10), mod("CD de Resistência dos inimigos", 12)],
  }],
  ["escoria-escapando-da-sina", "Escapando da Sina", { modifiers: [mod("Chance (%) de não gastar o presságio", 50)] }],
  ["escoria-furtividade-fecal", "Furtividade Fecal", { check: check("presenca", 16) }],
  ["escoria-evitando-a-morte", "Evitando a Morte", { modifiers: [mod("Chance (%) de sobreviver", 50)] }],
]);

const EREMITA = table(51, [
  ["eremita-mestre-do-destino", "Mestre do Destino", { check: check("presenca", 8) }],
  ["eremita-livro-de-sangue-fervente", "Um Livro de Sangue Fervente", {
    uses: { per: "dia", count: 1 },
    modifiers: [mod("CD do inimigo para evitar", 12)],
  }],
  ["eremita-orador-das-verdades", "Orador das Verdades", {
    uses: { per: "dia", count: 2 },
    modifiers: [mod("CD do próximo teste do alvo", -4)],
  }],
  ["eremita-iniciado-do-colegio-invisivel", "Iniciado do Colégio Invisível", { uses: { per: "dia", count: 1 } }],
  ["eremita-bardo-dos-imortais", "Bardo dos Imortais", { modifiers: [mod("Reação: lados do dado somado", 4)] }],
  ["eremita-falcao-como-arma", "Falcão como Arma", {
    modifiers: [mod("CD de ataque do falcão", 10), mod("CD de defesa do falcão", 10), mod("Dano do falcão: lados do dado", 4), mod("PV do falcão", 8)],
  }],
]);

const REALEZA = table(53, [
  ["realeza-lamina-dos-ancestrais", "A Lâmina de Seus Ancestrais", {
    weapon: weapon("realeza-lamina-dos-ancestrais", "A Lâmina de Seus Ancestrais", 53, 1, 6, {
      damage: { count: 1, sides: 6, plus: 1 }, fixedDc: { attack: 10, defense: 10 },
    }),
    modifiers: [mod("Ataque contra aliados: chance em 6", 1)],
  }],
  ["realeza-poltroon", "Poltroon, o Bobo da Corte", { modifiers: [mod("Ataque e defesa nos 2 primeiros turnos", 2)] }],
  ["realeza-barbarister", "Barbarister, o Cavalo Incrível", { modifiers: [mod("Presença em lógica, às vezes", 2)] }],
  ["realeza-hamfund", "Hamfund, o Escudeiro", {
    weapon: weapon("realeza-eurekia", "Eurekia", 53, 2, 6),
    uses: { per: "combate", count: 1 },
    modifiers: [mod("Face do d6 que mata o escudeiro", 1)],
  }],
  ["realeza-presente-na-pele-de-cobra", "O Presente na Pele de Cobra", {
    weapon: weapon("realeza-adaga-pele-de-cobra", "Adaga na Pele de Cobra", 53, 1, 4),
    modifiers: [mod("Face que mata o alvo", 1)],
  }],
  ["realeza-berrante-de-celesvik", "Berrante dos Senhores de Celesvik", {
    uses: { per: "dia", count: 1 },
    check: check("presenca", 12),
  }],
]);

const SACERDOTE = table(55, [
  ["sacerdote-cajado-do-pastor", "Sacro Cajado do Pastor", {
    weapon: weapon("sacerdote-cajado-do-pastor", "Sacro Cajado do Pastor", 55, 2, 4),
  }],
  ["sacerdote-mitra-roubada", "Mitra Roubada", {
    modifiers: [mod("CD de defesa com a mitra", 10), mod("CD de furtividade com orelhas cobertas", 8)],
  }],
  ["sacerdote-lista-de-pecados", "Lista de Pecados", {
    check: check("presenca", 10),
    modifiers: [mod("Defesa contra quem for descoberto", 2)],
  }],
  ["sacerdote-biblia-de-nechrubel", "A Blasfema Bíblia de Nechrubel", {
    uses: { per: "dia", count: 1 },
    modifiers: [mod("Resultado par: lados do dado de cura", 4)],
  }],
  ["sacerdote-pedras-de-thel-emas", "Pedras do Templo Perdido de Thel-Emas", { check: check("presenca", 10) }],
]);

type Traits = Partial<Pick<ClassData,
  "abilityRoll" | "rerollsHeavyArmor" | "illiterate" | "extraScroll" | "powersInMediumArmor" |
  "startingSpecialties" | "dc" | "alwaysGets" | "naturalWeapon" | "notes">>;

function klass(
  id: ClassId, number: number, name: string, page: number,
  [hpDie, silverDice, omenDie, weaponDie, armorDie]: readonly [number, number, number, number, number],
  specialties: readonly SpecialtyData[], origins: ClassData["origins"], traits: Traits,
): ClassData {
  return {
    id, number, name, page, hpDie, silver: { count: silverDice, sides: 6, times: 10 }, omenDie, weaponDie, armorDie,
    abilityRoll: {}, rerollsHeavyArmor: false, illiterate: false, extraScroll: false, powersInMediumArmor: false,
    startingSpecialties: 1, dc: { agilidade: 0, defesa: 0, presenca: 0 }, specialties, origins,
    alwaysGets: [], notes: [], ...traits,
  };
}

export const CLASSES: readonly ClassData[] = [
  klass("desertor", 1, "Desertor Feroz", 46, [10, 2, 2, 10, 4], DESERTOR, { die: 6, page: 47 }, {
    abilityRoll: { forca: 2, agilidade: -1, presenca: -1 },
    illiterate: true,
    naturalWeapon: DESERTOR_BITE,
    dc: { agilidade: 2, defesa: 0, presenca: 0 },
    notes: [
      "[nossa] Dado de arma d10, como sem classe.",
      "[nossa] Dado de armadura d4, como sem classe.",
      "Mordida (p. 46): inimigo ataca de graça com 1 ou 2 no d6.",
      "[nossa] Ferradura volta à mão: ataque à distância.",
    ],
  }),
  klass("escoria", 2, "Escória da Sarjeta", 48, [6, 1, 2, 6, 2], ESCORIA, { die: 6, page: 48 }, {
    abilityRoll: { forca: -2 },
    dc: { agilidade: -2, defesa: -2, presenca: -2 },
  }),
  klass("eremita", 3, "Eremita Esotérico", 50, [4, 1, 4, 4, 2], EREMITA, { die: 6, page: 51 }, {
    abilityRoll: { presenca: 2, forca: -2 },
    extraScroll: true,
  }),
  klass("realeza", 4, "Realeza Arruinada", 53, [6, 4, 2, 8, 4], REALEZA, { die: 6, page: 53 }, {
    rerollsHeavyArmor: true,
    startingSpecialties: 2,
  }),
  klass("sacerdote", 5, "Sacerdote Herege", 55, [8, 3, 4, 8, 4], SACERDOTE, { die: 6, page: 55 }, {
    abilityRoll: { presenca: 2, forca: -2 },
    powersInMediumArmor: true,
    alwaysGets: ["Crucifixo"],
    notes: ["[nossa] Dado de armadura d4, como sem classe.", "[nossa] O crucifixo vem além da especialidade sorteada."],
  }),
  // Sem tabela de especialidade: as decocções são o recurso da classe.
  klass("herbalista", 6, "Herbalista Obscuro", 56, [6, 2, 2, 6, 2], [], { die: 8, page: 57 }, {
    abilityRoll: { resistencia: 2, forca: -2 },
    startingSpecialties: 0,
    alwaysGets: ["Laboratório portátil"],
  }),
];

/** p. 56. Sem `check` onde o livro dá a CD e não diz a habilidade (2 e 3). */
export const DECOCTIONS: readonly DecoctionData[] = [
  { number: 1, name: "Veneno Vermelho", page: 56, check: check("resistencia", 12) },
  { number: 2, name: "Vapor de Ezumiel", page: 56 },
  { number: 3, name: "Caldo de Sapos do Sul", page: 56 },
  { number: 4, name: "Elixir Vitalis", page: 56 },
  { number: 5, name: "Sopa de Coruja-aranha", page: 56 },
  { number: 6, name: "Panaceia de Fernor", page: 56 },
  { number: 7, name: "Rapé Estimulante de Ipho", page: 56 },
  { number: 8, name: "Veneno Negro", page: 56, check: check("resistencia", 14) },
];

export function classById(id: ClassId | null): ClassData | null {
  return CLASSES.find((item) => item.id === id) ?? null;
}

export function specialtyById(id: string): SpecialtyData | null {
  return CLASSES.flatMap((item) => item.specialties).find((item) => item.id === id) ?? null;
}
