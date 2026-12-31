import { closedOutline, pointInPolygon, polylineLength, type Point } from "./map-geometry.ts";
import { MAX_PINS, MAX_STRUCTURES, newMapId, type AreaStructure, type DoorStructure, type MapDocumentV2, type MapPin, type MapStructure, type WallStructure } from "./map-document.ts";

export type Room = { areaId: string; wallId: string; doorIds: string[] };

function sameShape(area: Point[], wall: Point[]): boolean {
  const outline = closedOutline(area);
  return outline.length === wall.length && outline.every((point, index) => point[0] === wall[index][0] && point[1] === wall[index][1]);
}

/** Rooms created by the editor are recognized by their coincident floor and wall outline. */
export function findRoom(document: MapDocumentV2, structureId: string): Room | null {
  const candidate = document.structures.find((item) => item.id === structureId);
  if (!candidate || (candidate.type !== "area" && candidate.type !== "wall")) return null;
  const area = candidate.type === "area" ? candidate : document.structures.find((item) => item.type === "area" && sameShape(item.points, candidate.points));
  const wall = candidate.type === "wall" ? candidate : document.structures.find((item) => item.type === "wall" && sameShape(candidate.points, item.points));
  if (!area || area.type !== "area" || !wall || wall.type !== "wall") return null;
  return { areaId: area.id, wallId: wall.id, doorIds: document.structures.filter((item) => item.type === "door" && item.wall_id === wall.id).map((item) => item.id) };
}

/** Mantém cada vão no mesmo lado da sala, na mesma fração dele, quando o contorno muda de comprimento. */
function keepOpening(before: Point[], after: Point[], at: number): number {
  const lengths = (points: Point[]) => points.slice(1).map((point, i) => Math.hypot(point[0] - points[i][0], point[1] - points[i][1]));
  const old = lengths(before), next = lengths(after);
  const total = next.reduce((sum, value) => sum + value, 0);
  let along = at * old.reduce((sum, value) => sum + value, 0), walked = 0;
  for (let i = 0; i < old.length; i++) {
    if (along <= old[i] || i === old.length - 1) return total ? Math.min(1, (walked + (old[i] ? along / old[i] : 0) * next[i]) / total) : at;
    along -= old[i];
    walked += next[i];
  }
  return at;
}

export function editRoomVertex(document: MapDocumentV2, room: Room, index: number, point: Point): MapDocumentV2 {
  const area = document.structures.find((item) => item.id === room.areaId);
  const wall = document.structures.find((item) => item.id === room.wallId);
  if (area?.type !== "area" || wall?.type !== "wall" || index >= area.points.length) return document;
  const points = area.points.map((value, i) => i === index ? point : value);
  const outline = closedOutline(points);
  return { ...document, structures: document.structures.map((item) => item.id === room.areaId ? { ...item, points }
    : item.id === room.wallId ? { ...item, points: outline }
      : item.type === "door" && item.wall_id === room.wallId ? { ...item, at: keepOpening(wall.points, outline, item.at) } : item) };
}

export function moveSelection(document: MapDocumentV2, ids: Set<string>, dx: number, dy: number): MapDocumentV2 {
  const expanded = expandRooms(document, ids);
  const structures = document.structures.filter((item) => expanded.has(item.id));
  const pins = document.pins.filter((pin) => expanded.has(pin.id));
  const [mx, my] = fitOffset({ mapId: "", structures, pins }, document.height, dx, dy);
  return { ...document,
    structures: document.structures.map((item): MapStructure => {
      if (!expanded.has(item.id) || item.type === "door") return item;
      if (item.type === "prop") return { ...item, x: item.x + mx, y: item.y + my };
      return { ...item, points: item.points.map(([x, y]) => [x + mx, y + my] as Point) };
    }),
    pins: document.pins.map((pin) => expanded.has(pin.id) ? { ...pin, x: pin.x + mx, y: pin.y + my } : pin),
  };
}

export type MapClip = { mapId: string; structures: MapStructure[]; pins: MapPin[] };
/** Fichas e entidades que a campanha de destino deixa o narrador ler. */
export type ClipReferences = { sheets: ReadonlySet<string>; entities: ReadonlySet<string> };
export type PasteResult = { document: MapDocumentV2; ids: string[]; unlinked: number; problem: string };

function expandRooms(document: MapDocumentV2, ids: Set<string>): Set<string> {
  const selected = new Set(ids);
  for (const id of ids) { const room = findRoom(document, id); if (room) [room.areaId, room.wallId, ...room.doorIds].forEach((child) => selected.add(child)); }
  return selected;
}

export function copySelection(document: MapDocumentV2, ids: Set<string>, mapId: string): MapClip {
  const selected = expandRooms(document, ids);
  return structuredClone({
    mapId,
    structures: document.structures.filter((item) => selected.has(item.id)),
    pins: document.pins.filter((pin) => selected.has(pin.id)).map(({ portrait_path: _portrait, ...pin }) => pin),
  });
}

/** Desloca o conjunto inteiro, sem deformar: o passo encolhe na borda em vez de achatar os pontos. */
function fitOffset(clip: MapClip, height: number, dx: number, dy: number): [number, number] {
  const points = [
    ...clip.structures.flatMap((item): Point[] => item.type === "door" ? [] : item.type === "prop" ? [[item.x, item.y]] : item.points),
    ...clip.pins.map((pin): Point => [pin.x, pin.y]),
  ];
  if (!points.length) return [0, 0];
  const fit = (values: number[], delta: number, limit: number) => Math.max(-Math.min(...values), Math.min(delta, limit - Math.max(...values)));
  return [fit(points.map((p) => p[0]), dx, 10000), fit(points.map((p) => p[1]), dy, height)];
}

/**
 * Cola a cópia com ids novos e as posições relativas. Ficha ou entidade que o destino não lê sai do
 * pin; um personagem sem ficha vira NPC, porque o banco exige ficha da própria campanha.
 */
export function pasteClip(document: MapDocumentV2, clip: MapClip, allowed: ClipReferences, offset: number): PasteResult {
  const walls = new Set([...document.structures, ...clip.structures].filter((item) => item.type === "wall").map((item) => item.id));
  const source = { ...clip, structures: clip.structures.filter((item) => item.type !== "door" || walls.has(item.wall_id)) };
  const failed = (problem: string): PasteResult => ({ document, ids: [], unlinked: 0, problem });
  if (document.structures.length + source.structures.length > MAX_STRUCTURES) return failed(`O mapa aceita até ${MAX_STRUCTURES} estruturas.`);
  if (document.pins.length + source.pins.length > MAX_PINS) return failed(`O mapa aceita até ${MAX_PINS} pins.`);
  const [dx, dy] = fitOffset(source, document.height, offset, offset);
  const move = (x: number, y: number) => ({ x: Math.max(0, Math.min(10000, x + dx)), y: Math.max(0, Math.min(document.height, y + dy)) });
  const idMap = new Map(source.structures.map((item) => [item.id, newMapId()]));
  const structures = source.structures.map((item): MapStructure => {
    const id = idMap.get(item.id)!;
    if (item.type === "prop") return { ...item, id, ...move(item.x, item.y) };
    if (item.type === "door") return { ...item, id, wall_id: idMap.get(item.wall_id) ?? item.wall_id };
    return { ...item, id, points: item.points.map(([x, y]) => { const next = move(x, y); return [next.x, next.y] as Point; }) };
  });
  let unlinked = 0;
  const pins = source.pins.map((original): MapPin => {
    const pin: MapPin = { ...original, id: newMapId(), ...move(original.x, original.y) };
    const lostSheet = pin.sheet_id !== undefined && !allowed.sheets.has(pin.sheet_id);
    const lostEntity = pin.entity_id !== undefined && !allowed.entities.has(pin.entity_id);
    if (lostSheet) delete pin.sheet_id;
    if (lostEntity) delete pin.entity_id;
    if (pin.kind === "character" && !pin.sheet_id) pin.kind = "npc";
    if (lostSheet || lostEntity) unlinked += 1;
    return pin;
  });
  return {
    document: { ...document, structures: [...document.structures, ...structures], pins: [...document.pins, ...pins] },
    ids: [...structures, ...pins].map((item) => item.id), unlinked, problem: "",
  };
}

export function duplicateSelection(document: MapDocumentV2, ids: Set<string>, dx: number): PasteResult {
  const clip = copySelection(document, ids, "");
  const allowed = {
    sheets: new Set(clip.pins.flatMap((pin) => pin.sheet_id ? [pin.sheet_id] : [])),
    entities: new Set(clip.pins.flatMap((pin) => pin.entity_id ? [pin.entity_id] : [])),
  };
  return pasteClip(document, clip, allowed, dx);
}

/** A point inside the room: the centroid, or the middle of the widest span when the shape is concave. */
export function interiorPoint(area: Point[]): Point {
  const centroid: Point = [area.reduce((sum, p) => sum + p[0], 0) / area.length, area.reduce((sum, p) => sum + p[1], 0) / area.length];
  if (pointInPolygon(centroid, area)) return centroid;
  const levels = [...new Set(area.map((p) => p[1]))].sort((a, b) => a - b);
  let best = { point: centroid, span: 0 };
  for (let index = 1; index < levels.length; index++) {
    const y = (levels[index - 1] + levels[index]) / 2;
    const crossings = area.flatMap(([x1, y1], i) => {
      const [x2, y2] = area[(i + 1) % area.length];
      return (y1 > y) !== (y2 > y) ? [x1 + (y - y1) * (x2 - x1) / (y2 - y1)] : [];
    }).sort((a, b) => a - b);
    for (let i = 0; i + 1 < crossings.length; i += 2) {
      const span = crossings[i + 1] - crossings[i];
      if (span > best.span) best = { point: [(crossings[i] + crossings[i + 1]) / 2, y], span };
    }
  }
  return best.point;
}

/** Where the corridor centerline crosses a wall, as distances along the wall. */
function crossings(path: Point[], wall: Point[]): number[] {
  const found: number[] = [];
  let walked = 0;
  for (let i = 1; i < wall.length; i++) {
    const [ax, ay] = wall[i - 1];
    const ex = wall[i][0] - ax, ey = wall[i][1] - ay;
    const length = Math.hypot(ex, ey);
    for (let j = 1; j < path.length; j++) {
      const [px, py] = path[j - 1];
      const dx = path[j][0] - px, dy = path[j][1] - py;
      const cross = dx * ey - dy * ex;
      if (cross === 0) continue;
      const t = ((ax - px) * ey - (ay - py) * ex) / cross;
      const u = ((ax - px) * dy - (ay - py) * dx) / cross;
      if (t >= -1e-9 && t <= 1 + 1e-9 && u >= -1e-9 && u <= 1 + 1e-9) found.push(walked + Math.max(0, Math.min(1, u)) * length);
    }
    walked += length;
  }
  return found;
}

/** Straight when the two rooms face each other; otherwise the L that opens fewer walls of other rooms. */
function corridorPath(document: MapDocumentV2, first: Point[], second: Point[], width: number, own: Set<string>): Point[] {
  const a = interiorPoint(first), b = interiorPoint(second);
  for (const axis of [1, 0] as const) {
    const low = Math.max(Math.min(...first.map((p) => p[axis])), Math.min(...second.map((p) => p[axis])));
    const high = Math.min(Math.max(...first.map((p) => p[axis])), Math.max(...second.map((p) => p[axis])));
    if (high - low < width) continue;
    const middle = Math.round((low + high) / 2);
    const from: Point = axis === 1 ? [a[0], middle] : [middle, a[1]];
    const to: Point = axis === 1 ? [b[0], middle] : [middle, b[1]];
    if (pointInPolygon(from, first) && pointInPolygon(to, second)) return [from, to];
  }
  const others = document.structures.filter((item): item is WallStructure => item.type === "wall" && !own.has(item.id));
  const cost = (path: Point[]) => others.reduce((sum, wall) => sum + crossings(path, wall.points).length, 0);
  const horizontalFirst: Point[] = [a, [b[0], a[1]], b], verticalFirst: Point[] = [a, [a[0], b[1]], b];
  const path = cost(verticalFirst) < cost(horizontalFirst) ? verticalFirst : horizontalFirst;
  return path.filter((point, index) => index === 0 || point[0] !== path[index - 1][0] || point[1] !== path[index - 1][1]);
}

/** One floor strip per leg, extended at the corner so the elbow has no notch. */
function strips(path: Point[], width: number, height: number): Point[][] {
  return path.slice(1).map((end, index) => {
    const start = path[index];
    const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
    const ux = (end[0] - start[0]) / length, uy = (end[1] - start[1]) / length;
    const nx = -uy * width / 2, ny = ux * width / 2;
    const head = index > 0 ? width / 2 : 0, tail = index < path.length - 2 ? width / 2 : 0;
    const s: Point = [start[0] - ux * head, start[1] - uy * head], e: Point = [end[0] + ux * tail, end[1] + uy * tail];
    return ([[s[0] + nx, s[1] + ny], [e[0] + nx, e[1] + ny], [e[0] - nx, e[1] - ny], [s[0] - nx, s[1] - ny]] as Point[])
      .map(([x, y]) => [Math.max(0, Math.min(10000, x)), Math.max(0, Math.min(height, y))] as Point);
  });
}

/**
 * Makes a floor corridor between two rooms and opens a door on every wall the corridor crosses,
 * including a third room on the way. A door already at the crossing is opened instead of doubled.
 */
export function connectRooms(document: MapDocumentV2, first: Room, second: Room, width: number): MapDocumentV2 {
  const areas = [first, second].map((room) => document.structures.find((item) => item.id === room.areaId));
  if (first.areaId === second.areaId || areas.some((area) => area?.type !== "area")) return document;
  const [from, to] = areas.map((area) => (area as AreaStructure).points);
  const path = corridorPath(document, from, to, width, new Set([first.wallId, second.wallId]));
  if (path.length < 2) return document;
  const gap = Math.min(1500, Math.max(50, width));
  const opened = new Set<string>();
  const doors: MapStructure[] = [];
  for (const wall of document.structures) {
    if (wall.type !== "wall") continue;
    const existing = document.structures.filter((item): item is DoorStructure => item.type === "door" && item.wall_id === wall.id);
    const total = polylineLength(wall.points);
    const placed: number[] = [];
    for (const along of crossings(path, wall.points)) {
      const door = existing.find((item) => Math.abs(item.at * total - along) <= item.width / 2);
      if (door) { opened.add(door.id); continue; }
      if (placed.some((other) => Math.abs(other - along) <= gap / 2)) continue;
      placed.push(along);
      doors.push({ id: newMapId(), type: "door", wall_id: wall.id, at: total ? along / total : 0, width: gap, style: "door", state: "open" });
    }
  }
  // O piso segue o da primeira sala: um material fora do kit seria desenhado como o chão externo.
  const floors: MapStructure[] = strips(path, width, document.height).map((points) => ({ id: newMapId(), type: "area", points, material: (areas[0] as AreaStructure).material }));
  const structures = document.structures.map((item) => opened.has(item.id) ? { ...item, state: "open" } as MapStructure : item);
  return { ...document, structures: [...structures, ...floors, ...doors] };
}
