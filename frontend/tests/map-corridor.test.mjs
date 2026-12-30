import assert from "node:assert/strict";
import { test } from "node:test";

import { createEmptyDocument, houseStructures, validateMapDocument } from "../lib/map-document.ts";
import { connectRooms, findRoom, interiorPoint } from "../lib/map-editing.ts";
import { pointInPolygon, rectanglePoints } from "../lib/map-geometry.ts";
import { blockingSegments, segmentsIntersect } from "../lib/map-visibility.ts";

const STEP = 50;

/** Busca em largura sobre o piso: um passo só vale se nenhum muro fechado o corta. */
function reachable(document, from, to) {
  const floors = document.structures.filter((item) => item.type === "area").map((item) => item.points);
  const walls = blockingSegments(document);
  const center = (cell) => [cell[0] * STEP + STEP / 2 + .5, cell[1] * STEP + STEP / 2 + .5];
  const onFloor = (point) => floors.some((floor) => pointInPolygon(point, floor));
  const cellOf = (point) => [Math.floor(point[0] / STEP), Math.floor(point[1] / STEP)];
  const goal = cellOf(to).join();
  const queue = [cellOf(from)];
  const seen = new Set([queue[0].join()]);
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    if (cell.join() === goal) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = [cell[0] + dx, cell[1] + dy];
      if (seen.has(next.join()) || !onFloor(center(next))) continue;
      const step = [center(cell), center(next)];
      if (walls.some((wall) => segmentsIntersect(step, wall))) continue;
      seen.add(next.join());
      queue.push(next);
    }
  }
  return false;
}

function random(seed) {
  let state = seed >>> 0;
  return (low, high) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return low + (((value ^ (value >>> 14)) >>> 0) % (high - low + 1));
  };
}

/** Retângulo, octógono ou sala em L, dentro da caixa dada. */
function outline(shape, x, y, w, h) {
  if (shape === "octogono") return [[x + w / 4, y], [x + 3 * w / 4, y], [x + w, y + h / 4], [x + w, y + 3 * h / 4], [x + 3 * w / 4, y + h], [x + w / 4, y + h], [x, y + 3 * h / 4], [x, y + h / 4]].map((p) => p.map(Math.round));
  if (shape === "em-l") return [[x, y], [x + Math.round(w / 3), y], [x + Math.round(w / 3), y + Math.round(2 * h / 3)], [x + w, y + Math.round(2 * h / 3)], [x + w, y + h], [x, y + h]];
  return rectanglePoints([x, y], [x + w, y + h]);
}

function build(rooms) {
  const document = createEmptyDocument("one-ring");
  const built = rooms.map((points) => {
    const house = houseStructures(points, "stone", "wood_planks", 70);
    document.structures.push(...house);
    return { area: house[0].id, points };
  });
  return { document, rooms: built.map((room) => ({ ...findRoom(document, room.area), points: room.points })) };
}

function connect(points, width = 400) {
  const { document, rooms } = build(points);
  const [first, second] = rooms;
  const from = interiorPoint(first.points), to = interiorPoint(second.points);
  const result = connectRooms(document, first, second, width);
  return { document, result, rooms, from, to };
}

const doorsOn = (result, room) => result.structures.filter((item) => item.type === "door" && item.wall_id === room.wallId);
/** Ponto do muro onde a porta está, para saber em qual parede ela abriu. */
function doorPoint(room, door) {
  const points = [...room.points, room.points[0]];
  const lengths = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  let along = door.at * lengths.reduce((sum, value) => sum + value, 0);
  for (let i = 0; i < lengths.length; i++) {
    if (along <= lengths[i]) return [0, 1].map((axis) => Math.round(points[i][axis] + (points[i + 1][axis] - points[i][axis]) * along / lengths[i]));
    along -= lengths[i];
  }
  return points[0];
}

test("salas lado a lado ganham porta nas paredes que se encaram e o caminho fica livre", () => {
  const { document, result, rooms, from, to } = connect([rectanglePoints([500, 1500], [2500, 3500]), rectanglePoints([6500, 1500], [8500, 3500])]);
  assert.equal(reachable(document, from, to), false, "sem corredor não há caminho");
  assert.equal(reachable(result, from, to), true);
  assert.deepEqual([...new Set(result.structures.filter((item) => item.type === "area").map((item) => item.material))], ["wood_planks"], "o piso do corredor é o da sala");
  assert.deepEqual(doorsOn(result, rooms[0]).map((door) => doorPoint(rooms[0], door)), [[2500, 2500]]);
  assert.deepEqual(doorsOn(result, rooms[1]).map((door) => doorPoint(rooms[1], door)), [[6500, 2500]]);
  assert.equal(validateMapDocument(result), "");
});

test("salas em diagonal ganham corredor em L, com cada porta na parede certa", () => {
  const { result, rooms, from, to } = connect([rectanglePoints([500, 500], [2500, 2500]), rectanglePoints([6000, 4500], [8000, 6500])]);
  assert.equal(result.structures.filter((item) => item.type === "area").length, 4, "dois trechos de piso");
  assert.equal(reachable(result, from, to), true);
  assert.deepEqual(doorsOn(result, rooms[0]).map((door) => doorPoint(rooms[0], door)), [[2500, 1500]]);
  assert.deepEqual(doorsOn(result, rooms[1]).map((door) => doorPoint(rooms[1], door)), [[7000, 4500]]);
});

test("salas encostadas abrem as duas paredes no mesmo lugar", () => {
  const { document, result, rooms, from, to } = connect([rectanglePoints([1000, 1000], [3000, 3000]), rectanglePoints([3000, 1000], [5000, 3000])]);
  assert.equal(reachable(document, from, to), false);
  assert.equal(reachable(result, from, to), true);
  assert.deepEqual(doorsOn(result, rooms[0]).map((door) => doorPoint(rooms[0], door)), [[3000, 2000]]);
  assert.deepEqual(doorsOn(result, rooms[1]).map((door) => doorPoint(rooms[1], door)), [[3000, 2000]]);
});

test("um corredor que cruza uma terceira sala abre a entrada e a saída dela", () => {
  const { result, rooms, from, to } = connect([
    rectanglePoints([500, 1000], [2000, 3000]), rectanglePoints([7000, 1000], [8500, 3000]), rectanglePoints([3500, 500], [5500, 3500]),
  ]);
  assert.equal(reachable(result, from, to), true);
  assert.deepEqual(doorsOn(result, rooms[2]).map((door) => doorPoint(rooms[2], door)).sort(), [[3500, 2000], [5500, 2000]]);
});

test("o corredor em L evita a terceira sala quando o outro lado está livre", () => {
  const { result, rooms, from, to } = connect([
    rectanglePoints([500, 500], [2000, 2000]), rectanglePoints([6000, 4500], [7500, 6000]), rectanglePoints([6000, 500], [7500, 2000]),
  ]);
  assert.equal(doorsOn(result, rooms[2]).length, 0);
  assert.equal(reachable(result, from, to), true);
});

test("uma porta trancada no caminho é aberta, sem porta dobrada", () => {
  const { document, rooms } = build([rectanglePoints([500, 1500], [2500, 3500]), rectanglePoints([6500, 1500], [8500, 3500])]);
  const [first, second] = rooms;
  document.structures.push({ id: "tranca", type: "door", wall_id: first.wallId, at: .375, width: 300, style: "door", state: "locked" });
  const result = connectRooms(document, first, second, 400);
  assert.deepEqual(doorsOn(result, first).map((door) => [door.id, door.state]), [["tranca", "open"]]);
});

test("sorteios de tamanho, posição e formato: sempre há caminho e o documento continua válido", () => {
  const shapes = ["retangulo", "octogono", "em-l"];
  const layouts = { lado: 0, pilha: 0, diagonal: 0, encostadas: 0, terceira: 0 };
  for (let seed = 1; seed <= 500; seed++) {
    const next = random(seed);
    const layout = Object.keys(layouts)[seed % 5];
    const size = () => [next(8, 24) * 100, next(8, 24) * 100];
    const [aw, ah] = size(), [bw, bh] = size();
    const ax = next(1, 6) * 100, ay = next(1, 6) * 100;
    const positions = {
      lado: [ax + aw + next(2, 20) * 100, ay + next(-4, 4) * 100],
      pilha: [ax + next(-4, 4) * 100, ay + ah + next(2, 12) * 100],
      diagonal: [ax + aw + next(2, 15) * 100, ay + ah + next(2, 8) * 100],
      encostadas: [ax + aw, ay + next(-2, 2) * 100],
      terceira: [ax + aw + 3000, ay + next(-2, 2) * 100],
    };
    const [bx, by] = positions[layout].map((value) => Math.max(0, value));
    const points = [outline(shapes[next(0, 2)], ax, ay, aw, ah), outline(shapes[next(0, 2)], bx, by, bw, bh)];
    if (layout === "terceira") points.push(outline(shapes[next(0, 2)], ax + aw + 700, ay - 100, 1600, Math.max(ah, bh) + 200));
    if (points.some((room) => room.some(([x, y]) => x < 0 || x > 10000 || y < 0 || y > 7500))) continue;
    layouts[layout] += 1;
    const { result, from, to } = connect(points, next(2, 8) * 100);
    assert.equal(reachable(result, from, to), true, `semente ${seed} (${layout})`);
    assert.equal(validateMapDocument(result), "", `semente ${seed} (${layout})`);
  }
  for (const [layout, total] of Object.entries(layouts)) assert.ok(total >= 40, `${layout}: ${total} casos`);
});
