import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clampFraming, cropRect, DEFAULT_FRAMING, panFraming, portraitObjectPaths, portraitSizes, portraitVariantPath, squareCrop,
} from "../lib/portraits.ts";

test("zoom 1 e centro padrão reproduzem o recorte central de hoje", () => {
  for (const [w, h] of [[1200, 800], [600, 900], [801, 600], [600, 801], [512, 512], [1, 7]]) {
    assert.deepEqual(cropRect(w, h), squareCrop(w, h), `${w}x${h}`);
    assert.deepEqual(cropRect(w, h, DEFAULT_FRAMING), squareCrop(w, h), `${w}x${h}`);
  }
});

test("o retângulo fica sempre dentro da imagem, em qualquer zoom e centro", () => {
  const values = [-5, 0, 0.001, 0.25, 0.5, 0.75, 0.999, 1, 6, NaN, Infinity];
  for (const [w, h] of [[1200, 800], [800, 1200], [301, 299], [3, 2000]]) {
    for (const zoom of [-1, 0, 1, 1.5, 2.3, 4, 9, NaN]) for (const cx of values) for (const cy of values) {
      const { sx, sy, size } = cropRect(w, h, { zoom, cx, cy });
      assert.ok(Number.isInteger(sx) && Number.isInteger(sy) && Number.isInteger(size), `${zoom} ${cx} ${cy}`);
      assert.ok(size >= 1 && sx >= 0 && sy >= 0 && sx + size <= w && sy + size <= h, `${w}x${h} ${zoom} ${cx} ${cy}: ${sx},${sy},${size}`);
    }
  }
});

test("zoom divide o lado, fica entre 1 e 4 e o centro escolhe a região", () => {
  assert.equal(cropRect(1200, 800, { zoom: 2, cx: 0.5, cy: 0.5 }).size, 400);
  assert.equal(cropRect(1200, 800, { zoom: 40, cx: 0.5, cy: 0.5 }).size, 200);
  assert.equal(cropRect(1200, 800, { zoom: 0.2, cx: 0.5, cy: 0.5 }).size, 800);
  assert.deepEqual(cropRect(1200, 800, { zoom: 2, cx: 0, cy: 0 }), { sx: 0, sy: 0, size: 400 });
  assert.deepEqual(cropRect(1200, 800, { zoom: 2, cx: 1, cy: 1 }), { sx: 800, sy: 400, size: 400 });
  assert.deepEqual(clampFraming(1200, 800, { zoom: 2, cx: 0, cy: 2 }), { zoom: 2, cx: 200 / 1200, cy: 600 / 800 });
});

test("variantes nunca ampliam o recorte; a principal de 512 sempre existe", () => {
  assert.deepEqual(portraitSizes(100), [512]);
  assert.deepEqual(portraitSizes(127), [512]);
  assert.deepEqual(portraitSizes(128), [512, 128]);
  assert.deepEqual(portraitSizes(1023), [512, 128]);
  assert.deepEqual(portraitSizes(1024), [512, 128, 1024]);
});

test("os nomes das variantes derivam da principal", () => {
  const main = "a/b/c.webp";
  assert.equal(portraitVariantPath(main, 512), main);
  assert.equal(portraitVariantPath(main, 128), "a/b/c-128.webp");
  assert.deepEqual(portraitObjectPaths(main), [main, "a/b/c-128.webp", "a/b/c-1024.webp"]);
});

test("arrastar move a foto junto com o dedo e para na borda", () => {
  // 800x800, zoom 2: o recorte tem 400 px e a área de 200 px mostra 2 px da foto por pixel.
  const moved = panFraming(800, 800, { zoom: 2, cx: 0.5, cy: 0.5 }, 50, -20, 200);
  assert.deepEqual(cropRect(800, 800, moved), { sx: 100, sy: 240, size: 400 });
  assert.deepEqual(cropRect(800, 800, panFraming(800, 800, { zoom: 2, cx: 0.5, cy: 0.5 }, 9999, 9999, 200)), { sx: 0, sy: 0, size: 400 });
});
