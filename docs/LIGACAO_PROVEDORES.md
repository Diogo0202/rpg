# Ligação dos provedores externos (ATL-10, SIS-09 e SIS-10)

Os três recursos saem de fábrica desligados. Nenhum provedor real foi chamado, contratado ou configurado nos testes, que usam servidores falsos na própria máquina. Antes de ligar qualquer um, o responsável decide se aceita o custo e cria a conta. Chaves ficam só nas variáveis do servidor da API.

## Antes de tudo

1. Aplique as migrations até `20270112120000_campaign_images.sql` no projeto de destino.
2. Configure `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` e `SUPABASE_SERVICE_ROLE_KEY` na API.
3. Publique a API e a web juntas: o mapa passa a ler a coluna `background_image_id`.

## Sala de voz no Discord (SIS-09)

1. Em discord.com/developers, crie uma aplicação e, em Bot, gere o token.
2. Convide o bot para o servidor com as permissões Gerenciar canais e Criar convite instantâneo. Se usar uma categoria, o bot precisa das duas nela.
3. Ative o Modo desenvolvedor no Discord e copie o ID do servidor (e da categoria, se houver).
4. Defina `DISCORD_BOT_TOKEN`, `DISCORD_GUILD_ID` e, se quiser, `DISCORD_VOICE_CATEGORY_ID`.
5. Entre numa campanha como narrador, abra Mesa, crie a sala, entre pelo convite e encerre.

O painel mostra o motivo da falha: `(401)` indica token errado, `(403)` indica falta de permissão e o limite de taxa pede nova tentativa. Se alguém apagar o canal por fora enquanto o convite ainda vale, o narrador usa Encerrar sala e cria outra.

## Tutor matemático (SIS-10)

1. Crie a chave no provedor e confira o preço atual do modelo `gpt-5.4-mini-2026-03-17`.
2. Defina `AI_ENABLED=true`, `OPENAI_API_KEY`, `AI_INPUT_USD_PER_MILLION` e `AI_OUTPUT_USD_PER_MILLION` (os pisos são 0,75 e 4,50).
3. Faça uma explicação e confira em `ai_budget_operations` o estado `settled` e o valor cobrado.

O teto é de US$ 30 por mês, somado entre tutor e imagens, com duas explicações por pessoa a cada minuto. Recusas do provedor (400, 401, 403, 404, 422 e 429) e conexão que não abre devolvem a reserva. Erro 500 ou tempo esgotado mantêm a reserva, porque a cobrança é desconhecida.

## Imagens geradas (ATL-10)

O adaptador envia `POST IMAGE_GEN_URL` com `{"model", "prompt", "width", "height"}` e `Authorization: Bearer <chave>`. A resposta precisa ser a imagem (`Content-Type: image/*`) ou um JSON com `image_base64` ou `data[0].b64_json`. Endereços devolvidos não são abertos. Um provedor com outro contrato (por exemplo, que use `size` no lugar de `width` e `height`) precisa de um adaptador próprio ou de um intermediário.

1. Defina `IMAGE_GEN_ENABLED=true`, `IMAGE_GEN_URL` (https), `IMAGE_GEN_API_KEY`, `IMAGE_GEN_MODEL`, `IMAGE_GEN_PROVIDER` e `IMAGE_GEN_COST_MICRO_USD`.
2. O custo configurado é o valor cobrado do teto por imagem. Use o preço do maior tamanho oferecido.
3. Gere uma imagem e confira a procedência na tela Imagens.

## O que fica de fora

O celular não mostra o fundo de imagem dos mapas. O cofre local e o backup de campanha não levam os arquivos de imagem. Apagar uma campanha remove os registros, e os arquivos ficam no bucket até uma limpeza manual. Um link assinado já emitido vale por até 10 minutos depois que o narrador esconde a imagem.
