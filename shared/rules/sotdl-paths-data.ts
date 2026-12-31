// Benefícios numéricos por nível das trilhas. Só nomes e números, cada linha com a página
// do Demon Lord's Companion. As trilhas do livro básico não têm linha: o PDF do acervo é
// imagem e não foi lido, então o avanço delas é manual. Gerado junto com o espelho Python
// backend/app/domain/sotdl_paths.py; o teste de paridade compara os dois.

export const SOTDL_PATH_BOOK = "Demon Lord's Companion";

export type SotdlPathRow = {
  path: string; tier: "especialista" | "mestre"; level: number; page: number;
  health: number; power: number; perception: number; speed: number; corruption: number;
  /** Quantos atributos o jogador escolhe aumentar em 1. Nunca é preenchido sozinho. */
  attributes: number; languages: number; professions: number; magic: number;
  /** null: nomes ainda por conferir na página. */
  talents: string[] | null;
};

export const SOTDL_PATH_ROWS: SotdlPathRow[] = [
  { path: "Elementalist", tier: "especialista", level: 3, page: 11, health: 2, power: 1, perception: 0, speed: 0, corruption: 0, attributes: 2, languages: 1, professions: 0, magic: 1, talents: ["Elemental Attunement"] },
  { path: "Elementalist", tier: "especialista", level: 6, page: 11, health: 2, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 1, talents: ["Forceful Attunement"] },
  { path: "Elementalist", tier: "especialista", level: 9, page: 12, health: 2, power: 1, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 1, talents: ["Superior Attunement"] },
  { path: "Mountebank", tier: "especialista", level: 3, page: 12, health: 3, power: 0, perception: 1, speed: 0, corruption: 0, attributes: 2, languages: 1, professions: 0, magic: 0, talents: ["Inveigle", "Mislead", "Quick Reflexes"] },
  { path: "Mountebank", tier: "especialista", level: 6, page: 12, health: 3, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 0, talents: ["Cunning Betrayal"] },
  { path: "Mountebank", tier: "especialista", level: 9, page: 13, health: 3, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 0, talents: ["Confounding Assault"] },
  { path: "Mystic", tier: "especialista", level: 3, page: 13, health: 4, power: 1, perception: 0, speed: 0, corruption: 0, attributes: 2, languages: 0, professions: 0, magic: 0, talents: null },
  { path: "Mystic", tier: "especialista", level: 6, page: 13, health: 4, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 0, talents: null },
  { path: "Mystic", tier: "especialista", level: 9, page: 13, health: 4, power: 1, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 0, talents: ["Enlightened Defense", "Instinctive Focus"] },
  { path: "Psychic", tier: "especialista", level: 3, page: 14, health: 2, power: 1, perception: 0, speed: 0, corruption: 0, attributes: 2, languages: 0, professions: 0, magic: 1, talents: ["Psychic Power", "Psychic Defense", "Psychic Spell"] },
  { path: "Psychic", tier: "especialista", level: 6, page: 14, health: 2, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 1, talents: ["Psychic Scream"] },
  { path: "Psychic", tier: "especialista", level: 9, page: 14, health: 2, power: 1, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 1, talents: ["Divided Mind"] },
  { path: "Sage", tier: "especialista", level: 3, page: 15, health: 3, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 2, languages: 1, professions: 1, magic: 0, talents: ["Decipher", "Esoteric Knowledge", "Learned"] },
  { path: "Sage", tier: "especialista", level: 6, page: 15, health: 3, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 1, professions: 1, magic: 0, talents: ["Ear for Languages", "Outwit"] },
  { path: "Sage", tier: "especialista", level: 9, page: 15, health: 3, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 1, professions: 1, magic: 0, talents: ["Always Learning", "Wise Guidance"] },
  { path: "Shaman", tier: "especialista", level: 3, page: 16, health: 3, power: 1, perception: 0, speed: 0, corruption: 0, attributes: 2, languages: 1, professions: 0, magic: 1, talents: ["Bound Spirit"] },
  { path: "Shaman", tier: "especialista", level: 6, page: 16, health: 3, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 1, talents: ["Durable Spirit"] },
  { path: "Shaman", tier: "especialista", level: 9, page: 16, health: 3, power: 1, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 1, talents: ["Protector Spirit"] },
  { path: "Swashbuckler", tier: "especialista", level: 3, page: 17, health: 4, power: 0, perception: 0, speed: 2, corruption: 0, attributes: 2, languages: 0, professions: 0, magic: 0, talents: ["Charisma", "Combat Feint", "Nimble Defense"] },
  { path: "Swashbuckler", tier: "especialista", level: 6, page: 17, health: 4, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 0, talents: ["Maneuvering Strike"] },
  { path: "Swashbuckler", tier: "especialista", level: 9, page: 17, health: 4, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 0, talents: ["Devious Strike", "Unassailable Defense"] },
  { path: "Warden", tier: "especialista", level: 3, page: 18, health: 4, power: 1, perception: 0, speed: 0, corruption: 0, attributes: 2, languages: 1, professions: 0, magic: 0, talents: ["Warden Magic"] },
  { path: "Warden", tier: "especialista", level: 6, page: 18, health: 4, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 1, talents: ["Improved Warden Magic"] },
  { path: "Warden", tier: "especialista", level: 9, page: 18, health: 4, power: 1, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 0, talents: ["Greater Warden Magic"] },
  { path: "Alchemist", tier: "mestre", level: 7, page: 19, health: 2, power: 1, perception: 0, speed: 0, corruption: 0, attributes: 3, languages: 1, professions: 0, magic: 1, talents: ["Homunculus"] },
  { path: "Alchemist", tier: "mestre", level: 10, page: 19, health: 2, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 1, talents: ["Master Alchemist"] },
  { path: "Blackguard", tier: "mestre", level: 7, page: 19, health: 5, power: 0, perception: 0, speed: 0, corruption: 1, attributes: 3, languages: 1, professions: 0, magic: 0, talents: ["Darksight", "Mantle of Dread"] },
  { path: "Blackguard", tier: "mestre", level: 10, page: 19, health: 5, power: 0, perception: 0, speed: 0, corruption: 1, attributes: 0, languages: 0, professions: 0, magic: 0, talents: ["Soul-Stealing Weapon"] },
  { path: "Corsair", tier: "mestre", level: 7, page: 20, health: 4, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 3, languages: 1, professions: 0, magic: 0, talents: ["Agile", "Derring-Do"] },
  { path: "Corsair", tier: "mestre", level: 10, page: 20, health: 4, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 0, talents: ["Battle Daring"] },
  { path: "Demonologist", tier: "mestre", level: 7, page: 20, health: 10, power: 1, perception: 0, speed: 0, corruption: 1, attributes: 3, languages: 1, professions: 0, magic: 1, talents: ["Demon-Bound"] },
  { path: "Demonologist", tier: "mestre", level: 10, page: 20, health: 0, power: 0, perception: 0, speed: 0, corruption: 1, attributes: 0, languages: 0, professions: 0, magic: 1, talents: ["Accustomed to Horror", "Demonic Compulsion"] },
  { path: "Entropist", tier: "mestre", level: 7, page: 21, health: 2, power: 1, perception: 0, speed: 0, corruption: 0, attributes: 3, languages: 1, professions: 0, magic: 1, talents: ["Speed to the Grave"] },
  { path: "Entropist", tier: "mestre", level: 10, page: 21, health: 2, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 1, talents: ["Deathly Presence"] },
  { path: "Martial Artist", tier: "mestre", level: 7, page: 21, health: 5, power: 0, perception: 0, speed: 2, corruption: 0, attributes: 3, languages: 0, professions: 0, magic: 0, talents: ["Danger Sense", "Fists of Fury", "Martial Arts"] },
  { path: "Martial Artist", tier: "mestre", level: 10, page: 21, health: 5, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 0, talents: ["Martial Arts"] },
  { path: "Medium", tier: "mestre", level: 7, page: 21, health: 2, power: 1, perception: 0, speed: 0, corruption: 0, attributes: 3, languages: 1, professions: 0, magic: 1, talents: ["Unruly Spirits"] },
  { path: "Medium", tier: "mestre", level: 10, page: 22, health: 2, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 1, talents: ["Secrets of the Spirit World"] },
  { path: "Mind Bender", tier: "mestre", level: 7, page: 22, health: 2, power: 1, perception: 0, speed: 0, corruption: 0, attributes: 3, languages: 1, professions: 0, magic: 1, talents: ["Invade Thoughts"] },
  { path: "Mind Bender", tier: "mestre", level: 10, page: 22, health: 2, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 1, talents: ["Rend Mind"] },
  { path: "Psychokinetic", tier: "mestre", level: 7, page: 22, health: 3, power: 1, perception: 0, speed: 0, corruption: 0, attributes: 3, languages: 0, professions: 0, magic: 1, talents: ["Telekinetic Armor"] },
  { path: "Psychokinetic", tier: "mestre", level: 10, page: 22, health: 3, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 1, talents: ["Telekinetic Bulwark"] },
  { path: "Reaver", tier: "mestre", level: 7, page: 23, health: 6, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 3, languages: 0, professions: 0, magic: 0, talents: ["Fearless", "Savagery"] },
  { path: "Reaver", tier: "mestre", level: 10, page: 23, health: 6, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 0, talents: ["Brutality"] },
  { path: "Sapper", tier: "mestre", level: 7, page: 23, health: 3, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 3, languages: 1, professions: 0, magic: 0, talents: ["Bomb Maker", "Tool Mastery"] },
  { path: "Sapper", tier: "mestre", level: 10, page: 23, health: 3, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 0, talents: ["Bomb Mastery"] },
  { path: "Seeker", tier: "mestre", level: 7, page: 23, health: 3, power: 1, perception: 0, speed: 0, corruption: 0, attributes: 3, languages: 0, professions: 0, magic: 1, talents: ["Anticipate Failure", "Mental Might"] },
  { path: "Seeker", tier: "mestre", level: 10, page: 23, health: 3, power: 0, perception: 0, speed: 0, corruption: 0, attributes: 0, languages: 0, professions: 0, magic: 0, talents: ["Enlightened Focus", "Swift Focus"] },
];
