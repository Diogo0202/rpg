# Conferência dos blocos de combate, 29/12/2026 (GER-05)

## Resultado

Só Shadowlords tem números conferidos. Cada bloco de Shadowlords traz conferidos Defesa, Pontos de Vida, ataque, dano, a regra de iniciativa e, quando a ficha tem, o efeito especial. O valor de iniciativa fica pendente, porque o manual não define um. V5, V3, Caçador, O Um Anel e Shadow of the Demon Lord ficam com os números que já estavam no código, todos marcados como pendentes. Nenhum número novo foi criado nesses cinco.

`conferido` significa que o trecho foi lido na fonte, com livro, edição e página impressa. `pendente` leva o motivo na resposta da API.

## Fontes lidas

O critério é um só: `conferido` exige edição oficial com o número impresso da página. Tradução de fã e montagem de fã ficam fora, mesmo quando partem de um livro oficial.

| Fonte | Aceita | Motivo |
| --- | --- | --- |
| Shadowlords Mini System, 3ª edição, manual em texto | sim | edição do autor, páginas 51 e 64 a 74 lidas |
| Manual do Narrador de V3 (primeiras 80 páginas) | não | tradução não oficial de livro da White Wolf, feita pelo Movimento Anarquista |
| Companheiro do Narrador de V3 | não | tradução não oficial de livro da White Wolf |
| Escudo do Narrador de V3 (13 páginas em imagem) | não | montagem de fã, assinada pelo Movimento Anarquista |
| Módulo básico e Guia dos Jogadores da pasta de V3 | não | cópias redigitadas por fãs; a organização de capítulos é a da 2ª edição |
| Livro básico de V3, 3ª edição (primeiras 80 páginas) | sim, sem uso | o trecho lido não cobre combate nem antagonistas |
| O Um Anel, 2ª edição, beta 2.1 (até a p. 102 do arquivo) | não | tradução do Grupo Herdeiros de Terra Média, "de fã para fã" (p. 4 do arquivo) |
| "Ruínas do Reino Perdido" em português | não | tradução do mesmo grupo de fãs |
| "As Velhas Minas Anãs" em português | não | tradução sem editora identificada |
| Escudo do Historiador de O Um Anel (4 páginas) | não | o arquivo não identifica editora nem traz fichas de adversários |
| "O Um Anel: Demônios" (3 páginas) | não | sem autoria nem editora |
| Caçador: A Revanche, livro básico (123,8 MB) | indisponível | a leitura volta sem texto e o download passa de 10 MB |
| Livro básico de V5 e de Shadow of the Demon Lord | sem fonte | decisão do usuário |

Por isso V3 e O Um Anel continuam pendentes e os números deles não mudam.

## Correspondência entre dificuldade e ficha

É escolha do projeto: o manual de Shadowlords não classifica criaturas por dificuldade. A seed sorteia uma ficha da faixa e copia os números e o efeito dela.

| Dificuldade | Defesa | Pontos de Vida |
| --- | --- | --- |
| Fraco | 12 | 6 |
| Padrão | 12 a 13 | 12 a 18 |
| Perigoso | 13 a 14 | 24 a 36 |
| Chefe | 14 a 15 | 48 a 78 |

As faixas só se tocam nas bordas, por isso uma dificuldade maior nunca reduz Defesa nem Pontos de Vida. Ficaram fora as fichas sem dado de dano escrito (dano "Arma" ou "Especial"), as fichas sem quantidade de ataques (Demônio de Cinzas e Espírito Demoníaco) e as demais que não cabem numa faixa.

## Shadowlords

### Valores antigos e finais

| Campo | Antigo (fraco / padrão / perigoso / chefe) | Final | Fonte | Página | Situação |
| --- | --- | --- | --- | --- | --- |
| `health` | 6 ou 12 / 12 ou 18 / 24 ou 30 / 48 ou 54 | o da ficha sorteada | ficha da criatura | 64 a 73 | conferido |
| `defense` | 11 ou 12 / 12 ou 13 / 13 ou 14 / 15 ou 16 | o da ficha sorteada | ficha da criatura | 64 a 73 | conferido |
| `attack` | 3d6 com bônus de +0 a +4 | ataques da ficha | ficha da criatura | 64 a 73 | conferido |
| `damage` | 1d6 / 2d6 / 2d6 / 3d6 por ataque | dados da ficha | ficha da criatura | 64 a 73 | conferido |
| `stats.modificador_ataque` | 0 a 4 | removido | o bestiário não dá modificador | 64 a 74 | divergia do manual |
| `stats.ataques` | 1 / 1 / 2 / 2 | removido; a quantidade está no texto do ataque | ficha da criatura | 64 a 73 | divergia do manual |
| `stats.efeito` | ausente | efeito da ficha, só quando existe | ficha da criatura | 64 a 73 | conferido |
| `initiative` | 0 | 0 | nenhuma | nenhuma | pendente |
| `initiative_rule` | Prontidão age primeiro | igual | descrição da habilidade Prontidão | 51 | conferido |

A combinação antiga de dano e quantidade de ataques não saía de uma ficha. O 16 de Defesa não existe no bestiário.

### Fichas usadas

| Dificuldade | Criatura | Defesa | PV | Ataque | Dano | Página | Efeito |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Fraco | Cão Selvagem | 12 | 6 | 1 Mordida (1d6 + Doença) | 1d6 + Doença | 65 | Doença: morte em 2d6 dias. |
| Fraco | Dorode | 12 | 6 | 1 Chifre (1d6) | 1d6 | 65 | Fere demônios e sombras como arma mágica. Alguns curam ferimentos (1 em 1d6). |
| Fraco | Lobo | 12 | 6 | 1 Mordida (2d6) | 2d6 | 65 | nenhum |
| Fraco | Cadáver Congelado | 12 | 6 | 1 Toque Congelante (1d6 + Congelação) | 1d6 + Congelação | 72 | Congelação. Paralisia: 1 a 3 em 1d6. |
| Fraco | Quinute Zelador | 12 | 6 | 1 Mordida (1d6) | 1d6 | 73 | Não luta. Voa para longe do perigo. |
| Padrão | Corpo Seco | 12 | 12 | 1 Toque Necrótico (1d6 + Doença) | 1d6 + Doença | 72 | Doença: morte em 2d6 dias. |
| Padrão | Aranha Gigante | 13 | 12 | 1 Mordida (2d6 + Veneno) | 2d6 + Veneno | 65 | Veneno. Paralisia: 1 a 3 em 1d6. |
| Padrão | Abutre Gigante | 12 | 18 | 1 Bico (3d6) | 3d6 | 65 | nenhum |
| Padrão | Urso | 12 | 18 | 1 Mordida (3d6) | 3d6 | 65 | nenhum |
| Padrão | Criatura Simiesca | 13 | 18 | 2 Garras (1d6 cada) ou 1 Mordida (2d6) | Garras 1d6; Mordida 2d6 | 70 | Escala superfícies íngremes. |
| Perigoso | Aberração Aracnoide | 13 | 24 | 2 Garras (1d6 cada) ou 1 Mordida (2d6) | Garras 1d6; Mordida 2d6 | 64 | Sob fome ou medo pode mudar de forma (1 ou 2 em 1d6: mudança imediata). A saliva exposta ao sol vira lâminas que ferem demônios e sombras, frágeis (quebram com 1 a 4 em 1d6 após um golpe certeiro). |
| Perigoso | Serpente Gigante | 13 | 24 | 1 Mordida (3d6 + Veneno) | 3d6 + Veneno | 65 | Veneno: morte em 1d6 horas. |
| Perigoso | Aroque | 13 | 24 | 2 Garras (2d6 cada) ou 1 Mordida (3d6) | Garras 2d6; Mordida 3d6 | 66 | nenhum |
| Perigoso | Chossora | 14 | 24 | 2 Pinças (2d6 cada) | 2d6 | 66 | nenhum |
| Perigoso | Vortrax | 14 | 36 | 1 Mordida (2d6) ou Baforada de Fogo (3d6) | Mordida 2d6; Baforada 3d6 | 66 | O hálito causa náusea e pode tirar a consciência (1 ou 2 em 1d6). Só armas mágicas ou feitiços ferem. |
| Chefe | Lagarto Gigante | 14 | 48 | 1 Mordida (3d6) | 3d6 | 65 | nenhum |
| Chefe | Arthax | 15 | 54 | 2 Garras (1d6 cada), 1 Mordida (2d6) ou 1 Chifre (3d6) | Garras 1d6; Mordida 2d6; Chifre 3d6 | 71 | Lagarto alado: 1 a 4 em 1d6 para receber metade do dano de fogo. |
| Chefe | Druggur | 15 | 60 | 1 Feitiço, 1 Mordida (2d6) ou Baforada de Fogo (3d6) | Mordida 2d6; Baforada 3d6 | 71 | Lagarto alado: 1 a 4 em 1d6 para receber metade do dano de fogo. Telepatia e olhar enfeitiçante. |
| Chefe | Gelruth | 15 | 72 | 2 Garras (2d6 cada) ou 1 Mordida (3d6) | Garras 2d6; Mordida 3d6 | 71 | Lagarto alado: 1 a 4 em 1d6 para receber metade do dano de fogo. |
| Chefe | Zozar | 15 | 78 | 2 Garras (2d6 cada), 1 Mordida (3d6) ou Baforada de Fogo (3d6) | Garras 2d6; Mordida 3d6; Baforada 3d6 | 71 | Lagarto alado: 1 a 4 em 1d6 para receber metade do dano de fogo. |

`shared/rules/shadowlords-bestiary.ts` foi comparado com o manual nas páginas 64 a 74. Não achei erro de número, página ou efeito resumido.

## Demais sistemas

### Vampiro: A Máscara 5ª edição

| Campo | Valor antigo (fraco / padrão / perigoso / chefe) | Valor final | Fonte | Página | Situação |
| --- | --- | --- | --- | --- | --- |
| `initiative` | 3 ou 4 / 5 ou 6 / 6 ou 7 / 8 ou 9 | igual | nenhuma | nenhuma | pendente |
| `health` | 4 ou 5 / 6 ou 7 / 8 ou 9 / 11 ou 12 | igual | nenhuma | nenhuma | pendente |
| `defense` | 1 ou 2 ou 3 / 3 ou 4 ou 5 / 5 ou 6 ou 7 / 7 ou 8 ou 9 | igual | nenhuma | nenhuma | pendente |
| `attack` | 3 ou 4 / 5 ou 6 / 7 ou 8 / 9 ou 10 (no texto: Parada N (d10, dificuldade da cena)) | igual | nenhuma | nenhuma | pendente |
| `damage` | +1 superficial; agravado conforme a arma / +2 superficial; agravado conforme a arma / +3 superficial; agravado conforme a arma / +4 superficial; agravado conforme a arma | igual | nenhuma | nenhuma | pendente |
| `stats.parada_ataque` | 3 ou 4 / 5 ou 6 / 7 ou 8 / 9 ou 10 | igual | nenhuma | nenhuma | pendente |
| `stats.força_de_vontade` | 2 ou 3 / 4 ou 5 / 5 ou 6 / 7 ou 8 | igual | nenhuma | nenhuma | pendente |
| `stats.parada_social` | 2 ou 3 / 3 ou 4 / 5 ou 6 / 6 ou 7 | igual | nenhuma | nenhuma | pendente |
| `initiative_rule` | texto atual | igual | nenhuma | nenhuma | pendente |

### Vampiro: A Máscara 3ª edição

| Campo | Valor antigo (fraco / padrão / perigoso / chefe) | Valor final | Fonte | Página | Situação |
| --- | --- | --- | --- | --- | --- |
| `initiative` | 5 a 15 / 7 a 17 / 8 a 18 / 10 a 20 | igual | nenhuma | nenhuma | pendente |
| `health` | 7 / 7 / 8 / 10 | igual | nenhuma | nenhuma | pendente |
| `defense` | 2 ou 3 / 3 ou 4 / 4 ou 5 / 6 ou 7 | igual | nenhuma | nenhuma | pendente |
| `attack` | 4 ou 5 / 6 ou 7 / 8 ou 9 / 10 ou 11 (no texto: Parada N (dificuldade 6)) | igual | nenhuma | nenhuma | pendente |
| `damage` | 3 ou 4 / 4 ou 5 / 6 ou 7 / 8 ou 9 (dados, dificuldade 6) | igual | nenhuma | nenhuma | pendente |
| `stats.parada_ataque` | 4 ou 5 / 6 ou 7 / 8 ou 9 / 10 ou 11 | igual | nenhuma | nenhuma | pendente |
| `stats.força_de_vontade` | 3 ou 4 / 5 ou 6 / 6 ou 7 / 8 ou 9 | igual | nenhuma | nenhuma | pendente |
| `stats.esquiva` | 1 ou 2 / 2 ou 3 / 3 ou 4 / 4 ou 5 | igual | nenhuma | nenhuma | pendente |
| `initiative_rule` | texto atual | igual | nenhuma | nenhuma | pendente |

### Caçador: A Revanche

| Campo | Valor antigo (fraco / padrão / perigoso / chefe) | Valor final | Fonte | Página | Situação |
| --- | --- | --- | --- | --- | --- |
| `initiative` | 3 ou 4 / 4 ou 5 / 6 ou 7 / 7 ou 8 | igual | nenhuma | nenhuma | pendente |
| `health` | 4 ou 5 / 5 ou 6 / 7 ou 8 / 10 ou 11 | igual | nenhuma | nenhuma | pendente |
| `defense` | 2 ou 3 / 3 ou 4 / 5 ou 6 / 6 ou 7 | igual | nenhuma | nenhuma | pendente |
| `attack` | 3 ou 4 / 4 ou 5 / 6 ou 7 / 8 ou 9 (no texto: Parada N (d10)) | igual | nenhuma | nenhuma | pendente |
| `damage` | +1 de dano da arma / +2 de dano da arma / +3 de dano da arma / +4 de dano da arma | igual | nenhuma | nenhuma | pendente |
| `stats.parada_ataque` | 3 ou 4 / 4 ou 5 / 6 ou 7 / 8 ou 9 | igual | nenhuma | nenhuma | pendente |
| `stats.força_de_vontade` | 2 ou 3 / 3 ou 4 / 5 ou 6 / 6 ou 7 | igual | nenhuma | nenhuma | pendente |
| `stats.ameaça` | 1 / 2 / 3 / 4 | igual | nenhuma | nenhuma | pendente |
| `initiative_rule` | texto atual | igual | nenhuma | nenhuma | pendente |

### O Um Anel

| Campo | Valor antigo (fraco / padrão / perigoso / chefe) | Valor final | Fonte | Página | Situação |
| --- | --- | --- | --- | --- | --- |
| `initiative` | 2 ou 3 / 4 ou 5 / 5 ou 6 / 7 ou 8 | igual | nenhuma | nenhuma | pendente |
| `health` | 8 ou 10 / 16 ou 18 / 28 ou 30 / 48 ou 50 | igual | nenhuma | nenhuma | pendente |
| `defense` | 0 ou 1 / 1 ou 2 / 2 ou 3 / 4 ou 5 | igual | nenhuma | nenhuma | pendente |
| `attack` | 2 ou 3 / 4 ou 5 / 5 ou 6 / 7 ou 8 (no texto: Nível de atributo N (d12 + dados de sucesso)) | igual | nenhuma | nenhuma | pendente |
| `damage` | dano 2 ou 3 / 4 ou 5 / 5 ou 6 / 7 ou 8; ferimento NA 12 / 14 / 16 / 18 | igual | nenhuma | nenhuma | pendente |
| `stats.nível_atributo` | 2 ou 3 / 4 ou 5 / 5 ou 6 / 7 ou 8 | igual | nenhuma | nenhuma | pendente |
| `stats.poder` | 1 / 1 / 2 / 3 | igual | nenhuma | nenhuma | pendente |
| `stats.ódio_ou_determinação` | 1 ou 2 / 3 ou 4 / 5 ou 6 / 8 ou 9 | igual | nenhuma | nenhuma | pendente |
| `stats.armadura_dados` | 1 / 2 / 3 / 4 | igual | nenhuma | nenhuma | pendente |
| `initiative_rule` | texto atual | igual | nenhuma | nenhuma | pendente |

### Shadow of the Demon Lord

| Campo | Valor antigo (fraco / padrão / perigoso / chefe) | Valor final | Fonte | Página | Situação |
| --- | --- | --- | --- | --- | --- |
| `initiative` | 10 ou 11 / 10 ou 11 / 12 ou 13 / 14 ou 15 | igual | nenhuma | nenhuma | pendente |
| `health` | 10 ou 13 / 25 ou 28 / 50 ou 53 / 100 ou 103 | igual | nenhuma | nenhuma | pendente |
| `defense` | 11 ou 12 / 13 ou 14 / 15 ou 16 / 18 ou 19 | igual | nenhuma | nenhuma | pendente |
| `attack` | Ataque +1 com 0 dádiva(s) / +2 com 1 / +3 com 1 / +4 com 2 | igual | nenhuma | nenhuma | pendente |
| `damage` | 1d6 ou 2d6 / 2d6 ou 3d6 / 4d6 ou 5d6 / 6d6 ou 7d6 | igual | nenhuma | nenhuma | pendente |
| `stats.dificuldade` | 5 / 25 / 50 / 100 | igual | nenhuma | nenhuma | pendente |
| `stats.percepção` | 9 ou 10 / 10 ou 11 / 12 ou 13 / 14 ou 15 | igual | nenhuma | nenhuma | pendente |
| `stats.força` | 10 ou 11 / 11 ou 12 / 13 ou 14 / 15 ou 16 | igual | nenhuma | nenhuma | pendente |
| `stats.deslocamento` | 10 ou 11 / 10 ou 11 / 12 ou 13 / 14 ou 15 | igual | nenhuma | nenhuma | pendente |
| `initiative_rule` | texto atual | igual | nenhuma | nenhuma | pendente |

### Segunda Inquisição

| Campo | Valor antigo | Valor final | Fonte | Página | Situação |
| --- | --- | --- | --- | --- | --- |
| `health`, `defense`, `attack`, `stats.parada_ataque`, `stats.agentes` | números do painel da SI | igual | cálculo do projeto | nenhuma | pendente |
| `initiative`, `damage`, demais `stats`, `initiative_rule` | bloco V5 da mesma dificuldade | igual | nenhuma | nenhuma | pendente |

## Observações para uma próxima conferência

Tudo abaixo vem de fonte não oficial. São indícios: nada disso muda o código nem a situação dos campos.

### V3

- O Escudo do Narrador lista sete níveis de vitalidade, de Escoriado a Incapacitado (página 7 do PDF, sem número impresso). O código usa 8 no Perigoso e 10 no Chefe.
- O mesmo escudo (página 8 do PDF) diz que o maior valor de iniciativa age primeiro. Não mostra a fórmula Destreza + Raciocínio + 1d10.

### O Um Anel: ordem de ação

Candidato a correção se o usuário aceitar tradução de fã. No capítulo 5 da beta 2.1:

- página impressa 95: os adversários não escolhem postura;
- página impressa 97: todos os heróis agem primeiro e só depois o Historiador resolve os adversários.

O código devolve `initiative` igual ao nível de atributo e a regra "O Um Anel usa posturas; o nível de atributo só ordena a cena". As duas coisas podem levar a mesa a dar postura ao adversário ou a colocá-lo antes de um herói.

### O Um Anel: fichas de adversário encontradas

"As Velhas Minas Anãs" (`um_anel_minas.txt`), pelo número impresso da tradução:

| Página | Ficha |
| --- | --- |
| 6 | Besta de Angmar |
| 7 | Aparição da Neve |

"Ruínas do Reino Perdido" (`um_anel_ruinas.txt`). A extração não marca quebras de página e a ordem dos números impressos varia, então a coluna traz a página em que a seção começa, segundo o sumário. A página exata de cada ficha é [falta detalhe real].

| Seção (página no sumário) | Fichas |
| --- | --- |
| Principais Inimigos (34) | Zoril, Usapthon, Nerek, Lug, Numenorianos Negros (espiões, marinheiros e soldados) |
| Agentes de Saruman (41) | Drustan |
| Os Chefes das Terras Pardas (45) | Ivoch, Tembur, Devoradora de Fantasmas |
| As Antigas Minas dos Anões (52) | Besta de Angmar, Criatura da Neve |
| A Árvore da Tristeza (64) | Homens-Árvores guerreiros, Thunir |
| As Ilhas Ocultas (70) | Ruína de Nenuial |

## O que o usuário precisa fornecer

Arquivos com texto extraível, abaixo de 10 MB, ou só as páginas indicadas.

| Sistema | O que falta |
| --- | --- |
| V3 | livro básico oficial da 3ª edição: capítulo de combate e apêndice de antagonistas, com o número impresso das páginas |
| Caçador | livro básico de A Revanche: capítulo de antagonistas e regra de iniciativa |
| O Um Anel | livro básico oficial da 2ª edição: capítulo de adversários e regra de posturas |
| V5 | livro básico: antagonistas e ordem de ação |
| Shadow of the Demon Lord | livro básico: criaturas e turnos rápidos e lentos |
| Shadowlords | nada |

Os PDFs ficaram fora do repositório.
