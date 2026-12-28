// Shadowlords catalog: names, numbers and short effects in our own words, with page numbers.
// Rows with source "manual" come from the Shadowlords Mini System 3ª Edição by Horos e Rossi
// (Horoscope Zine), licensed CC BY-NC-SA 4.0 (https://creativecommons.org/licenses/by-nc-sa/4.0/).
// This file is shared under the same license. Rows with source "casa" are house rules of this table
// (expanded equipment table and blessings) and are not part of the manual.
import type { SheetField } from "./sheet-template.ts";

export type ShadowlordsSource = "manual" | "casa";
type Row = { name: string; cost: number; page: number; source: ShadowlordsSource };
/** `dice` 4 exists only in house firearms. */
export type ShadowlordsWeapon = Row & { dice: 1 | 2 | 3 | 4; skills: string[]; types: string[]; ranged: boolean; properties?: string[] };
export type ShadowlordsArmor = Row & { defense: number; shield: boolean; protection?: string };
export type ShadowlordsEquipment = Row & { mount?: boolean; note?: string };
export type ShadowlordsSpell = { name: string; cost: number; effect: string; page: number };
export type ShadowlordsCurse = { min: number; max: number; effect: string; page: number };
export type ShadowlordsBlessing = { name: string; group: string; cost: number; effect: string; page: number; source: ShadowlordsSource };

const list = (value: string) => value ? value.split("|") : [];

// name | dice | skills | types | cost | page | ranged | properties
const weapon = (source: ShadowlordsSource, name: string, dice: ShadowlordsWeapon["dice"], skills: string, types: string, cost: number, page: number, ranged = false, properties = ""): ShadowlordsWeapon => ({
  name, dice, skills: list(skills), types: list(types), cost, ranged, page, source,
  ...(properties ? { properties: list(properties) } : {}),
});
const manual = (name: string, dice: ShadowlordsWeapon["dice"], skills: string, types: string, cost: number, ranged = false) =>
  weapon("manual", name, dice, skills, types, cost, 53, ranged);
const house = (name: string, dice: ShadowlordsWeapon["dice"], skills: string, types: string, cost: number, page: number, ranged: boolean, properties: string) =>
  weapon("casa", name, dice, skills, types, cost, page, ranged, properties);
const gun = (name: string, dice: ShadowlordsWeapon["dice"], cost: number, page: number, properties: string) =>
  house(name, dice, "Pontaria", "", cost, page, true, properties);

export const SHADOWLORDS_WEAPONS: ShadowlordsWeapon[] = [
  manual("Adaga", 1, "Arremesso|Luta", "Cortante|Perfurante", 5),
  manual("Arco Curto", 2, "Pontaria", "Perfurante", 15, true),
  manual("Arco Longo", 3, "Pontaria", "Perfurante", 25, true),
  manual("Arma de Haste", 3, "Combate", "Perfurante", 20),
  manual("Bastão", 1, "Luta", "Contundente", 2),
  manual("Besta", 3, "Pontaria", "Perfurante", 30, true),
  manual("Cajado", 1, "Luta", "Contundente", 2),
  manual("Chicote", 1, "Luta", "Contundente|Cortante", 5),
  manual("Clava", 1, "Luta", "Contundente", 2),
  manual("Clava Grande", 2, "Luta", "Contundente", 10),
  manual("Clava Gigante", 3, "Luta", "Contundente", 20),
  manual("Dardo", 1, "Arremesso|Luta", "Perfurante", 5, true),
  manual("Espada Curta", 2, "Combate", "Cortante|Perfurante", 15),
  manual("Espada Longa", 3, "Combate", "Cortante|Perfurante", 20),
  manual("Faca", 1, "Arremesso|Luta", "Cortante|Perfurante", 5),
  manual("Funda", 1, "Pontaria", "Contundente", 2, true),
  manual("Lança", 2, "Combate", "Perfurante", 15),
  manual("Lança de Montaria", 3, "Combate", "Perfurante", 20),
  manual("Maça", 1, "Combate", "Contundente", 5),
  manual("Machado", 2, "Arremesso|Luta", "Contundente|Cortante", 10),
  manual("Machado de Batalha", 3, "Combate", "Contundente|Cortante", 20),
  manual("Martelo", 1, "Arremesso|Luta", "Contundente", 5),
  manual("Martelo de Guerra", 2, "Combate", "Contundente", 15),
  manual("Porrete", 1, "Luta", "Contundente", 2),
  manual("Porrete com Pontas", 2, "Luta", "Contundente|Perfurante", 10),
  manual("Punhal", 1, "Arremesso|Luta", "Cortante|Perfurante", 5),

  house("Foice", 2, "Combate", "Cortante", 10, 4, false, "Derruba se superar a Defesa por 5"),
  house("Mangual", 2, "Combate", "Contundente", 20, 4, false, "Ignora +1 de Defesa de escudo"),
  house("Espada Bastarda", 3, "Combate", "Cortante|Perfurante", 35, 4, false, "Duas mãos|Uma mão com Força +2"),
  house("Garra ou Manopla", 1, "Luta", "Contundente", 8, 4, false, "Não pode ser desarmada|Mão livre"),
  house("Machado de Arremesso", 2, "Arremesso|Luta", "Cortante", 12, 7, true, "Alcance curto"),
  house("Martelo de Arremesso", 1, "Arremesso|Luta", "Contundente", 7, 7, true, "Alcance curto|Derruba com dano 6"),
  house("Lança Curta", 2, "Arremesso|Combate", "Perfurante", 12, 7, true, "Alcance médio"),
  house("Azagaia", 2, "Arremesso", "Perfurante", 10, 7, true, "Alcance médio"),
  house("Pedra Pesada", 1, "Luta", "Contundente", 0, 8, false, "Improvisada"),
  house("Frasco de Óleo Incendiário", 1, "Arremesso", "", 8, 8, true, "Área 1 m|Queima por uma rodada"),
  house("Granada de Fragmentação", 3, "Arremesso", "", 35, 8, true, "Área 2 m|Agilidade 14 reduz à metade"),
  house("Granada de Miasma", 1, "Arremesso", "", 30, 8, true, "Área 3 m|Vigor 13 ou Doente"),
  gun("Pistola de Pederneira", 2, 40, 5, "Alcance curto|Leve|Recarga|Ruído"),
  gun("Pistola Dupla", 2, 70, 5, "Alcance curto|Dois disparos|Recarga|Ruído"),
  gun("Pistola de Duelo", 3, 75, 5, "Alcance curto ou médio|+1 parado|Recarga|Ruído"),
  gun("Mosquete", 3, 50, 5, "Alcance médio|Duas mãos|Recarga|Ruído"),
  gun("Carabina", 2, 55, 5, "Alcance médio|Duas mãos|Uso montado|Recarga|Ruído"),
  gun("Bacamarte", 3, 45, 5, "Área 2 m|Agilidade 13 reduz à metade|Recarga|Ruído"),
  gun("Rifle Longo", 3, 90, 6, "Alcance longo|Duas mãos|+1 após mirar|Recarga|Ruído"),
  gun("Rifle de Repetição", 2, 110, 6, "Alcance médio|Dois disparos|Recarga|Ruído"),
  gun("Pistola de Tambor", 2, 100, 6, "Alcance curto|Seis disparos|Recarga|Ruído"),
  gun("Espingarda", 3, 80, 6, "Área 1 m|Agilidade 13 reduz à metade|Recarga|Ruído"),
  gun("Arma de Mecha Pesada", 4, 150, 6, "Alcance longo|Exige apoio|Recarga dupla|Ruído intenso"),
  gun("Canhão Portátil", 4, 250, 6, "Área 3 m|Exige tripé|Recarga dupla|Ruído extremo"),
];

const armor = (source: ShadowlordsSource, name: string, defense: number, cost: number, page: number, protection: string): ShadowlordsArmor =>
  ({ name, defense, shield: name.startsWith("Escudo") || name === "Broquel", protection, cost, page, source });

export const SHADOWLORDS_ARMOR: ShadowlordsArmor[] = [
  armor("manual", "Cota de Malha", 2, 150, 54, "Corte e perfuração: 1d3+3, 1d3+3 vezes"),
  armor("manual", "Couraça", 1, 50, 54, "Corte: 1d6, 1d3+3 vezes"),
  armor("manual", "Escudo Grande", 1, 60, 54, "Contusão, corte e perfuração: 1d6, 1d3+3 vezes"),
  armor("manual", "Escudo Pequeno", 1, 30, 54, "Contusão, corte e perfuração: 1d3, 1d2+2 vezes"),
  armor("manual", "Peles", 1, 25, 54, "Corte: 1d3, 1d2+2 vezes"),

  armor("casa", "Broquel", 1, 20, 9, "1d3, 1d3 usos. Não protege contra área"),
  armor("casa", "Escudo Torre", 2, 120, 9, "À distância: 1d6, 1d3+3 usos. Duas mãos"),
  armor("casa", "Escudo de Madeira Reforçada", 1, 15, 9, "1d3, 1d3 usos. Queima com fogo intenso"),
  armor("casa", "Escudo de Aço", 1, 90, 9, "1d6, 1d3+3 usos. Pesado"),
  armor("casa", "Roupas Acolchoadas", 0, 10, 10, "Contusão: 1d3, 1d2+2 usos"),
  armor("casa", "Couro", 1, 20, 10, "Corte: 1d3, 1d2+2 usos"),
  armor("casa", "Peles Grossas", 1, 25, 10, "Corte: 1d3, 1d2+2 usos. Atrapalha furtividade no calor"),
  armor("casa", "Cota de Escamas", 1, 80, 10, "Corte e perfuração: 1d3, 1d3+2 usos. Faz ruído"),
  armor("casa", "Brigandina", 2, 180, 10, "Perfuração: 1d6, 1d3 usos. Pesada"),
  armor("casa", "Armadura de Placas", 2, 250, 10, "Corte e perfuração: 1d6, 1d3+3 usos. Pesada"),
  armor("casa", "Armadura de Placas Completa", 3, 400, 10, "Corte e perfuração: 1d6+2, 1d3+3 usos. Pesada"),
  armor("casa", "Manto de Guerra", 1, 60, 11, "Fogo: 1d6, 1d3 usos"),
  armor("casa", "Elmo Aberto", 0, 15, 11, "Golpes na cabeça: 1d3, 1d3 usos"),
  armor("casa", "Elmo Fechado", 1, 45, 11, "Golpes na cabeça: 1d6, 1d3 usos. 1 Perdição para ouvir"),
];

// "Name=cost" pairs of the manual table, p. 55.
const MANUAL_EQUIPMENT = "Antídoto=30|Bandagem (3 unidades)=2|Bolsa=2|Botas de Viagem=5|Cadeado=15|Capa=10|Cesta=1|Cinto=2|Cinzel=2|Comida (3 porções)=1|Corda (3 metros)=1|Corrente (1 metro)=5|Elixir=30|Ervas=5|Espelho de Metal=10|Flauta=5|Flechas ou Virotes (6 unidades)=1|Formão=2|Gancho=5|Gazuas (3 unidades)=15|Harpa=20|Lamparina de Cerâmica=2|Lanterna de Bronze=10|Machadinha=2|Martelete=2|Montaria=100|Odre=2|Óleo (frasco)=5|Pederneira=5|Pedra de Amolar=2|Pergaminho (em branco)=30|Saco=1|Símbolo Sagrado=20|Tocha (3 unidades)=1|Vela=2|Veneno (frasco)=10";

const supply = (name: string, cost: number, page: number, note: string): ShadowlordsEquipment => ({ name, cost, page, source: "casa", note });
const mount = (name: string, cost: number, page: number, note: string): ShadowlordsEquipment => ({ name, cost, page, source: "casa", mount: true, note });

export const SHADOWLORDS_EQUIPMENT: ShadowlordsEquipment[] = [
  ...MANUAL_EQUIPMENT.split("|").map((entry): ShadowlordsEquipment => {
    const [name, cost] = entry.split("=");
    return { name, cost: Number(cost), page: 55, source: "manual", ...(name === "Montaria" ? { mount: true } : {}) };
  }),
  supply("Granada de Fumaça", 20, 8, "Fumaça em 3 m por 1d3 rodadas"),
  supply("Frasco de Luz Alquímica", 15, 8, "Ilumina 10 m por 1d6 horas"),
  supply("Rede", 10, 8, "Agilidade 13 ou alvo fica Imobilizado"),
  supply("Balas e Pólvora (6 disparos)", 5, 14, "Munição de armas de fogo"),
  supply("Cartucho Alquímico", 8, 14, "Um disparo com fogo, luz ou fumaça"),
  supply("Kit de Manutenção", 15, 14, "Evita uma falha de arma ou armadura"),
  supply("Sela e Arreios", 15, 14, "Necessários para montar com segurança"),
  supply("Sela Militar", 40, 14, "Dificuldade para se manter montado -1"),
  supply("Ferramentas de Armeiro", 30, 14, "Consertam armas no descanso"),
  mount("Burro", 25, 12, "Defesa 10, PV 9. Carga sem perder ritmo"),
  mount("Mula", 40, 12, "Defesa 11, PV 12. Ignora a primeira Perdição de carga ou lama"),
  mount("Cavalo de Viagem", 100, 12, "Defesa 12, PV 18. Rápido em estrada"),
  mount("Cavalo de Guerra", 250, 12, "Defesa 13, PV 24. Investida +1d6 uma vez por cena"),
  mount("Pônei", 60, 12, "Defesa 11, PV 12. Trilhas estreitas"),
  mount("Camelo", 150, 12, "Defesa 11, PV 18. Calor e areia, metade da água"),
  mount("Lobo Treinado", 180, 13, "Defesa 12, PV 12. +1 em rastreio"),
  mount("Javali de Guerra", 200, 13, "Defesa 12, PV 18. Investida: Força 13 ou Derrubado"),
  mount("Lagarto Gigante", 300, 13, "Defesa 12, PV 24. Escala e leva dois"),
  mount("Grifo Jovem", 1000, 13, "Defesa 14, PV 30. Voo curto, precisa de espaço para pousar"),
];

const spell = (name: string, cost: number, effect: string, page = 58): ShadowlordsSpell => ({ name, cost, effect, page });

export const SHADOWLORDS_SPELLS: ShadowlordsSpell[] = [
  spell("Afastar Mortos-Vivos", 1, "Mantém Mortos-Vivos longe (1d6 min)."),
  spell("Banimento", 3, "Mantém Demônios longe (1d6 min)."),
  spell("Benção", 1, "Uma arma conta como mágica (1d6 min)."),
  spell("Bola de Fogo", 3, "3d6 de dano; o alvo testa para sofrer metade."),
  spell("Chave Mágica", 2, "Destranca uma fechadura ou cadeado."),
  spell("Cura", 2, "Recupera até 1d6+6 PV."),
  spell("Detecção", 1, "Revela feitiçaria ou itens mágicos."),
  spell("Encanto", 1, "O alvo segue uma sugestão simples."),
  spell("Escudo Mágico", 2, "Absorve até 1d6+6 de dano (1d6 min)."),
  spell("Estilha de Gelo", 3, "3d6 de dano; o alvo testa para sofrer metade."),
  spell("Fechadura Mágica", 2, "Tranca uma fechadura ou cadeado."),
  spell("Flecha Mágica", 1, "Uma flecha arcana de 1d6 de dano."),
  spell("Forma Animal", 4, "Vira um animal pequeno (1d6 h)."),
  spell("Forma Gasosa", 3, "Vira névoa (1d6 min)."),
  spell("Fúria", 1, "Soma 1d3 ao dano (1d6 min)."),
  spell("Ilusão", 1, "Produz um som ou imagem falsa."),
  spell("Imunidade", 3, "Venenos não afetam (1d6 h)."),
  spell("Invisibilidade", 2, "Fica invisível (1d6 min)."),
  spell("Levitação", 2, "Flutua até 1d6+6 m de altura.", 59),
  spell("Luz", 1, "Cria luz (1d6 h).", 59),
  spell("Paralisia", 2, "Imobiliza um oponente (1d6 min).", 59),
  spell("Petrificação", 5, "Converte um oponente em pedra.", 59),
  spell("Portal Mágico", 4, "Abre passagem até 1d6 km.", 59),
  spell("Proteção", 1, "Absorve até 1d3+3 de dano (1d6 min).", 59),
  spell("Raio da Morte", 6, "Mata na hora com 1 a 5 em 1d6.", 59),
  spell("Raio Mágico", 2, "1d2+2 raios de 1d3 de dano cada.", 59),
  spell("Relâmpago", 3, "3d6 de dano; o alvo testa para sofrer metade.", 59),
  spell("Remover Magia", 3, "Encerra um efeito mágico.", 59),
  spell("Remover Maldição", 5, "Encerra o efeito de uma maldição.", 59),
  spell("Remover Paralisia", 2, "Encerra uma paralisia.", 59),
  spell("Remover Veneno", 2, "Encerra um envenenamento.", 59),
  spell("Ressuscitar Mortos", 6, "Revive quem morreu há até 1d6 dias.", 59),
  spell("Silêncio", 1, "Área muda de 1d6 m de diâmetro.", 59),
  spell("Sono", 1, "O alvo cai em sono leve.", 59),
  spell("Teia Mágica", 2, "Área grudenta de 1d6 m de diâmetro.", 59),
  spell("Telepatia", 3, "Fala pela mente até 3d6 km.", 59),
];

// Same strings as SHADOWLORDS_CURSES in backend/app/domain/shadowlords.py, p. 61.
export const SHADOWLORDS_CURSES: ShadowlordsCurse[] = ([
  [11, "O corpo apodrece aos poucos: 1d3 de dano por dia."],
  [13, "Os olhos ficam turvos e leitosos, e a visão piora."],
  [15, "Uma explosão de fogo atinge você: 1d6 de dano."],
  [21, "O paladar enfraquece e comer fica difícil."],
  [23, "Você vira um animal. Role 1d6: 1-3 corvo, 4-6 coruja."],
  [25, "Dois chifres pesados e pontudos crescem na sua cabeça."],
  [31, "Uma paralisia duradoura impede você de se mover."],
  [33, "Toque de Ashaza: seu modificador de Inteligência cai para -1."],
  [35, "Você vira um réptil. Role 1d6: 1-3 serpente, 4-6 lagarto."],
  [41, "Uma cabeça demoníaca cresce devagar no seu ombro direito."],
  [43, "Sopro de Vartha: seu modificador de Sabedoria cai para -1."],
  [45, "Você fica confuso e não lança feitiços por até 1d6 dias."],
  [51, "Você conjura um morto-vivo, a Sombra Dominadora (p.72)."],
  [53, "Olhar de Borka: seu modificador de Personalidade cai para -1."],
  [55, "Você conjura a besta demoníaca Nebelor (p.66)."],
  [61, "Você vira matéria. Role 1d6: 1-2 barro, 3-4 carvão, 5-6 pedra."],
  [63, "Você conjura um Demônio de Cinzas (p.67)."],
  [65, "Um raio mortal atinge você: 2d6 de dano."],
] as Array<[number, string]>).map(([min, effect]) => ({ min, max: min + 1, effect, page: 61 }));

const blessings = (group: string, rows: Array<[string, number, string]>): ShadowlordsBlessing[] =>
  rows.map(([name, page, effect]) => ({ name, group, cost: 2, effect, page, source: "casa" }));

export const SHADOWLORDS_BLESSINGS: ShadowlordsBlessing[] = [
  ...blessings("Gerais", [
    ["Mão do Curador", 7, "1/cena: cura +1d3 PV ou estanca Sangramento de um aliado."],
    ["Olhos do Peregrino", 7, "+1 em Sabedoria para achar abrigo, rastros ou rota, por trecho."],
    ["Fôlego de Ferro", 7, "1/aventura: ignora o peso da armadura em terreno difícil."],
    ["Voz Pacificadora", 7, "1/cena: +1 em Personalidade para evitar combate."],
    ["Passo Silencioso", 7, "A primeira falha de furtividade da cena não faz ruído extra."],
    ["Guarda Vigilante", 8, "Em vigília não é surpreendido; +1 na primeira Prontidão do grupo."],
    ["Juramento de Resistência", 8, "1/cena: +1 contra veneno, doença, miasma e clima."],
    ["Mão Certeira", 8, "Parado, +1 no primeiro tiro da cena."],
    ["Segundo Fôlego", 8, "Com 0 PV, age até o fim da rodada; depois sofre uma sequela."],
    ["Fogo Interior", 8, "1/cena: arma comum fere quem exige arma mágica."],
    ["Companheiro das Estradas", 8, "Montaria +1 em terreno por trecho; a pé, +1 em Sobrevivência."],
    ["Memória dos Mortos", 8, "Em ruína, túmulo ou campo de batalha, faz uma pergunta ao Mestre."],
  ]),
  ...blessings("Arys e Ordem da Luz", [
    ["Lâmpada de Quézza", 8, "1/cena: revela passagem, símbolo ou objeto corrompido a 5 m. Exige lealdade a Arys."],
    ["Selo da Guarda Real", 8, "+1 Defesa na primeira rodada protegendo alguém. Exige distintivo."],
    ["Juramento das Duas Noites", 8, "1/missão urgente: ignora um avanço do relógio; depois fica Exausto."],
    ["Prece da Ordem da Luz", 9, "1/cena: aliado que ouve recebe +1 contra medo e horror."],
    ["Cinza dos Mártires", 9, "1/aventura: após aliado cair, troca uma Perdição por Dádiva."],
    ["Chama contra a Máscara", 9, "1/cena: +1 para atacar o culto da Máscara Azul já identificado."],
  ]),
  ...blessings("Estradas e Mardann", [
    ["Caminho dos Fugitivos", 9, "1/trecho: rota ou abrigo que evita um evento; pode custar suprimento."],
    ["Último Pedaço de Pão", 9, "1/aventura: converte um item ou moeda em comida do grupo por um trecho."],
    ["Ouvido para a Caçada", 9, "Sabedoria 13 ao ouvir relatos revela perseguição próxima."],
    ["Não Deixar Ninguém Para Trás", 9, "Ao ajudar um aliado caído ou preso, ambos ganham +1 para escapar."],
    ["Cinza de Mardann", 9, "1/aventura: cercado, declara uma fuga preparada; o Mestre cobra um custo."],
  ]),
  ...blessings("Urdir e Guilda dos Ladrões", [
    ["Chave de Três Portas", 10, "1/aventura: acha fechadura, passagem ou contato vedado a estrangeiros."],
    ["Favor dos Becos", 10, "Em Urdir, +1 em Manha ou Ocultação em área cheia ou escura."],
    ["Dívida Cobrada", 10, "Cobra um favor por informação, abrigo ou item simples."],
    ["Mãos Leves", 10, "Falha de furto por 1 ou 2 não revela você de imediato."],
    ["Voz do Mercado", 10, "1/cena social: descobre quem ou o que controla preço ou medo."],
  ]),
  ...blessings("Profecias e Alvorecer", [
    ["Portadora da Chama", 10, "1/cena: afasta sombras e dá +1 contra mortos-vivos ou demônios."],
    ["Duelo dos Irmãos", 10, "+1 no primeiro ataque contra rival conhecido; a falha o ajuda."],
    ["Vigília do Rio de Fogo", 10, "Atravessa fogo com Agilidade 13; falha causa 1d6."],
    ["Licor Pútrido", 11, "1/aventura: prova veneno e testa Vigor 14 para saber a origem; falha adoece."],
    ["Luar Sangrento", 11, "Em eclipse: Dádiva contra medo e Perdição social na manhã."],
    ["Lâmina do Primeiro Alvorecer", 11, "1/cena: fere imunes; depois avance o relógio ou sofra 1d6."],
  ]),
  ...blessings("Corrompidas de Aamud", [
    ["Máscara Azul", 11, "+1 furtivo em ruínas; o culto reconhece você."],
    ["Sangue que Escuta", 11, "1/cena: sente vida atrás de porta; custa 1d6 de dano ou 1 Perdição."],
    ["Favor do Miasma", 11, "1/aventura: ignora Doente; chama sagrada causa 1d6 em você."],
    ["Olho da Máscara", 11, "Vê pista oculta; resultado muito baixo traz visão falsa."],
  ]),
];

const field = (id: string, label: string, extra: Partial<SheetField>): SheetField =>
  ({ id, label, kind: "text", required: false, options: [], expression: null, ...extra });

/** Extra attributes of an inventory item. All optional, so hand-made items keep working. */
export const SHADOWLORDS_INVENTORY_SCHEMA: SheetField[] = [
  field("dano", "Dano", { max_length: 20 }),
  field("habilidade", "Habilidade", { max_length: 60 }),
  field("propriedades", "Propriedades", { max_length: 500 }),
  field("custo", "Custo em moedas", { kind: "number", min: 0, max: 999999 }),
  field("fonte", "Fonte", { kind: "select", options: ["manual", "casa"] }),
  field("pagina", "Página", { kind: "number", min: 1, max: 999 }),
];
