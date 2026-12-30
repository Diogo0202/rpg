# Demônio: A Queda, conferência do catálogo (SIS-05)

O catálogo de referência tem 15 entradas: 5 evocações, 5 formas apocalípticas, 3 rituais e 2 pactos. Ele está na migration `20270111130000_demon_catalog.sql`, com nome, número, página e uma nota curta escrita por nós. Campo sem fonte fica nulo e aparece como "pendente".

## Fontes no Drive e até onde a leitura chegou

| Arquivo | Resultado |
| --- | --- |
| Módulo Básico em português (107 MB) | Leitura devolve texto vazio. O download pelo conector para em 10 MB. |
| Core em inglês (67 MB) | Texto vazio, mesmo limite. |
| Player's Guide em inglês | Cerca das primeiras 80 páginas. O capítulo de rituais começa na p. 176 e ficou de fora. |
| Companheiro do Narrador em português | Início do livro, até perto da p. 76. |
| Houses of the Fallen | Só marcadores de página, sem texto. |
| Escudo do Narrador (português) e Storyteller's Screen (inglês) | Lidos; não listam evocações. |
| Guia de conversão para V5 (feito por fã) | Traz nomes e níveis sem página e troca os testes para outro sistema. Não foi usado. |

## De onde vem cada página

As 5 evocações vêm da errata do Player's Guide, que cita a página do core em inglês: Fade (p. 174), Enchant Object (p. 191), Sense Congruence (p. 192), Twist Time (p. 193) e Manipulate Flesh (p. 208). Os nomes ficam em inglês porque o texto do Módulo Básico em português não pôde ser lido. Só Fade tem teste conferido (Manipulação + Lábia, "Subterfuge" no original).

As 5 formas (Ellil, Antu, Zaltu, Kishar e Anshar) são nomes citados no Player's Guide. O texto extraído junta os números de duas páginas, por isso a nota registra o par (53-54, 65-66 ou 67-68) e o campo de página guarda a primeira. A Casa sai do próprio texto. A Doutrina de Kishar (Terra) e de Anshar (Firmamento) também está escrita. Para Ellil, Antu e Zaltu o texto não escreve o nome da Doutrina, então o campo fica pendente.

Os rituais de reverência (p. 19) e de invocação (pp. 53-54) estão no Companheiro. O de escravidão (pp. 91-92) e o pacto de vassalagem (p. 87) são páginas do Módulo Básico citadas pelo Companheiro. O Pacto de Fé (p. 252 do core em inglês) é citado pelo Player's Guide.

## O que falta

- Nível das 5 evocações, custo de Fé de todas e teste de 4.
- A Doutrina de Ellil, Antu e Zaltu, com livro e página.
- As demais evocações de cada Doutrina, as formas restantes das sete Casas, os poderes das formas e os rituais das Casas.
- Para completar, é preciso uma cópia do Módulo Básico com texto pesquisável ou dividida em partes de até 10 MB.

O narrador pode cadastrar ou completar qualquer entrada na área "Demônio" da campanha, informando fonte e página. Uma evocação sem nível ou custo não é ativada pela API.

## Comportamento

- Importar usa a chave da referência: dois cliques ou duas pessoas não duplicam, e reimportar não desfaz edição.
- Editar e excluir conferem a versão lida. Em conflito, o formulário guarda o texto digitado.
- A autoria de quem criou não muda.
- Narrador e co-narrador gravam; jogador e convidado leem; quem está fora não vê nada.
- A ficha anota forma, pactos e rituais nas listas que o modelo já tinha, na web e no celular.
