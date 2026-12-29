// Bestiário do Shadowlords Mini System 3ª Edição (Horos e Rossi, Horoscope Zine), p. 64 a 74.
// Material sob CC BY-NC-SA 4.0. Só nomes, números e efeitos curtos em palavras próprias.

export type ShadowlordsCreature = {
  name: string;
  category: string;
  defense: number;
  hitPoints: number;
  /** Cada item é uma opção de ataque. `count` é o número de golpes da opção. */
  attacks: Array<{ name: string; damage: string; count?: number }>;
  special?: string;
  page: number;
};

type Attack = ShadowlordsCreature["attacks"][number];
const hit = (name: string, damage: string, count?: number): Attack => (count ? { name, damage, count } : { name, damage });
const creature = (category: string, page: number, name: string, defense: number, hitPoints: number, attacks: Attack[], special?: string): ShadowlordsCreature =>
  ({ name, category, defense, hitPoints, attacks, ...(special ? { special } : {}), page });

const MAGIC_ONLY = "Só armas mágicas ou feitiços ferem.";

export const SHADOWLORDS_BESTIARY: ShadowlordsCreature[] = [
  creature("Aberração", 64, "Aberração Aracnoide", 13, 24, [hit("Garras", "1d6", 2), hit("Mordida", "2d6")],
    "Sob fome ou medo pode mudar de forma (1 ou 2 em 1d6: mudança imediata). A saliva exposta ao sol vira lâminas que ferem demônios e sombras, frágeis (quebram com 1 a 4 em 1d6 após um golpe certeiro)."),

  creature("Animais Selvagens", 65, "Abutre Gigante", 12, 18, [hit("Bico", "3d6")]),
  creature("Animais Selvagens", 65, "Aranha Gigante", 13, 12, [hit("Mordida", "2d6")], "Veneno. Paralisia: 1 a 3 em 1d6."),
  creature("Animais Selvagens", 65, "Cão Selvagem", 12, 6, [hit("Mordida", "1d6")], "Doença: morte em 2d6 dias."),
  creature("Animais Selvagens", 65, "Dorode", 12, 6, [hit("Chifre", "1d6")], "Fere demônios e sombras como arma mágica. Alguns curam ferimentos (1 em 1d6)."),
  creature("Animais Selvagens", 65, "Lagarto Gigante", 14, 48, [hit("Mordida", "3d6")]),
  creature("Animais Selvagens", 65, "Lobo", 12, 6, [hit("Mordida", "2d6")]),
  creature("Animais Selvagens", 65, "Morcego Gigante", 13, 9, [hit("Mordida", "1d6")], "Doença: morte em 1d6 dias."),
  creature("Animais Selvagens", 65, "Opaque", 12, 6, [hit("Bico", "1d6")], "Os ovos têm propriedades mágicas."),
  creature("Animais Selvagens", 65, "Serpente Gigante", 13, 24, [hit("Mordida", "3d6")], "Veneno: morte em 1d6 horas."),
  creature("Animais Selvagens", 65, "Urso", 12, 18, [hit("Mordida", "3d6")]),

  creature("Bestas Demoníacas", 66, "Aroque", 13, 24, [hit("Garras", "2d6", 2), hit("Mordida", "3d6")]),
  creature("Bestas Demoníacas", 66, "Chossora", 14, 24, [hit("Pinças", "2d6", 2)]),
  creature("Bestas Demoníacas", 66, "Galgur", 15, 48, [hit("Arma", "Arma +3")], `O calor pode derreter armas comuns (1 a 3 em 1d6). ${MAGIC_ONLY}`),
  creature("Bestas Demoníacas", 66, "Nebelor", 12, 18, [hit("Arma", "Arma"), hit("Toque Agonizante", "Especial")],
    "Toque Agonizante (1d6): 1 a 3, 1d6 PV; 4 ou 5, 2d6 PV; 6, 3d6 PV."),
  creature("Bestas Demoníacas", 66, "Vortrax", 14, 36, [hit("Mordida", "2d6"), hit("Baforada de Fogo", "3d6")],
    `O hálito causa náusea e pode tirar a consciência (1 ou 2 em 1d6). ${MAGIC_ONLY}`),

  creature("Demônio de Cinzas", 67, "Demônio de Cinzas", 13, 36, [hit("Toque de Brasa", "3d6")],
    "Só armas mágicas ou feitiços o destroem de vez. Banimento difícil (1 em 1d6). Destruído o corpo, o espírito tenta dominar mentes (1 ou 2 em 1d6). Quem diz o nome dele obriga-o a servir."),
  creature("Demônio de Cinzas", 67, "Espírito Demoníaco", 15, 36, [hit("Toque Calcinante", "3d6")], `Espírito de um Demônio de Cinzas destruído. ${MAGIC_ONLY}`),

  creature("Fera Ciclópica", 68, "Fera Ciclópica", 15, 24, [hit("Mordida", "2d6"), hit("Garras", "1d6", 2)],
    "Olhar paralisa por 1d6 minutos (1 ou 2 em 1d6). Ao sair da paralisia, algumas vítimas (1d6): 1 a 3, letargia por dias; 4 ou 5, ficam traiçoeiras; 6, atacam aliados."),

  creature("Filhos de Skandir", 69, "Grime", 11, 6, [hit("Arma", "Arma")], "Ataca de longe com dardos e flechas envenenadas."),
  creature("Filhos de Skandir", 69, "Vordaque", 12, 9, [hit("Arma", "Arma +1")], "Embosca com armadilhas."),
  creature("Filhos de Skandir", 69, "Varogue", 13, 24, [hit("Arma", "Arma +2")]),
  creature("Filhos de Skandir", 69, "Voskur", 13, 36, [hit("Arma", "Arma +3")], "Gigante."),

  creature("Humanoides", 70, "Criatura Simiesca", 13, 18, [hit("Garras", "1d6", 2), hit("Mordida", "2d6")], "Escala superfícies íngremes."),
  creature("Humanoides", 70, "Povo Abutre", 12, 12, [hit("Arma", "Arma")], "Não levanta voo do chão. Ataca planando de penhascos."),
  creature("Humanoides", 70, "Povo Cinzento", 12, 6, [hit("Arma", "Arma")], "Telepatia entre os seus."),
  creature("Humanoides", 70, "Reptiliano", 14, 18, [hit("Garras", "1d6", 2)], "Imune a venenos e toxinas comuns."),

  creature("Lagartos Alados", 71, "Arthax", 15, 54, [hit("Garras", "1d6", 2), hit("Mordida", "2d6"), hit("Chifre", "3d6")],
    "Lagarto alado: 1 a 4 em 1d6 para receber metade do dano de fogo."),
  creature("Lagartos Alados", 71, "Druggur", 15, 60, [hit("Feitiço", "Especial"), hit("Mordida", "2d6"), hit("Baforada de Fogo", "3d6")],
    "Lagarto alado: 1 a 4 em 1d6 para receber metade do dano de fogo. Telepatia e olhar enfeitiçante."),
  creature("Lagartos Alados", 71, "Gelruth", 15, 72, [hit("Garras", "2d6", 2), hit("Mordida", "3d6")],
    "Lagarto alado: 1 a 4 em 1d6 para receber metade do dano de fogo."),
  creature("Lagartos Alados", 71, "Zozar", 15, 78, [hit("Garras", "2d6", 2), hit("Mordida", "3d6"), hit("Baforada de Fogo", "3d6")],
    "Lagarto alado: 1 a 4 em 1d6 para receber metade do dano de fogo."),

  creature("Mortos-Vivos", 72, "Cadáver Decrépito", 11, 4, [hit("Arma", "Arma")]),
  creature("Mortos-Vivos", 72, "Cadáver Congelado", 12, 6, [hit("Toque Congelante", "1d6")], "Congelação. Paralisia: 1 a 3 em 1d6."),
  creature("Mortos-Vivos", 72, "Corpo Seco", 12, 12, [hit("Toque Necrótico", "1d6")], "Doença: morte em 2d6 dias."),
  creature("Mortos-Vivos", 72, "Crânio Sentinela", 13, 18, [hit("Especial", "Especial")],
    "Conjura feitiços e levita até 1 metro. Olhar de pedra preciosa, por até 1d6 dias: ametista, perda de memória; esmeralda, confusão; rubi, Modificador de Força -1; turquesa, Modificador de Agilidade -1."),
  creature("Mortos-Vivos", 72, "Espírito Maligno", 15, 18, [hit("Toque Mortal", "Especial")],
    `Toque Mortal (1d6): 1 a 3, inconsciência por 1d6 minutos; 4 ou 5, perde 1d6 PV; 6, morte. ${MAGIC_ONLY}`),
  creature("Mortos-Vivos", 72, "Esqueleto Guerreiro", 13, 18, [hit("Arma", "Arma")]),
  creature("Mortos-Vivos", 72, "Sombra Dominadora", 15, 24, [hit("Toque Sombrio", "2d6")],
    `Efeito do toque (1d6): 1 a 3, mente adormecida por 1d6 minutos; 4 ou 5, dominada por 1d6 horas; 6, possuída para sempre. ${MAGIC_ONLY}`),
  creature("Mortos-Vivos", 72, "Vulto de Areia", 15, 18, [hit("Toque Arenoso", "2d6")], MAGIC_ONLY),

  creature("Povo Inseto", 73, "Quinute Zelador", 12, 6, [hit("Mordida", "1d6")], "Não luta. Voa para longe do perigo."),
  creature("Povo Inseto", 73, "Quinute Guerreiro", 14, 12, [hit("Lâmina Quinute", "2d6")], "Não voa. Enxerga no escuro."),

  creature("Verme Branco", 74, "Verme Branco", 12, 24, [hit("Mordida", "2d6"), hit("Esguicho", "Especial")],
    "Esguicho ácido pode cegar por 1d6 dias (1 ou 2 em 1d6). Após morder, pode engolir (1 em 1d6): 1 de dano por minuto no estômago."),
];
