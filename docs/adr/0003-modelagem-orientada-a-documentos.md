# 0003. Modelagem orientada a documentos

Status: aceita. M0 concluída em 28/11/2026; M1 a M5 pendentes.

## Contexto

O PDF do livro de regras é o parâmetro do sistema. Ele entra como `library_sources`, vira trechos com embedding em `document_chunks`, passa por um `extraction_jobs` e sai como um modelo de ficha em `system_templates.schema`. Esse modelo já é um documento JSON: campos, passos de criação, regras de distribuição, pacotes de clã, poderes e catálogos. A ficha também já é um documento: `character_sheets.values` guarda os valores que o modelo define.

O resto do banco não segue essa ideia. Em 80 migrações há 90 tabelas, e 28 delas existem para um sistema só:

| Prefixo | Tabelas | Exemplos |
|---|---|---|
| `hunter_` | 8 | células, vínculos, alvos, redenções, rolagens |
| `v5_` | 6 | caçadas, laços de sangue, rolagens, ações do regente |
| `one_ring_` | 6 | Companhia, membros, focos, eventos, renovação por sessão |
| `v3_` | 3 | estado de vida, operações de vida, testes |
| `demon_` | 2 | catálogo e ativação de evocações |
| outros | 3 | `second_inquisition_events`, `experience_cost_rules`, `experience_trait_categories` |

Cada sistema novo do PDF hoje pede tabelas, RPCs, políticas de RLS e telas próprias. A regra mora no PDF e no modelo extraído, mas o formato do dado mora nas migrações. A modelagem orientada a documentos inverte isso: o documento extraído do PDF descreve também o formato do que o jogo grava.

O mobile já trabalha assim. O `SyncEngine` envia trocas por caminho (`path`, `before`, `after`) dentro de `data`, e `entity_fields` diz quais caminhos cada tipo aceita.

## Decisão

Os documentos ficam em colunas JSONB no Postgres do Supabase. Login, RLS, Realtime, Storage, as RPCs com trava de versão e a sincronização do mobile dependem dele, e trocar de banco obrigaria a reescrever autorização e sincronização inteiras. Um banco de documentos separado não traz ganho que o JSONB não cubra neste volume.

### Agregados

Um documento é um agregado: o que é lido junto, gravado junto e tem um só dono. Cada documento tem `id`, `campaign_id`, `version` (trava otimista, como hoje) e o corpo JSONB.

1. **Fonte** (`library_sources`, `document_chunks`): continua relacional. O PDF é binário no Storage, e os trechos precisam de índice vetorial por linha.
2. **Sistema** (`system_templates`): o documento extraído do PDF. Ganha três partes além de `fields` e das regras de criação:
   - `provenance`: para cada campo e regra, a fonte e a página de onde veio (`{ source_id, page }`). Hoje só há `page_references` no modelo inteiro.
   - `parts`: o formato das partes da ficha que hoje são tabelas próprias (estado de vida do V3, Desespero do Caçador, Fome e Ressonância do V5). Cada parte é um JSON Schema.
   - `event_kinds`: os tipos de evento que o sistema registra (rolagem, caçada, ativação de evocação, teste de vida), cada um com seu JSON Schema de `payload`.
   O documento do sistema é imutável por versão. Uma nova extração gera uma nova versão.
3. **Ficha** (`character_sheets`): o documento do personagem. Junta em um corpo só os `values`, o inventário (`character_inventory`), o estado de vida do V3 (`v3_life_states`), a lista de compras e os favoritos de catálogo. Tudo isso pertence a uma ficha, é lido com ela e tem tamanho limitado.
4. **Segredos da ficha** (`character_sheet_secrets`): continua separado. A RLS precisa esconder as notas privadas dos outros jogadores, e o Postgres não filtra partes de uma linha.
5. **Grupo** (novo `campaign_groups`, com `kind`): a Companhia de O Um Anel e a célula do Caçador viram o mesmo agregado. Membros, focos, vínculos e alvos ficam dentro do documento, porque só existem dentro do grupo.
6. **Campanha** (`campaigns`): ganha um corpo com as configurações que hoje são tabelas de uma linha (`campaign_experience_settings`, `campaign_now_playing`) e as listas curtas (facções, deixas de música, playlist).
7. **Mapa** (`maps`): já é documento (`document`). Pinos e objetos interativos entram nele. Pedidos de ação dos jogadores continuam em tabela, porque cada pedido tem autor e aprovação própria.
8. **Eventos** (`character_sheet_events`, ampliada): um fluxo só, somente de acréscimo, com `kind` e `payload` JSONB validado pelo `event_kinds` do sistema. Ele substitui as tabelas de histórico por sistema: `v5_roll_records`, `v5_hunts`, `v5_blood_events`, `v5_blood_bond_drinks`, `v5_regnant_actions`, `hunter_roll_records`, `hunter_events`, `demon_evocation_activations`, `v3_sheet_tests`, `v3_life_operations`, `second_inquisition_events` e `character_advances`. Eventos crescem sem limite, por isso não entram no documento da ficha.

### Continua relacional

Contas e perfis, membros e convites da campanha (a RLS de tudo depende deles), auditoria, orçamento de IA, marketplace, OAuth do Spotify, chat e sessões de voz. São tabelas com consultas por linha, regras de acesso por linha ou dados de terceiros.

### Regra para embutir ou referenciar

Um dado entra no documento quando as quatro condições valem: tem um dono só, é lido com ele, muda junto com ele e tem tamanho limitado. Se uma delas falha, ele vira documento próprio ou evento. Exemplos: o inventário entra na ficha; as rolagens não entram (crescem sem limite); as notas privadas não entram (acesso diferente); o vínculo de sangue entre duas fichas vira parte do documento do grupo ou um evento, porque tem dois donos.

### Validação

O banco garante o formato e o backend garante a regra, como já acontece com `creation_rules.py`. A proposta previa o `pg_jsonschema` no banco. A M0 trocou isso por funções SQL simples sobre `jsonb_typeof`, por dois motivos: a extensão não está confirmada no Supabase de produção, e o PGlite dos testes de banco não a tem. Essas funções conferem a forma das partes (chaves, tipos, limites). O conteúdo de um evento ou de uma parte da ficha contra o JSON Schema declarado fica para o backend, que valida antes de gravar. Ativar o `pg_jsonschema` continua possível numa etapa posterior.

## Migração

Nenhuma migração antiga é editada. Cada etapa é uma migração nova, e cada uma mantém a API e o mobile funcionando:

1. **M0, validação**: concluída. A migração `20261128100000_system_document_parts.sql` cria `private.system_document_parts_valid` e a restrição `system_templates_document_parts_valid`. As três partes são opcionais: os modelos gravados não foram reescritos, e uma parte ausente vale como vazia.
   - Formato no banco: `provenance` aceita até 300 entradas `{ source_id, page }`. `parts` aceita até 20 entradas `{ label, json_schema }`, e `event_kinds` até 50 entradas `{ label, payload }`. Cada JSON Schema precisa ser `type: object` com até 16 KiB.
   - Referências no backend: `app/domain/system_document.py` faz o mesmo controle de formato e confere as referências. Cada chave de `provenance` precisa ser um campo, uma regra, uma parte ou um evento do modelo, e uma parte não pode repetir o id de um campo. `TemplateDraft` e o formato particionado aceitam as três partes.
   - Tipos: `shared/rules/sheet-template.ts` ganhou os tipos opcionais para o web e o mobile.
   - Testes: `supabase/tests/system_document_parts.test.sql` tem 14 asserções e `backend/tests/test_system_document.py` tem 12 testes.
2. **M1, eventos**: ampliar `character_sheet_events` com `payload`, copiar as 12 tabelas de histórico para ela e criar views com os nomes antigos para leitura. As RPCs passam a gravar no fluxo único.
3. **M2, ficha**: mover inventário, estado de vida, lista de compras e favoritos para o corpo da ficha. As tabelas antigas viram views até web e mobile pararem de usá-las.
4. **M3, grupos**: criar `campaign_groups` e copiar Companhias e células.
5. **M4, campanha e mapa**: mover as configurações de uma linha e os pinos.
6. **M5, limpeza**: remover views e tabelas antigas quando nenhum código as ler.

O `entity_fields` do mobile passa a apontar caminhos dentro dos documentos (`inventory`, `life_state`), sem tipos novos de entidade.

## Consequências

Um sistema novo extraído do PDF passa a precisar só de um documento de sistema: sem tabela, RPC ou política nova. As telas leem `parts` e `event_kinds` em vez de ter um componente por tabela.

As consultas que cruzam fichas (por exemplo, todas as caçadas da campanha) passam a ler um fluxo único filtrado por `kind`, com índice em `(campaign_id, kind, created_at)`.

As RPCs que hoje travam linhas de tabelas próprias passam a travar a versão do documento. Duas edições na mesma ficha, em partes diferentes, disputam a mesma versão; o mobile já trata isso como conflito por caminho.

## Falta confirmar

- Se `pg_jsonschema` está disponível no projeto Supabase de produção, para uma validação de conteúdo no banco: [falta detalhe real].
- A M0 não foi aplicada a nenhum banco real, só ao PGlite dos testes: [falta detalhe real].
- O volume atual de linhas nas tabelas de histórico, que define o tempo da cópia da M1: [falta detalhe real].
- Se o extrator do PDF consegue devolver a página de cada campo, que alimenta `provenance`: [falta detalhe real].
