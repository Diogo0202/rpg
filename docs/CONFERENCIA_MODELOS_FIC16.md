# Conferência dos oito modelos (FIC-16), 29/12/2026

Um número mudou: na tabela de gerações da 3ª edição, a 7ª geração passa a gastar 5 pontos de sangue por turno, em vez de 4. Há duas divergências do Vampiro V5 que dependem de SQL, e a Humanidade do ancilla já foi corrigida no FIC-15. SotDL e Caçador continuam pendentes porque os livros básicos disponíveis são imagens sem texto e passam do limite de download. Vampiro 3ª edição e Demônio continuam parciais.

Os livros foram lidos no Drive do projeto, sem copiar arquivo ou trecho para o repositório. "Confere" quer dizer que li o número no livro e ele bate com o código. "Pendente" quer dizer que não li a fonte, e o número não mudou.

## Vampiro: A Máscara 5ª edição (`vampire-v5`)

Fonte: Companion pt-BR (Galápagos, 2021), 68 páginas; a página do PDF é a impressa. O livro básico não foi relido.

| Item | Código | Livro | Página | Veredito |
| :-- | :-- | :-- | :-- | :-- |
| Atributos | 4; 3×3; 4×2; 1 | igual | 66 | Confere |
| Habilidades, especialista | 1×4, 3×3, 3×2, 3×1 | igual | 66 | Confere |
| Habilidades, pau para toda obra | 1×3, 8×2, 10×1 | igual | 66 | Confere |
| Habilidades, equilibrado | 3×3, 5×2, 7×1 | igual | 66 | Confere |
| Especializações | Erudição, Ofícios, Performance, Ciência e 1 livre | igual | 66 | Confere |
| Vitalidade e Força de Vontade | Vigor + 3; Autocontrole + Resolução | igual (Determinação) | 66 | Confere |
| Disciplinas iniciais | 2 + 1 | 2 + 1 | 66 | Confere |
| Vantagens e Defeitos | 7 e 2 | 7 e 2 | 66 | Confere |
| Humanidade inicial | 7 | 7 | 66 | Confere |
| Potência de Sangue | 14–16: 0; 12–13: 1; 10–11: 2 | igual | 66 | Confere |
| Humanidade do ancilla | −1 | −1 | 66 | Confere (corrigido no FIC-15) |
| Vantagens e Defeitos do ancilla | 7 e 2 | +2 e +2 | 66 | Diverge; regra pronta em TS e Python, falta SQL |
| Sangue-Ralo: Qualidades e Defeitos próprios | contam nos 7 e 2 | 1 a 3, em igual número, à parte | 66 | Diverge; regra pronta em TS e Python, falta SQL |
| XP inicial de neófito e ancilla | orientação na criação; o narrador concede | 15 e 35 | 66 | Confere |
| XP: Atributo, Habilidade, especialização | novo×5, novo×3, 3 | igual | 66 | Confere |
| XP: Disciplina de clã, externa, Caitiff | novo×5, ×7, ×6 | igual | 66 | Confere |
| XP: Ritual e fórmula | nível×3 | igual | 66 | Confere |
| XP: Vantagem e Potência de Sangue | 3 por ponto; novo×10 | igual | 66 | Confere |
| Severidade da Perdição | fórmula por Potência | [falta detalhe real] | não lida | Pendente |
| Catálogo de Vantagens, Defeitos e Predadores | listas do modelo | [falta detalhe real] | não lida | Pendente |

A lista completa dos benefícios de criação está em `docs/REGRAS_V5_CONFERENCIA_20261112.md`.

## Vampiro: A Máscara 3ª edição (`vampire-v3`)

Fontes: o livro básico em português (só as primeiras 80 páginas, porque o conector não baixa arquivo acima de 10 MB) e um escudo do narrador de 3ª edição montado por fãs, lido como imagem ("escudo p." é a página do PDF). A criação fica fora das duas. A conferência de 12/11/2026 (`docs/REGRAS_V3_CONFERENCIA_20261112.md`) não foi relida contra o livro. Páginas são as impressas, lidas pela numeração solta do texto.

| Item | Código | Livro | Página | Veredito |
| :-- | :-- | :-- | :-- | :-- |
| Disciplinas de Brujah | Rapidez, Potência, Presença | igual | cerca de 68 | Confere |
| Disciplinas de Gangrel | Animalismo, Fortitude, Metamorfose | igual | cerca de 71 | Confere |
| Disciplinas de Malkaviano | Auspícios, Dementação, Ofuscação | igual ("Demência") | cerca de 73 | Confere |
| Disciplinas de Nosferatu | Animalismo, Ofuscação, Potência | igual | cerca de 75 | Confere |
| Disciplinas de Toreador | Auspícios, Rapidez, Presença | igual | cerca de 77 | Confere |
| Disciplinas de Tremere | Auspícios, Dominação, Taumaturgia | igual | cerca de 79 | Confere |
| Fraqueza Brujah | +2 na dificuldade contra frenesi | igual | cerca de 68 | Confere |
| Fraqueza Nosferatu | Aparência 0 | igual | cerca de 75 | Confere |
| Fraquezas Gangrel, Malkaviano, Toreador e Tremere | resumo do modelo | mesmo efeito | 71 a 79 | Confere |
| Disciplinas e fraquezas dos outros sete clãs | listas do modelo | [falta detalhe real] | não lida | Pendente |
| Prioridades 7/5/3, 13/9/5, pontos de bônus 15 e seus custos | do modelo | [falta detalhe real] | não lida | Pendente |
| Reserva de sangue por geração (13ª a 4ª) | 10 a 50 | igual | escudo p. 5 e 6 | Confere |
| Sangue por turno, 7ª geração | 4 até esta rodada | 5 | escudo p. 6 | Corrigido em TS e Python |
| Sangue por turno, demais gerações | 1, 2, 3, 6, 8, 10 | igual | escudo p. 6 | Confere |
| Níveis de Vitalidade | 0, −1, −1, −2, −2, −5 | igual | escudo p. 7 | Confere |
| Custos de XP: Atributo, Habilidade, Disciplina, Virtude, Humanidade, Força de Vontade | atual×4, ×2, ×5 e ×7 (Caitiff ×6), ×2, ×2, ×1 | igual | escudo p. 7 | Confere |
| Habilidade nova e Disciplina nova | 3 e 10 | igual | escudo p. 7 | Confere |
| Trilha taumatúrgica nova e Trilha secundária | o app não compra | 7 e atual×4 | escudo p. 7 | Fora do modelo |

O módulo básico de 2,8 MB e o Guia dos Jogadores da mesma pasta têm texto completo, mas são da 2ª edição e não serviram de fonte. A ficha preenchível e a versão do básico em alta resolução não devolvem texto.

## Demônio: A Queda (`demon-the-fallen`)

Fonte: escudo do narrador ("Companheiro do Narrador") em português, 8 páginas sem numeração impressa, painéis "Pontos de Bônus" e "Tabela de Experiência". O escudo oficial em inglês ("Storyteller's Screen") repete os mesmos custos em bônus. Os livros básicos (inglês e português) não devolvem texto e passam do limite de 10 MB. O Guia dos Jogadores, o Storyteller's Companion em português e a ficha têm texto, sem as quantidades de criação.

| Item | Código | Livro | Página | Veredito |
| :-- | :-- | :-- | :-- | :-- |
| Bônus: Atributo | 5 | 5 | escudo | Confere |
| Bônus: Habilidade | 2 | 2 | escudo | Confere |
| Bônus: Doutrina | 7 | 7 | escudo | Confere |
| Bônus: Antecedente | 1 | 1 | escudo | Confere |
| Bônus: Fé | 6 | 6 | escudo | Confere |
| Bônus: Virtude | 2 | 2 | escudo | Confere |
| Bônus: Força de Vontade | 1 | 1 | escudo | Confere |
| Pontos de bônus | 15 | [falta detalhe real] | não lida | Pendente |
| Prioridades | 7/5/3 e 13/9/5 | [falta detalhe real] | não lida | Pendente |
| Antecedentes, Doutrinas, Virtudes e Fé inicial | 5, 3, 3 e 3 | [falta detalhe real] | não lida | Pendente |
| Tormento e Doutrinas por Casa | tabela do modelo | [falta detalhe real] | não lida | Pendente |

O modelo não tem compra com XP, então a tabela de experiência do escudo não foi aplicada.

## Caçador: A Revanche (`hunter`)

O livro básico (123 MB) é imagem sem texto. Nenhum número foi relido; a conferência de 12/11/2026 continua como registro anterior.

| Item | Código | Livro | Página | Veredito |
| :-- | :-- | :-- | :-- | :-- |
| Atributos | 4/3/3/3/2/2/2/2/1 | [falta detalhe real] | não lida | Pendente |
| Distribuições de Habilidade | três modos | [falta detalhe real] | não lida | Pendente |
| Vantagens e Defeitos | 7 e 2 | [falta detalhe real] | não lida | Pendente |
| Triunfos e Distinções | 2, ou 1 e 2 | [falta detalhe real] | não lida | Pendente |
| Custos de XP | novo×5, novo×3, 3, 7, 3, 3 por ponto | [falta detalhe real] | não lida | Pendente |
| Catálogo de Vantagens e Defeitos | marcado como provisório no código | [falta detalhe real] | não lida | Pendente |

## Shadow of the Demon Lord (`shadow-demon-lord`)

O livro (52 MB, duas cópias de mesmo tamanho) não devolve texto e não baixa.

| Item | Código | Livro | Página | Veredito |
| :-- | :-- | :-- | :-- | :-- |
| Base de atributos e Deslocamento | 10 | [falta detalhe real] | não lida | Pendente |
| Ajustes por ancestralidade (6) | `sotdl-creation-data.ts` | [falta detalhe real] | não lida | Pendente |
| Defesa, Saúde, Percepção e cura | fórmulas do modelo | [falta detalhe real] | não lida | Pendente |

As regras de Fervor, Crise de Convicção e Último Alento o modelo atribui à campanha Trench Crusade, fora do livro.

## O Um Anel 2ª edição (`one-ring`)

Fonte: tradução não oficial em português da 2ª edição (versão beta), com as páginas impressas abaixo. Uma edição oficial pode diferir.

| Item | Código | Livro | Página | Veredito |
| :-- | :-- | :-- | :-- | :-- |
| Número-alvo | 20 − atributo | igual | 18 | Confere |
| Atributos por cultura | 6 conjuntos para cada uma das 6 culturas | igual | 32 a 42 | Confere |
| Resistência, Esperança e Aparar, Anões | 22, 8, 10 | igual | 32 | Confere |
| Bardeses | 20, 8, 12 | igual | 34 | Confere |
| Elfos | 20, 8, 12 | igual | 36 | Confere |
| Hobbits | 18, 10, 12 | igual | 38 | Confere |
| Homens de Bri | 20, 10, 10 | igual | 40 | Confere |
| Patrulheiros | 20, 6, 14, e +1 atributo (soma 15) | igual | 42 | Confere |
| Padrão de vida por cultura | catálogo | igual | 32 a 42 | Confere |
| Perícia e combate: custos | 1, 2, 3, 5 e 2, 4, 6 | igual | 46 | Confere |
| Pontos de experiência anterior | 10 | 10 | 46 | Confere |
| Armas (15): dano, ferimento, carga | catálogo | igual | 48 | Confere |
| Armaduras, elmo e escudos | catálogo | igual | 48 | Confere |
| Itens úteis por padrão de vida | 0, 1, 2, 3, 4 | igual | 49 | Confere |
| Tesouro inicial | 0, 0, 30, 90, 180, 301 | igual (mais de 300) | 73 | Confere |
| Cansado e Arrasado | Resistência ≤ Carga; Sombra ≥ Esperança | igual | 71 | Confere |
| Recompensas e Virtudes (12) | catálogo | igual | 51, 79 e 80 | Confere |
| Valor e Sabedoria na criação | 1 | 1 | 51 | Confere |
| Níveis iniciais de perícia por cultura (108 valores) | catálogo | igual | 33, 34, 36, 39, 40 e 43 | Confere |
| Escolha de proficiência de combate e traços distintivos por cultura | catálogo | igual | 33 a 43 | Confere |
| Par de perícias favoritas por cultura (sublinhadas no livro) | catálogo | [falta detalhe real] | a extração de texto perde o sublinhado | Pendente |
| 6 vocações | perícias, traço extra e caminho da Sombra | igual | 44 a 46 | Confere |
| 6 inimigos | catálogo | igual | 45 | Confere |
| 6 patronos e seus bônus | +1, +2, +1, +2, 0, +2 | igual | 52 | Confere |

## Mutantes & Malfeitores 3ª edição (`mutantes-malfeitores`)

Fonte: Módulo Básico em português, primeiras 80 páginas. Páginas impressas lidas pela numeração do texto.

| Item | Código | Livro | Página | Veredito |
| :-- | :-- | :-- | :-- | :-- |
| Orçamento | 15 por nível de poder (NP 10: 150) | igual | 24 | Confere |
| Habilidade | 2 por graduação, piso −5 | igual | 24 e perto de 53 | Confere |
| Defesa | 1 por graduação | 1 | 24 | Confere |
| Perícia | 2 graduações por ponto | igual | 24 | Confere |
| Vantagem | 1 por graduação | 1 | 24 | Confere |
| Limite de perícia | NP + 10 | igual | 24 e 25 | Confere |
| Esquiva ou Aparar + Resistência | até 2×NP | igual | 24 e 25 | Confere |
| Fortitude + Vontade | até 2×NP | igual | 24 | Confere |
| Ataque + efeito | até 2×NP | igual | 24 | Confere |
| Efeito sem teste de ataque | até NP | igual | 24 e 25 | Confere |
| 16 perícias e suas habilidades | lista do modelo | igual | perto de 61 | Confere |
| Defesa Esquiva pela Agilidade; Iniciativa | Agilidade | Agilidade | perto de 58 | Confere |

## MÖRK BORG (`mork-borg`)

Fonte: tradução em português (a edição do modelo) e, para armas e loja, a edição Barebones em inglês. A extração do português não separa páginas: as páginas "pt" abaixo são as que o modelo declara, e as "BB" são as do PDF Barebones que li.

| Item | Código | Livro | Página | Veredito |
| :-- | :-- | :-- | :-- | :-- |
| Faixas de habilidade em 3d6 | −3 a +3 | igual | pt 26 | Confere |
| Sem classe: 4d6 descartando o menor em duas | sim | igual | pt 26 | Confere |
| PV | Resistência + d8, mínimo 1 | igual | pt 29 | Confere |
| Carga e máximo | Força + 8; o dobro | igual | pt 27 | Confere |
| CD padrão e sobrecarga | 12; +2 | igual | pt 27 e 29 | Confere |
| Armas e 16 preços | catálogo | igual | BB 23 | Confere |
| Loja | catálogo | igual, menos pregos (5p em pt, 10s no BB) | BB 24 e 25 | Confere com a edição pt |
| Armaduras e escudo | d2/d4/d6 e penalidades | igual | pt 24 a 29 | Confere |
| 6 classes: PV, prata, presságios | catálogo | igual | pt 44 a 56 | Confere |
| Ajustes de habilidade por classe | catálogo | igual | pt 44 a 56 | Confere |
| Presságios | d2 sem classe; baixar CD em 4; recarga em 6 h | igual | pt 38 | Confere |
| Descanso | d4 e d6 | igual | pt 31 | Confere |
| Poderes | Presença + d4; CD 12; falha custa d2 PV | igual | pt 34 | Confere |
| Ficando melhor | 6d10 contra PV máximo, +d6 | igual | pt 33 | Confere |
| Especialidades do Desertor, Escória, Eremita e Realeza | 6 por classe | igual | BB 47, 49, 51 e 53 | Confere |
| Especialidades do Sacerdote | 5 na tabela, crucifixo sempre | 6 resultados no d6; o sexto ("666") é o crucifixo | BB 55 | Diverge por decisão **[nossa]** registrada no spec |
| 8 decocções do Herbalista e suas CDs | catálogo | igual | BB 57 | Confere |

## O que falta para fechar

1. Páginas de criação em texto ou foto: Caçador, SotDL, Demônio, o básico do V5 e o capítulo de criação da V3. Arquivo de até 10 MB pode ser baixado pelo conector.
2. As duas regras de SQL do V5.
3. Uma decisão sobre o crucifixo do Sacerdote no MÖRK BORG: manter como item extra ou tratá-lo como o sexto resultado.
4. Uma decisão sobre O Um Anel: a fonte lida é uma tradução não oficial.
