// PNG em tons de cinza gerado na hora, para os testes de imagem.
import { crc32, deflateSync } from "node:zlib";
import * as crypto from "node:crypto";

function chunk(kind, body) {
  const head = Buffer.alloc(4);
  head.writeUInt32BE(body.length);
  const tail = Buffer.alloc(4);
  const content = Buffer.concat([Buffer.from(kind, "ascii"), body]);
  tail.writeUInt32BE(crc32(content) >>> 0);
  return Buffer.concat([head, content, tail]);
}

/** `noise` usa pixels aleatórios, que não comprimem e deixam o arquivo grande. */
export function png(width, height, { noise = false } = {}) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  const rows = [];
  for (let y = 0; y < height; y += 1) rows.push(Buffer.from([0]), noise ? crypto.randomBytes(width) : Buffer.alloc(width, (y * 255 / height) | 0));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(Buffer.concat(rows))), chunk("IEND", Buffer.alloc(0))]);
}
