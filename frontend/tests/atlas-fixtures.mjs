// Amostras montadas a partir dos tipos do RPG Atlas fb34a5b:
// sheetJson.ts, vampire-v5.ts (V5SheetData), hunter.ts (HunterSheetData) e OneRingSheet.tsx.

export const PORTRAIT = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQ==";

const v5Attributes = ["Força", "Destreza", "Vigor", "Carisma", "Manipulação", "Autocontrole", "Inteligência", "Raciocínio", "Determinação"];
const v5Skills = ["Atletismo", "Briga", "Condução", "Furtividade", "Ladroagem", "Ofícios", "Sobrevivência", "Armas Brancas", "Armas de Fogo",
  "Etiqueta", "Empatia", "Intimidação", "Liderança", "Manha", "Performance", "Persuasão", "Subterfúgio", "Trato com Animais",
  "Acadêmicos", "Ciência", "Consciência", "Finanças", "Investigação", "Medicina", "Ocultismo", "Percepção", "Tecnologia"];

export const v5Sheet = () => ({
  clan: "malkavian", predator: "siren", generation: 12, bloodPotency: 1, humanity: 6, hunger: 2, portraitUrl: PORTRAIT,
  attributes: { ...Object.fromEntries(v5Attributes.map((name) => [name, 2])), "Determinação": 3, "Autocontrole": 3, "Vigor": 4 },
  skills: { ...Object.fromEntries(v5Skills.map((name) => [name, 0])), "Ocultismo": 3, "Armas Brancas": 1 },
  disciplines: { "Auspícios": ["Sentidos Aguçados"], "Dominação": [], "Ofuscação": ["Capa das Sombras"] },
  advantages: [{ name: "Recursos", dots: 2 }], flaws: [{ name: "Inimigo", dots: 1 }],
  inventory: [
    { id: "faca", catalogId: "faca", source: "catalog", name: "Faca robusta", category: "arma", resources: 1, quantity: 1, damage: 1, specification: "Arma branca discreta." },
    { id: "custom-1", source: "custom", name: "Corvo", category: "animal", resources: 2, quantity: 1, specification: "Batedor.", animalProfile: { species: "Ave", strength: 1, dexterity: 3, stamina: 1, health: 3, speed: "Voo", attack: "Bico", traits: ["Atento"] } },
  ],
  equippedWeaponId: "faca", equippedArmorId: null,
  experienceHistory: [{ id: "xp-1", kind: "skill", currentDots: 1, targetDots: 2, cost: 6, recordedAt: 1 }],
  history: [{ id: "history-1-0", label: "Clã definido.", recordedAt: 1 }],
  temporaryModifiers: [{ id: "mod-a1", label: "Ferido", value: -1, scope: "all", enabled: true }, { id: "mod-a2", label: "Foco", value: 2, scope: "skills", enabled: false }],
  damage: { superficial: 2, aggravated: 1 },
});

export const hunterSheet = () => ({
  creed: "marcial", drive: "vingança", cell: "Lanterna", ambition: "Fechar o caso",
  attributes: { forca: 2, destreza: 3, vigor: 4, carisma: 1, manipulacao: 2, autocontrole: 3, inteligencia: 2, raciocinio: 2, determinacao: 3 },
  skills: { atletismo: 2, briga: 3, furtividade: 1, persuasao: 0, subterfugio: 0, empatia: 2, investigacao: 3, ocultismo: 1, tecnologia: 0 },
  health: 5, willpower: 4, desperation: 2, edges: "Arsenal improvisado", notes: "Sinais no porto",
});

export const oneRingSheet = () => ({
  portraitUrl: "", culture: "Hobbits do Condado", calling: "Guardião", shadowPath: "Desespero", community: "Companhia do Vau",
  attributes: { strength: 3, heart: 5, wits: 6 },
  skills: { awe: 1, athletics: 2, awareness: 3, hunting: 0, song: 2, travel: 1 },
  endurance: 21, hope: 9, shadow: 1, load: 8, notes: "Saímos de Bri.",
  magicIds: ["nome-verdadeiro", "selo-de-bronze"], magicFavoriteIds: ["selo-de-bronze"],
  temporaryModifiers: [{ id: "mod-z", label: "Auxílio", value: 1, scope: "attributes", enabled: true }],
});

export const envelope = (systemId, sheet, extra = {}) => ({
  format: "rpg-atlas-character-v1", version: 1, exportedAt: "2026-09-01T12:00:00.000Z", systemId,
  character: { name: "Mara Vale", concept: "Vigia", ...extra, sheet },
});

export const vault = () => ({
  format: "rpg-atlas-vault-v1", version: 1, exportedAt: "2026-09-01T12:00:00.000Z",
  records: [
    { systemId: "vampiro-v5", name: "Lívia", concept: "Noite", level: 3, tags: ["mesa"], campaignId: "42", createdAt: "2026-08-20T10:00:00.000Z", updatedAt: "2026-08-27T10:00:00.000Z", sheet: v5Sheet() },
    { systemId: "cacador-a-vinganca", name: "João", concept: "Investigador", sheet: hunterSheet() },
    { systemId: "o-um-anel", name: "Eldar", concept: "Jornada", sheet: oneRingSheet() },
  ],
});

export const legacyHunter = () => ({ format: "rpg-atlas-hunter-character-v1", character: { name: "Mara", concept: "Vigilante", sheetData: hunterSheet() } });
