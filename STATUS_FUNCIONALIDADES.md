# Funcionalidades do RPG-Atlas

Atualizado em **31/12/2026**, com base no código deste repositório, nos registros de entrega e nas suítes executadas nesta data.

Esta revisão substitui a avaliação de 15/10/2026 e incorpora as entregas do [checklist final](CHECKLIST_IMPLEMENTACAO_FINAL.md), que adota outra escala. Os itens sem mudança de faixa mantêm a descrição anterior. Nenhum percentual certifica operação em produção.

**Nota de 29/12/2026:** MÖRK BORG ficou jogável na web e no celular. O que foi conferido e os limites estão no [checklist do sistema](docs/CHECKLIST_MORK_BORG.md). Os percentuais abaixo não incluem o sistema.

**Nota de 30/12/2026:** os itens COF, INV e EXP foram revistos conforme o [critério de cofre e inventário](docs/CRITERIO_COFRE_INVENTARIO.md), com Supabase local. As migrations de `20270114100000` a `20270114121000` já estão no Supabase de destino (conferido em 31/12/2026); os itens abaixo que ainda as citam como pendentes não foram reavaliados.

**Nota de 31/12/2026:** os itens ATL e SIS foram revistos conforme o [critério de Atlas e sistemas](docs/CRITERIO_ATLAS_SISTEMAS.md), com Supabase local. Doze migrations dessa entrega, com datas de `20270110120000` a `20270115100000`, ainda não foram aplicadas no Supabase de destino. Aplique-as antes de publicar a web e publique a web logo em seguida. O `supabase db push` precisa de `--include-all`, porque onze delas têm data anterior às últimas da `main`.

## Critério dos percentuais

- **100% | Implementada:** entrega delimitada presente e validada localmente. Esse percentual não comprova operação em produção.
- **75% | Em processo:** código e interface ou rota conectados; falta validar o fluxo real, aplicar a migration ou concluir uma parte da entrega.
- **50% | Em processo:** implementação parcial, como um motor isolado, um modelo inicial ou uma interface sem integração completa.
- **25% | Em processo:** estrutura de banco, configuração ou demonstração inicial; o fluxo funcional ainda precisa ser desenvolvido.
- **0% | Não implementada:** nenhum fluxo funcional encontrado no repositório.

Os percentuais são estimativas de conclusão do escopo descrito em cada item. Eles não medem horas trabalhadas, cobertura de testes ou prazo de entrega. “Em processo” significa parcialmente implementada, sem afirmar que há um agente trabalhando nela neste momento.

## Resumo

- **76,0% de conclusão do aplicativo**, pela média simples de 156 funcionalidades.
- **39 implementadas:** 25,0% dos itens.
- **111 em processo:** 71,2% dos itens; 101 delas estão em 75%.
- **6 não implementadas:** 3,8% dos itens.
- **Fichas modulares:** treze itens (FIC) passaram de 75% para 100% depois dos testes com contas reais no Supabase local. A média era 67,5%.
- **Comparação com a versão de 15/10/2026, antes dessa mudança:** os mesmos 144 itens passaram de 56,9% para 67,4%. Os outros 12 itens cobrem sistemas e módulos que estavam fora da conta. O resumo antigo mostrava 142 itens e 52,6% porque não foi recalculado em novembro.
- O número depende desta divisão de funcionalidades. Ele não mede o esforço necessário para lançar o produto, e o item em 75% ainda não foi validado com banco e contas reais.

## Aplicação web e acesso em diferentes dispositivos

- **WEB-01 | 75% | Em processo:** interface responsiva para celular e computador. A página inicial foi conferida em tela larga e com largura de 390 px; os fluxos autenticados ainda precisam de teste em dispositivos reais.
- **WEB-02 | 75% | Em processo:** aplicação acessível pelo navegador, com Next.js e API FastAPI. A execução local funciona; falta publicar e validar o endereço final.
- **WEB-03 | 50% | Em processo:** PWA com manifest, ícone e abertura em janela própria. O site só registra service worker na entrada offline de O Um Anel; o aplicativo em `mobile/` tem o seu. Em 28/12/2026, o build do mobile falhou por falta de `_shell.html`. Falta corrigir isso e testar a instalação em Android, iOS e computador.
- **WEB-04 | 75% | Em processo:** acesso offline a campanhas e fichas pelo aplicativo em `mobile/`, com IndexedDB. No site, só O Um Anel abre sem rede. Falta testar em aparelho real.
- **WEB-05 | 75% | Em processo:** fila de alterações offline, sincronização autenticada e tratamento de conflitos no mobile, com testes locais. Falta o ensaio em aparelho real e no Supabase de destino.
- **WEB-06 | 75% | Em processo:** dados compartilhados entre celular e computador pelo Supabase. Campanhas, fichas e playlists têm código de persistência; as migrations estão no Supabase de destino; falta testar duas sessões reais.

Evidências: [manifest](frontend/app/manifest.ts), [estilos responsivos](frontend/app/globals.css) e [painel da campanha](frontend/components/campaign-workbench.tsx).

## Contas, campanhas e permissões

- **CAM-01 | 75% | Em processo:** login por link enviado ao e-mail de uma conta já cadastrada. O formulário impede cadastro automático; falta validar envio e entrada no Supabase de destino.
- **CAM-02 | 75% | Em processo:** callback de autenticação e manutenção da sessão nas rotas privadas. Falta teste com conta real.
- **CAM-03 | 75% | Em processo:** saída da conta. A rota existe; falta conferir o fluxo autenticado completo.
- **CAM-04 | 75% | Em processo:** criação de campanha com nome e descrição, vinculada ao dono autenticado. Falta validar a gravação no banco de destino.
- **CAM-05 | 75% | Em processo:** listagem das campanhas acessíveis ao usuário. As políticas RLS da consulta estão no Supabase de destino; falta testar com contas reais.
- **CAM-06 | 75% | Em processo:** página própria de cada campanha com validação do identificador e consulta autorizada.
- **CAM-07 | 75% | Em processo:** papéis de dono, mestre, jogador e convidado, com restrições previstas nas migrations e na interface. Falta testar cada papel contra o banco.
- **CAM-08 | 75% | Em processo:** convites por e-mail ou código, aceite, troca de papel e remoção de participantes, com pgTAP local. Falta configurar o envio de e-mail e testar com contas reais.
- **CAM-09 | 75% | Em processo:** edição dos dados e exclusão da campanha pelo dono, com confirmação na interface. Falta validar no Supabase de destino com contas reais.
- **CAM-10 | 75% | Em processo:** perfil do usuário com tela de edição em `/app/perfil`. Falta validar no Supabase de destino com contas reais.

Evidências: [criação de campanha](frontend/app/app/actions.ts), [login](frontend/components/login-form.tsx), [rota da campanha](frontend/app/app/campaign/[id]/page.tsx) e [migration base](supabase/migrations/20260930002251_rpg_core.sql).

## Fichas modulares e cálculos

- **FIC-01 | 100% | Implementada:** editor para criar campos e alterar identificador, rótulo, obrigatoriedade e tipo. Conferido na interface com mestre autenticado e releitura no Supabase local.
- **FIC-02 | 100% | Implementada:** campos de texto, número, seleção, checkbox e coleção, com opções configuráveis. O teste do FIC-01 cobre os cinco tipos.
- **FIC-03 | 100% | Implementada:** validação de templates no backend, com rejeição de campos e expressões inválidos. Há testes em `test_templates.py`.
- **FIC-04 | 100% | Implementada:** avaliação restrita de fórmulas, sem execução livre de código, com dependências entre campos. `test_sheet_calculations.py` cobre operadores, encadeamento, ciclos e limites.
- **FIC-05 | 100% | Implementada:** recálculo automático de valores derivados após alteração da ficha, com espera de 400 ms antes da consulta. Conferido na interface autenticada: uma consulta por rajada de teclas.
- **FIC-06 | 100% | Implementada:** rolagem comum de dados no backend, com validação da expressão e retorno dos dados, modificador e total.
- **FIC-07 | 100% | Implementada:** campos de rolagem nas fichas e exibição de dados, modificador e total na interface, com login real no Supabase local.
- **FIC-08 | 100% | Implementada:** salvamento de modelos aprovados por campanha, reservado ao mestre ou dono. As recusas aos outros papéis foram conferidas com releitura.
- **FIC-09 | 100% | Implementada:** seleção de modelos aprovados e criação de fichas vinculadas ao modelo da mesma campanha. O banco recusa modelo de outra campanha ou sem aprovação.
- **FIC-10 | 100% | Implementada:** criação, leitura e atualização de fichas pela interface, com releitura em sessão nova. O celular conectado grava fichas nos nove modelos base; falta o ensaio em aparelho.
- **FIC-11 | 100% | Implementada:** exclusão de ficha pela API e pelo editor, por dono e mestre, com conflito quando a versão está desatualizada.
- **FIC-12 | 100% | Implementada:** mestre e dono da campanha veem todas as fichas; jogador e convidado leem as dos jogadores, sem campos privados e sem escrita. A matriz de papéis foi testada com contas reais no Supabase local. O celular ainda não mostra fichas de outros jogadores.
- **FIC-13 | 100% | Implementada:** controle de versão para evitar sobrescrever uma ficha alterada em outra sessão. Duas gravações simultâneas produzem um único vencedor.
- **FIC-14 | 100% | Implementada:** proteção de modelos aprovados que já tenham fichas, exigindo nova versão para mudar o schema. O trigger foi testado no banco local, inclusive com `service_role`.
- **FIC-15 | 100% | Implementada:** modelo V5 com 9 atributos e 27 habilidades, Fome, Humanidade, Manchas, campos dramáticos e coleções; calcula Saúde e Vontade máximas. A criação aplica clã, predador, ancilla, Sangue-Ralo e Convicção mínima na web, na API e no banco. O que depende do livro básico está em `docs/REGRAS_V5_CONFERENCIA_20261112.md`.
- **FIC-16 | 75% | Em processo:** oito modelos iniciais (Vampiro V5, Vampiro V3, Caçador, O Um Anel, Shadow of the Demon Lord, Demônio: A Queda, Mutantes & Malfeitores e Shadowlords), editáveis e sujeitos à aprovação do mestre. Faltam as páginas de criação de V3 e Demônio, além de Caçador, Shadow of the Demon Lord e o básico do V5; veja `docs/CONFERENCIA_MODELOS_FIC16.md`.
- **FIC-17 | 75% | Em processo:** importar/exportar JSON Nexus com modelo, valores, efeitos e inventário; restauração cria ficha nova com modelo idêntico aprovado. A importação do Atlas e o formato universal d20 funcionam na web, com restauração conferida por login real. Faltam a conferência do bloco de D&D com o SRD 5.2.1 e a importação de herói evoluído de O Um Anel pelo celular conectado.
- **FIC-18 | 100% | Implementada:** histórico das últimas 50 versões da ficha, com comparação e restauração, conferido pela interface com contas reais no Supabase local.
- **FIC-19 | 75% | Em processo:** Shadowlords Mini System 3ª Edição: modelo, criação guiada com rolagens, testes, feitiços, PV e XP, com crédito CC BY-NC-SA 4.0 na ficha. A rolagem com login real foi conferida no Supabase local. Faltam a migração no banco de destino e a autorização dos autores; veja `docs/CHECKLIST_SHADOWLORDS.md`.

Evidências: [editor de fichas](frontend/components/sheet-builder.tsx), [cálculos](backend/app/domain/sheet_calculations.py), [rotas de fichas](backend/app/adapters/inbound/http/sheets.py), [migration de fichas](supabase/migrations/20261014100000_modular_character_sheets.sql) e [testes](backend/tests/test_sheets.py).

## Música e Spotify

- **MUS-01 | 75% | Em processo:** cadastro de links de playlists do Spotify na campanha, com validação do domínio e do identificador. Aceita o link copiado do app do Spotify, com `?si=`.
- **MUS-02 | 75% | Em processo:** listagem e abertura das playlists compartilhadas, com player incorporado do Spotify no painel (usa a sessão do Spotify do navegador; sem login, trechos de 30 s). Os links são gravados no Supabase; falta testar em duas contas ou dispositivos.
- **MUS-03 | 75% | Em processo:** inclusão e remoção de playlists pelo mestre ou dono, com leitura permitida aos membros. Políticas conferidas no Supabase remoto em 29/12/2026, iguais ao repositório; dono, mestre, jogador, convidado, não membro e membro removido passam no pgTAP local. Falta testar com contas reais.
- **MUS-04 | 75% | Em processo:** conexão da conta Spotify por OAuth (Authorization Code com client secret no backend). O state é guardado só como hash, vale 10 minutos, serve uma vez e fica preso ao usuário que pediu. Os tokens ficam em tabela que só a chave de serviço lê, e o refresh acontece no backend. Só `invalid_grant` apaga a conexão; credencial errada do app preserva os tokens. Falta cadastrar o app no Spotify e testar contra a conta real.
- **MUS-05 | 75% | Em processo:** controle de reprodução pelo painel de música: play, pausa, anterior/próxima, volume, troca de aparelho e "Tocar na conta" para cada playlist da campanha. Exige Spotify Premium; contas Free veem o aviso após o primeiro comando e continuam com o player incorporado, porque o Spotify não informa mais o plano a apps do nível Personal. Testado com respostas simuladas do Spotify; falta testar na conta real.
- **MUS-06 | 75% | Em processo (11/11/2026):** o narrador publica o que toca em `campaign_now_playing` (Realtime); o jogador vê o aviso e pode "Acompanhar" (toca a mesma playlist/faixa na posição atual, com Premium) ou abrir o player incorporado. Migration `20261111120000` com pgTAP; políticas e publicação Realtime conferidas no remoto em 29/12/2026. Falta testar com duas contas reais.
- **MUS-07 | 75% | Em processo (11/11/2026):** criar playlist, renomear, ver/adicionar/remover faixas (endpoints `/items` do Spotify), busca de faixas, "Na fila" e cues musicais com `spotify_uri` e botão "Tocar cena". Exige reconectar a conta (escopos `playlist-read-private`, `playlist-modify-private`, `playlist-modify-public`). Testado com respostas simuladas.

Os casos manuais estão no [roteiro de teste do Spotify](docs/ROTEIRO_TESTE_SPOTIFY.md).

Evidências: [painel de playlists](frontend/components/spotify-playlist-panel.tsx), [cartão da conta](frontend/components/spotify-account-card.tsx), [rotas do Spotify](backend/app/adapters/inbound/http/spotify.py), [serviço OAuth e Web API](backend/app/adapters/outbound/spotify/web_api.py), [testes da API](backend/tests/test_spotify.py), [migration de playlists](supabase/migrations/20261014031622_campaign_playlist_links.sql) e [migration da conexão](supabase/migrations/20261102100000_spotify_connections.sql).

## Probabilidade preditiva V5

- **V5-01 | 100% | Implementada:** motor de probabilidade exata conforme parada, Fome e dificuldade; testes com enumeração de faces para paradas pequenas e casos analíticos de rerrolagem aprovados. A interface e a API remota têm validação própria ainda pendente.
- **V5-02 | 100% | Implementada:** cálculo de crítico sujo e falha bestial com Dados de Fome, conferido por enumeração independente de faces e limites de entrada.
- **V5-03 | 100% | Implementada:** comparação com rerrolagem de Vontade que escolhe os melhores dados comuns e preserva os Dados de Fome. Os testes conferem o resultado por enumeração de todas as escolhas.
- **V5-04 | 75% | Em processo:** painel com percentuais e barras, atualizado após mudanças nos parâmetros, com espera de 250 ms antes da consulta.
- **V5-05 | 75% | Em processo:** curva que compara até seis paradas em várias dificuldades, com e sem rerrolagem. Falta validar na interface autenticada.
- **V5-06 | 75% | Em processo:** Fome, efeitos e dano da ficha entram na previsão. O painel de ações combina atributo e habilidade; a previsão conserva parada manual e tags de contexto.
- **V5-07 | 75% | Em processo:** rolagem autenticada com dados comuns e de Fome, rerrolagem única com gasto de Vontade e registro no banco. Falta validar no Supabase de destino com contas reais.

Evidências: [motor de probabilidade](backend/app/domain/v5_probability.py), [testes por enumeração](backend/tests/test_v5_probability.py), [rota V5](backend/app/adapters/inbound/http/v5.py) e [painel V5](frontend/components/v5-probability-panel.tsx).

## Mapas

- **MAP-01 | 75% | Em processo:** geração procedural de mapas táticos com salas, corredores e paredes, disponível por rota autenticada.
- **MAP-02 | 75% | Em processo:** repetição de mapas por seed, com largura, altura e quantidade de salas escolhidas na interface. Falta validar no Supabase de destino com contas reais.
- **MAP-03 | 75% | Em processo:** editor visto de cima em SVG no painel Mapas, com zoom, arrasto e pinça. Mapas gerados (v1) abrem como fundo somente leitura. Testado no navegador com dados falsos em `/dev/map-editor` (só em `next dev`; 404 em produção): casa, porta, sombra, objetos, pins de NPC/item/personagem, desfazer e prévia do jogador. Falta o teste com Supabase real (login, envio de foto, RPCs).
- **MAP-04 | 75% | Em processo:** ferramentas de muro (desenho livre, ímã nas pontas e na grade, Shift em 15°), casa (retângulo ou polígono), porta presa ao muro, sombra, objeto, pin e borracha, com desfazer/refazer. O demo PixiJS foi removido.
- **MAP-05 | 75% | Em processo:** sombras desenhadas pelo narrador e névoa por jogador, em regiões, com pgTAP local. Falta validar no Supabase de destino com contas reais.
- **MAP-06 | 75% | Em processo:** documento v2 com até 2000 estruturas e 300 pins, validado no banco (`20261023100000_map_editor_portraits.sql`) e coberto por pgTAP local. Migration aplicada no Supabase de destino; falta testar com contas reais.
- **MAP-07 | 75% | Em processo:** kits por sistema: medieval (O Um Anel, Shadow of the Demon Lord) e cidade moderna (Vampiro V5, Caçador) para muros, pisos, portas, objetos e ícones de NPC/item; camadas ocultáveis. Luz por célula pendente.
- **MAP-08 | 75% | Em processo:** visão do jogador redigida pela RPC `get_player_map`, com linha de visão bloqueada por paredes e portas. Cada jogador move só o pin da própria ficha. Falta validar no Supabase de destino com contas reais.
- **MAP-09 | 50% | Em processo:** jogadores recebem invalidação por `map_notifications` (Realtime) e recarregam o mapa. Edição simultânea de vários narradores pendente.
- **MAP-10 | 75% | Em processo:** importação e exportação JSON; exportação PNG, WebP, PDF e Universal VTT, conferida no Chromium. Falta testar no Safari e com retratos do Supabase de destino. Critério em `docs/MAPAS_EXPORTACAO_RETRATOS.md`.
- **MAP-11 | 75% | Em processo:** pins de personagem com o retrato da ficha (bucket privado `character-portraits`, 512×512 WebP). A foto é exigida na criação, ao salvar fichas antigas e ao restaurar backup, na web e no app; O Um Anel v3 segue com retrato opcional. No app, a foto fica no aparelho e sobe quando o servidor confirma a ficha. Falta validar no Supabase de destino com contas reais.

Evidências: [gerador de mapas](backend/app/domain/tactical_maps.py), [editor](frontend/components/map-editor/map-editor.tsx), [renderizador SVG](frontend/components/map-editor/map-canvas.tsx), [kits](frontend/lib/map-kits.ts) e [migration](supabase/migrations/20261023100000_map_editor_portraits.sql).

## Geração de NPCs, inimigos e itens

- **GER-01 | 75% | Em processo:** NPCs com nome, resumo e detalhes originais, no painel e na API. Testes locais conferem a concordância de gênero em toda combinação de nome e ofício, o preenchimento dos campos em 2000 seeds e os rótulos em português; segredo e gancho aparecem só no quadro do narrador. Falta o teste no Supabase remoto.
- **GER-02 | 75% | Em processo:** inimigos com descrição e perfil de cena. Com bloco de combate, a ameaça acompanha a dificuldade; sem bloco, vem da seed. A escala de 1 a 5 é própria do gerador. Verificado por testes locais, falta o teste no Supabase remoto.
- **GER-03 | 75% | Em processo:** itens com descrição e características. O tipo combina com o nome, o resumo forma uma frase em toda combinação e a API recusa bloco de combate para item. Verificado por testes locais, falta o teste no Supabase remoto.
- **GER-04 | 75% | Em processo:** a seed repete o conteúdo, inclusive depois de passar pelo JavaScript (seeds sorteadas até 2^53 - 1; a API ainda aceita até 2^64 - 1). Painel e API aplicam os mesmos limites aos campos de sistema, e o painel envia o nome do sistema. Falta o teste no Supabase remoto.
- **GER-05 | 50% | Em processo:** blocos de combate para seis sistemas e quatro dificuldades, com a situação de cada número na API e no painel. Shadowlords tem números conferidos no manual; o valor de iniciativa fica pendente porque o manual não o define. Os números de V5, V3, Caçador e Shadow of the Demon Lord seguem pendentes. Em O Um Anel, os blocos Padrão e Chefe e a ordem de ação (heróis antes dos adversários) foram conferidos em tradução não oficial, com esse rótulo no painel; Fraco e Perigoso seguem pendentes. Detalhes na [conferência dos blocos](docs/REGRAS_BLOCOS_COMBATE_CONFERENCIA_20261229.md).
- **GER-06 | 75% | Em processo:** mapas, NPCs, inimigos e itens são salvos na campanha e editados no painel Mundo. NPC ou inimigo com bloco entra no combate por botão ou pela inserção automática (desligada por padrão), sem criar um segundo registro no Mundo. Verificado com testes de banco locais (PGlite e Postgres 16) e de tela com API simulada. Faltam aplicar a migration `20261230120000` e testar no Supabase remoto; a API precisa ser publicada antes do frontend ou junto.

Evidências: [gerador de conteúdo](backend/app/domain/content_generator.py), [rotas de geração](backend/app/adapters/inbound/http/generators.py) e [painel](frontend/components/generation-panel.tsx).

## Segunda Inquisição

- **SI-01 | 75% | Em processo:** motor conectado à campanha por API autenticada, com eventos de disciplina em público, violação da Máscara e vestígio digital confirmados pelo narrador. Falta validar o banco de destino.
- **SI-02 | 50% | Em processo:** pesos e limiares configuráveis para calcular pontuação e nível de alerta.
- **SI-03 | 75% | Em processo:** respostas de contenção, monitoramento e bloqueio financeiro com estatísticas genéricas, exibidas no painel e aplicáveis à campanha. Falta conferir os números no livro.
- **SI-04 | 75% | Em processo:** painel exclusivo do narrador para registrar, consultar e retirar confirmações da SI, com pontuação, nível, respostas e JSON. Falta teste autenticado remoto.
- **SI-05 | 75% | Em processo:** eventos imutáveis com autor e data de confirmação carimbados pelo banco; API reconstrói o estado de todos os eventos e recusa exceder 1000. Migration aplicada no Supabase de destino; falta testar com contas reais.
- **SI-06 | 75% | Em processo:** aplicação das respostas ao mundo ou ao combate, por comando do narrador, com a origem registrada. Falta validar no Supabase de destino com contas reais.

Evidências: [motor da SI](backend/app/domain/second_inquisition.py), [API](backend/app/adapters/inbound/http/second_inquisition.py), [painel](frontend/components/second-inquisition-panel.tsx), [migration](supabase/migrations/20261015120000_second_inquisition.sql) e [testes da API](backend/tests/test_second_inquisition_api.py).

## Diagnóstico dramático da crônica

- **DRA-01 | 75% | Em processo:** painel identifica Apoiadores estruturados sem ameaça recente, com evidências da atividade registrada. A ausência de histórico é explicitada, sem afirmar que nada ocorreu na narrativa.
- **DRA-02 | 75% | Em processo:** conflitos entre Ambições e Desejos com alvo e polaridades estruturados pelo narrador. Texto livre da ficha não é interpretado automaticamente; falta teste remoto.
- **DRA-03 | 75% | Em processo:** atributos e habilidades reconhecidos do modelo são comparados ao histórico; o relatório exige amostra mínima e informa insuficiência de dados.
- **DRA-04 | 75% | Em processo:** relatório conectado com referências de atividade, metas e complicações, com testes de API e motor. Falta fluxo autenticado remoto.
- **DRA-05 | 75% | Em processo:** API lê fichas, modelos aprovados e atividade estruturada; o servidor registra as rolagens feitas com contexto da crônica. Rolagens com parada manual ficam de fora.
- **DRA-06 | 75% | Em processo:** painel privado do narrador com relatório e registro de uso de atributos, metas e complicações, além de ameaças a Apoiadores. Limites de 20 fichas e 500 atividades explícitos. Migration aplicada no Supabase de destino; falta testar com contas reais.

Evidências: [motor](backend/app/domain/chronicle_gaps.py), [API](backend/app/adapters/inbound/http/chronicle.py), [painel](frontend/components/chronicle-diagnostic-panel.tsx), [migration](supabase/migrations/20261015121000_chronicle_activity.sql) e [testes da API](backend/tests/test_chronicle_api.py).

## Biblioteca, PDFs e assistente de regras

- **RAG-01 | 25% | Em processo:** biblioteca privada com fontes, concessões de acesso por campanha e confirmação de direitos. O schema existe; falta o fluxo de cadastro na interface.
- **RAG-02 | 25% | Em processo:** fila de extração e rascunho para revisão. O endpoint atual devolve um template genérico; ainda não lê nem extrai o conteúdo de um PDF.
- **RAG-03 | 75% | Em processo:** busca textual autenticada em fontes autorizadas, concedidas à campanha e associadas a modelo aprovado.
- **RAG-04 | 75% | Em processo:** resultado com título da fonte, trecho e número da página. Falta validar a indexação e a consulta com documentos reais.
- **RAG-05 | 75% | Em processo:** consulta de página pela API, com controle de acesso à campanha e limite de conteúdo. A interface abre a página ao lado do trecho, com os termos marcados; falta testar com documentos reais.
- **RAG-06 | 25% | Em processo:** estrutura vetorial com coluna de embeddings no banco. A geração dos vetores e a busca semântica ainda não existem.
- **RAG-07 | 0% | Não implementada:** assistente conectado a uma LLM leve para responder perguntas de regras e lore com referências verificáveis.
- **RAG-08 | 0% | Não implementada:** envio de PDF com validação de extensão, MIME e conteúdo, quarentena e inspeção de arquivos.
- **RAG-09 | 0% | Não implementada:** leitura de PDF, OCR e divisão do conteúdo em trechos com páginas rastreáveis.
- **RAG-10 | 0% | Não implementada:** conector do Google Drive para importar material autorizado.
- **RAG-11 | 0% | Não implementada:** acervo V5 autorizado, indexado e validado para responder com a página correta do livro.

Evidências: [rotas de regras](backend/app/adapters/inbound/http/rules.py), [painel de busca](frontend/components/rules-search-panel.tsx), [migration de busca](supabase/migrations/20261014120000_campaign_rule_search.sql) e [rascunho de extração](backend/app/domain/extraction.py).

## Mundo, combate e colaboração

- **MES-01 | 75% | Em processo:** CRUD conectado de entidades e relações do mundo, com filtros, edição por versão e exportação. Falta teste remoto com papéis diferentes.
- **MES-02 | 75% | Em processo:** diário conectado com sessões, eventos, facções, filtros e exportações JSON/Markdown. Falta validar a gravação no banco.
- **MES-03 | 75% | Em processo:** modo de cena conectado a combate persistido, participantes, iniciativa, rodada, turno, pausa e eventos. Falta validar a gravação; atualização entre clientes é manual.
- **MES-04 | 25% | Em processo:** eventos do diário podem ser ligados a entidades do mundo, à mão. A propagação automática de consequências não existe.
- **MES-05 | 75% | Em processo:** presença ao vivo, chat com mensagens públicas, privadas e sussurros, e aviso de atenção do narrador. Falta validar no Supabase de destino com contas reais.
- **MES-06 | 75% | Em processo:** combate sincronizado por Realtime, com controle de versão e releitura ao reconectar. Falta testar com participantes distintos.
- **MES-07 | 0% | Não implementada:** conectores Roll20 e Foundry.
- **MES-08 | 75% | Em processo:** marketplace público de modelos em `/marketplace`, com votos, denúncia, cópia para a campanha e moderação. Falta validar no Supabase de destino com contas reais.

Evidências: [painel da campanha](frontend/components/campaign-workbench.tsx) e [schema do banco](supabase/migrations/20260930002251_rpg_core.sql).

## Painel do narrador em tempo real

- **GRU-01 | 75% | Em processo:** painel exclusivo de dono ou mestre com cards das fichas da campanha e filtro de personagens ativos na sessão. Falta testar com contas e dados reais.
- **GRU-02 | 75% | Em processo:** Fome com alerta a partir de 4, Vontade disponível, Humanidade e Manchas. Campos ausentes ou inválidos são identificados na interface.
- **GRU-03 | 75% | Em processo:** assinatura Supabase Realtime para recarregar fichas alteradas, indicador de conexão e atualização manual. A migration da publicação está no Supabase de destino; falta testar com contas reais.

Evidências: [painel do grupo](frontend/components/party-status-panel.tsx) e [migration Realtime](supabase/migrations/20261014140000_party_realtime.sql).

## Condições e modificadores

- **MOD-01 | 100% | Implementada:** motor de soma de bônus e penalidades por tags, com exceções e rejeição de IDs repetidos, valores fora dos limites e campos extras. Há testes de cálculo e de endpoints.
- **MOD-02 | 75% | Em processo:** cadastro, ativação, desativação e remoção de condições na ficha selecionada, com origem da regra. A migration de efeitos está no Supabase de destino; falta testar com contas reais.
- **MOD-03 | 100% | Implementada:** cálculo considera apenas os efeitos habilitados, dentro do escopo da ação e com duração válida; o retorno explica cada aplicação ou descarte.
- **MOD-04 | 75% | Em processo:** comando de encerrar cena reduz a duração dos efeitos ativos e ignora os que chegam a zero. Falta validar a persistência em duas sessões reais.
- **MOD-05 | 75% | Em processo:** estado de personagem compartilhado com Zustand por campanha, ligado ao rolador, aos campos de rolagem da ficha e à previsão V5.
- **MOD-06 | 75% | Em processo:** explicação dos bônus e penalidades na interface, com limites recalculados no servidor antes da rolagem.
- **MOD-07 | 75% | Em processo:** trilhas visuais de dano superficial/agravado com ajustes persistidos e penalidades automáticas no contexto físico ou mental. Rolagem e previsão compartilham o cálculo. Conversão automática do excesso de dano e teste remoto pendentes.
- **MOD-08 | 75% | Em processo:** 78 animações de estados em Canvas 2D (`shared/state-fx/`): 51 de partículas, com ideias de emissor do Effekseer e desenho próprio, e 27 folhas geradas por `scripts/condition-fx`. Aparecem nas etiquetas e no retrato da ficha, na web e no celular, e param com movimento reduzido. Galeria em `/dev/state-fx`. Falta ver o painel do grupo com login real.
- **MOD-09 | 75% | Em processo:** estados nos pinos de personagem do mapa, na web e no celular: os três mais graves e um contador "+N", com os nomes em texto abaixo do mapa. A releitura é a cada 15 segundos. A mesa recebe só nomes do catálogo, porque texto livre fica na ficha. Falta testar com contas reais.
- **MOD-10 | 75% | Em processo:** Torpor do V3 oculto da mesa até o narrador revelar (`v3_reveal_torpor`), com botão na web e no celular. O V20 fica para quando o sistema entrar na main.
- **MOD-11 | 75% | Em processo:** condições no celular: marcar, desligar, encerrar cena, remover e importar backup com condições. Depende de a API e a migration `20270120100000` estarem publicadas.

Evidências: [motor de modificadores](backend/app/domain/modifiers.py), [rotas](backend/app/adapters/inbound/http/modifiers.py), [painel](frontend/components/character-effects-panel.tsx), [estado da sessão](frontend/lib/character-session.tsx) e [migration de efeitos](supabase/migrations/20261014141000_character_effects.sql).

## Compêndio por tags

- **COM-01 | 75% | Em processo:** busca fuzzy com Fuse.js sobre nomes, descrições e tags. Falta validar o uso com o volume de conteúdo autorizado da campanha.
- **COM-02 | 75% | Em processo:** filtros por tipo, nível e tag manual de preservação da Máscara. Essa tag depende do cadastro do verbete, sem inferência automática sobre regras oficiais.
- **COM-03 | 75% | Em processo:** modal com custo, parada, duração e origem do verbete, aberto pelo compêndio ou pelo botão de Disciplina ou Vantagem na ficha.
- **COM-04 | 75% | Em processo:** inclusão de verbetes nas coleções de Disciplinas e Vantagens da ficha. O acervo inicial tem quatro exemplos originais de homebrew.
- **COM-06 | 75% | Em processo (11/11/2026):** tipos de verbete ampliados (Disciplina, Vantagem, Mérito, Defeito, Ritual, Magia, Poder, Item, Regra) e importação em lote JSON/CSV pelo narrador, com prévia, erros por linha e RPC `compendium_import_entries` (até 200, tudo ou nada, entra como pendente). Migration `20261111100000` com pgTAP.
- **COM-05 | 25% | Em processo:** a revisão do narrador exige página e autorização para verbetes licenciados, segregados por campanha. O acervo oficial V5 não foi cadastrado.

Evidências: [compêndio](frontend/components/compendium-panel.tsx), [índice de busca](frontend/lib/compendium.ts) e [exemplos originais](frontend/data/compendium-homebrew.json).

## Criação guiada e rastreadores de sangue

- **GUI-01 | 75% | Em processo:** assistente por etapas para modelos aprovados, com validação por campo, revisão e criação autenticada. Um herói de Mutantes & Malfeitores foi criado do início à revisão em 1280 e 390 px. Falta validar a gravação real.
- **GUI-02 | 75% | Em processo:** efeitos encadeados das escolhas de criação, como o Tipo de Predador, na API e nos assistentes. Alguns tipos aguardam conferência no suplemento.
- **SAN-01 | 75% | Em processo:** caçada com Ressonância e intensidade, que grava o efeito na ficha. Falta conferir as regras no livro e validar no destino.
- **SAN-02 | 75% | Em processo:** registro de ingestões por doador, grau e evolução do Vínculo de Sangue. Falta conferir as regras no livro e validar no destino.
- **SAN-03 | 75% | Em processo:** ações contra o Regente, com verificação da regra e decisão do narrador. Falta validar no Supabase de destino com contas reais.

## Cofre, portabilidade e apresentação da ficha

- **COF-01 | 100% | Implementada:** cópias locais por conta, busca por nome ou modelo, ordenação, renomeação, duplicação e exclusão independente da ficha remota. Com login real no Supabase local, a ficha remota não muda e outra conta no mesmo navegador não vê as cópias (`scripts/test-cofre-ui.mjs`, 9 de 9).
- **COF-02 | 100% | Implementada:** validação de backup Nexus, rejeição de campos extras, chaves perigosas, tipos incompatíveis e equipamento inválido. Limite de 1 MiB por ficha e 50 documentos por cofre. Confirmado em 30/12/2026 (`frontend/tests/domain.test.mjs`, na suíte web com 1.074 testes sem falha).
- **COF-03 | 100% | Implementada:** a cópia inclui efeitos e inventário, e a RPC cria a ficha nova numa transação com modelo aprovado idêntico. Item ou efeito inválido desfaz tudo no Postgres 17 local; a foto vai ao Storage real e é apagada se o banco recusa (`scripts/test-cofre-restore-ui.mjs`, 5 de 5). O perfil do companheiro na restauração depende da migration `20270114112000`, contada no INV-05.
- **COF-04 | 100% | Implementada:** impressão com tema por sistema, campos derivados recalculados (ou marcados como pendentes) e escaping dos valores. Salvar PDF depende do navegador. 1038 comparações com a API sem diferença (`scripts/test-print-parity.mjs`) e `frontend/tests/printable-sheet.test.mjs`. Os PDFs A4 gerados pelo Chromium foram conferidos visualmente em 30/12/2026, em 10 temas. As fontes dependem do aparelho de quem imprime.
- **COF-05 | 100% | Implementada:** ficha e cofre do Atlas passam por um relatório antes de gravar, baixável em JSON com os dados sem destino, entram no cofre e são restaurados na campanha (`scripts/test-atlas-vault-ui.mjs`, 4 de 4, e `frontend/tests/atlas-import.test.mjs`).
- **COF-06 | 100% | Implementada:** nível opcional, conceito e tags locais, filtros por nível e tag, quatro ordenações e até 20 filtros nomeados por conta, conferidos com login real no Supabase local (`scripts/test-cofre-ui.mjs`, 9 de 9). Os metadados não entram no backup JSON v1.
- **COF-07 | 75% | Em processo:** enquadramento e zoom por mouse, toque e teclado, com variantes WebP de 128, 512 e 1024 px (`scripts/test-retrato-ui.mjs`, 11 de 11, e `rpg_portrait_variants.test.sql`). Falta aplicar a migration `20270114100000` no Supabase de destino. O celular mantém o recorte central.
- **COF-08 | 75% | Em processo:** link de leitura com validade de 1 hora a 30 dias, revogação, QR code e cofre em `.json.gz` (`scripts/test-compartilhar-ui.mjs`, 6 de 6, e `rpg_sheet_share_links.test.sql`, 48 asserções). Faltam as migrations `20270114101000` e `20270114120000` no Supabase de destino. Por decisão do dono do projeto, as observações dos itens não saem no link público: o banco as devolve vazias e o painel avisa.

Evidências: [validador](frontend/lib/sheet-backup.ts), [cofre](frontend/components/local-vault-panel.tsx), [RPC](supabase/migrations/20261015100000_restore_character_backup.sql) e [testes de domínio](frontend/tests/domain.test.mjs).

## Inventário, arsenal e experiência

- **INV-01 | 75% | Em processo:** inventário relacional por ficha, CRUD, busca, categoria, quantidade e reordenação por arraste ou botões, gravada numa transação (`scripts/test-inventario-ui.mjs`, 16 de 16, e `rpg_inventory_reorder.test.sql`). Falta aplicar a migration `20270114110000` no Supabase de destino.
- **INV-02 | 75% | Em processo:** aquisição pendente ou concluída, pagamento atômico em `moedas`, `prata` e `tesouro` e envio das listas de compras ao inventário (`scripts/test-inventario-ui.mjs` e `rpg_inventory_acquire.test.sql`, 29 asserções). Recursos não é descontado. Falta aplicar a migration `20270114111000` no Supabase de destino.
- **INV-03 | 100% | Implementada:** RPC de equipamento exclusivo para arma ou armadura adquirida, com versão e restrições no banco. Disputas simultâneas no Postgres 17 local ficam com um vencedor e sem deadlock (`scripts/test-inventario-concorrencia.mjs`, 8 de 8).
- **INV-04 | 100% | Implementada:** catálogo de 65 registros Atlas com busca, categoria, era, Recursos e tipo de dano, comparação de até dois itens e preparação de aquisição, conferidos com login real no Supabase local (`scripts/test-inventario-ui.mjs`).
- **INV-05 | 75% | Em processo:** animais, montarias e veículos com perfil tipado, painel, impressão própria e preservação em cópia, restauração, formato universal, link de leitura e sincronização. O celular mostra o perfil sem editar. Limite: o celular desatualizado não salva o inventário de uma ficha em que algum item tenha perfil; é preciso atualizar o app. Evidências: `rpg_inventory_companion.test.sql` (24 asserções) e `scripts/test-inventario-ui.mjs`. Faltam as migrations `20270114112000`, `20270114120000` e `20270114121000` no Supabase de destino.
- **INV-06 | 100% | Implementada:** arma equipada no dano do ataque V5 e armadura do alvo reduzindo só o dano superficial, com contas reais no Supabase local (`scripts/test-inventario-ui.mjs`). Sem validação no Supabase de destino.
- **INV-07 | 100% | Implementada:** favoritos por conta e listas de compras com totais e compartilhamento com o narrador; a matriz de papéis foi conferida no Supabase local (`scripts/test-inventario-ui.mjs` e `rpg_inventory_combat_shopping.test.sql`). Sem validação no Supabase de destino.
- **EXP-01 | 100% | Implementada:** cálculo de custo acumulado por graduação de atributo, habilidade, disciplina, disciplina fora do clã e Potência de Sangue. Confirmado em 30/12/2026 (`frontend/tests/experience-math.test.mjs` e `rpg_experience_advances.test.sql`, 54 asserções).
- **EXP-02 | 100% | Implementada:** compra de avanço com custo recalculado no banco para V5, V3 e Caçador, histórico e aprovação do narrador, com contas reais no Supabase local (`scripts/test-experiencia-api.mjs`, 31 de 31, e `scripts/test-experiencia-ui.mjs`, 4 de 4). Sem validação no Supabase de destino. Pendência: os custos seguem com `needs_book_check = true`, sem conferência no livro.

Evidências: [inventário](frontend/components/character-inventory-panel.tsx), [catálogo](frontend/data/atlas-equipment.json), [migration](supabase/migrations/20261014151000_character_inventory.sql) e [experiência](frontend/components/experience-panel.tsx).

## Sessões, facções e extensões Atlas

- **ATL-01 | 100% | Implementada:** sessões com sequência, título, data, resumo e estado; eventos ligados a sessão ou facção, em ordem cronológica. Conferido com contas reais no Supabase local, com aviso quando duas pessoas editam a mesma sessão (`npm run test:atl-a:api` e `test:atl-a:ui`).
- **ATL-02 | 75% | Em processo:** facções com objetivo, relógio, tensão, ruptura e preferências de alerta por pessoa, conferidas com contas reais no Supabase local. O alerta só dispara com o Diário aberto, e o som não foi ouvido por uma pessoa. Falta aplicar a migration `20270110120000` no Supabase de destino.
- **ATL-03 | 100% | Implementada:** cues musicais por sessão, tipo de cena, duração, brief, notas, URL HTTPS e player sem autoplay. O teste no navegador confirma que nenhum áudio é pedido antes do clique. Conferido com contas reais no Supabase local.
- **ATL-04 | 75% | Em processo:** células de Caçador com Perigo, Desespero, membros, alvos e vínculos, conferidas com cinco papéis no Supabase local. Só dono e mestres leem notas e ameaça; nome, tipo e situação do alvo seguem visíveis à campanha. Falta aplicar a migration `20270115100000` e publicar a web em seguida.
- **ATL-05 | 75% | Em processo:** rolagem de Caçador no servidor, com Forçar a Barra, Aflição, nova rolagem e efeito no Perigo da célula (`npm run test:atl-a:cacador`, 20 de 20). Faltam aplicar as migrations `20270110130000` e `20270110150000` e conferir no livro a nova rolagem com Força de Vontade, o máximo e a Redenção.
- **ATL-06 | 75% | Em processo:** rolador de O Um Anel com Cansado, Miserável, Ferido, Sombra e jornada, com login real no Supabase local. A conferência dos números está em docs/UM_ANEL_FICHA.md. Seguem sem fonte quanto de Sombra um teste reduz e a região que favorece o dado do Feito.
- **ATL-07 | 75% | Em processo:** mapas narrativos com regiões, rotas, encontros, bênçãos e tensão; o jogador recebe do banco só o que foi revelado (`npm run test:atl-b:mapa`, 8 de 8). O mapa nasce vazio porque a autorização dos autores de Shadowlords está pendente. Falta aplicar a migration `20270111110000`.
- **ATL-08 | 75% | Em processo:** favoritos e anotações privadas de NPC, exportação em JSON, Markdown e impressão, e dossiês do narrador com seções reordenáveis (`npm run test:atl-a:npcs`, 10 de 10). Falta aplicar a migration `20270110140000`.
- **ATL-09 | 75% | Em processo:** catálogo com 11 ritos de O Um Anel, ritos da campanha com fonte obrigatória e favoritos por pessoa (`npm run test:atl-b:ritos`, 10 de 10). Convidado não favorita. Falta aplicar a migration `20270111100000`.
- **ATL-10 | 75% | Em processo:** envio de imagens para armazenamento privado, com procedência, cotas e fundo de mapa; geração pelo Google Gemini desligada de fábrica, com teto próprio de US$ 15 por mês (`npm run test:atl-c:images`, 24 de 24, com provedor falso). Faltam as migrations `20270112120000` e `20270112130000`, a chave e uma imagem real. O celular não mostra o fundo.

Evidências: [diário](frontend/components/campaign-journal-panel.tsx), [música](frontend/components/music-cues-panel.tsx), [roladores](frontend/components/system-roll-panel.tsx), [motores](backend/app/domain/system_rolls.py) e [comparação completa](COMPARACAO_RPG_ATLAS.md).

## Sistemas e módulos acrescentados à conta em 29/12/2026

- **SIS-01 | 100% | Implementada:** Mutantes & Malfeitores 3ª edição, ficha guiada com 166 campos, orçamento de pontos de poder, limites por Nível de Poder e calculadora de poderes, na web e no celular, com login real no Supabase local. Sem validação no Supabase de destino.
- **SIS-02 | 100% | Implementada:** Mutantes & Malfeitores, rolagens de teste, ataque e resistência com d20 3D, relidas com login real no Supabase local e com uso sem conexão no celular (`npm run test:atl-c:mm`, 46 de 46).
- **SIS-03 | 75% | Em processo:** Mutantes & Malfeitores, avanço conferido na API, nos editores e também na gravação direta no banco e na sincronização, com casos comuns às três linguagens. Falta aplicar a migration `20270112090000`.
- **SIS-04 | 75% | Em processo:** Shadow of the Demon Lord, criação de nível 0, rolador d20 e avanço conferido na API, com subida e descida de nível. As 48 linhas de benefícios do Companion foram conferidas no livro. Faltam as ancestralidades e trilhas do livro básico, cujo PDF não tem texto legível.
- **SIS-05 | 50% | Em processo:** Demônio: A Queda, com criação guiada, evocação registrada pelo narrador e catálogo importável de evocações, formas, rituais e pactos. O catálogo tem só 15 entradas com página, e a Doutrina de Ellil, Antu e Zaltu está pendente. Faltam o conteúdo do Módulo Básico, a migration `20270111130000` e a tela do catálogo no celular.
- **SIS-06 | 100% | Implementada:** O Um Anel v3, com construtor e Companhia compartilhada, na web e no celular, com contas reais e conflito de versão no Supabase local (`npm run test:atl-b:companhia` e `test:atl-b:companhia:mobile`). Sem validação hospedada.
- **SIS-07 | 100% | Implementada:** MÖRK BORG, jogável na web e no celular, com campanha, ficha e rolagens conferidas com login real no Supabase local (`npm run test:atl-c:mb`, 37 de 37). A licença ainda precisa ser confirmada antes da publicação.
- **SIS-08 | 75% | Em processo:** objetos interativos de mapa e pedidos dos jogadores, com corredores, cópia de pins, repetição e estoque concorrente corrigidos e testados com login real. Falta impedir que o editor descarte um desenho não salvo quando chega uma versão nova do mapa. Sem rede, o celular grava só nome e desenho.
- **SIS-09 | 75% | Em processo:** sala de voz no Discord criada e encerrada pelo narrador, testada com um Discord falso. Faltam a migration `20270112110000`, o bot e um teste real.
- **SIS-10 | 75% | Em processo:** tutor matemático por IA, desligado por padrão, com teto de US$ 15 por mês separado do de imagens e devolução da reserva quando o provedor recusa. Testado com provedor falso (`npm run test:atl-c:tutor`, 12 de 12). Faltam a migration `20270112130000` e o provedor real.

Evidências: [Mutantes & Malfeitores](docs/CHECKLIST_MM.md), [Shadow of the Demon Lord](docs/CHECKLIST_SOTDL.md), [Demônio](docs/DEMONIO_A_QUEDA_IMPLEMENTACAO.md), [O Um Anel](docs/UM_ANEL_V3_ENTREGA.md), [mapas interativos](docs/STATUS_MAPAS_INTERATIVOS_20261116.md) e [tutor de IA](docs/AI_ASSISTANCE.md).

## Verificação e entrega

Resultados de 29/12/2026, salvo indicação:

- **Web:** 1.137 testes de domínio aprovados (31/12/2026).
- **API:** 2.896 testes aprovados (31/12/2026).
- **Banco:** 103 arquivos pgTAP e 2.377 asserções sem falha, em banco local descartável com 120 migrations (31/12/2026).
- **Mobile, regras:** 57 aprovados, 3 pulados, sem falhas (31/12/2026).
- **Mobile, telas:** 282 aprovados em 31/12/2026, sem falhas. O build padrão e o `build:local` geram `_shell.html` e `sw.js`.
- **GitHub Actions:** a `main` está aprovada, com testes e build da web e testes da API. O workflow também roda as migrations e o pgTAP em banco local descartável. Ele não cobre o mobile.
- **Supabase de destino:** as 108 migrations da `main` estão aplicadas, com as mesmas versões do repositório (conferido em 31/12/2026). Cada merge aplica as novas, e a verificação “Supabase Preview” mostra o resultado. Todas as tabelas públicas têm RLS ativa. O banco ainda não tem campanhas nem fichas.
- Não há registro de teste de ponta a ponta com mestre e jogador em contas reais, nem de instalação em aparelho físico.
- A varredura de segurança HawkScan está pendente por falta de `HAWK_API_KEY`.

## Próximos passos para concluir os fluxos

1. Percorrer no Supabase de destino login, campanha, modelo aprovado e ficha com dono, mestre, jogador e convidado. É o que mantém a maioria dos itens em 75%.
2. Instalar o aplicativo em um celular e conferir os fluxos.
3. Confirmar a licença de MÖRK BORG e obter a autorização dos autores de Shadowlords antes de publicar.
4. Conferir nos livros os números ainda marcados para revisão.
5. Preparar o envio e a leitura segura de PDFs autorizados, antes da busca semântica e das respostas por IA.
