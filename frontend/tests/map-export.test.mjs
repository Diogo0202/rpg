import assert from "node:assert/strict";
import { test } from "node:test";
import { buildMapPdf } from "../lib/map-pdf.ts";

// Bytes altos, quebras de linha e marcadores do PDF dentro do "JPEG": a montagem não pode alterar nada.
const JPEG = Uint8Array.from([0xff, 0xd8, ...Array.from({ length: 256 }, (_, index) => index), ...Buffer.from("\r\nendstream\nendobj\n"), 0xff, 0xd9]);
const TITLE = "Mansão (ato 1) \\ é";

function build(imageWidth, imageHeight, title = TITLE) {
  const bytes = buildMapPdf({ jpeg: JPEG, imageWidth, imageHeight, title });
  // latin1 mapeia um byte para um caractere, então índices do texto são posições do arquivo.
  return { bytes, text: Buffer.from(bytes).toString("latin1") };
}

function placement(text) {
  const [, pageWidth, pageHeight] = text.match(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/).map(Number);
  const [, width, height, x, y] = text.match(/q ([\d.]+) 0 0 ([\d.]+) ([\d.]+) ([\d.]+) cm \/Map Do Q/).map(Number);
  return { pageWidth, pageHeight, width, height, x, y };
}

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.02, `${actual} != ${expected}`);

test("o cabeçalho, o xref e o startxref apontam para os bytes certos", () => {
  const { text } = build(2000, 1000);
  assert.ok(text.startsWith("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"));
  assert.ok(text.endsWith("%%EOF\n"));
  const start = Number(text.match(/startxref\n(\d+)\n%%EOF\n$/)[1]);
  assert.equal(text.slice(start, start + 5), "xref\n");
  const [, count, table] = text.slice(start).match(/^xref\n0 (\d+)\n([\s\S]*?)trailer\n/);
  const entries = table.match(/.{18}[ ]\n/g);
  assert.equal(entries.length, Number(count));
  assert.equal(entries.join(""), table);
  entries.slice(1).forEach((entry, index) => {
    const offset = Number(entry.slice(0, 10));
    assert.ok(text.startsWith(`${index + 1} 0 obj\n`, offset), `objeto ${index + 1} em ${offset}`);
  });
  assert.match(text, new RegExp(`/Size ${count} /Root 1 0 R /Info 6 0 R`));
});

test("cada Length conta os bytes reais e o JPEG fica intacto", () => {
  const { bytes, text } = build(2000, 1000);
  const streams = [...text.matchAll(/\/Length (\d+) >>\nstream\n/g)];
  assert.equal(streams.length, 2);
  for (const match of streams) {
    const end = match.index + match[0].length + Number(match[1]);
    assert.ok(text.startsWith("\nendstream\nendobj\n", end));
  }
  const start = streams[0].index + streams[0][0].length;
  assert.equal(Number(streams[0][1]), JPEG.length);
  assert.deepEqual(bytes.slice(start, start + JPEG.length), JPEG);
  assert.match(text, /\/Width 2000 \/Height 1000 \/ColorSpace \/DeviceRGB \/BitsPerComponent 8 \/Filter \/DCTDecode/);
});

test("mapa largo sai em paisagem, com a proporção mantida e centralizado", () => {
  const page = placement(build(2000, 1000).text);
  assert.deepEqual([page.pageWidth, page.pageHeight], [841.89, 595.28]);
  close(page.width, 841.89 - 48);
  close(page.width / page.height, 2);
  close(page.x, 24);
  close(page.y, (595.28 - page.height) / 2);
});

test("mapa alto ou quadrado sai em retrato, com a proporção mantida e centralizado", () => {
  const tall = placement(build(1000, 4000).text);
  assert.deepEqual([tall.pageWidth, tall.pageHeight], [595.28, 841.89]);
  close(tall.height, 841.89 - 48);
  assert.ok(Math.abs(tall.height / tall.width - 4) < 0.001);
  close(tall.y, 24);
  close(tall.x, (595.28 - tall.width) / 2);
  const square = placement(build(500, 500).text);
  assert.deepEqual([square.pageWidth, square.pageHeight], [595.28, 841.89]);
  close(square.width, square.height);
  close(square.x, 24);
});

test("o título vai em UTF-16BE com BOM, sem perder acentos, parênteses ou barras", () => {
  const hex = build(10, 10).text.match(/\/Title <([0-9A-F]+)>/)[1];
  assert.ok(hex.startsWith("FEFF"));
  assert.equal(new TextDecoder("utf-16be").decode(Buffer.from(hex.slice(4), "hex")), TITLE);
});
