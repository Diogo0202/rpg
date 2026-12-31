# Conferência dos benefícios de trilha do Shadow of the Demon Lord (SIS-04)

Fonte das linhas: *Demon Lord's Companion* (Schwalb Entertainment, 2015, em inglês), PDF do acervo, leitura de texto pelo Drive.
A página é contada pela quebra de página do texto extraído e a leitura chegou ao fim do livro (p. 51). O revisor comparou as 48 linhas (Saúde, Poder, Percepção, Deslocamento, Corrupção, atributos e idiomas) com o texto do PDF e conferiu as páginas pelos números impressos que aparecem nesse texto: todas conferem.

O livro básico (`dd-5e-shadow-of-the-demon-lord.pdf`, duas cópias no Drive) não foi lido: o download passa do limite de 10 MB e a leitura de texto volta vazia.
Por isso continuam manuais, com aviso na ficha: as quatro trilhas de novato, as dezesseis de especialista e as de mestre do livro básico, o benefício de ancestralidade do nível 4 e os níveis 1, 2, 5 e 8.
A edição e a capa do básico também ficam sem confirmação.

Aplicação: ao subir um nível, o app soma Saúde em `bonus_saude`, Percepção em `bonus_percepcao`, Poder, Deslocamento e Corrupção nos campos de mesmo nome e acrescenta os talentos. Campo que a pessoa editou no mesmo salvamento não recebe soma. Nome de trilha precisa ser o do livro em inglês (sem diferença de caixa e acento); outro nome fica manual. "Martial Arts" não se repete na lista de talentos, e a escolha dos talentos marciais é manual.

Descida de um nível: o app tira a soma da linha nos campos que a pessoa não editou no mesmo salvamento, sem passar do mínimo do campo, e tira os talentos que nenhuma outra linha aplicável dá. Descida de vários níveis só avisa. Toda subida com linha lembra que o campo pode já conter a soma, porque a ficha não guarda histórico de níveis. A API continua recusando a descida; web e celular gravam direto.

"Atributos" é a contagem de atributos que o jogador escolhe aumentar em 1. O app avisa e não preenche.
Bônus condicionais de talento (Defesa de Nimble Defense, Saúde de Enlightened Focus) não são somados.

| Trilha | Tipo | Nível | p. | Saúde | Poder | Percepção | Deslocamento | Corrupção | Atributos | Idiomas | Profissões | Magia | Talentos |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Elementalist | especialista | 3 | 11 | 2 | 1 | 0 | 0 | 0 | 2 | 1 | 0 | 1 | Elemental Attunement |
| Elementalist | especialista | 6 | 11 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | Forceful Attunement |
| Elementalist | especialista | 9 | 12 | 2 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | Superior Attunement |
| Mountebank | especialista | 3 | 12 | 3 | 0 | 1 | 0 | 0 | 2 | 1 | 0 | 0 | Inveigle, Mislead, Quick Reflexes |
| Mountebank | especialista | 6 | 12 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Cunning Betrayal |
| Mountebank | especialista | 9 | 13 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Confounding Assault |
| Mystic | especialista | 3 | 13 | 4 | 1 | 0 | 0 | 0 | 2 | 0 | 0 | 0 | a conferir |
| Mystic | especialista | 6 | 13 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | a conferir |
| Mystic | especialista | 9 | 13 | 4 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Enlightened Defense, Instinctive Focus |
| Psychic | especialista | 3 | 14 | 2 | 1 | 0 | 0 | 0 | 2 | 0 | 0 | 1 | Psychic Power, Psychic Defense, Psychic Spell |
| Psychic | especialista | 6 | 14 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | Psychic Scream |
| Psychic | especialista | 9 | 14 | 2 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | Divided Mind |
| Sage | especialista | 3 | 15 | 3 | 0 | 0 | 0 | 0 | 2 | 1 | 1 | 0 | Decipher, Esoteric Knowledge, Learned |
| Sage | especialista | 6 | 15 | 3 | 0 | 0 | 0 | 0 | 0 | 1 | 1 | 0 | Ear for Languages, Outwit |
| Sage | especialista | 9 | 15 | 3 | 0 | 0 | 0 | 0 | 0 | 1 | 1 | 0 | Always Learning, Wise Guidance |
| Shaman | especialista | 3 | 16 | 3 | 1 | 0 | 0 | 0 | 2 | 1 | 0 | 1 | Bound Spirit |
| Shaman | especialista | 6 | 16 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | Durable Spirit |
| Shaman | especialista | 9 | 16 | 3 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | Protector Spirit |
| Swashbuckler | especialista | 3 | 17 | 4 | 0 | 0 | 2 | 0 | 2 | 0 | 0 | 0 | Charisma, Combat Feint, Nimble Defense |
| Swashbuckler | especialista | 6 | 17 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Maneuvering Strike |
| Swashbuckler | especialista | 9 | 17 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Devious Strike, Unassailable Defense |
| Warden | especialista | 3 | 18 | 4 | 1 | 0 | 0 | 0 | 2 | 1 | 0 | 0 | Warden Magic |
| Warden | especialista | 6 | 18 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | Improved Warden Magic |
| Warden | especialista | 9 | 18 | 4 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Greater Warden Magic |
| Alchemist | mestre | 7 | 19 | 2 | 1 | 0 | 0 | 0 | 3 | 1 | 0 | 1 | Homunculus |
| Alchemist | mestre | 10 | 19 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | Master Alchemist |
| Blackguard | mestre | 7 | 19 | 5 | 0 | 0 | 0 | 1 | 3 | 1 | 0 | 0 | Darksight, Mantle of Dread |
| Blackguard | mestre | 10 | 19 | 5 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | Soul-Stealing Weapon |
| Corsair | mestre | 7 | 20 | 4 | 0 | 0 | 0 | 0 | 3 | 1 | 0 | 0 | Agile, Derring-Do |
| Corsair | mestre | 10 | 20 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Battle Daring |
| Demonologist | mestre | 7 | 20 | 10 | 1 | 0 | 0 | 1 | 3 | 1 | 0 | 1 | Demon-Bound |
| Demonologist | mestre | 10 | 20 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 1 | Accustomed to Horror, Demonic Compulsion |
| Entropist | mestre | 7 | 21 | 2 | 1 | 0 | 0 | 0 | 3 | 1 | 0 | 1 | Speed to the Grave |
| Entropist | mestre | 10 | 21 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | Deathly Presence |
| Martial Artist | mestre | 7 | 21 | 5 | 0 | 0 | 2 | 0 | 3 | 0 | 0 | 0 | Danger Sense, Fists of Fury, Martial Arts |
| Martial Artist | mestre | 10 | 21 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Martial Arts |
| Medium | mestre | 7 | 21 | 2 | 1 | 0 | 0 | 0 | 3 | 1 | 0 | 1 | Unruly Spirits |
| Medium | mestre | 10 | 22 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | Secrets of the Spirit World |
| Mind Bender | mestre | 7 | 22 | 2 | 1 | 0 | 0 | 0 | 3 | 1 | 0 | 1 | Invade Thoughts |
| Mind Bender | mestre | 10 | 22 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | Rend Mind |
| Psychokinetic | mestre | 7 | 22 | 3 | 1 | 0 | 0 | 0 | 3 | 0 | 0 | 1 | Telekinetic Armor |
| Psychokinetic | mestre | 10 | 22 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | Telekinetic Bulwark |
| Reaver | mestre | 7 | 23 | 6 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 0 | Fearless, Savagery |
| Reaver | mestre | 10 | 23 | 6 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Brutality |
| Sapper | mestre | 7 | 23 | 3 | 0 | 0 | 0 | 0 | 3 | 1 | 0 | 0 | Bomb Maker, Tool Mastery |
| Sapper | mestre | 10 | 23 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Bomb Mastery |
| Seeker | mestre | 7 | 23 | 3 | 1 | 0 | 0 | 0 | 3 | 0 | 0 | 1 | Anticipate Failure, Mental Might |
| Seeker | mestre | 10 | 23 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Enlightened Focus, Swift Focus |

Onde a ficha pede "idioma ou profissão" a escolha conta na coluna Idiomas. Mystic 3 e 6 estão com os nomes de talento por conferir porque as duas colunas da página 13 saíram embaralhadas na extração.
