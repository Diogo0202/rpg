import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";
import { faceForValue, pentagonLayout, solid, symmetryBetween, upFace } from "../../shared/dice3d/geometry.ts";
import { landedValue, simulateThrow } from "../../shared/dice3d/simulate.ts";
import { morkBorgDice } from "../../shared/dice3d/mork-borg.ts";
import { diceStyleFor } from "../../shared/dice3d/styles.ts";

const SHAPES = { d4: [4, 4, 3], d6: [8, 6, 4], d8: [6, 8, 3], d10: [12, 10, 4], d12: [20, 12, 5], d20: [12, 20, 3] };
const NEW = ["d4", "d8", "d12"];
const centerOf = (shape, face) => face.reduce((sum, vertex) => sum.add(shape.vertices[vertex]), new Vector3()).divideScalar(face.length);

test("vértices, faces, planaridade e ordem anti-horária vista de fora", () => {
  for (const [kind, [vertices, faces, corners]] of Object.entries(SHAPES)) {
    const shape = solid(kind);
    assert.equal(shape.vertices.length, vertices, kind);
    assert.equal(shape.faces.length, faces, kind);
    assert.deepEqual([...shape.values].sort((a, b) => a - b), Array.from({ length: faces }, (_, index) => index + 1));
    shape.faces.forEach((face, index) => {
      assert.equal(face.length, corners, `${kind} face ${index}`);
      const points = face.map((vertex) => shape.vertices[vertex]);
      const normal = shape.normals[index];
      const center = centerOf(shape, face);
      assert.ok(center.dot(normal) > 0, `${kind} face ${index} aponta para dentro`);
      points.forEach((point, corner) => {
        assert.ok(Math.abs(point.clone().sub(points[0]).dot(normal)) < 1e-9, `${kind} face ${index} não é plana`);
        const turn = point.clone().sub(center).cross(points[(corner + 1) % points.length].clone().sub(center));
        assert.ok(turn.dot(normal) > 0, `${kind} face ${index} fora de ordem`);
      });
      // Sólido convexo: nenhum vértice passa do plano da face.
      for (const vertex of shape.vertices) assert.ok(vertex.clone().sub(points[0]).dot(normal) < 1e-9);
    });
  }
});

test("d8 e d12: faces opostas somam faces + 1", () => {
  for (const kind of ["d8", "d12"]) {
    const shape = solid(kind);
    shape.normals.forEach((normal, index) => {
      const opposite = shape.normals.findIndex((other) => other.dot(normal) < -0.999);
      assert.ok(opposite >= 0);
      assert.equal(shape.values[index] + shape.values[opposite], shape.faces.length + 1);
    });
  }
});

test("d4: a face i fica oposta ao vértice i, e o vértice de cima carrega o valor lido", () => {
  const shape = solid("d4");
  shape.faces.forEach((face, index) => {
    assert.ok(!face.includes(index));
    const rotation = symmetryBetween("d4", index, 0);
    // Apoiado na face 0 (normal para baixo), o vértice 0 está no topo.
    const down = shape.normals[0];
    const apex = shape.vertices[index].clone().applyQuaternion(rotation);
    assert.ok(apex.angleTo(down.clone().negate()) < 1e-6);
  });
});

test("há simetria entre todos os pares de faces, levando vértices a vértices", () => {
  for (const kind of Object.keys(SHAPES)) {
    const shape = solid(kind);
    for (let from = 0; from < shape.faces.length; from++) {
      for (let to = 0; to < shape.faces.length; to++) {
        const rotation = symmetryBetween(kind, from, to);
        assert.ok(shape.normals[from].clone().applyQuaternion(rotation).distanceTo(shape.normals[to]) < 1e-6, `${kind} ${from}->${to}`);
        for (const vertex of shape.vertices) {
          const moved = vertex.clone().applyQuaternion(rotation);
          assert.ok(shape.vertices.some((other) => other.distanceTo(moved) < 1e-3));
        }
      }
    }
  }
});

test("upFace lê a face de cima, e a de baixo no d4", () => {
  for (const kind of NEW) {
    const shape = solid(kind);
    shape.faces.forEach((_, index) => {
      const target = new Vector3(0, kind === "d4" ? -1 : 1, 0);
      const orientation = symmetryBetween(kind, index, index).clone().setFromUnitVectors(shape.normals[index], target);
      const read = upFace(kind, orientation);
      assert.equal(read.face, index);
      assert.ok(read.alignment > 0.999);
    });
  }
});

test("cada valor de d4, d8 e d12 é o que a simulação mostra, com várias sementes", () => {
  for (const kind of NEW) {
    const shape = solid(kind);
    for (let value = 1; value <= shape.faces.length; value++) {
      for (const seed of [1, 29, 404, 7777, 123456]) {
        const thrown = simulateThrow([{ kind, value, role: "main" }], seed + value);
        const [track] = thrown.tracks;
        assert.equal(landedValue(track), value, `${kind}=${value} semente ${seed}`);
        assert.ok(thrown.frameCount < 60 * 7, `${kind} não parou`);
        const [x, y, z] = track.frames.at(-1).position;
        assert.ok(Math.abs(x) < thrown.halfExtent && Math.abs(z) < thrown.halfExtent && y > 0, `${kind} fora da bandeja`);
        const last = track.frames.at(-1).quaternion;
        assert.ok(upFace(kind, symmetryBetween(kind, 0, 0).set(...last)).alignment > 0.97, `${kind}=${value} inclinado, semente ${seed}`);
      }
    }
  }
});

test("bandeja cheia e misturada pousa em todos os valores pedidos", () => {
  const kinds = ["d4", "d6", "d8", "d10", "d12", "d20"];
  const requests = Array.from({ length: 15 }, (_, index) => {
    const kind = kinds[index % kinds.length];
    return { kind, value: (index % solid(kind).faces.length) + 1, role: "main" };
  });
  for (const seed of [3, 58, 901]) {
    const thrown = simulateThrow(requests, seed);
    for (const track of thrown.tracks) assert.equal(landedValue(track), track.request.value);
  }
});

test("valores fora dos dados novos são recusados e o pentágono cabe na célula", () => {
  for (const [kind, value] of [["d4", 5], ["d8", 9], ["d12", 13], ["d4", 0]]) assert.throws(() => faceForValue(kind, value));
  for (let face = 0; face < 12; face++) {
    const cells = pentagonLayout(face);
    assert.equal(cells.length, 5);
    assert.ok(cells.every(([u, v]) => u >= 0 && u <= 1 && v >= 0 && v <= 1));
    assert.ok(Math.abs(cells[0][0] - 0.5) < 1e-9 && cells[0][1] > 0.9, "primeiro canto no topo");
  }
});

test("MÖRK BORG: d2 e excedentes ficam fora da bandeja, sem alterar o registro", () => {
  const rolls = [2, 4, 6, 8, 10, 12, 20, 100].map((sides) => ({ sides, value: 2, label: `d${sides}` }));
  const copy = structuredClone(rolls);
  const { requests, textOnly } = morkBorgDice(rolls);
  assert.deepEqual(requests.map((request) => request.kind), ["d4", "d6", "d8", "d10", "d12", "d20"]);
  assert.ok(requests.every((request) => request.value === 2 && request.role === "main"));
  assert.deepEqual(textOnly.map((roll) => roll.sides), [2, 100]);
  assert.deepEqual(rolls, copy);

  const many = morkBorgDice(Array.from({ length: 17 }, () => ({ sides: 6, value: 1, label: "d6" })));
  assert.equal(many.requests.length, 15);
  assert.equal(many.textOnly.length, 2);
  assert.throws(() => morkBorgDice([{ sides: 4, value: 5, label: "x" }]));
  assert.equal(diceStyleFor("mork-borg").id, "mork-borg");
});
