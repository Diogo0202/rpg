import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer as createHttpServer } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { createInterface } from "node:readline";
import { AccessToken, RoomServiceClient, TrackSource } from "livekit-server-sdk";
import { connectBridge } from "./bridge.mjs";
import { readConfig } from "./config.mjs";
import { createHandler } from "./http.mjs";

async function main() {
  const config = readConfig(process.env);
  const [{ connectDiscord }, { connectLiveKit }] = await Promise.all([
    import("./discord-leg.mjs"),
    import("./livekit-leg.mjs"),
  ]);
  const roomService = new RoomServiceClient(config.livekit.url.replace(/^ws/, "http"), config.livekit.key, config.livekit.secret);
  const active = new Map();
  let shuttingDown = false;

  async function start(room) {
    if (shuttingDown || active.has(room)) return;
    const state = { bridge: null, start: null, stop: null, roomName: config.rooms[room].name + "-" + randomUUID() };
    active.set(room, state);
    const { discord } = config.rooms[room];
    state.start = (async () => {
      const token = new AccessToken(config.livekit.key, config.livekit.secret, {
        identity: "atlas-relay-" + room,
        ttl: "5m",
      });
      token.addGrant({
        room: state.roomName,
        roomJoin: true,
        canPublish: true,
        canPublishData: false,
        canPublishSources: [TrackSource.MICROPHONE],
        canSubscribe: true,
      });
      state.bridge = await connectBridge({
        discord,
        livekit: { url: config.livekit.url, token: await token.toJwt() },
        connectDiscord,
        connectLiveKit,
        onFailure: () => {
          console.error("Sala " + room.toUpperCase() + " perdeu uma conexão de voz.");
          void stop(room);
        },
      });
      if (!state.stop) console.log("Sala " + room.toUpperCase() + " pronta.");
    })();
    try {
      await state.start;
    } catch {
      console.error("A sala " + room.toUpperCase() + " falhou. Confira o acesso dos serviços e do bot ao canal.");
      await stop(room);
    }
  }

  async function stop(room) {
    const state = active.get(room);
    if (!state) return;
    state.stop ??= (async () => {
      await state.start?.catch(() => {});
      await state.bridge?.close();
      try {
        if (state.bridge) await roomService.deleteRoom(state.roomName);
      } catch {
        console.error("O LiveKit não confirmou o encerramento da sala " + room.toUpperCase() + ".");
      } finally {
        active.delete(room);
      }
      console.log("Sala " + room.toUpperCase() + " encerrada.");
    })();
    return state.stop;
  }

  const handler = createHandler({
    ...config,
    activeRoom: (room) => {
      const state = active.get(room);
      return state?.bridge && !state.stop ? state.roomName : null;
    },
  });
  const server = config.tlsKeyFile
    ? createHttpsServer({ key: await readFile(config.tlsKeyFile), cert: await readFile(config.tlsCertFile) }, handler)
    : createHttpServer(handler);
  server.requestTimeout = 15_000;
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(config.port, config.host, resolve);
  });

  const stdin = createInterface({ input: process.stdin });
  stdin.on("line", (line) => {
    const command = /^(abrir|fechar) ([ab])$/i.exec(line.trim());
    if (!command) return console.log("Comandos: abrir a, abrir b, fechar a, fechar b");
    const [, action, room] = command.map((item) => item.toLowerCase());
    void (action === "abrir" ? start(room) : stop(room));
  });

  async function shutdown() {
    if (shuttingDown) return;
    shuttingDown = true;
    stdin.close();
    server.close();
    await Promise.allSettled(["a", "b"].map(stop));
    await (await import("@livekit/rtc-node")).dispose();
  }

  process.once("SIGINT", () => { void shutdown(); });
  process.once("SIGTERM", () => { void shutdown(); });
  console.log("Abra " + (config.tlsKeyFile ? "https://" : "http://") + config.host + ":" + config.port + ".");
  console.log("Comandos: abrir a, abrir b, fechar a, fechar b");
}

main().catch((error) => {
  // The SDK may include connection data in errors. Report only configuration errors.
  console.error(error instanceof Error && /^(Preencha|ID inválido|Informe|As salas|O código)/.test(error.message)
    ? error.message : "Falha ao iniciar o protótipo. Confira a configuração e as dependências.");
  process.exitCode = 1;
});
