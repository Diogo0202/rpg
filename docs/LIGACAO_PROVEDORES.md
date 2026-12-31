# Ligação dos provedores externos (ATL-10, SIS-09 e SIS-10)

Os três recursos saem de fábrica desligados. Nenhum provedor real foi chamado, contratado ou configurado nos testes, que usam servidores falsos na própria máquina. Antes de ligar qualquer um, o responsável decide se aceita o custo e cria a conta. Chaves ficam só nas variáveis do servidor da API.

## Antes de tudo

1. Aplique no projeto de destino todas as migrations, incluindo `20270112110000`, `20270112120000`, `20270112130000` e `20270115100000`, **antes** de publicar a web. A leitura de mapas já pede a coluna `background_image_id` e falha sem ela. Como as migrations de `20270114` chegaram antes destas ao banco publicado, o Supabase CLI pode pedir `--include-all`.
2. Configure `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` e `SUPABASE_SERVICE_ROLE_KEY` na API.
3. Publique a API e a web logo depois das migrations, sem intervalo: com a `20270115100000`, a tela antiga das células de Caçador deixa de gravar. A chamada antiga de reserva do orçamento continua valendo durante a troca e conta como texto.

## Tetos de gasto

| Gasto | Teto mensal | O que entra |
| --- | --- | --- |
| IA de texto | US$ 15 | Tutor matemático e assistência |
| Imagens | US$ 15 | Geração por provedor |

Um teto não usa o saldo do outro. O mês segue o fuso `America/Sao_Paulo`, e o que já tinha sido gasto no mês da troca conta como texto. O limite de duas chamadas simultâneas no projeto, uma por campanha e duas por pessoa a cada minuto continua valendo para os dois juntos. Os tetos ficam em `private.ai_budget_cap`, no banco.

## Cotas de armazenamento de imagens

| Limite | Valor |
| --- | --- |
| Imagens por campanha | 200 |
| Espaço por campanha | 250 MB |
| Espaço por conta, somando as campanhas de que é dona | 1 GB |
| Envios por pessoa | 10 por minuto |
| Gerações por pessoa | 5 por minuto na API e 2 no orçamento |

Os três primeiros ficam na função `private.campaign_image_limits` da migration `20270112120000`. Antes de gerar, a API reserva 5 MB de vaga; sem vaga, o provedor não é chamado. Arquivos de campanhas apagadas continuam contando até a API os remover, o que ela faz no envio ou na geração seguinte da mesma conta.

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

O teto da IA de texto é de US$ 15 por mês, com duas explicações por pessoa a cada minuto. Recusas do provedor (400, 401, 403, 404, 422 e 429) e conexão que não abre devolvem a reserva. Erro 500 ou tempo esgotado mantêm a reserva, porque a cobrança é desconhecida.

## Imagens geradas pelo Google Gemini (ATL-10)

O provedor escolhido é o Gemini, com o modelo `gemini-nano-banana-3` (Nano Banana 3) em 1K. Não há camada gratuita na API para este modelo. Pela tabela oficial, uma imagem 1K custa US$ 0,0336, e o raciocínio do modelo é cobrado à parte, a US$ 7,50 por milhão de tokens. Com US$ 15 por mês cabem menos de 446 imagens.

### No Google AI Studio

1. Entre em <https://aistudio.google.com> com a conta que vai pagar e crie um projeto só para o RPG Atlas.
2. Ative o faturamento do projeto (**Set up billing**, na página de chaves).
3. Em <https://aistudio.google.com/api-keys>, use **Create API key** no projeto. Copie a chave direto para as variáveis do servidor, sem passar por chat, e-mail ou Git.
4. Confira que a chave está restrita à Generative Language API (Gemini API). Chaves novas já nascem assim; se aparecer o rótulo **Unrestricted**, escolha **Restrict to Gemini API only**.
5. Em <https://aistudio.google.com/spend>, defina o limite mensal de gasto do projeto. O Google avisa que o bloqueio pode atrasar cerca de 10 minutos. Vale criar também um alerta de orçamento no Cloud Billing.

### Verificação única

No computador, com a chave só no ambiente do terminal:

```sh
node scripts/check-gemini-image.mjs              # não envia nada, só avisa o custo
node scripts/check-gemini-image.mjs --confirmar  # gera uma imagem paga
```

O script mostra o tamanho da imagem, os tokens e o custo pelo consumo informado. Ele não grava o arquivo e não passa pelo orçamento do sistema.

### Variáveis da API

| Variável | Valor |
| --- | --- |
| `IMAGE_GEN_ENABLED` | `true` para ligar. Sem isso a geração fica desligada |
| `IMAGE_GEN_PROVIDER` | `gemini` |
| `IMAGE_GEN_API_KEY` | A chave criada acima |
| `IMAGE_GEN_MODEL` | Vazio usa `gemini-nano-banana-3` |
| `IMAGE_GEN_COST_MICRO_USD` | Reserva por imagem em milionésimos de dólar. Vazio usa 150000 (US$ 0,15); o mínimo é 100000 |
| `IMAGE_GEN_INPUT_USD_PER_MILLION`, `IMAGE_GEN_IMAGE_USD_PER_MILLION`, `IMAGE_GEN_TEXT_USD_PER_MILLION` | Opcionais. Os preços oficiais (1,50, 30 e 7,50) valem como piso |

A reserva tem folga porque o modelo não aceita limite de tokens de saída. Depois da resposta o sistema cobra o consumo informado em `usageMetadata`, mesmo que passe da reserva, e sem esse campo cobra a reserva. Bloqueio por segurança e resposta sem imagem também são cobrados pelo consumo. Recusas 400, 401, 403, 404 e 429 devolvem a reserva. A descrição digitada é enviada ao Google, e a tela avisa para não escrever dados pessoais.

Depois de ligar, gere uma imagem pela tela Imagens e confira a procedência e o registro em `ai_budget_operations` com `kind = 'image'`.

### Outro provedor

Com `IMAGE_GEN_PROVIDER` diferente de `gemini`, o adaptador genérico envia `POST IMAGE_GEN_URL` (https) com `{"model", "prompt", "width", "height"}` e `Authorization: Bearer <chave>`. Ele aceita a imagem como resposta (`Content-Type: image/*`) ou um JSON com `image_base64` ou `data[0].b64_json`, não abre endereços devolvidos e cobra por imagem o valor de `IMAGE_GEN_COST_MICRO_USD`.

## O que fica de fora

O celular não mostra o fundo de imagem dos mapas. O cofre local e o backup de campanha não levam os arquivos de imagem. Apagar uma campanha remove os registros, e os arquivos ficam no bucket até o próximo envio ou geração da mesma conta. Um link assinado já emitido vale por até 10 minutos depois que o narrador esconde a imagem.
