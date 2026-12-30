import assert from "node:assert/strict";
import test from "node:test";
import { Readable } from "node:stream";
import { buffer } from "node:stream/consumers";
import { createGzip, gzipSync } from "node:zlib";

import { gzipText, readBackupFile } from "../lib/gzip.ts";
import { sharedRows, shareUrl, tokenFromHash } from "../lib/sheet-share.ts";

const MB = 1_048_576;
const blob = (value) => new Blob([value]);
const sheet = (size) => JSON.stringify({ format: "rpg-nexus-sheet", notes: "x".repeat(size) });
const vault = (size) => JSON.stringify({ format: "rpg-nexus-vault", notes: "x".repeat(size) });

test("gzip vai e volta, e JSON sem compressão continua aceito", async () => {
  const text = vault(10_000) + " ção";
  const packed = await gzipText(text);
  assert.deepEqual([...packed.slice(0, 2)], [0x1f, 0x8b]);
  assert.equal(await readBackupFile(blob(packed)), text);
  assert.equal(await readBackupFile(blob(text)), text);
});

test("uma ficha descomprimida para em 1 MB e o cofre em 50 MB", async () => {
  await assert.rejects(readBackupFile(blob(gzipSync(sheet(MB)))), /limite de 1 MB/);
  assert.equal((await readBackupFile(blob(gzipSync(vault(2 * MB))))).length, vault(2 * MB).length);
  await assert.rejects(readBackupFile(blob(gzipSync(vault(50 * MB)))), /limite de 50 MB/);
  await assert.rejects(readBackupFile(blob("x".repeat(50 * MB + 1))), /limite de 50 MB/);
});

test("bomba gzip é interrompida antes de descomprimir tudo", async () => {
  // 256 MB de zeros num só membro gzip, em cerca de 260 KB. O Node 24 recusa um segundo
  // membro, e o compactador recebe o mesmo bloco de 4 MB para não alocar os 256 MB.
  const block = Buffer.alloc(4 * MB);
  const bomb = blob(await buffer(Readable.from(Array.from({ length: 64 }, () => block)).pipe(createGzip())));
  let inflated = 0;
  const Real = globalThis.DecompressionStream;
  globalThis.DecompressionStream = class {
    constructor(format) {
      const inner = new Real(format);
      const counter = new TransformStream({ transform(chunk, controller) { inflated += chunk.byteLength; controller.enqueue(chunk); } });
      this.writable = inner.writable;
      this.readable = inner.readable.pipeThrough(counter);
    }
  };
  try { await assert.rejects(readBackupFile(bomb), /limite de 50 MB/); }
  finally { globalThis.DecompressionStream = Real; }
  assert.ok(inflated < 80 * MB, `descomprimiu ${inflated} bytes`);
});

test("gzip com vários membros é recusado ou lido por inteiro, nunca cortado", async () => {
  // O Node 22 lê todos os membros e o Node 24 recusa o arquivo. Os pedaços passam de um bloco de leitura.
  const parts = [vault(300_000), "y".repeat(300_000)];
  const file = blob(Buffer.concat(parts.map((part) => gzipSync(part))));
  const result = await readBackupFile(file).then((text) => ({ text }), (error) => ({ error }));
  if (result.error) assert.match(result.error.message, /incompleto ou corrompido/);
  else assert.ok(result.text === parts.join(""), `leu ${result.text.length} de ${parts.join("").length} caracteres`);
});

test("arquivo compactado quebrado vira mensagem clara", async () => {
  await assert.rejects(readBackupFile(blob(gzipSync("{}").subarray(0, 12))), /incompleto ou corrompido/);
});

test("o token fica no fragmento e só o formato exato é aceito", () => {
  const token = "A".repeat(43);
  const url = new URL(shareUrl("https://exemplo.test", token));
  assert.equal(url.pathname, "/compartilhar");
  assert.equal(url.search, "");
  assert.equal(tokenFromHash(url.hash), token);
  for (const bad of ["", "#", `#${token}x`, `#${token.slice(1)}`, `#${"A".repeat(42)}/`]) assert.equal(tokenFromHash(bad), null);
});

test("a página pública mostra os campos calculados e marca o que não dá para calcular", () => {
  const field = (id, kind, expression = null) => ({ id, label: id, kind, required: false, options: [], expression });
  const backup = {
    values: { forca: 3, nome: "Ana" },
    template: { fields: [field("nome", "text"), field("forca", "number"), field("dobro", "formula", "forca * 2"), field("carga", "formula", "vigor + 1"), field("vigor", "number"), field("ataque", "roll", "1d20")] },
  };
  assert.deepEqual(sharedRows(backup).map((row) => [row.id, row.value]), [["nome", "Ana"], ["forca", "3"], ["dobro", "6"], ["carga", "pendente"]]);
});
