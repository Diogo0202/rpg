# Protótipo de voz para duas campanhas

Cada sala tem uma conexão LiveKit e uma conexão Discord. O servidor recebe áudio dos dois lados, mistura as vozes de cada lado e envia a mistura ao outro. A interface de teste mantém uma ficha de exemplo visível durante a conversa. O microfone começa desligado.

## Preparar o teste real

1. No mesmo servidor Discord de teste, prepare dois canais de voz comuns. Crie duas aplicações de teste no portal do Discord e instale cada uma no servidor como bot. Dê a cada bot as permissões **Ver canal**, **Conectar** e **Falar** em seu canal. Teste com pessoas cientes de que o Atlas retransmite o áudio ao outro lado. [Guia de bots do Discord](https://docs.discord.com/developers/quick-start/getting-started)
2. Prepare um servidor LiveKit. Para teste no computador, o modo `--dev` serve em loopback. Para abrir a página no Android, configure HTTPS confiável pelo aparelho e informe uma URL `wss://` do LiveKit que ele consiga alcançar. Configure chaves próprias no LiveKit antes de expô-lo na rede. [LiveKit self-hosting](https://docs.livekit.io/transport/self-hosting/deployment/)
3. Se o arquivo local `.env` ainda não existir, copie `.env.example` para `.env`. Preencha `DISCORD_GUILD_ID`, os dois IDs de canal e os dois tokens dos bots. Se os códigos de sala estiverem vazios, gere um para cada sala com `node -e "console.log(require('node:crypto').randomBytes(24).toString('hex'))"`. Distribua cada código só à pessoa da sala correspondente. Os tokens ficam no arquivo local.
4. Com Node 22.12 ou superior, rode `npm ci` e `npm run check:discord` nesta pasta. O comando confere os bots e as permissões em seus canais sem entrar nas salas. Depois rode `npm start`. No terminal do servidor, digite `abrir a` e `abrir b`. Aguarde as duas confirmações antes de entrar na página.

## Conferir áudio

1. Entre pelo navegador na mesa A e pelo Chrome de um Android na mesa B. Em cada canal, outra pessoa entra diretamente pelo Discord. Em ambas as mesas, fale pelos dois lados e confirme que cada pessoa ouve apenas a própria mesa.
2. Em cada ficha, ative o microfone, fale e desligue o microfone. Confirme que a pessoa no Discord deixa de ouvir a sua voz e que você continua ouvindo o canal. Reative o microfone e confirme a retomada. No Discord, ajuste o volume do bot para conferir o controle do áudio que vem do Atlas.
3. Digite `fechar a` no terminal enquanto a mesa B conversa. Confira que B segue ativa. Abra A de novo, troque o navegador e o Android de mesa e repita.

O Chrome no Android permite verificar a mídia no aparelho pelo protótipo. A permissão dentro do aplicativo Capacitor faz parte da etapa seguinte. A biblioteca de voz documenta que a recepção de áudio do Discord carece de garantia de estabilidade. [Documentação da biblioteca](https://discordjs.dev/docs/packages/voice/0.19.2)

## Testes locais

Rode `npm test` para conferir a mistura de áudio, os códigos de acesso e os tokens por sala. Para rodar também o teste com áudio pelo LiveKit, inicie o servidor local em modo `--dev` e informe `TEST_LIVEKIT_URL=ws://127.0.0.1:7880` ao comando de testes. Esse teste envia tons conhecidos por duas salas reais do LiveKit e simula o lado do Discord.

Para acrescentar o teste no Chromium, instale o Chromium pelo Playwright e defina também `TEST_PLAYWRIGHT_MODULE` com o caminho absoluto de `node_modules/playwright/index.mjs`. O navegador abre a página do protótipo e usa um microfone sintético. O teste verifica áudio entre os dois lados, isolamento entre salas e recepção de áudio após desligar o microfone.
