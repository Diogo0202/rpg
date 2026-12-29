// Shadowlords Mini System 3ª Edição, de Horos e Rossi (Horoscope Zine), CC BY-NC-SA 4.0:
// https://creativecommons.org/licenses/by-nc-sa/4.0/deed.pt_BR
// Este arquivo é uma adaptação sob a mesma licença, sem fins comerciais. Traz só dados (nomes e
// números, com a página do manual); nenhum texto ou arte do livro foi copiado.

export const SHADOWLORDS_CREDIT = {
  title: "Shadowlords Mini System 3ª Edição",
  authors: "Horos e Rossi, Horoscope Zine",
  license: "CC BY-NC-SA 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by-nc-sa/4.0/deed.pt_BR",
  notice: "Adaptação não comercial de Shadowlords Mini System, de Horos e Rossi (Horoscope Zine), sob CC BY-NC-SA 4.0. O aplicativo traz apenas dados de jogo, sem o texto nem a arte do livro.",
};

/** pp. 20-21. */
export const SHADOWLORDS_ATTRIBUTES: Array<[string, string]> = [
  ["forca", "Força"], ["agilidade", "Agilidade"], ["saude", "Saúde"],
  ["inteligencia", "Inteligência"], ["sabedoria", "Sabedoria"], ["personalidade", "Personalidade"],
];

/** Tabela 1d66 da p. 49 (ordem alfabética do livro). */
export const SHADOWLORDS_SKILLS: string[] = [
  "Arremesso", "Ataque Duplo", "Caça", "Combate", "Conhecimento", "Construção",
  "Cura", "Diplomacia", "Erudição", "Escalada", "Exploração", "Feitiçaria",
  "Furtividade", "Herbalismo", "Idioma", "Intimidação", "Lábia", "Ladinagem",
  "Lei", "Liderança", "Luta", "Manha", "Montaria", "Navegação",
  "Negociação", "Observação", "Ocultismo", "Ofício", "Persuasão", "Pontaria",
  "Prontidão", "Rastreio", "Religião", "Resistência", "Sobrevivência", "Tradição",
];

/** Tabela 1d66 da p. 45: seis nomes por dezena, na ordem 11 a 66. */
export const SHADOWLORDS_NAMES: string[] = [
  "Abbados", "Ahmad", "Akesha", "Anush", "Arkhan", "Azor",
  "Barak", "Belemor", "Belmur", "Bhur", "Bjornir", "Burza",
  "Chung", "Cindar", "Cingal", "Darah", "Dashan", "Drunna",
  "Elfar", "Farid", "Gargaros", "Ghor", "Grun", "Gunna",
  "Hagla", "Helga", "Jannur", "Kheng", "Khuffa", "Lokkar",
  "Mazzur", "Mordum", "Nazrah", "Ostar", "Sadda", "Zakkor",
];

const occupation = (name: string, weapons: string[], first: string, second: string) => ({ name, weapons, skills: [first, second] as [string, string] });

/** p. 46, na ordem da tabela (11-12 a 65-66). */
export const SHADOWLORDS_OCCUPATIONS: Array<{ name: string; weapons: string[]; skills: [string, string] }> = [
  occupation("Bandido(a) de Cidadelas", ["Faca"], "Ladinagem", "Luta"),
  occupation("Arqueiro(a) de Muralhas", ["Arco Curto"], "Pontaria", "Prontidão"),
  occupation("Salteador(a) de Estradas", ["Besta"], "Furtividade", "Pontaria"),
  occupation("Sentinela de Portões", ["Lança"], "Combate", "Observação"),
  occupation("Guardião(ã) de Vilarejos", ["Dardo"], "Arremesso", "Intimidação"),
  occupation("Curandeiro(a) de Aldeias", [], "Cura", "Herbalismo"),
  occupation("Saqueador(a) de Tumbas", ["Porrete"], "Exploração", "Luta"),
  occupation("Caçador(a) de Bosques", ["Arco Longo"], "Caça", "Pontaria"),
  occupation("Sacerdote(isa) de Divindades", [], "Feitiçaria", "Religião"),
  occupation("Mercenário(a) de Escaramuças", ["Espada Curta"], "Ataque Duplo", "Combate"),
  occupation("Lenhador(a) de Florestas", ["Machado"], "Luta", "Ofício"),
  occupation("Andarilho(a) de Ermos", ["Faca"], "Luta", "Rastreio"),
  occupation("Adepto(a) de Cultos", [], "Feitiçaria", "Ocultismo"),
  occupation("Peregrino(a) de Templos", [], "Religião", "Sobrevivência"),
  occupation("Vidente de Profecias", [], "Feitiçaria", "Tradição"),
  occupation("Soldado(a) de Batalhas", ["Dardo", "Lança"], "Arremesso", "Combate"),
  occupation("Cavaleiro(a) de Ordens", ["Espada Longa"], "Combate", "Montaria"),
  occupation("Conjurador(a) de Feitiços", [], "Erudição", "Feitiçaria"),
];

const origin = (name: string, skills: string) => ({ name, skills: skills.split(", ") });

/** p. 47, na ordem da tabela (11-12 a 65-66). */
export const SHADOWLORDS_ORIGINS: Array<{ name: string; skills: string[] }> = [
  origin("Leste Distante", "Conhecimento, Feitiçaria, Herbalismo, Idioma, Luta"),
  origin("Ermos de Skandia", "Caça, Escalada, Luta, Resistência, Tradição"),
  origin("Minas de Orgorost", "Construção, Intimidação, Luta, Ofício, Resistência"),
  origin("Aldeia de Tarkar", "Caça, Luta, Observação, Prontidão, Rastreio"),
  origin("Cidadela de Zimbar", "Furtividade, Lábia, Ladinagem, Luta, Prontidão"),
  origin("Costa da Serpente", "Caça, Combate, Exploração, Luta, Navegação"),
  origin("Planícies Amarelas", "Caça, Feitiçaria, Luta, Montaria, Sobrevivência"),
  origin("Reino de Rhuran", "Diplomacia, Lei, Liderança, Luta, Negociação"),
  origin("Terras de Nimir", "Cura, Liderança, Luta, Ofício, Religião"),
  origin("Estepes de Kulgur", "Arremesso, Luta, Montaria, Pontaria, Rastreio"),
  origin("Cidadela de Tashar", "Feitiçaria, Luta, Manha, Ocultismo, Persuasão"),
  origin("Cidadela de Galaris", "Erudição, Idioma, Luta, Negociação, Ofício"),
  origin("Cidadela de Nuvar", "Ataque Duplo, Combate, Intimidação, Luta, Religião"),
  origin("Colinas de Fergen", "Arremesso, Furtividade, Ladinagem, Luta, Pontaria"),
  origin("Cidadela de Udhum", "Feitiçaria, Luta, Ocultismo, Persuasão, Religião"),
  origin("Terras de Voskur", "Arremesso, Caça, Exploração, Luta, Resistência"),
  origin("Norte Gélido", "Caça, Luta, Navegação, Resistência, Sobrevivência"),
  origin("Sul Escaldante", "Feitiçaria, Luta, Persuasão, Pontaria, Religião"),
];

export const SHADOWLORDS_STEP_HELP: Record<string, string> = {
  identity: "Dê um nome à personagem ou role 1d66 na lista (p. 45).",
  attributes: "Role 3d6 para cada atributo; 8 ou menos vira 9. De 13 a 15 o modificador é +1, de 16 a 18 é +2 (pp. 20-21).",
  skills: "A Ocupação dá arma e duas habilidades (p. 46). A Origem dá 1 habilidade, mais o modificador de Sabedoria, (p. 47). Por regra da casa, não repita as da Ocupação. Habilidade apropriada soma +1 no teste (p. 48).",
  traits: "Role 3d6 para o tesouro inicial (p. 55). Armadura e escudo somam na Defesa (p. 54). Qualquer personagem conjura: pague o custo em PV e faça o teste; Feitiçaria soma +1 e a falha traz Maldição (pp. 48, 57-61).",
  resources: "Role 1d6+6 e anote em PV do dado; o PV máximo soma os modificadores (p. 22). Defesa: 10 + modificador de Agilidade + proteção (p. 23). Campos de XP, dano e Maldição começam em 0.",
  story: "Anote de onde a personagem vem e o que procura.",
};
