import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { AccessToken, TrackSource } from "livekit-server-sdk";

const staticFiles = new Map([
  ["/", ["./public/index.html", "text/html"]],
  ["/client.mjs", ["./public/client.mjs", "text/javascript"]],
  ["/styles.css", ["./public/styles.css", "text/css"]],
  ["/vendor/livekit-client.umd.js", ["./node_modules/livekit-client/dist/livekit-client.umd.js", "text/javascript"]],
]);

function json(response, code, body) {
  response.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

function digest(value) {
  return createHash("sha256").update(value).digest();
}

async function parseJoin(request) {
  if (request.headers["content-type"]?.split(";")[0] !== "application/json") return;
  const size = Number(request.headers["content-length"]);
  if (!Number.isInteger(size) || size < 1 || size > 2048) return;
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  try {
    const payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (payload && typeof payload.accessCode === "string" &&
        (payload.room === "a" || payload.room === "b")) return payload;
  } catch {
    return;
  }
}

export function createHandler({ rooms, livekit, activeRoom }) {
  const codes = { a: digest(rooms.a.accessCode), b: digest(rooms.b.accessCode) };
  return async function handle(request, response) {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Permissions-Policy", "microphone=(self), camera=()");
    try {
      if (request.method === "POST" && request.url === "/api/join") {
        const data = await parseJoin(request);
        if (!data) return json(response, 400, { error: "Pedido inválido." });
        const { room, accessCode } = data;
        if (!timingSafeEqual(digest(accessCode), codes[room])) {
          return json(response, 403, { error: "Código de acesso incorreto." });
        }
        const roomName = activeRoom(room);
        if (!roomName) {
          return json(response, 503, { error: "A ponte desta sala está fora do ar." });
        }

        const token = new AccessToken(livekit.key, livekit.secret, {
          identity: "atlas-" + randomUUID(),
          ttl: "5m",
        });
        token.addGrant({
          room: roomName,
          roomJoin: true,
          canPublish: true,
          canPublishData: false,
          canPublishSources: [TrackSource.MICROPHONE],
          canSubscribe: true,
        });
        return json(response, 200, { url: livekit.url, token: await token.toJwt() });
      }

      const file = request.method === "GET" && staticFiles.get(request.url);
      if (!file) return json(response, 404, { error: "Página indisponível." });
      const [path, mime] = file;
      const data = await readFile(new URL(path, import.meta.url));
      response.writeHead(200, { "Content-Type": mime + "; charset=utf-8" });
      response.end(data);
    } catch {
      if (!response.headersSent) json(response, 500, { error: "Falha no protótipo de voz." });
      else response.end();
    }
  };
}
