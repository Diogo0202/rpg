# Shadowlords Mini System 3ª Edição: plano de implementação

Status: **proposta, aguardando aprovação**. Nenhum código de produto foi escrito.
Fonte: `MANUAL_DE_REGRAS` (Horos e Rossi, Horoscope Zine, 80 páginas). As páginas citadas são desse PDF.

## 1. Objetivo e limites

O RPG-Atlas passa a oferecer o Shadowlords como sistema pronto, com `system_key` `shadowlords`. O grupo cria a personagem com o assistente, rola pelo aplicativo e controla PV e XP na web e no celular.

**Pronto significa:** criar uma personagem legal, jogar um combate com feitiço e gastar XP, tudo sem abrir a ficha em PDF.

**Fora do núcleo:** equipamento expandido, Bênçãos, eventos aleatórios, relógio de tensão, aventuras e mapas de Urdir. São material complementar da casa, com lacunas listadas na seção 8.

**O que tornaria a entrega ruim:** texto ou arte do livro no repositório público, tabelas de banco exclusivas do sistema, ou mudança de comportamento em regras que modelos já aprovados usam.

## 2. Abordagens

| Abordagem | A favor | Contra |
|---|---|---|
| **A. Modelo inicial em `shared/rules`, catálogos em `shared/` e uma migração só de dados (XP)** | Segue o caminho do SotDL. O protótipo passou nas três camadas sem regra nova | Efeitos de habilidades e feitiços ficam como consulta, sem automação completa |
| B. Tabelas e telas próprias | Automatiza qualquer regra | Contraria o ADR 0003 e duplica ficha, permissões e sincronização |
| C. Esperar o modelo por documentos (ADR 0003, etapas M1 a M5) | Encaixa melhor inventário e grimório | Só a M0 existe. O sistema ficaria preso a uma refatoração maior |

**Recomendo a A.** O Shadowlords tem seis atributos, um dado e uma dificuldade básica; não justifica infraestrutura própria. Os catálogos nascem como dados puros, o que facilita levá-los para a M1 depois.

## 3. Regras do manual que entram

| Regra | Valor | Página |
|---|---|---|
| Atributos | 3d6 para cada um dos seis; resultado até 8 vira 9 | 20–21 |
| Modificador | até 12: 0; 13–15: +1; 16–18: +2 | 20–21 |
| PV | 1d6 + 6 + soma dos modificadores | 22 |
| Defesa | 10 + modificador de Agilidade + proteção | 23 |
| Teste | 3d6 + modificador contra 13; dificuldades de 13 a 18 | 36–37 |
| Habilidade apropriada | +1 | 48 |
| Gastar PV após a rolagem | 1 PV por +1 | 39 |
| Ocupação | arma e duas habilidades (18 opções) | 46 |
| Origem | modificador de Sabedoria + 1 habilidades, entre cinco (18 opções) | 47 |
| Feitiço | paga PV antes; 3d6 + modificador contra 13; falha gera Maldição (d66) | 57–61 |
| XP | 1 por aventura; melhorias custam 1, 2, 3, 4 ou 5 | 63 |

Chance de sucesso contra 13: 25,9% com modificador 0, 37,5% com +1, 50% com +2 e 62,5% com +3. O jogo é duro. Por isso o gasto de PV depois da rolagem precisa aparecer na própria tela do resultado.

## 4. Desenho da ficha

### 4.1 Campos calculados

As fórmulas do projeto aceitam aritmética, sem `min`, `max` ou `if`. Bastam estas:

```
mod_X     = X // 13 + X // 16 + ajuste_mod_X
pv_max    = pv_dado + soma dos seis modificadores + pv_xp
pv_atual  = pv_max - pv_perdidos
defesa    = 10 + mod_agilidade + armadura + escudo + defesa_xp
```

- `X` vai de 9 a 18 na criação e até 25 no modelo. Em 26 a primeira divisão daria 2 e quebraria a tabela.
- `pv_dado` vai de 7 a 12.
- `ajuste_mod_X` recebe a melhoria de 5 XP e as Maldições, inclusive com valor negativo.

### 4.2 PV: recurso do tipo `track`

O tipo `pool` não serve. Ele nasce em 0 e só o mestre pode aumentar, então a personagem começaria morta e o jogador não conseguiria se curar.

Com `track`, o campo guardado é `pv_perdidos`, que nasce em 0. O jogador gasta e recupera, e cada mudança entra no histórico da ficha. A API confere o teto (`max_field: pv_max`), mas a função do banco só confere o piso zero e tetos numéricos fixos. Três cuidados decorrem disso:

1. Dano maior que o PV restante é recusado pela API. O painel limita o valor ao PV restante antes de enviar.
2. Uma chamada direta à função do banco ultrapassa o teto. O limite já existe hoje para outros sistemas.
3. Uma Maldição pode baixar `pv_max` e deixar `pv_atual` negativo. A interface trata qualquer valor até 0 como morte.

### 4.3 Criação, sem regra nova

| Exigência | Regra existente |
|---|---|
| Ocupação concede arma e duas habilidades | `select_grants` em `ocupacao` |
| Origem concede de uma a três habilidades | `select_grants` em `origem`, com `origem_hab_1` a `origem_hab_3` |
| Quantidade segue a Sabedoria | `select_ranges`: "Nenhuma" na 2ª exige 9–12; "Nenhuma" na 3ª exige 9–15 |
| Sem repetição entre Ocupação e Origem | `select_ranges` exclui as repetidas |
| Sem habilidade extra | `collection_points` com 0 ponto |

Ordem do assistente: identidade, atributos, PV, Ocupação e Origem, equipamento, revisão. Origem vem depois dos atributos porque depende da Sabedoria.

### 4.4 Dados na criação

O assistente atual não rola dados. Proponho um botão "Rolar" genérico por campo, ligado por configuração do modelo e nunca por `system_key`. Ele cobre atributos (3d6), PV (1d6 + 6), nome, Ocupação e Origem, e moedas (3d6). A digitação manual continua, para quem rola na mesa.

O servidor valida limites, mas não comprova que o valor salvo saiu do dado. Comprovar exigiria registrar as rolagens de criação; deixo fora da primeira versão.

### 4.5 Rolagens

| Rota em `/api/v1/system-rolls` | Função |
|---|---|
| `/shadowlords` | Teste ou ataque: modificador, habilidade, situação, alvo e dano opcional (mínimo 1) |
| `/shadowlords/spell` | Teste de Feitiçaria; em falha, devolve a Maldição |
| `/shadowlords/oracle` | Oráculo solo (1d6: 1–3 sim, 4–6 não) e Regra de Ouro |

A resposta de um teste perdido informa quantos PV faltam. O painel oferece "Gastar N PV" e chama o recurso já existente. São duas chamadas: se a segunda falhar, a rolagem permanece perdida e nada é cobrado. No feitiço a ordem se inverte, com o custo pago antes do dado, como manda o manual.

O painel reconhece o sistema por `values.sistema`, antes da heurística por campos.

### 4.6 Experiência

As tabelas de custo já aceitam custo fixo por sistema. Falta uma migração com inserções e o espelho em `experience-math.ts`.

| Melhoria | XP |
|---|---|
| +1 PV | 1 |
| +1 habilidade | 2 |
| +1 Defesa | 3 |
| +1 atributo | 4 |
| +1 modificador | 5 |

Há uma distorção no próprio livro. Com atributo 12 ou 15, gastar 4 XP já rende +1 no modificador, mais barato que os 5 XP da compra direta. A tela mostra o efeito antes de confirmar.

## 5. Fases

Cada fase termina com testes verdes e pode ser integrada sozinha.

| Fase | Entrega | Arquivos principais |
|---|---|---|
| **0. Base** | `test:db` volta a subir; resolver o PR #13 | `scripts/test-db.mjs`, linha 37 (`owner_id uuid` para `text`) |
| **1. Dados e modelo** | Sistema válido na web, no celular, na API e no banco | `shared/rules/shadowlords-creation-data.ts`, `system-starters.ts`, `step-help.ts`, `scripts/package-mobile-source.mjs` |
| **2. Criação guiada** | Assistente completo e botão "Rolar" | `frontend/components/sheet-wizard/*`, `mobile/src/routes/fichas.nova.tsx` |
| **3. Rolagens e PV** | Teste, ataque, feitiço, Maldição, oráculo e dados 3D | `system_rolls.py` (domínio e HTTP), `system-roll-panel.tsx`, `mobile/src/lib/dice.ts`, `DicePanel.tsx`, `shared/dice3d/` |
| **4. XP** | Cinco melhorias com prévia | migração de dados, `experience-math.ts`, `experience-panel.tsx` |
| **5. Mesa** | Armas, armaduras, inventário, combate e kit medieval de mapas | `inventory_schema`, `combat_blocks.py`, `map-kits.ts`, `saved-maps-panel.tsx`, `editor-model.ts` |
| **6. Conteúdo** | 36 feitiços e cerca de 40 criaturas | catálogos em `shared/` e importação do compêndio |
| **7. Opcionais** | Módulos da casa escolhidos na seção 8 | definidos após as respostas |

As fases 0 a 4 formam a primeira versão jogável. As armas iniciais entram já na fase 1, pois a Ocupação as concede.

## 6. Testes

- Amostra gerada do modelo em `backend/tests/fixtures/shadowlords_starter.json`, comparada por igualdade no teste web.
- `frontend/tests/shadowlords-creation.test.mjs`, registrado à mão em `test:domain`. Sem o registro ele não roda.
- `backend/tests/test_shadowlords_creation.py`: todas as combinações de Ocupação, Origem e faixa de Sabedoria, com violações recusadas.
- `test_system_rolls.py`: limite 12/13, gasto de PV, dano mínimo e as 18 faixas de Maldição com dados forçados.
- `test_api.py`: rotas novas na lista de 401.
- `supabase/tests/rpg_shadowlords_*.test.sql`: criação, custos de XP e jogador gastando e recuperando PV.
- Assistente em `/dev/sheet-wizard`, no desktop e em 390 px.
- HawkScan após as fases 3 e 4, que mudam rotas ou gravação.

## 7. O que já foi verificado

| Verificação | Resultado |
|---|---|
| Protótipo de criação em Python | 174.960 combinações, 0 divergência |
| Combinações Ocupação × Origem × faixa de Sabedoria | 972 de 972 têm escolha válida |
| Mesmo protótipo no Postgres local e em TypeScript | 1.500 amostras em cada, 0 divergência |
| `pytest` do backend, sem alterações | 1.827 aprovados (Python 3.13; o CI usa 3.14) |
| Testes do banco com a linha da fase 0 corrigida, numa cópia | 1.318 asserções, 0 falha |

**Falhas que já existem no repositório:**

- `test:db` não sobe. O commit `a222948` passou as políticas para texto, mas a tabela simulada em `scripts/test-db.mjs` ainda declara `owner_id uuid`.
- `priority-points.test.mjs` tem 1 falha entre 7 testes: a amostra do backend não confere com o modelo V3.

**Não verificado:** suíte web completa, testes do celular, lint, build, assistente no navegador e PV como `track` em execução (conclusão por leitura do código).

## 8. Decisões do dono do projeto

### D1. Licença

O manual é CC BY-NC-SA 4.0. O repositório é público, não tem arquivo de licença, e `docs/MONETIZACAO.md` prevê anúncios e afiliados. A cláusula NC proíbe uso com finalidade comercial, e a SA exige a mesma licença em material derivado.

Medidas que o plano já adota: crédito e link no aplicativo, aviso de licença próprio nos arquivos de dados, efeitos descritos em palavras próprias, nenhum PDF ou arte no repositório, nenhum link de afiliado e nenhuma exibição do sistema em página com anúncio.

**Recomendo pedir autorização escrita aos autores antes de publicar.** Isso não impede o desenvolvimento em ambiente fechado, mas a branch é pública: os dados da fase 1 já contariam como distribuição. Confiança média; isto não é parecer jurídico.

### D2. Escopo da primeira versão

Recomendo fases 0 a 4. A alternativa é incluir a mesa (fase 5) antes de liberar.

### D3. Perdição e Dádiva

Os documentos da casa citam os dois termos sem defini-los, e o manual não os traz. Efeito num teste contra 13 com modificador 0 (base: 25,9%):

| Opção | Perdição | Dádiva |
|---|---|---|
| **±1 fixo** | 16,2% | 37,5% |
| 4d6, mantendo os 3 piores ou melhores | 10,5% | 48,8% |
| ±1d6, como no SotDL | 5,4% | 66,4% |

Recomendo ±1 fixo. O ±1d6 quase anula a chance de sucesso num jogo em que o bônus típico vai de 0 a +3. A decisão só bloqueia a fase 7.

### D4. PV máximo após subir um modificador

O manual não responde. Proposta: o PV máximo acompanha o modificador, porque a fórmula fica única. A alternativa congela o valor da criação e exige um campo a mais.

### Lacunas do material complementar

- "Vigor" parece ser Saúde, e "Ocultação" parece ser Furtividade. Falta confirmação.
- "Montaria 13" não informa o atributo do teste.
- O Guia de Aventuras é citado, mas não foi enviado.
- A tabela expandida omite arcos, besta, funda e punhal, presentes no manual. Proposta: unir as duas listas.
- Os eventos derivam de Trench Crusade, propriedade de terceiros. Ficam fora do repositório até haver permissão.
- Os valores das quatro fichas pré-prontas não foram lidos: o texto extraído traz só o formulário em branco.

## 9. Riscos

| Risco | Tratamento |
|---|---|
| Uso comercial de conteúdo NC | D1 antes da fase 1 |
| Regressão no banco sem aviso, pois `test:db` não sobe | Fase 0 antes de qualquer migração |
| Botão "Rolar" alterar o assistente dos outros sistemas | Ativação por configuração; testes dos sistemas atuais |
| Campanha não recebe correções do modelo | Modelo aprovado é versionado; o gestor aprova a versão nova |
