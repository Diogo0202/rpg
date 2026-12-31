# Critério de pronto: Atlas e sistemas (ATL-01 a ATL-10, SIS-01 a SIS-10)

Escrito em 30/12/2026, sobre a branch do PR #26 em `8b728fd`. A especificação de origem dos itens ATL é o repositório `Diogo0202/rpg-atlas`, commit `fb34a5b`.

## O que a conferência inicial mostrou

- O Supabase de destino (`rpg`) lista 84 migrations, até `20261229100000_linear_limits`. ATL-03, ATL-04 e SIS-01 não dependem mais de aplicação. Consulta de leitura em 30/12/2026.
- As 13 migrations do PR #26 (`20261229110000` a `20261229230000`) ainda não estão lá, porque o PR não foi mesclado.
- SIS-07 já está ligado às campanhas na web e no celular. Falta a conferência com login.
- O texto de ATL-05 está atrasado: a ficha já resolve Forçar a Barra e Aflição no servidor e a célula já recebe ajustes.

## Regras comuns

- Valem as regras comuns de [CRITERIO_FICHAS_FIC.md](CRITERIO_FICHAS_FIC.md): cinco papéis com login próprio, releitura por outra requisição, negação conferida no banco, teste que falha quando a regra é removida, nenhuma asserção afrouxada.
- Dado de teste só no Supabase local. O remoto não recebe escrita.
- Número de regra só entra com livro e página. Sem fonte, o campo fica marcado como pendente e o código não inventa valor.
- Do livro entram nomes, números e página. Descrição de efeito usa palavras próprias e curtas. Trecho, imagem e PDF ficam fora do repositório.
- Serviço externo pago ou com chave não é chamado. O teste usa servidor falso local e o item registra o que depende do Diogo.
- Tabela nova nasce com RLS, `revoke` de `anon` e de `public`, grants explícitos e pgTAP com os cinco papéis.
- Migrations já existentes não mudam. Faixas reservadas: frente A `20270110`, frente B `20270111`, frente C `20270112`, seguidas da hora.

## Frente A: diário, Caçador e narrador

| Item | Pronto quando |
| --- | --- |
| ATL-01 | O mestre entra pela interface, cria sessões e eventos ligados a sessão e facção, recarrega e encontra a ordem cronológica. Sequência repetida mostra mensagem clara. Os cinco papéis são conferidos no PostgREST. Duas edições simultâneas da mesma sessão não apagam dados em silêncio. |
| ATL-02 | Relógio, tensão e ruptura persistem com login real. Cada pessoa guarda suas preferências de alerta por campanha (som, desligado de início, e destaque visual, respeitando movimento reduzido). O alerta dispara na ruptura uma vez, inclusive quando a mudança chega por Realtime, e não expõe facção a quem não pode ler. |
| ATL-03 | Cue criada, editada, filtrada e excluída com login real. Nenhuma requisição de áudio sai antes do clique, provado no navegador. URL sem HTTPS é recusada na interface e no banco. |
| ATL-04 | Célula completa (membros, alvos e vínculos) criada e relida com contas reais. Jogador, convidado e conta de fora só leem o que a regra atual permite. |
| ATL-05 | Rolagem com login real cobre sucesso com 1 em Desesperação, falha com 1, Forçar a Barra, Aflição, nova rolagem com gasto de Força de Vontade e efeito no Perigo da célula. Cada regra cita a página já conferida. O que não for automático aparece como lista fechada. |
| ATL-08 | A pessoa favorita um NPC do Mundo, anota uma versão pessoal sem mudar o original, e exporta em JSON, Markdown e impressão. O narrador monta dossiês com seções reordenáveis por arrasto e por teclado, persistidos e com conflito de versão. Favorito e anotação são privados. Dossiê é visível só a dono e mestre. NPC que a pessoa não pode mais ler some do favorito e da exportação. |

## Frente B: O Um Anel, Shadowlords, Demon Lord e Demônio

| Item | Pronto quando |
| --- | --- |
| ATL-06 | Cada número marcado em `UM_ANEL_FICHA.md` tem tabela com valor no código, valor no livro, página, edição e veredito. Divergência confirmada é corrigida nos espelhos (web, API, SQL, celular). Rolagem, Sombra e jornada passam com login real. |
| ATL-07 | Mapa narrativo por campanha com regiões, rotas, encontros, bênçãos e tensão, criado pelo narrador e persistido. Encontro pode apontar para antagonista do Mundo e bênção. O jogador vê só o que foi revelado, com o filtro no banco. O mapa nasce vazio: nenhum conteúdo novo do manual entra enquanto a autorização dos autores estiver pendente, e a tela mostra o crédito e a licença. |
| ATL-09 | Catálogo com os 11 ritos do Atlas, separados entre material próprio do Diogo e criação original, com referência. O narrador acrescenta ritos da campanha, com fonte obrigatória. Favoritos persistem por pessoa. O rito aparece como material da casa, sem se passar por regra oficial. |
| SIS-04 | Benefícios numéricos de cada nível e trilha saem de tabela com página do livro básico. O avanço aplica os números na web, na API e no celular, sem alterar escolha do jogador. Trilha sem página conferida continua manual e avisa. |
| SIS-05 | Catálogo de evocações (Doutrina, nível, teste, custo, página), formas apocalípticas, rituais e pactos, com metadados do Módulo Básico. O narrador importa entradas para a campanha sem repetir cadastro. A ficha registra forma, pacto e ritual. Efeito narrativo segue com o narrador. |
| SIS-06 | Criação, edição e Companhia de O Um Anel v3 passam na web e no celular contra o banco local, com contas reais e conflito de versão. A validação hospedada depende do merge e fica registrada como pendente. |

## Frente C: Mutantes, MÖRK BORG, mapas e integrações

| Item | Pronto quando |
| --- | --- |
| ATL-10 | Envio de imagem para bucket privado do Storage, com tipo conferido pelo conteúdo, limite de tamanho, RLS por campanha e registro de procedência (autor, origem, licença, hash). A geração por provedor é uma porta desligada de fábrica, com prompt, provedor, modelo e data gravados, testada com servidor falso. Nenhum provedor real é escolhido nem chamado. |
| SIS-01 | Ficha de herói criada e editada com login real na web e no celular. O banco recusa valor acima do limite do Nível de Poder. |
| SIS-02 | Teste, ataque e resistência rolados com login real, com registro relido. No celular, a rolagem sem rede funciona. |
| SIS-03 | Gravação direta pelo PostgREST e pelo sync passa pela mesma conferência de avanço da API, com casos compartilhados entre Python, TypeScript e SQL. Restaurar backup e versão continua funcionando. |
| SIS-07 | Campanha, ficha e rolagens de MÖRK BORG conferidas com login real na web e no celular. |
| SIS-08 | Corredores abrem as portas nas paredes certas e o caminho fica livre, provado por busca de caminho. Copiar seleção leva os pins. As pendências de `STATUS_MAPAS_INTERATIVOS_20261116.md` viram lista fechada, com teste para cada uma resolvida. Pedido de jogador passa por permissão, repetição e estoque concorrente. |
| SIS-09 | Fluxo completo contra um Discord falso local: criar, repetir, falhar e encerrar sala, com papéis. O roteiro diz quais permissões o bot precisa. O teste real depende do Diogo. |
| SIS-10 | Orçamento mensal, bloqueio, repetição e desligamento provados contra um provedor falso local, com gastos simultâneos. O teste real depende do Diogo. |

## Revisão

O Opus lê o diff e executa os testes de cada entrega. O Sonnet corrige. Três reprovações no mesmo item interrompem o item e a decisão vai ao Diogo.
