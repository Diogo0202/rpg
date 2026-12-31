// Servidor falso local para os provedores externos (IA, imagens, Discord).
// Registra cada chamada e responde com o que o teste pedir; nunca sai da máquina.
import { createServer } from "node:http";

export async function startFake(respond) {
  const calls = [];
  const server = createServer((request, response) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", async () => {
      const call = { method: request.method, path: request.url, headers: request.headers, body: Buffer.concat(chunks).toString("utf8") };
      calls.push(call);
      const reply = await respond(call, calls);
      if (reply === null) return; // sem resposta: simula o provedor parado
      const { status = 200, headers = {}, body = "" } = reply;
      const data = Buffer.isBuffer(body) || typeof body === "string" ? body : JSON.stringify(body);
      response.writeHead(status, { "content-type": "application/json", ...headers });
      response.end(data);
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    calls, base: `http://127.0.0.1:${server.address().port}`,
    stop: () => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }),
  };
}
