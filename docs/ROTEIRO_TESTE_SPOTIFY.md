# Roteiro de teste manual do Spotify (MUS-02, 04, 05, 06 e 07)

Os casos abaixo exigem contas reais. A revisão corrigiu dois defeitos que impediam os testes: a aba "Música" abria dois canais Realtime com o mesmo nome, e contas Premium apareciam como Free porque o Spotify deixou de informar o plano (`product`) a apps do nível Personal.

Sem esse dado, o selo da conta mostra "Conectada". Os controles ficam visíveis até o Spotify responder que a conta é Free.

## Pré-requisitos

### App no painel do Spotify

- App criado em https://developer.spotify.com/dashboard por uma conta Premium.
- Redirect URI cadastrado igual, caractere por caractere, ao que o backend usa. Produção: `https://<domínio do frontend>/app/spotify/callback` (domínio: [falta detalhe real]). Máquina local: `http://127.0.0.1:3000/app/spotify/callback`. O Spotify não aceita `localhost`.
- Contas de teste incluídas em "User Management". O nível Personal (antigo Development Mode) aceita o dono e mais cinco usuários. Confira o número no painel antes de testar.

### Variáveis (valores só no servidor, nunca no chat ou no repositório)

- Backend: `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REDIRECT_URI`, `APP_BASE_URL`, `CORS_ORIGINS`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- Frontend: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- Teste local: abra o frontend em `http://127.0.0.1:3000` e use o mesmo endereço em `APP_BASE_URL` e `CORS_ORIGINS`. Sessão aberta em `localhost` não vale em `127.0.0.1`. O login chega por link de e-mail: inclua `http://127.0.0.1:3000/auth/callback` em Authentication > URL Configuration > Redirect URLs no Supabase.

### Contas e aparelhos

| Conta | Papel na plataforma | Spotify | Onde abrir |
|---|---|---|---|
| A | narrador e dono da campanha | Premium, na lista do app | navegador 1 (computador) |
| B | jogador da mesma campanha | Premium, outra conta, na lista do app | navegador 2 ou segundo aparelho |
| C | usuário que não participa da campanha | não precisa | janela anônima |
| F | pode ser a conta B com outro login do Spotify | Free, na lista do app | navegador 2 |

- A entra pelo convite em "Participantes" > "Criar convite" (papel jogador) para B.
- Cada conta Premium precisa de um aparelho com o Spotify aberto e logado. Toque e pause uma faixa nele antes de começar.
- A tem uma playlist própria no Spotify com três faixas ou mais. Anote também o link de uma playlist pública de outra pessoa.
- Para abrir a área, entre na campanha e clique em "Música".

Preencha "Resultado" com Passou, Falhou ou Bloqueado, a data e uma nota. Não anexe tokens, códigos ou URLs de callback.

## MUS-04: conexão da conta

| ID | Conta | Passos | Resultado esperado | Resultado |
|---|---|---|---|---|
| C01 | A | No quadro "Conta Spotify", clique "Conectar conta" e aceite no Spotify. | Volta para a campanha na área Música. O quadro mostra "Conectada como <nome>" e o selo "Conectada" ("Premium" se o Spotify informar o plano). | |
| C02 | B | Repita C01. | Mesmo resultado, com o nome da conta B. A continua conectada com a conta A. | |
| C03 | B | "Desconectar" e confirme. "Conectar conta" e cancele na tela do Spotify. | Página "Conta não conectada" com "Você não autorizou o RPG-Atlas no Spotify. Nada foi conectado." "Voltar às campanhas" funciona. | |
| C04 | B | Abra as ferramentas do navegador, aba Rede, ligue "Preservar log". Conecte a conta. Copie o endereço do pedido `/app/spotify/callback?code=...` e abra de novo na mesma sessão. Não compartilhe o endereço. | "Conta não conectada" com "O pedido de conexão expirou. Conecte a conta de novo." A conexão feita antes continua ativa. | |
| C05 | A e B | B clica "Conectar conta" e para na tela do Spotify. Copie o endereço de callback gerado sem deixá-lo ser processado (rede desligada no último passo) e abra na sessão de A. | A vê "O pedido de conexão expirou". Nada muda na conexão de A. Se não der para capturar o endereço, marque Bloqueado; o teste automático cobre o caso. | |
| C06 | B | "Conectar conta", espere mais de 10 minutos na tela do Spotify e aceite. | "O pedido de conexão expirou. Conecte a conta de novo." | |
| C07 | B | "Desconectar" e confirme. Recarregue a página. | Mensagem "Conta Spotify desconectada.", selo "Não conectada" e botão "Conectar conta" depois de recarregar. A autorização segue listada na conta do Spotify até ser removida lá. | |
| C08 | uma conta fora da lista | Retire B de "User Management" no painel e conecte. Recoloque depois. | A conexão falha com "O Spotify não liberou esta conta para o app." e a orientação sobre "User Management". Nada fica salvo. | |

## MUS-02: playlists compartilhadas

| ID | Conta | Passos | Resultado esperado | Resultado |
|---|---|---|---|---|
| L01 | A | Cole o link `https://open.spotify.com/playlist/<id>` em "Link da playlist" e clique "Salvar link". | "Playlist salva e sincronizada com esta campanha." e item "Playlist 1". | |
| L02 | A | Cole o link copiado pelo botão de compartilhar do Spotify, com `?si=...`. | "Playlist salva e sincronizada com esta campanha." O link é gravado só com o ID da playlist. | |
| L03 | B | Recarregue a página e abra "Música". | Aparece "1 playlist salva nesta campanha, visíveis a todos os membros." (ou o total correto). Sem "Link da playlist", "Salvar link", "Remover" e "Faixas". | |
| L04 | B | Clique "Tocar aqui" e depois "Fechar player". | O player incorporado abre com a playlist certa, o item ganha "No player" e o player fecha. | |
| L05 | B | Clique "Abrir no Spotify". | Nova aba com a mesma playlist. | |
| L06 | B | Saia da conta Spotify no navegador e repita L04. | O player toca trechos de 30 segundos. | |
| L07 | C | Abra o endereço da campanha copiado por A. | Página não encontrada. Nenhuma playlist visível. | |
| L08 | B | Procure qualquer forma de incluir, remover, renomear ou criar playlist da campanha. | Nenhum controle aparece em "Playlists do Spotify" nem em "Ambientação musical" (sem "Nova referência"). O bloqueio no banco é verificado à parte. | |
| L09 | A, depois B | A clica "Remover" na playlist e confirma. B recarrega. | A playlist some para os dois. A lista não se atualiza sozinha para B antes de recarregar. | |

## MUS-05: controle de reprodução

Recoloque uma playlist na campanha antes destes casos.

| ID | Conta | Passos | Resultado esperado | Resultado |
|---|---|---|---|---|
| P01 | A | Clique "Tocar na conta". | O aparelho de A toca a playlist. Mensagem "Playlist tocando na sua conta." | |
| P02 | A | "Pausar", depois "Tocar". | O aparelho pausa e retoma. Mensagens "Pausado." e "Tocando." | |
| P03 | A | "Próxima" e "Anterior". | A faixa muda no aparelho e no quadro. | |
| P04 | A | Arraste "Volume" até 30%. | Mensagem "Volume em 30%." e volume do aparelho em 30. Aparelhos sem controle de volume não mostram a barra. | |
| P05 | A | Com dois aparelhos abertos, escolha o outro em "Aparelho". | O som passa para o aparelho escolhido. | |
| P06 | A | Troque de faixa no próprio Spotify e espere 15 segundos, ou clique "Atualizar". | O quadro mostra a faixa nova. | |
| P07 | F | Conecte a conta Free e clique "Tocar na conta". | Aparece "O Spotify só deixa controlar a reprodução com uma conta Premium.", o selo muda para "Free" e os controles somem até recarregar. O player incorporado toca. | |
| P08 | A | Feche o Spotify em todos os aparelhos, clique "Atualizar" e depois "Tocar na conta". | "Nenhum aparelho encontrado. Abra o Spotify no celular, no computador ou no navegador e atualize." e, no comando, "Nenhum aparelho ativo. Abra o Spotify num aparelho e tente de novo." | |

## MUS-06: música do narrador para o jogador

O narrador só publica o que toca quando age pela plataforma. Troca feita direto no app do Spotify não chega ao jogador.

| ID | Conta | Passos | Resultado esperado | Resultado |
|---|---|---|---|---|
| S01 | A e B | Abra "Música" nas duas contas. | As duas páginas carregam sem erro, com "Playlists do Spotify" e "Ambientação musical". | |
| S02 | A, depois B | A clica "Tocar na conta". | B vê, sem recarregar, "O narrador está tocando: <faixa · artista>". | |
| S03 | B | Marque "Acompanhar". | O aparelho de B toca a mesma playlist e faixa. Mensagem "Acompanhando o narrador." Anote a diferença de posição em segundos (limite aceitável: [falta detalhe real]). | |
| S04 | A | "Próxima". | B passa para a mesma faixa. | |
| S05 | A | "Pausar", espere 10 segundos, "Tocar". | B vê "O narrador pausou a música: <faixa>.", o aparelho dele pausa e depois retoma. | |
| S06 | B | Desmarque "Acompanhar"; A troca de faixa. | O aviso de B muda; o aparelho de B não muda. | |
| S07 | B | Recarregue a página. | O aviso mostra o estado atual do narrador. | |
| S08 | B desconectado | "Desconectar"; A toca a playlist. | Aviso e player incorporado da playlist do narrador, sem "Acompanhar". | |
| S09 | F | Com a conta Free, marque "Acompanhar" enquanto A toca. | O Spotify recusa, o selo muda para "Free" e o player incorporado substitui "Acompanhar". | |
| S10 | B | Feche o Spotify em todos os aparelhos e marque "Acompanhar". | Mensagem "Nenhum aparelho ativo..." no quadro da conta, sem quebrar a página. | |
| S11 | C | Abra o endereço da campanha. | Página não encontrada. | |

## MUS-07: playlists, busca, fila e cenas

| ID | Conta | Passos | Resultado esperado | Resultado |
|---|---|---|---|---|
| E01 | A | Preencha "Criar playlist" com um nome e clique "Criar playlist". | "Playlist criada e vinculada à campanha." A playlist aparece no Spotify de A como privada. | |
| E02 | A | Em "Buscar faixas" digite um nome, escolha "Playlist de destino" e clique "Adicionar à playlist". | "“<faixa>” adicionada à playlist." e a faixa aparece no Spotify. | |
| E03 | A | Clique "Faixas" na playlist. | Lista igual à do Spotify (a tela mostra até 50 faixas). | |
| E04 | A | Preencha "Novo nome de playlist N" e "Salvar nome e descrição". | "Playlist atualizada no Spotify." e nome novo no Spotify. | |
| E05 | A | Clique "Remover" ao lado de uma faixa dentro de "Faixas". | "Faixa removida." e faixa ausente no Spotify. | |
| E06 | A | Com música tocando, busque uma faixa e clique "Na fila". | "“<faixa>” entrou na fila." e a faixa está na fila do aparelho. | |
| E07 | A | "Atualizar" em "Ambientação musical", "Nova referência", preencha "Título" e "Spotify (faixa, álbum ou playlist)" com um link de faixa, "Salvar referência". | "Referência musical salva." | |
| E08 | A, depois B | A clica "Tocar cena" com o aparelho ativo. | "Cena “<título>” tocando para a mesa." B vê o aviso com a faixa. | |
| E09 | A | Sem nenhum aparelho ativo, clique "Tocar cena". | "Nenhum aparelho ativo. Abra o Spotify num aparelho e tente de novo." | |
| E10 | A | Salve na campanha a playlist pública de outra pessoa e tente "Adicionar à playlist". | Pedido negado com mensagem na tela. A playlist não muda. | |
| E11 | B | Procure "Criar playlist", "Buscar faixas", "Faixas" e "Tocar cena". | Nenhum aparece para o jogador. | |
| E12 | A | Siga "Conexão antiga sem os escopos novos" abaixo. | Aviso "Reconecte o Spotify para liberar playlists." e botão "Reconectar". | |
| E13 | A | Clique "Reconectar" e aceite. | O Spotify mostra a tela de consentimento, o aviso some depois do retorno e E01 volta a passar. | |

### Conexão antiga sem os escopos novos

O sistema compara os escopos gravados com os exigidos. Para simular uma conexão anterior ao MUS-07, o dono do banco roda no editor SQL do Supabase, só na conta de teste A, o comando abaixo. Ele grava no banco remoto, não mostra tokens e é desfeito pela reconexão.

```sql
update public.spotify_connections
   set scopes = 'user-read-private user-read-playback-state user-modify-playback-state user-read-currently-playing'
 where user_id = '<id do usuário A em Authentication > Users>'
returning user_id, scopes;
```

Recarregue a aba "Música". O token continua com as permissões completas, então este caso testa o aviso e a reconexão, não a recusa do Spotify.

## Critério de aprovação

Cada item sobe de 75% quando todos os casos abaixo passam no ambiente publicado ou em `127.0.0.1`, com a data anotada. Caso Bloqueado não conta como aprovado.

| Item | Casos | Condição extra |
|---|---|---|
| MUS-02 | L01, L03 a L09 | dois navegadores ou aparelhos; L01 e L02 também aprovam o MUS-01 |
| MUS-04 | C01 a C04, C06 a C08 | C05 pode ficar coberto pelo teste automático |
| MUS-05 | P01 a P08 | conta A Premium |
| MUS-06 | S01 a S11 | duas contas Premium diferentes |
| MUS-07 | E01 a E13 | E12 exige acesso ao editor SQL |
