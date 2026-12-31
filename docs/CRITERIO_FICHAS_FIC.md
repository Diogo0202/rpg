# Critério de pronto: fichas modulares e cálculos (FIC-01 a FIC-19)

Escrito em 29/12/2026, sobre a `main` em `3977505`. FIC-03, FIC-04 e FIC-06 já estavam prontas e ficam fora desta rodada.

## Regras comuns

- "Pronto" segue a escala de `STATUS_FUNCIONALIDADES.md`: entrega presente e validada localmente. Nenhum item aqui certifica o Supabase de destino.
- "Banco local" é o Supabase completo em Docker (Auth, PostgREST e Postgres 17), com as migrations do repositório. O PGlite de `npm run test:db` cobre SQL e não substitui login.
- "Papéis" são cinco contas criadas pelo Auth local: dono da campanha, mestre, jogador dono da ficha, convidado e uma conta de fora. Cada uma entra com e-mail e senha e usa o próprio token.
- Uma negação só conta quando o teste relê o registro com uma conta autorizada e confirma que nada mudou. Resposta vazia do PostgREST não basta.
- Dado gravado é relido por outra requisição. A resposta da própria escrita não serve de prova.
- Todo teste novo precisa falhar quando a regra coberta é removida. O relatório informa como isso foi conferido.
- Nada de `skip`, asserção afrouxada ou teste apagado. As suítes existentes continuam verdes.
- Nenhuma gravação vai para o Supabase remoto.

## Frente A: fluxo autenticado e banco

| Item | Pronto quando |
| --- | --- |
| FIC-01 | O mestre entra pela interface, cria um campo, muda identificador, rótulo, obrigatoriedade e tipo, salva, recarrega a página e encontra os mesmos dados no banco. |
| FIC-02 | O mesmo fluxo cobre texto, número, seleção com opções, checkbox e coleção. O item não estava na distribuição original; a prova sai do teste do FIC-01. |
| FIC-05 | Na interface autenticada, mudar um campo de origem atualiza o derivado sem recarregar. Várias teclas dentro de 400 ms geram uma consulta. O valor exibido coincide com o da API. |
| FIC-07 | O jogador rola um campo da própria ficha e vê dados, modificador e total na interface. O convidado e a conta de fora não registram rolagem em ficha alheia. |
| FIC-08 | Dono e mestre salvam modelo aprovado. Jogador, convidado e conta de fora são recusados, com releitura. |
| FIC-09 | A seleção lista só modelos aprovados da campanha. A ficha criada aponta para o modelo escolhido. Modelo de outra campanha e modelo não aprovado são recusados pelo banco. |
| FIC-10 | Criar, ler e atualizar pela interface, com releitura em sessão nova. Valor inválido é recusado e a versão anterior permanece. |
| FIC-11 | Dono e mestre da campanha excluem pela API e pelo editor. Os outros papéis são recusados e a ficha continua no banco. Versão desatualizada não exclui. |
| FIC-12 | Matriz de cinco papéis por quatro operações (criar, ler, atualizar, excluir), conferida pela API e direto no PostgREST. Toda divergência entre a matriz e a descrição do item é relatada antes de mudar política. |
| FIC-13 | Duas sessões abrem a mesma versão. A segunda gravação recebe conflito, a primeira fica intacta e a interface mostra a mensagem. Duas gravações simultâneas produzem um único vencedor. |
| FIC-14 | Com ficha vinculada, mudar schema, nome, versão ou status de modelo aprovado falha com `23514`, inclusive para o dono e para o `service_role`. Sem ficha, a regra atual de edição é registrada. Criar nova versão funciona e a ficha antiga segue na anterior. A exclusão do modelo com fichas também é testada. |
| FIC-18 | Depois de 55 gravações reais restam as 50 versões mais novas. Comparação e restauração funcionam pela interface. Restaurar cria versão nova, sem apagar histórico. Papéis sem escrita não restauram. |

## Frente B: regras e números

| Item | Pronto quando |
| --- | --- |
| FIC-15 | Cada benefício de criação V5 (clã, predador, Disciplinas, Vantagens e Defeitos, Potência de Sangue, Humanidade) está ligado à página do livro ou marcado como pendente. A criação aplica os benefícios confirmados, com teste na web e no servidor. "Regras completas" vira lista fechada: feito, falta, fora do escopo. |
| FIC-16 | Para cada um dos oito modelos há uma tabela com número no código, número no livro, página e veredito. Divergência confirmada é corrigida nos espelhos (web, API, SQL). Sem fonte acessível, o número fica pendente e não muda. |
| FIC-19 | Os números das pp. 20-23, 36-39, 45-49, 57-61 e 63 do manual estão conferidos. Uma conta real do banco local entra, abre ficha de Shadowlords e faz teste, feitiço e oráculo, com o registro relido. O checklist do sistema reflete o que foi visto. |

O livro consultado precisa ser a edição do modelo. Nenhum trecho, PDF ou imagem de livro entra no repositório.

## Frente C: importação e exportação

| Item | Pronto quando |
| --- | --- |
| FIC-17, Atlas | A especificação é `client/src/lib/sheetJson.ts` do repositório `Diogo0202/rpg-atlas`, commit `fb34a5b`. A interface importa `rpg-atlas-character-v1`, `rpg-atlas-vault-v1` e o legado `rpg-atlas-hunter-character-v1`. Antes de gravar, um relatório lista o que foi convertido, o que mudou de forma e o que não tem destino. Nenhum dado some em silêncio. Conversão ambígua é recusada ou pede escolha. As amostras de teste seguem os tipos reais do Atlas. |
| FIC-17, Nexus | Exportar e importar de volta preserva modelo, valores, efeitos e inventário. Arquivos v1 antigos continuam aceitos. |
| FIC-17, universal | Definição do Diogo em 29/12/2026: o formato segue o d20, com D&D 5ª edição. Primeira etapa: especificação em `docs/FORMATO_UNIVERSAL_D20.md`, com campos, tipos, limites, versão, fonte de cada regra da 5ª edição e um bloco próprio por sistema, sem converter números (escolha do Diogo). Todos os sistemas exportam; um programa de D&D aproveita só as fichas d20. O código só começa depois do aceite dessa especificação. |

## Revisão

Cada entrega passa por leitura do diff e execução dos testes pelo revisor. Três reprovações no mesmo item interrompem o item e a decisão vai ao Diogo. Só a frente A cria migrations.
