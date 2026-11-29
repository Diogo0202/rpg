import type { CyberwareEntry, GrantCase, SheetField } from "./sheet-template.ts";

// Cyberpunk RED (livro básico v1.2x). Só nomes e números, sem texto do livro. A pasta de referência local
// tem apenas links para os PDFs, então todo número aqui foi lançado de memória do livro e precisa ser
// conferido pelo Mestre ("conferir no livro" em docs/CYBERPUNK_RED_CRIACAO_GUIADA.md).
// Copiado byte a byte para mobile/src/lib/cpr-creation-data.ts.

export const CPR_LABEL = "Cyberpunk RED";

/** [id, rótulo] dos 10 atributos (STATs). */
export const CPR_STATS: Array<[string, string]> = [
  ["int", "Inteligência (INT)"], ["ref", "Reflexos (REF)"], ["des", "Destreza (DES)"], ["tec", "Técnica (TEC)"],
  ["fri", "Frieza (FRI)"], ["von", "Vontade (VON)"], ["sor", "Sorte (SOR)"], ["mov", "Movimento (MOV)"],
  ["cor", "Corpo (COR)"], ["emp", "Empatia (EMP)"],
];

/** Pacote Completo: 62 pontos de atributo, cada um de 2 a 8. */
export const CPR_STAT_POINTS = 62;
export const CPR_STAT_LIMITS: [number, number] = [2, 8];
/** Pacote Completo: 86 pontos de perícia, nível 0 a 6; perícias básicas começam em 2. */
export const CPR_SKILL_POINTS = 86;
export const CPR_SKILL_MAX = 6;
export const CPR_BASIC_SKILL_MIN = 2;
/** Eurodólares do Pacote Completo para armas, armadura, equipamento, moda e implantes. */
export const CPR_STARTING_MONEY = 2550;

export type CprSkill = { id: string; label: string; stat: string; group: string; basic?: boolean; cost?: 2 };

export const CPR_SKILLS: CprSkill[] = [
  { id: "concentracao", label: "Concentração", stat: "von", group: "Percepção", basic: true },
  { id: "ocultar_revelar", label: "Ocultar/Revelar Objeto", stat: "int", group: "Percepção" },
  { id: "leitura_labial", label: "Leitura Labial", stat: "int", group: "Percepção" },
  { id: "percepcao", label: "Percepção", stat: "int", group: "Percepção", basic: true },
  { id: "rastrear", label: "Rastrear", stat: "int", group: "Percepção" },
  { id: "atletismo", label: "Atletismo", stat: "des", group: "Corpo", basic: true },
  { id: "contorcionismo", label: "Contorcionismo", stat: "des", group: "Corpo" },
  { id: "danca", label: "Dança", stat: "des", group: "Corpo" },
  { id: "resistencia", label: "Resistência", stat: "von", group: "Corpo" },
  { id: "resistir_tortura", label: "Resistir a Tortura/Drogas", stat: "von", group: "Corpo" },
  { id: "furtividade", label: "Furtividade", stat: "des", group: "Corpo", basic: true },
  { id: "dirigir", label: "Dirigir Veículo Terrestre", stat: "ref", group: "Controle" },
  { id: "pilotar_aereo", label: "Pilotar Veículo Aéreo", stat: "ref", group: "Controle", cost: 2 },
  { id: "pilotar_maritimo", label: "Pilotar Veículo Marítimo", stat: "ref", group: "Controle" },
  { id: "montaria", label: "Montaria", stat: "ref", group: "Controle" },
  { id: "contabilidade", label: "Contabilidade", stat: "int", group: "Educação" },
  { id: "trato_animais", label: "Trato com Animais", stat: "int", group: "Educação" },
  { id: "burocracia", label: "Burocracia", stat: "int", group: "Educação" },
  { id: "negocios", label: "Negócios", stat: "int", group: "Educação" },
  { id: "composicao", label: "Composição", stat: "int", group: "Educação" },
  { id: "criminologia", label: "Criminologia", stat: "int", group: "Educação" },
  { id: "criptografia", label: "Criptografia", stat: "int", group: "Educação" },
  { id: "deducao", label: "Dedução", stat: "int", group: "Educação" },
  { id: "educacao", label: "Educação", stat: "int", group: "Educação", basic: true },
  { id: "apostas", label: "Apostas", stat: "int", group: "Educação" },
  { id: "idioma_girias", label: "Idioma (Gíria das Ruas)", stat: "int", group: "Educação", basic: true },
  { id: "idioma_extra", label: "Idioma (origem cultural)", stat: "int", group: "Educação" },
  { id: "pesquisa", label: "Pesquisa em Biblioteca", stat: "int", group: "Educação" },
  { id: "especialista_local", label: "Especialista Local (sua área)", stat: "int", group: "Educação", basic: true },
  { id: "ciencia", label: "Ciência", stat: "int", group: "Educação" },
  { id: "tatica", label: "Tática", stat: "int", group: "Educação" },
  { id: "sobrevivencia", label: "Sobrevivência na Natureza", stat: "int", group: "Educação" },
  { id: "briga", label: "Briga", stat: "des", group: "Luta", basic: true },
  { id: "esquiva", label: "Esquiva", stat: "des", group: "Luta", basic: true },
  { id: "artes_marciais", label: "Artes Marciais", stat: "des", group: "Luta", cost: 2 },
  { id: "armas_brancas", label: "Armas Brancas", stat: "des", group: "Luta" },
  { id: "atuacao", label: "Atuação", stat: "fri", group: "Performance" },
  { id: "tocar_instrumento", label: "Tocar Instrumento", stat: "tec", group: "Performance" },
  { id: "arquearia", label: "Arquearia", stat: "ref", group: "Armas de Longo Alcance" },
  { id: "tiro_automatico", label: "Tiro Automático", stat: "ref", group: "Armas de Longo Alcance", cost: 2 },
  { id: "armas_curtas", label: "Armas Curtas", stat: "ref", group: "Armas de Longo Alcance" },
  { id: "armas_pesadas", label: "Armas Pesadas", stat: "ref", group: "Armas de Longo Alcance", cost: 2 },
  { id: "armas_longas", label: "Armas Longas", stat: "ref", group: "Armas de Longo Alcance" },
  { id: "suborno", label: "Suborno", stat: "fri", group: "Social" },
  { id: "conversacao", label: "Conversação", stat: "emp", group: "Social", basic: true },
  { id: "percepcao_humana", label: "Percepção Humana", stat: "emp", group: "Social", basic: true },
  { id: "interrogatorio", label: "Interrogatório", stat: "fri", group: "Social" },
  { id: "persuasao", label: "Persuasão", stat: "fri", group: "Social", basic: true },
  { id: "aparencia", label: "Cuidados Pessoais", stat: "fri", group: "Social" },
  { id: "malandragem", label: "Malandragem", stat: "fri", group: "Social" },
  { id: "negociacao", label: "Negociação", stat: "fri", group: "Social" },
  { id: "estilo", label: "Guarda-Roupa e Estilo", stat: "fri", group: "Social" },
  { id: "tec_aereos", label: "Tecnologia de Veículos Aéreos", stat: "tec", group: "Técnica" },
  { id: "tec_basica", label: "Tecnologia Básica", stat: "tec", group: "Técnica" },
  { id: "cibertecnologia", label: "Cibertecnologia", stat: "tec", group: "Técnica" },
  { id: "demolicao", label: "Demolição", stat: "tec", group: "Técnica", cost: 2 },
  { id: "eletronica_seguranca", label: "Eletrônica/Segurança", stat: "tec", group: "Técnica", cost: 2 },
  { id: "primeiros_socorros", label: "Primeiros Socorros", stat: "tec", group: "Técnica", basic: true },
  { id: "falsificacao", label: "Falsificação", stat: "tec", group: "Técnica" },
  { id: "tec_terrestres", label: "Tecnologia de Veículos Terrestres", stat: "tec", group: "Técnica" },
  { id: "pintura_escultura", label: "Pintura/Desenho/Escultura", stat: "tec", group: "Técnica" },
  { id: "paramedico", label: "Paramédico", stat: "tec", group: "Técnica", cost: 2 },
  { id: "fotografia", label: "Fotografia/Filmagem", stat: "tec", group: "Técnica" },
  { id: "arrombamento", label: "Arrombamento", stat: "tec", group: "Técnica" },
  { id: "punga", label: "Punga", stat: "tec", group: "Técnica" },
  { id: "tec_maritimos", label: "Tecnologia de Veículos Marítimos", stat: "tec", group: "Técnica" },
  { id: "armeiro", label: "Armeiro", stat: "tec", group: "Técnica" },
];

export const CPR_SKILL_WEIGHTS: Record<string, number> = Object.fromEntries(CPR_SKILLS.map((skill) => [skill.id, skill.cost ?? 1]));

/** Papel e habilidade de papel; todo papel começa no posto 4. */
export const CPR_ROLES: Array<[string, string]> = [
  ["Roqueiro", "Impacto Carismático"], ["Solo", "Percepção de Combate"], ["Netrunner", "Interface"],
  ["Tec", "Criador"], ["Medtec", "Medicina"], ["Mídia", "Credibilidade"], ["Executivo", "Trabalho em Equipe"],
  ["Policial", "Reforço"], ["Fixer", "Operador"], ["Nômade", "Moto"],
];
export const CPR_ROLE_NAMES = CPR_ROLES.map(([role]) => role);
export const CPR_ROLE_RANK = 4;

const implant = (name: string, category: CyberwareEntry["category"], install: CyberwareEntry["install"], humanity_loss: number, dice: string, cost: number,
  extra: Partial<Pick<CyberwareEntry, "requires" | "slots" | "slot_cost">> = {}): CyberwareEntry => ({ name, category, install, humanity_loss, dice, cost, ...extra });

/**
 * Catálogo do livro básico (pp. 358-367), conferido pelo Manual de Implantes da mesa. Perda de Humanidade na criação
 * usa o valor fixo do livro (2d6 = 7, 1d6 = 3, 1d6/2 = 2, 4d6 = 14). Fundações: Conector Neural (5 espaços),
 * Ciberolho (3), Kit de Ciberaudição (3), Ciberbraço (4), Ciberperna (3). Os chips exigem Soquete de Chipware e
 * não ocupam espaço (slot_cost 0); o soquete também não ocupa espaço do Conector Neural. Itens fora do Manual
 * (moda, Gravador de Braindance, Reforço Olfativo e alguns de áudio e corpo) continuam a conferir no livro.
 */
export const CPR_CYBERWARE: CyberwareEntry[] = [
  implant("Biomonitor", "moda", "shopping", 0, "0", 100),
  implant("Pele Química", "moda", "shopping", 0, "0", 100),
  implant("Fio EMP", "moda", "shopping", 0, "0", 10),
  implant("Tatuagem de Luz", "moda", "shopping", 0, "0", 100),
  implant("Lentes Cromáticas", "moda", "shopping", 0, "0", 100),
  implant("Relógio de Pele", "moda", "shopping", 0, "0", 100),
  implant("Cabelo Tecnológico", "moda", "shopping", 0, "0", 100),
  implant("Conector Neural", "neural", "clinica", 7, "2d6", 500, { slots: 5 }),
  implant("Gravador de Braindance", "neural", "clinica", 7, "2d6", 500, { requires: "Conector Neural" }),
  implant("Soquete de Chipware", "neural", "clinica", 7, "2d6", 500, { requires: "Conector Neural", slot_cost: 0, slots: 1 }),
  implant("Plugues de Interface", "neural", "clinica", 7, "2d6", 500, { requires: "Conector Neural" }),
  implant("Kerenzikov", "neural", "clinica", 14, "4d6", 500, { requires: "Conector Neural" }),
  implant("Sandevistan", "neural", "clinica", 7, "2d6", 500, { requires: "Conector Neural" }),
  implant("Analisador Químico", "neural", "clinica", 3, "1d6", 500, { requires: "Soquete de Chipware", slot_cost: 0 }),
  implant("Chip de Memória", "neural", "clinica", 0, "0", 10, { requires: "Soquete de Chipware", slot_cost: 0 }),
  implant("Reforço Olfativo", "neural", "clinica", 7, "2d6", 100, { requires: "Soquete de Chipware", slot_cost: 0 }),
  implant("Editor de Dor", "neural", "clinica", 14, "4d6", 1000, { requires: "Soquete de Chipware", slot_cost: 0 }),
  implant("Chip de Perícia", "neural", "clinica", 7, "2d6", 500, { requires: "Soquete de Chipware", slot_cost: 0 }),
  implant("Chip de Perícia ×2", "neural", "clinica", 7, "2d6", 1000, { requires: "Soquete de Chipware", slot_cost: 0 }),
  implant("Reforço Tátil", "neural", "clinica", 7, "2d6", 100, { requires: "Soquete de Chipware", slot_cost: 0 }),
  implant("Ciberolho", "optico", "clinica", 7, "2d6", 100, { slots: 3 }),
  implant("Antiofuscamento", "optico", "shopping", 2, "1d6/2", 100, { requires: "Ciberolho" }),
  implant("Chyron", "optico", "shopping", 2, "1d6/2", 100, { requires: "Ciberolho" }),
  implant("Troca de Cor", "optico", "clinica", 2, "1d6/2", 100, { requires: "Ciberolho" }),
  // Ocupa os 3 espaços do olho (Guia de Implantes, p. 360).
  implant("Lançador de Dardos", "optico", "clinica", 2, "1d6/2", 500, { requires: "Ciberolho", slot_cost: 3 }),
  implant("Aprimoramento de Imagem", "optico", "shopping", 3, "1d6", 500, { requires: "Ciberolho" }),
  implant("Visão Noturna/IV/UV", "optico", "clinica", 3, "1d6", 500, { requires: "Ciberolho", slot_cost: 2 }),
  implant("MicroÓptica", "optico", "clinica", 2, "1d6/2", 100, { requires: "Ciberolho" }),
  implant("MicroVídeo", "optico", "clinica", 2, "1d6/2", 500, { requires: "Ciberolho" }),
  implant("Detector de Radiação", "optico", "clinica", 3, "1d6", 1000, { requires: "Ciberolho" }),
  implant("Mira Telescópica", "optico", "clinica", 3, "1d6", 500, { requires: "Ciberolho" }),
  implant("TeleÓptica", "optico", "clinica", 3, "1d6", 500, { requires: "Ciberolho" }),
  implant("Virtualidade", "optico", "shopping", 2, "1d6/2", 100, { requires: "Ciberolho" }),
  implant("Kit de Ciberaudição", "audio", "clinica", 7, "2d6", 500, { slots: 3 }),
  implant("Audição Amplificada", "audio", "clinica", 3, "1d6", 100, { requires: "Kit de Ciberaudição" }),
  implant("Gravador de Áudio", "audio", "clinica", 2, "1d6/2", 100, { requires: "Kit de Ciberaudição" }),
  implant("Detector de Escutas", "audio", "clinica", 2, "1d6/2", 100, { requires: "Kit de Ciberaudição" }),
  implant("Rastreador Teleguiado", "audio", "clinica", 2, "1d6/2", 100, { requires: "Kit de Ciberaudição" }),
  implant("Agente Interno", "audio", "shopping", 3, "1d6", 100, { requires: "Kit de Ciberaudição" }),
  implant("Amortecedor de Nível", "audio", "clinica", 2, "1d6/2", 100, { requires: "Kit de Ciberaudição" }),
  implant("Comunicador de Rádio", "audio", "clinica", 2, "1d6/2", 100, { requires: "Kit de Ciberaudição" }),
  implant("Scanner de Rádio/Música", "audio", "clinica", 2, "1d6/2", 50, { requires: "Kit de Ciberaudição" }),
  implant("Detector de Radar", "audio", "clinica", 2, "1d6/2", 500, { requires: "Kit de Ciberaudição" }),
  implant("Embaralhador/Desembaralhador", "audio", "clinica", 2, "1d6/2", 100, { requires: "Kit de Ciberaudição" }),
  implant("Analisador de Estresse Vocal", "audio", "clinica", 3, "1d6", 500, { requires: "Kit de Ciberaudição" }),
  implant("AudioVox", "interno", "clinica", 3, "1d6", 500),
  implant("Implante Contraceptivo", "interno", "shopping", 0, "0", 10),
  implant("Anticorpos Aprimorados", "interno", "shopping", 2, "1d6/2", 500),
  implant("Cibercobra", "interno", "hospital", 14, "4d6", 1000),
  implant("Guelras", "interno", "hospital", 7, "2d6", 1000),
  // Each one supports one level of Linear Frame: Sigma needs 1, Beta needs 2 (Guia de Implantes, p. 367).
  implant("Músculo Enxertado e Ossos Reforçados", "interno", "hospital", 14, "4d6", 1000, { slots: 1 }),
  implant("Suprimento de Ar Independente", "interno", "hospital", 2, "1d6/2", 1000),
  implant("Implante de Prazer", "interno", "clinica", 7, "2d6", 100),
  implant("Filtros Nasais", "interno", "clinica", 2, "1d6/2", 100),
  implant("Implante de Radar/Sonar", "interno", "clinica", 7, "2d6", 1000),
  implant("Fixadores de Toxinas", "interno", "clinica", 2, "1d6/2", 100),
  implant("Vampiras", "interno", "clinica", 14, "4d6", 500),
  // Exige Conector Neural e ocupa um espaço dele (livro p. 366).
  implant("Aderência Subdérmica", "externo", "clinica", 3, "1d6", 100, { requires: "Conector Neural" }),
  implant("Coldre Oculto", "externo", "hospital", 7, "2d6", 500),
  implant("Trama Cutânea", "externo", "hospital", 7, "2d6", 500),
  implant("Armadura Subdérmica", "externo", "hospital", 14, "4d6", 1000),
  implant("Bolso Subdérmico", "externo", "clinica", 3, "1d6", 100),
  implant("Ciberbraço", "membros", "hospital", 7, "2d6", 500, { slots: 4 }),
  implant("Ciberperna", "membros", "hospital", 7, "2d6", 500, { slots: 3 }),
  implant("Soco Inglês Embutido", "membros", "clinica", 3, "1d6", 100, { requires: "Ciberbraço" }),
  implant("Ciberdeck no Braço", "membros", "clinica", 3, "1d6", 500, { requires: "Ciberbraço", slot_cost: 3 }),
  implant("Mão Gancho", "membros", "clinica", 3, "1d6", 100, { requires: "Ciberbraço" }),
  implant("Lança-Granadas Retrátil", "membros", "clinica", 7, "2d6", 500, { requires: "Ciberbraço", slot_cost: 2 }),
  implant("Arma Branca Retrátil", "membros", "clinica", 7, "2d6", 500, { requires: "Ciberbraço", slot_cost: 2 }),
  implant("Escudo Retrátil", "membros", "clinica", 7, "2d6", 500, { requires: "Ciberbraço", slot_cost: 3 }),
  implant("Arma de Fogo Retrátil", "membros", "clinica", 7, "2d6", 500, { requires: "Ciberbraço", slot_cost: 2 }),
  implant("Encaixe de Troca Rápida", "membros", "clinica", 3, "1d6", 100, { requires: "Ciberbraço" }),
  implant("Rasgadores", "membros", "clinica", 3, "1d6", 500, { requires: "Ciberbraço" }),
  implant("Arranhadores", "membros", "shopping", 2, "1d6/2", 100, { requires: "Ciberbraço" }),
  implant("Fatiador", "membros", "clinica", 7, "2d6", 500, { requires: "Ciberbraço" }),
  // 2 espaços do braço (Guia de Implantes, p. 366).
  implant("Escâner Técnico", "membros", "clinica", 7, "2d6", 500, { requires: "Ciberbraço", slot_cost: 2 }),
  // Exige Ciberbraço ou Ciberperna; o modelo não confere "ou", então fica sem requisito.
  implant("Blindagem Reforçada", "membros", "clinica", 3, "1d6", 1000),
  implant("Mão-Ferramenta", "membros", "clinica", 3, "1d6", 100, { requires: "Ciberbraço" }),
  implant("Wolvers", "membros", "clinica", 7, "2d6", 500, { requires: "Ciberbraço" }),
  implant("Pé Aderente", "membros", "clinica", 3, "1d6", 100, { requires: "Ciberperna" }),
  implant("Propulsor de Salto", "membros", "clinica", 3, "1d6", 500, { requires: "Ciberperna" }),
  implant("Pé Patins", "membros", "clinica", 3, "1d6", 500, { requires: "Ciberperna" }),
  implant("Pé Garra", "membros", "clinica", 3, "1d6", 500, { requires: "Ciberperna" }),
  implant("Pé Palmado", "membros", "clinica", 3, "1d6", 500, { requires: "Ciberperna" }),
  implant("Suporte de Ombro Artificial", "borgware", "hospital", 14, "4d6", 1000),
  // Sigma: COR 12, exige COR 6. Beta: COR 14, exige COR 8 (Manual de Implantes, p. 20).
  implant("Estrutura Linear Sigma", "borgware", "hospital", 14, "4d6", 1000, { requires: "Músculo Enxertado e Ossos Reforçados", slot_cost: 1 }),
  implant("Estrutura Linear Beta", "borgware", "hospital", 14, "4d6", 5000, { requires: "Músculo Enxertado e Ossos Reforçados", slot_cost: 2 }),
  implant("Suporte MultiÓptico", "borgware", "hospital", 7, "2d6", 1000, { slots: 5 }),
  implant("Matriz de Sensores", "borgware", "hospital", 14, "4d6", 1000, { slots: 5 }),
];

/**
 * Implantes do pacote inicial de cada papel (método Streetrat). No Pacote Completo aparecem como sugestão.
 * Conferir no livro.
 */
export const CPR_ROLE_CYBERWARE: Record<string, string[]> = {
  Roqueiro: ["Kit de Ciberaudição", "Gravador de Áudio", "Cabelo Tecnológico", "Pele Química"],
  Solo: ["Conector Neural", "Sandevistan", "Biomonitor"],
  Netrunner: ["Conector Neural", "Plugues de Interface", "Tatuagem de Luz"],
  Tec: ["Ciberolho", "MicroÓptica", "Ciberbraço", "Mão-Ferramenta"],
  Medtec: ["Biomonitor", "Filtros Nasais", "Ciberolho", "MicroÓptica"],
  "Mídia": ["Kit de Ciberaudição", "Gravador de Áudio", "Ciberolho", "MicroVídeo"],
  Executivo: ["Biomonitor", "Kit de Ciberaudição", "Analisador de Estresse Vocal"],
  Policial: ["Kit de Ciberaudição", "Comunicador de Rádio", "Ciberolho", "Mira Telescópica"],
  Fixer: ["Kit de Ciberaudição", "Analisador de Estresse Vocal", "Bolso Subdérmico"],
  "Nômade": ["Conector Neural", "Plugues de Interface", "Filtros Nasais"],
};

export type CprVehicle = { name: string; kind: string; sdp: number; seats: number; speed_combat: number; speed_narrative: number; cost: number };

/**
 * Chassis do livro básico (pp. 189-192), conferidos pelo Manual de Veículos da mesa: SDP, assentos, MOV em combate,
 * velocidade narrativa em km/h e preço. Iate cabinado, Iate e Aerozep cobram e acomodam por quarto; aqui, um quarto.
 */
export const CPR_VEHICLES: CprVehicle[] = [
  { name: "Moto", kind: "terrestre", sdp: 35, seats: 2, speed_combat: 20, speed_narrative: 161, cost: 20000 },
  { name: "Supermoto", kind: "terrestre", sdp: 35, seats: 2, speed_combat: 60, speed_narrative: 483, cost: 100000 },
  { name: "Carro compacto", kind: "terrestre", sdp: 50, seats: 4, speed_combat: 20, speed_narrative: 161, cost: 30000 },
  { name: "Carro de alto desempenho", kind: "terrestre", sdp: 50, seats: 4, speed_combat: 40, speed_narrative: 322, cost: 50000 },
  { name: "Supercarro", kind: "terrestre", sdp: 50, seats: 2, speed_combat: 60, speed_narrative: 483, cost: 100000 },
  { name: "Jet ski", kind: "marítimo", sdp: 35, seats: 2, speed_combat: 20, speed_narrative: 97, cost: 20000 },
  { name: "Lancha", kind: "marítimo", sdp: 50, seats: 4, speed_combat: 20, speed_narrative: 97, cost: 30000 },
  { name: "Iate cabinado (1 quarto)", kind: "marítimo", sdp: 60, seats: 2, speed_combat: 10, speed_narrative: 24, cost: 30000 },
  { name: "Iate (1 quarto)", kind: "marítimo", sdp: 100, seats: 4, speed_combat: 10, speed_narrative: 24, cost: 50000 },
  { name: "Girocóptero", kind: "aéreo", sdp: 35, seats: 2, speed_combat: 20, speed_narrative: 161, cost: 20000 },
  { name: "Helicóptero", kind: "aéreo", sdp: 60, seats: 4, speed_combat: 40, speed_narrative: 322, cost: 40000 },
  { name: "Aerodino AV-4", kind: "aéreo", sdp: 100, seats: 6, speed_combat: 40, speed_narrative: 322, cost: 50000 },
  { name: "Superaerodino AV-9", kind: "aéreo", sdp: 60, seats: 2, speed_combat: 60, speed_narrative: 483, cost: 100000 },
  { name: "Aerozep (1 quarto)", kind: "aéreo", sdp: 100, seats: 2, speed_combat: 20, speed_narrative: 161, cost: 30000 },
];

/**
 * Upgrades de veículo do livro (pp. 163-165) com o posto mínimo de Moto. O livro só dá categoria de preço
 * (Muito Caro no posto 1, Luxo nos demais); os eurodólares abaixo são a regra da casa do Manual de Veículos.
 */
export const CPR_VEHICLE_UPGRADES: Array<[string, number]> = [
  ["Chassi blindado (SP13, Moto 5)", 5000], ["Vidro à prova de balas (15 HP por janela, Moto 1)", 1000],
  ["Central de comunicações (Moto 1)", 500], ["NOS (1 tanque, Moto 1)", 1000], ["Lança-chamas embutido (Moto 1)", 5000],
  ["Metralhadora embutida (Moto 1)", 5000], ["Assentos extras (+2, Moto 1)", 1000], ["Segurança (DV17, Moto 5)", 5000],
  ["Contrabando (Moto 1)", 1000], ["Chassi pesado (+20 SDP, Moto 1)", 5000], ["Lança-foguetes (exige chassi pesado, Moto 5)", 10000],
  ["Montagem de arma pesada (exige chassi pesado, Moto 5)", 5000], ["Arma corpo a corpo embutida (Moto 1)", 1000],
  ["Hover (terrestre, Moto 5)", 5000], ["Motor de AV-4 (terrestre, Moto 7)", 10000], ["Arado de combate (Moto 1)", 1000],
  ["Integração de Plugues de Interface (moto, Moto 5)", 1000], ["Faixa de pregos (carro, Moto 1)", 500],
  ["Acomodação (por quarto, Moto 1)", 5000],
];

/** Veículo que a Moto do Nômade dá no posto 4. A tabela de Moto (pp. 161-162) ainda está a conferir. */
export const CPR_NOMAD_VEHICLE = "Carro compacto";

export type CprInventoryRow = { name: string; category: "vehicle"; notes: string; custom_values: Record<string, number> };

/** Maps a catalog vehicle to the custom_values ids used by vehicle inventory items. */
export function cprVehicleCustomValues(vehicle: CprVehicle): Record<string, number> {
  return {
    cp_sdp: vehicle.sdp, cp_sdp_max: vehicle.sdp, cp_assentos: vehicle.seats,
    cp_vel_combate: vehicle.speed_combat, cp_vel_narrativa: vehicle.speed_narrative, cp_custo_eb: vehicle.cost,
  };
}

/** Inventory rows a new Cyberpunk RED sheet starts with (the Nomad's Moto vehicle); empty for other roles and systems. */
export function cprStartingInventory(systemKey: string | null | undefined, values: Record<string, unknown>): CprInventoryRow[] {
  if (!systemKey?.startsWith("cyberpunk-red") || values?.papel !== "Nômade") return [];
  const vehicle = CPR_VEHICLES.find((item) => item.name === CPR_NOMAD_VEHICLE);
  if (!vehicle) return [];
  return [{ name: vehicle.name, category: "vehicle", notes: `Veículo ${vehicle.kind}.`, custom_values: cprVehicleCustomValues(vehicle) }];
}

/** Campos extras de item de inventário para veículos (custom_values). Só aparecem em itens da categoria vehicle. */
export const CPR_INVENTORY_SCHEMA: SheetField[] = [
  { id: "cp_sdp", label: "SDP atual", kind: "number", required: false, options: [], expression: null, min: 0, max: 1000 },
  { id: "cp_sdp_max", label: "SDP máximo", kind: "number", required: false, options: [], expression: null, min: 0, max: 1000 },
  { id: "cp_assentos", label: "Assentos", kind: "number", required: false, options: [], expression: null, min: 0, max: 50 },
  { id: "cp_vel_combate", label: "MOV em combate", kind: "number", required: false, options: [], expression: null, min: 0, max: 100 },
  { id: "cp_vel_narrativa", label: "Velocidade narrativa (km/h)", kind: "number", required: false, options: [], expression: null, min: 0, max: 2000 },
  { id: "cp_custo_eb", label: "Preço (eb)", kind: "number", required: false, options: [], expression: null, min: 0, max: 1000000 },
  { id: "cp_melhorias", label: "Melhorias", kind: "collection", required: false, options: [], expression: null, max_items: 20, max_length: 160 },
];
export const CPR_VEHICLE_FIELD_IDS = CPR_INVENTORY_SCHEMA.map((field) => field.id);

/**
 * Streetrat: tabela de atributos de cada papel, 10 linhas na ordem INT REF DES TEC FRI VON SOR MOV COR EMP.
 * O jogador rola 1d10 e copia a linha inteira. Fonte: livro básico v1.22, pp. 74-78.
 */
export const CPR_STREETRAT_STAT_ROWS: Record<string, number[][]> = {
  Roqueiro: [[7,6,6,5,6,8,7,7,3,8],[3,7,7,7,7,6,7,7,5,8],[4,5,7,7,6,6,7,7,5,8],[4,5,7,7,6,8,7,6,3,8],[3,7,7,7,6,8,6,5,4,7],[5,6,7,5,7,8,5,7,3,7],[5,6,6,7,7,8,7,6,3,6],[5,7,7,5,6,6,6,6,4,8],[3,5,5,6,7,8,7,5,5,7],[4,5,6,5,8,8,7,6,4,7]],
  Solo: [[6,7,7,3,8,6,5,5,6,5],[7,8,6,3,6,6,7,5,6,6],[5,8,7,4,7,7,6,7,8,5],[5,8,6,4,6,7,6,5,7,6],[6,6,7,5,7,6,7,6,8,4],[7,7,6,5,7,6,6,7,7,5],[7,7,6,5,6,7,7,6,6,6],[7,8,7,5,6,6,5,6,8,4],[7,7,6,4,6,6,6,5,6,5],[6,6,8,5,6,6,5,6,6,5]],
  Netrunner: [[5,8,7,7,7,4,8,7,7,4],[5,6,7,5,8,3,8,7,5,5],[5,6,8,6,6,4,7,6,7,4],[5,7,7,7,7,5,8,6,5,5],[5,8,8,5,7,3,7,5,5,6],[6,6,6,7,8,4,7,7,6,6],[6,6,6,7,6,5,7,7,7,6],[5,7,8,6,8,4,8,5,7,4],[7,6,7,7,6,3,6,5,6,5],[7,8,6,6,6,4,7,7,5,6]],
  Tec: [[6,7,7,8,4,4,5,5,7,6],[7,6,6,7,5,3,7,7,5,5],[8,6,5,7,5,4,7,7,5,7],[7,8,7,8,4,4,6,5,6,7],[6,6,7,6,4,3,7,7,6,6],[8,7,5,6,3,3,7,6,6,7],[8,6,7,8,4,4,7,6,7,6],[8,8,7,8,5,4,6,5,6,6],[6,6,7,8,3,3,5,7,7,7],[8,8,5,6,4,4,6,5,6,6]],
  Medtec: [[7,5,6,7,5,3,8,5,5,7],[6,7,7,7,4,4,6,7,7,7],[6,5,5,8,5,3,8,5,7,8],[8,7,6,8,3,5,6,6,5,7],[6,7,5,7,5,5,8,7,6,8],[8,5,5,8,5,5,6,6,5,6],[8,6,5,8,5,4,8,5,7,7],[6,5,7,7,3,5,8,5,5,8],[6,6,7,7,5,4,6,6,5,6],[8,7,6,6,3,4,8,7,6,7]],
  "Mídia": [[6,6,5,5,8,7,5,7,5,7],[8,7,7,3,6,6,6,5,6,8],[6,7,7,5,6,8,5,5,5,7],[6,5,7,5,6,7,5,5,6,6],[6,6,7,4,8,7,6,7,5,8],[7,5,5,4,8,7,6,7,5,8],[8,5,6,3,7,6,6,5,6,7],[6,5,6,5,6,8,6,6,7,8],[7,7,5,4,6,7,6,5,6,7],[7,6,6,3,7,6,7,6,7,6]],
  Executivo: [[8,5,5,3,8,6,6,5,5,7],[8,6,6,4,7,6,7,7,5,7],[8,7,6,3,8,6,7,6,4,5],[8,5,7,5,6,5,6,5,5,7],[7,7,6,5,8,5,7,7,5,6],[5,7,7,3,6,7,6,5,5,7],[6,6,7,5,8,7,6,7,4,6],[6,7,7,3,7,5,7,5,5,7],[7,6,7,5,7,5,7,6,5,5],[7,7,5,5,8,6,6,7,4,7]],
  Policial: [[5,6,7,5,7,8,5,6,5,6],[6,6,6,5,6,8,5,7,5,5],[5,7,7,7,6,7,5,5,7,6],[6,6,7,6,6,8,5,7,7,6],[6,6,7,6,7,7,6,5,5,6],[7,6,5,5,7,8,5,6,7,4],[7,8,7,5,6,8,7,6,5,4],[5,6,6,5,6,8,5,7,6,4],[7,7,5,5,7,7,6,5,5,6],[6,6,5,6,8,7,5,7,6,6]],
  Fixer: [[8,5,7,4,6,5,8,5,5,8],[8,5,5,5,6,7,8,7,5,7],[6,6,6,4,5,6,8,6,3,8],[7,7,5,5,7,6,7,7,5,8],[8,6,6,3,6,5,8,7,5,6],[8,7,5,5,6,7,7,5,3,6],[8,6,6,5,6,5,6,7,5,8],[6,6,7,4,7,6,7,7,4,7],[8,7,7,5,5,5,7,6,5,7],[6,5,6,5,5,6,8,6,4,7]],
  "Nômade": [[6,6,8,3,6,7,6,6,6,4],[5,7,6,5,8,8,8,7,5,4],[5,8,6,3,8,7,6,5,6,5],[5,8,7,4,8,6,7,7,7,5],[6,6,6,3,6,7,6,7,7,4],[7,6,8,4,6,7,6,5,6,5],[6,7,8,4,6,6,7,5,7,5],[5,7,8,3,8,6,7,5,5,5],[6,7,6,4,8,6,6,6,6,6],[5,6,7,4,7,8,7,7,7,4]],
};

/** Campo que guarda a linha de atributos rolada no Streetrat. */
export const CPR_STAT_ROW_FIELD = "linha_atributos";

/**
 * Streetrat: perícias de cada papel (13 básicas com os níveis do pacote mais 7 da profissão). Cada pacote fecha
 * 86 pontos com as perícias ×2. Ciência e Tocar Instrumento pedem uma especialidade (anote em Notas).
 * Fonte: livro básico v1.22, pp. 87-88.
 */
export const CPR_STREETRAT_SKILLS: Record<string, Record<string, number>> = {
  Roqueiro: { briga: 6, esquiva: 6, primeiros_socorros: 6, percepcao_humana: 6, especialista_local: 4, persuasao: 6,
    composicao: 6, armas_curtas: 6, armas_brancas: 6, aparencia: 4, tocar_instrumento: 6, malandragem: 6, estilo: 4 },
  Solo: { esquiva: 6, primeiros_socorros: 6, percepcao: 6,
    tiro_automatico: 6, armas_curtas: 6, interrogatorio: 6, armas_brancas: 6, resistir_tortura: 6, armas_longas: 6, tatica: 6 },
  Netrunner: { educacao: 6, esquiva: 6, furtividade: 6,
    tec_basica: 6, ocultar_revelar: 6, criptografia: 6, cibertecnologia: 6, eletronica_seguranca: 6, armas_curtas: 6, pesquisa: 6 },
  Tec: { educacao: 6, esquiva: 6, primeiros_socorros: 6,
    tec_basica: 6, cibertecnologia: 6, eletronica_seguranca: 6, tec_terrestres: 6, armas_longas: 6, ciencia: 6, armeiro: 6 },
  Medtec: { conversacao: 6, educacao: 6, esquiva: 6, percepcao_humana: 6,
    tec_basica: 6, cibertecnologia: 4, deducao: 6, paramedico: 6, resistir_tortura: 4, ciencia: 6, armas_longas: 6 },
  "Mídia": { conversacao: 6, esquiva: 6, percepcao_humana: 6, especialista_local: 6, percepcao: 6, persuasao: 6,
    suborno: 6, composicao: 6, deducao: 6, armas_curtas: 6, pesquisa: 4, leitura_labial: 4, fotografia: 4 },
  Policial: { briga: 6, conversacao: 6, esquiva: 6,
    tiro_automatico: 6, criminologia: 6, deducao: 6, armas_curtas: 6, interrogatorio: 6, armas_longas: 6, rastrear: 6 },
  Executivo: { conversacao: 6, educacao: 6, esquiva: 6, percepcao_humana: 6, persuasao: 6,
    contabilidade: 6, burocracia: 6, negocios: 6, deducao: 6, armas_curtas: 6, leitura_labial: 6, aparencia: 4 },
  Fixer: { conversacao: 6, esquiva: 6, percepcao_humana: 6, idioma_girias: 4, especialista_local: 6, persuasao: 4,
    suborno: 6, negocios: 6, falsificacao: 6, armas_curtas: 6, arrombamento: 4, malandragem: 6, negociacao: 6 },
  "Nômade": { briga: 6, esquiva: 6, primeiros_socorros: 6, percepcao: 4, furtividade: 6,
    trato_animais: 6, dirigir: 6, armas_curtas: 6, armas_brancas: 6, rastrear: 6, negociacao: 6, sobrevivencia: 6 },
};

/** Idioma da origem cultural: nível 4 de graça, fora dos 86 pontos (p. 91). */
export const CPR_ORIGIN_LANGUAGE = "idioma_extra";
export const CPR_ORIGIN_LANGUAGE_LEVEL = 4;
/** Perícias que entram nos 86 pontos do Pacote Completo. */
export const CPR_BUDGET_SKILL_IDS = CPR_SKILLS.map((skill) => skill.id).filter((id) => id !== CPR_ORIGIN_LANGUAGE);

/** Valor final de cada perícia num pacote Streetrat: básicas em 2, idioma de origem em 4, mais o pacote do papel. */
export function streetratSkillValues(role: string): Record<string, number> {
  const packageSkills = CPR_STREETRAT_SKILLS[role] ?? {};
  return Object.fromEntries(CPR_SKILLS.map((skill) => [skill.id, packageSkills[skill.id]
    ?? (skill.id === CPR_ORIGIN_LANGUAGE ? CPR_ORIGIN_LANGUAGE_LEVEL : skill.basic ? CPR_BASIC_SKILL_MIN : 0)]));
}

export const CPR_STREETRAT_FIELDS = [...CPR_STATS.map(([id]) => id), ...CPR_SKILLS.map((skill) => skill.id), "posto_papel"];

/** Base da regra Streetrat: básicas em 2, idioma de origem em 4 e posto 4; cada caso soma só o que muda. */
export const CPR_STREETRAT_BASE: Record<string, number> = {
  ...Object.fromEntries(CPR_SKILLS.filter((skill) => skill.basic).map((skill) => [skill.id, CPR_BASIC_SKILL_MIN])),
  [CPR_ORIGIN_LANGUAGE]: CPR_ORIGIN_LANGUAGE_LEVEL,
  posto_papel: CPR_ROLE_RANK,
};

const statLine = (row: number[]) => CPR_STATS.map(([id], index) => `${id.toUpperCase()} ${row[index]}`).join(" ");

/** Pacotes Streetrat: perícias acima da base, os implantes do papel e a escolha da linha de atributos. */
export const CPR_STREETRAT_CASES: GrantCase[] = CPR_ROLE_NAMES.map((role) => ({
  equals: role,
  add: Object.fromEntries(Object.entries(streetratSkillValues(role))
    .map(([id, value]) => [id, value - (CPR_STREETRAT_BASE[id] ?? 0)] as [string, number]).filter(([, delta]) => delta !== 0)),
  items: { implantes: CPR_ROLE_CYBERWARE[role] ?? [] },
  choices: [{
    field: CPR_STAT_ROW_FIELD, label: "Linha de atributos (role 1d10)",
    options: (CPR_STREETRAT_STAT_ROWS[role] ?? []).map((row, index) => ({
      label: `${index + 1}: ${statLine(row)}`,
      add: Object.fromEntries(CPR_STATS.map(([id], position) => [id, row[position]!])),
    })),
  }],
}));

export const CPR_STEP_HELP: Record<string, string> = {
  identity: "Escolha o papel. Ele define a habilidade de papel, que começa no posto 4, e os implantes sugeridos.",
  attributes: "Pacote Completo: distribua 62 pontos entre os 10 atributos, cada um de 2 a 8. No Streetrat os atributos vêm do pacote do papel. EMP × 10 é a Humanidade máxima.",
  skills: "Pacote Completo: gaste 86 pontos, nível 0 a 6. As perícias básicas começam em 2. Tiro Automático, Armas Pesadas, Artes Marciais, Pilotar Veículo Aéreo, Demolição, Eletrônica/Segurança e Paramédico custam 2 por nível.",
  traits: "Implantes: cada um custa Humanidade (média do dado) e eurodólares. Opções pedem a fundação (Conector Neural, Ciberolho, Ciberbraço…) e ocupam espaços dela. Crie implantes da mesa no formato Nome (PH 7, 500eb, categoria).",
  resources: "PV = 10 + 5 × (COR + VON) / 2, arredondado para cima. Ferido Gravemente na metade dos PV. Salvamento contra a Morte usa COR.",
  story: "Registre o caminho de vida: origem cultural, personalidade, amigos, inimigos e o objetivo do personagem.",
};
