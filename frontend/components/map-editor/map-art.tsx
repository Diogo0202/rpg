import type { ReactNode } from "react";

import type { DoorStyle, FloorMaterial, PropShape, WallMaterial } from "../../lib/map-kits";

/** Deterministic PRNG (Mulberry32) so procedural SVG tiles stay stable across renders. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashId(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Shifts near-edge elements by ±size so seamless pattern tiles show no hard seams. */
function wrappedOffsets(x: number, y: number, margin: number, size: number): [number, number][] {
  const xs = [0];
  const ys = [0];
  if (x - margin < 0) xs.push(size);
  if (x + margin > size) xs.push(-size);
  if (y - margin < 0) ys.push(size);
  if (y + margin > size) ys.push(-size);
  const out: [number, number][] = [];
  for (const dx of xs) for (const dy of ys) out.push([x + dx, y + dy]);
  return out;
}

/** Mixes a #rrggbb hex color with white (+amount) or black (-amount). */
function tint(hex: string, amount: number): string {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) return hex;
  const num = parseInt(match[1], 16);
  const target = amount >= 0 ? 255 : 0;
  const factor = Math.abs(amount);
  const r = Math.round(((num >> 16) & 255) + (target - ((num >> 16) & 255)) * factor);
  const g = Math.round(((num >> 8) & 255) + (target - ((num >> 8) & 255)) * factor);
  const b = Math.round((num & 255) + (target - (num & 255)) * factor);
  return `rgb(${r},${g},${b})`;
}

const r1 = (value: number) => Math.round(value * 10) / 10;

function renderGrass(floor: FloorMaterial, size: number, manicured: boolean): ReactNode {
  const rand = seeded(hashId(floor.id) + 17);
  const accent = floor.accent ?? tint(floor.fill, 0.14);
  const shadow = floor.shadow ?? tint(floor.fill, -0.26);
  const highlight = floor.highlight ?? "#d4c887";
  const nodes: ReactNode[] = [<rect key="bg" width={size} height={size} fill={floor.fill} />];

  if (manicured) {
    // Subtle diagonal lawn-mower stripes that wrap seamlessly across a 500x500 tile.
    for (let i = -size; i < size * 2; i += 100) {
      nodes.push(
        <polygon
          key={`stripe-${i}`}
          points={`${i},0 ${i + 50},0 ${i + 50 + size},${size} ${i + size},${size}`}
          fill={accent}
          fillOpacity={0.28}
        />,
      );
    }
  } else {
    // Organic moss and dry-soil patches with soft overlap.
    for (let i = 0; i < 14; i += 1) {
      const cx = rand() * size;
      const cy = rand() * size;
      const rx = 44 + rand() * 58;
      const ry = 28 + rand() * 44;
      const col = i % 3 === 0 ? shadow : floor.detail;
      const op = i % 3 === 0 ? 0.14 : 0.18;
      for (const [wx, wy] of wrappedOffsets(cx, cy, Math.max(rx, ry), size)) {
        nodes.push(<ellipse key={`p-${i}-${wx}-${wy}`} cx={r1(wx)} cy={r1(wy)} rx={r1(rx)} ry={r1(ry)} fill={col} fillOpacity={op} />);
      }
    }
  }

  // Scattered grass-blade tufts layered shadow -> mid -> sunlit tip.
  const tuftCount = manicured ? 38 : 48;
  for (let i = 0; i < tuftCount; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const scale = manicured ? 0.75 + rand() * 0.45 : 0.85 + rand() * 0.75;
    const col = i % 4 === 0 ? shadow : i % 3 === 0 ? (manicured ? highlight : accent) : floor.detail;
    const op = manicured ? 0.42 : 0.58;
    for (const [wx, wy] of wrappedOffsets(x, y, 18 * scale, size)) {
      const d = `M${r1(wx - 7 * scale)} ${r1(wy)} Q${r1(wx - 10 * scale)} ${r1(wy - 9 * scale)} ${r1(wx - 13 * scale)} ${r1(wy - 13 * scale)} M${r1(wx)} ${r1(wy + 1)} Q${r1(wx + 1)} ${r1(wy - 11 * scale)} ${r1(wx + 3 * scale)} ${r1(wy - 16 * scale)} M${r1(wx + 6 * scale)} ${r1(wy)} Q${r1(wx + 10 * scale)} ${r1(wy - 8 * scale)} ${r1(wx + 13 * scale)} ${r1(wy - 12 * scale)}`;
      nodes.push(<path key={`t-${i}-${wx}-${wy}`} d={d} fill="none" stroke={col} strokeWidth={r1(2.6 * scale)} strokeLinecap="round" strokeOpacity={op} />);
    }
  }

  // Subtle ground grit / tiny clover buds.
  const speckCount = manicured ? 18 : 26;
  for (let i = 0; i < speckCount; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = manicured ? 1.8 + rand() * 1.8 : 2 + rand() * 2.8;
    const flower = !manicured && i % 7 === 0;
    const col = flower ? highlight : i % 2 === 0 ? shadow : accent;
    for (const [wx, wy] of wrappedOffsets(x, y, rad, size)) {
      nodes.push(<circle key={`s-${i}-${wx}-${wy}`} cx={r1(wx)} cy={r1(wy)} r={r1(rad)} fill={col} fillOpacity={flower ? 0.52 : 0.35} />);
    }
  }

  return <>{nodes}</>;
}

function renderDirt(floor: FloorMaterial, size: number): ReactNode {
  const rand = seeded(hashId(floor.id) + 31);
  const accent = floor.accent ?? tint(floor.fill, 0.14);
  const shadow = floor.shadow ?? tint(floor.fill, -0.32);
  const highlight = floor.highlight ?? tint(floor.fill, 0.28);
  const nodes: ReactNode[] = [<rect key="bg" width={size} height={size} fill={floor.fill} />];

  // Broad moisture & dust blotches for natural terrain breakup.
  for (let i = 0; i < 16; i += 1) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = 40 + rand() * 68;
    const ry = 24 + rand() * 44;
    const col = i % 2 === 0 ? floor.detail : accent;
    for (const [wx, wy] of wrappedOffsets(cx, cy, Math.max(rx, ry), size)) {
      nodes.push(<ellipse key={`b-${i}-${wx}-${wy}`} cx={r1(wx)} cy={r1(wy)} rx={r1(rx)} ry={r1(ry)} fill={col} fillOpacity={i % 2 === 0 ? 0.36 : 0.26} />);
    }
  }

  // Subtle scuff marks / wind-blown dust streaks.
  for (let i = 0; i < 10; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 45 + rand() * 55;
    const bend = (rand() - 0.5) * 14;
    for (const [wx, wy] of wrappedOffsets(x, y, len, size)) {
      nodes.push(
        <path
          key={`sc-${i}-${wx}-${wy}`}
          d={`M${r1(wx - len / 2)} ${r1(wy)} Q${r1(wx)} ${r1(wy + bend)} ${r1(wx + len / 2)} ${r1(wy + 3)}`}
          fill="none"
          stroke={shadow}
          strokeWidth={2.5}
          strokeOpacity={0.22}
          strokeLinecap="round"
        />,
      );
    }
  }

  // Pebbles with contact shadow + body + top-left glint.
  for (let i = 0; i < 28; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 4 + rand() * 7;
    const ry = rx * (0.6 + rand() * 0.35);
    const body = i % 3 === 0 ? highlight : i % 2 === 0 ? "#857a6c" : shadow;
    for (const [wx, wy] of wrappedOffsets(x, y, rx + 3, size)) {
      nodes.push(
        <g key={`pb-${i}-${wx}-${wy}`}>
          <ellipse cx={r1(wx + 2)} cy={r1(wy + 2.5)} rx={r1(rx)} ry={r1(ry)} fill="#1a120a" fillOpacity={0.35} />
          <ellipse cx={r1(wx)} cy={r1(wy)} rx={r1(rx)} ry={r1(ry)} fill={body} fillOpacity={0.78} />
          <ellipse cx={r1(wx - rx * 0.25)} cy={r1(wy - ry * 0.25)} rx={r1(rx * 0.35)} ry={r1(ry * 0.28)} fill="#e6d6be" fillOpacity={0.28} />
        </g>,
      );
    }
  }

  // Fine sand grit.
  for (let i = 0; i < 36; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 1.4 + rand() * 2;
    nodes.push(<circle key={`g-${i}`} cx={r1(x)} cy={r1(y)} r={r1(rad)} fill={i % 2 === 0 ? shadow : highlight} fillOpacity={0.34} />);
  }

  return <>{nodes}</>;
}

function renderCobblestone(floor: FloorMaterial, size: number): ReactNode {
  const rand = seeded(hashId(floor.id) + 53);
  const mortar = floor.shadow ?? "#2e2a24";
  const highlight = floor.highlight ?? "#aba296";
  const accent = floor.accent ?? "#827a6f";
  const rows = 5;
  const rowH = size / rows;
  const nodes: ReactNode[] = [<rect key="mortar" width={size} height={size} fill={mortar} />];

  // Subtle moss flecks in mortar seams.
  for (let i = 0; i < 20; i += 1) {
    nodes.push(<circle key={`m-${i}`} cx={r1(rand() * size)} cy={r1(rand() * size)} r={r1(3 + rand() * 4)} fill="#465836" fillOpacity={0.32} />);
  }

  const rowCols = [5, 4, 5, 4, 5];
  for (let row = 0; row < rows; row += 1) {
    const cols = rowCols[row];
    const colW = size / cols;
    const offset = row % 2 === 0 ? 0 : colW * 0.48;
    const y = row * rowH + 6;
    const h = rowH - 12;

    for (let col = -1; col <= cols; col += 1) {
      const x = col * colW + offset + 6;
      const w = colW - 12;
      if (x + w < 0 || x > size) continue;
      const seedIdx = Math.abs((row * 13 + ((col % cols) + cols) % cols) * 7);
      const localRand = seeded(hashId(floor.id) + seedIdx + 101);
      const shift = (localRand() - 0.5) * 0.16;
      const stoneFill = tint(localRand() > 0.45 ? floor.fill : accent, shift);
      const rx = 14 + localRand() * 10;
      const jitterY = (localRand() - 0.5) * 4;
      const sy = y + jitterY;

      nodes.push(
        <g key={`c-${row}-${col}`}>
          <rect x={r1(x + 2)} y={r1(sy + 3)} width={r1(w)} height={r1(h)} rx={r1(rx)} fill="#181512" fillOpacity={0.45} />
          <rect x={r1(x)} y={r1(sy)} width={r1(w)} height={r1(h)} rx={r1(rx)} fill={stoneFill} stroke={floor.detail} strokeWidth={2.5} />
          <path
            d={`M${r1(x + rx * 0.7)} ${r1(sy + 5)} H${r1(x + w - rx * 0.7)}`}
            stroke={highlight}
            strokeWidth={4}
            strokeOpacity={0.28}
            strokeLinecap="round"
          />
          <path
            d={`M${r1(x + rx * 0.7)} ${r1(sy + h - 5)} H${r1(x + w - rx * 0.7)}`}
            stroke="#1e1b17"
            strokeWidth={4}
            strokeOpacity={0.28}
            strokeLinecap="round"
          />
          {localRand() > 0.78 && (
            <path
              d={`M${r1(x + w * 0.25)} ${r1(sy + h * 0.35)} L${r1(x + w * 0.5)} ${r1(sy + h * 0.52)} L${r1(x + w * 0.65)} ${r1(sy + h * 0.78)}`}
              fill="none"
              stroke={mortar}
              strokeWidth={2}
              strokeOpacity={0.55}
              strokeLinecap="round"
            />
          )}
        </g>,
      );
    }
  }

  return <>{nodes}</>;
}

function renderWoodPlanks(floor: FloorMaterial, size: number): ReactNode {
  const rand = seeded(hashId(floor.id) + 71);
  const seam = floor.shadow ?? "#2e1d0f";
  const highlight = floor.highlight ?? "#ba8d5c";
  const rows = 5;
  const plankH = size / rows;
  const joints = [190, 360, 110, 420, 260];
  const nodes: ReactNode[] = [<rect key="seam" width={size} height={size} fill={seam} />];

  for (let row = 0; row < rows; row += 1) {
    const y = row * plankH + 3;
    const h = plankH - 6;
    const joint = joints[row];
    const segments: [number, number][] = [[0, joint - 3], [joint + 3, size - joint - 3]];

    segments.forEach(([sx, sw], segIdx) => {
      const plankTone = tint(row % 2 === 0 ? floor.fill : floor.accent ?? floor.fill, (rand() - 0.5) * 0.16);
      const midY = y + h * 0.5;
      nodes.push(
        <g key={`pl-${row}-${segIdx}`}>
          <rect x={sx} y={y} width={sw} height={h} rx={2} fill={plankTone} />
          <line x1={sx + 1} y1={y + 3} x2={sx + sw - 1} y2={y + 3} stroke={highlight} strokeWidth={3} strokeOpacity={0.22} />
          <line x1={sx + 1} y1={y + h - 3} x2={sx + sw - 1} y2={y + h - 3} stroke={seam} strokeWidth={3.5} strokeOpacity={0.35} />
          <path
            d={`M${sx + 4} ${r1(y + h * 0.28)} Q${r1(sx + sw * 0.35)} ${r1(y + h * (0.18 + rand() * 0.2))} ${r1(sx + sw * 0.65)} ${r1(y + h * 0.32)} T${sx + sw - 4} ${r1(y + h * 0.28)}`}
            fill="none"
            stroke={floor.detail}
            strokeWidth={2}
            strokeOpacity={0.46}
          />
          <path
            d={`M${sx + 4} ${r1(y + h * 0.66)} Q${r1(sx + sw * 0.4)} ${r1(y + h * (0.58 + rand() * 0.22))} ${r1(sx + sw * 0.72)} ${r1(y + h * 0.64)} T${sx + sw - 4} ${r1(y + h * 0.7)}`}
            fill="none"
            stroke={seam}
            strokeWidth={1.8}
            strokeOpacity={0.32}
          />
          {rand() > 0.52 && (() => {
            const knotX = r1(sx + sw * (0.3 + rand() * 0.4));
            return (
              <g>
                <ellipse cx={knotX} cy={r1(midY)} rx={14} ry={6.5} fill={floor.detail} fillOpacity={0.38} />
                <ellipse cx={knotX} cy={r1(midY)} rx={5.5} ry={3} fill={seam} fillOpacity={0.3} />
              </g>
            );
          })()}
          <circle cx={sx + 10} cy={r1(y + 18)} r={3.2} fill={seam} fillOpacity={0.7} />
          <circle cx={sx + 10} cy={r1(y + h - 18)} r={3.2} fill={seam} fillOpacity={0.7} />
          <circle cx={sx + sw - 10} cy={r1(y + 18)} r={3.2} fill={seam} fillOpacity={0.7} />
          <circle cx={sx + sw - 10} cy={r1(y + h - 18)} r={3.2} fill={seam} fillOpacity={0.7} />
        </g>,
      );
    });
  }

  return <>{nodes}</>;
}

function renderStoneFloor(floor: FloorMaterial, size: number): ReactNode {
  const rand = seeded(hashId(floor.id) + 89);
  const mortar = floor.shadow ?? "#2b2a27";
  const highlight = floor.highlight ?? "#9e9c95";
  const accent = floor.accent ?? "#6e6d67";
  // Ashlar layout that tiles seamlessly across 500x500.
  const slabs: [number, number, number, number][] = [
    [0, 0, 250, 125],
    [250, 0, 125, 250],
    [375, 0, 125, 125],
    [0, 125, 125, 250],
    [125, 125, 125, 125],
    [375, 125, 125, 125],
    [125, 250, 250, 125],
    [375, 250, 125, 250],
    [0, 375, 250, 125],
    [250, 375, 125, 125],
  ];

  return (
    <>
      <rect width={size} height={size} fill={mortar} />
      {slabs.map(([x, y, w, h], i) => {
        const shift = (rand() - 0.5) * 0.14;
        const fill = tint(i % 2 === 0 ? floor.fill : accent, shift);
        const pad = 4;
        const ix = x + pad;
        const iy = y + pad;
        const iw = w - pad * 2;
        const ih = h - pad * 2;
        return (
          <g key={i}>
            <rect x={ix} y={iy} width={iw} height={ih} rx={5} fill={fill} />
            <path d={`M${ix + 4} ${iy + ih - 4} V${iy + 4} H${ix + iw - 4}`} fill="none" stroke={highlight} strokeWidth={4} strokeOpacity={0.24} strokeLinejoin="round" />
            <path d={`M${ix + iw - 4} ${iy + 4} V${iy + ih - 4} H${ix + 4}`} fill="none" stroke={mortar} strokeWidth={4.5} strokeOpacity={0.34} strokeLinejoin="round" />
            {i % 3 === 1 && (
              <path
                d={`M${r1(ix + iw * 0.18)} ${r1(iy + ih * 0.25)} L${r1(ix + iw * 0.42)} ${r1(iy + ih * 0.48)} L${r1(ix + iw * 0.35)} ${r1(iy + ih * 0.72)}`}
                fill="none"
                stroke={mortar}
                strokeWidth={2.2}
                strokeOpacity={0.5}
                strokeLinecap="round"
              />
            )}
            <circle cx={r1(ix + iw * (0.25 + rand() * 0.5))} cy={r1(iy + ih * (0.25 + rand() * 0.5))} r={r1(2 + rand() * 2.5)} fill={floor.detail} fillOpacity={0.38} />
          </g>
        );
      })}
      {/* Subtle worn moss in a couple of intersections. */}
      <circle cx={125} cy={125} r={8} fill="#3f5034" fillOpacity={0.28} />
      <circle cx={375} cy={250} r={6} fill="#3f5034" fillOpacity={0.25} />
    </>
  );
}

function renderWater(floor: FloorMaterial, size: number): ReactNode {
  const rand = seeded(hashId(floor.id) + 113);
  const deep = floor.accent ?? "#1f414d";
  const glint = floor.highlight ?? "#8ad0de";
  const nodes: ReactNode[] = [<rect key="bg" width={size} height={size} fill={floor.fill} />];

  // Broad drifting depth swells wrapped seamlessly.
  for (let i = 0; i < 8; i += 1) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = 70 + rand() * 65;
    const ry = 30 + rand() * 26;
    for (const [wx, wy] of wrappedOffsets(cx, cy, Math.max(rx, ry), size)) {
      nodes.push(<ellipse key={`d-${i}-${wx}-${wy}`} cx={r1(wx)} cy={r1(wy)} rx={r1(rx)} ry={r1(ry)} fill={deep} fillOpacity={0.34} />);
    }
  }

  // Seamless periodic caustic ripple waves across the tile.
  for (let row = 0; row < 5; row += 1) {
    const y = row * 100 + 30;
    const shift = row % 2 === 0 ? 0 : 62.5;
    nodes.push(
      <path
        key={`w1-${row}`}
        d={`M${-125 + shift} ${y} q31.25 -22 62.5 0 t62.5 0 62.5 0 62.5 0 62.5 0 62.5 0 62.5 0 62.5 0 62.5 0 62.5 0`}
        fill="none"
        stroke={floor.detail}
        strokeWidth={10}
        strokeOpacity={0.48}
        strokeLinecap="round"
      />,
    );
    nodes.push(
      <path
        key={`w2-${row}`}
        d={`M${-125 + shift} ${y + 38} q31.25 -14 62.5 0 t62.5 0 62.5 0 62.5 0 62.5 0 62.5 0 62.5 0 62.5 0 62.5 0 62.5 0`}
        fill="none"
        stroke={glint}
        strokeWidth={3.5}
        strokeOpacity={0.28}
        strokeLinecap="round"
      />,
    );
  }

  // Specular glint arcs.
  for (let i = 0; i < 12; i += 1) {
    const x = 30 + rand() * (size - 60);
    const y = 20 + rand() * (size - 40);
    const w = 18 + rand() * 28;
    nodes.push(<path key={`gl-${i}`} d={`M${r1(x)} ${r1(y)} q${r1(w / 2)} -7 ${r1(w)} 0`} fill="none" stroke={glint} strokeWidth={2.5} strokeOpacity={0.36} strokeLinecap="round" />);
  }

  return <>{nodes}</>;
}

function renderAsphaltBase(floor: FloorMaterial, size: number, paintedStripe: boolean): ReactNode {
  const rand = seeded(hashId("asphalt-shared") + 131);
  const dark = floor.accent ?? "#24262b";
  const light = floor.highlight ?? "#5e626c";
  const nodes: ReactNode[] = [<rect key="bg" width={size} height={size} fill={floor.fill} />];

  // Tire-wear darkening bands + weathered patches.
  for (let i = 0; i < 10; i += 1) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = 55 + rand() * 75;
    const ry = 25 + rand() * 38;
    for (const [wx, wy] of wrappedOffsets(cx, cy, Math.max(rx, ry), size)) {
      nodes.push(<ellipse key={`p-${i}-${wx}-${wy}`} cx={r1(wx)} cy={r1(wy)} rx={r1(rx)} ry={r1(ry)} fill={i % 2 === 0 ? dark : floor.shadow ?? "#1a1b1f"} fillOpacity={0.28} />);
    }
  }

  // Fine mineral aggregate grit (seamless).
  for (let i = 0; i < 95; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 1.6 + rand() * 2.4;
    const col = i % 3 === 0 ? light : i % 2 === 0 ? dark : "#4d515c";
    nodes.push(<circle key={`gr-${i}`} cx={r1(x)} cy={r1(y)} r={r1(rad)} fill={col} fillOpacity={i % 3 === 0 ? 0.42 : 0.52} />);
  }

  // Subtle sealed tar crack.
  nodes.push(
    <path
      key="crack"
      d="M72 110 L118 148 L108 192 L145 232 M118 148 L162 140"
      fill="none"
      stroke="#18191d"
      strokeWidth={3}
      strokeOpacity={0.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    />,
  );

  if (paintedStripe) {
    // Weathered traffic stripe painted over tarmac.
    nodes.push(
      <g key="stripe">
        <rect x="60" y="232" width="230" height="36" rx="4" fill="#18191d" fillOpacity={0.35} />
        <rect x="58" y="229" width="230" height="36" rx="4" fill={floor.detail} fillOpacity={0.92} />
        <line x1="60" y1="232" x2="286" y2="232" stroke="#f0de8a" strokeWidth={2.5} strokeOpacity={0.4} />
        <circle cx="96" cy="244" r="3" fill={floor.fill} fillOpacity={0.45} />
        <circle cx="174" cy="252" r="2.5" fill={floor.fill} fillOpacity={0.4} />
        <circle cx="242" cy="239" r="3.5" fill={floor.fill} fillOpacity={0.38} />
        <circle cx="212" cy="258" r="2" fill={floor.fill} fillOpacity={0.42} />
      </g>,
    );
  }

  return <>{nodes}</>;
}

function renderSidewalk(floor: FloorMaterial, size: number): ReactNode {
  const rand = seeded(hashId(floor.id) + 157);
  const joint = floor.shadow ?? "#3c3b37";
  const highlight = floor.highlight ?? "#adaaa2";
  const accent = floor.accent ?? "#8a8780";
  const half = size / 2;
  const cells: [number, number][] = [[0, 0], [half, 0], [0, half], [half, half]];

  return (
    <>
      <rect width={size} height={size} fill={joint} />
      {cells.map(([cx, cy], idx) => {
        const fill = tint(idx % 2 === 0 ? floor.fill : accent, (rand() - 0.5) * 0.08);
        return (
          <g key={idx}>
            <rect x={cx + 3} y={cy + 3} width={half - 6} height={half - 6} rx={3} fill={fill} />
            <path d={`M${cx + 6} ${cy + half - 6} V${cy + 6} H${cx + half - 6}`} fill="none" stroke={highlight} strokeWidth={4} strokeOpacity={0.3} />
            <path d={`M${cx + half - 6} ${cy + 6} V${cy + half - 6} H${cx + 6}`} fill="none" stroke={joint} strokeWidth={4.5} strokeOpacity={0.34} />
          </g>
        );
      })}
      {/* Aggregate speckles across concrete slabs. */}
      {Array.from({ length: 48 }, (_, i) => (
        <circle
          key={`sp-${i}`}
          cx={r1(rand() * size)}
          cy={r1(rand() * size)}
          r={r1(1.5 + rand() * 2.2)}
          fill={i % 2 === 0 ? floor.detail : highlight}
          fillOpacity={0.28}
        />
      ))}
      <path d="M312 110 L352 152 L344 198" fill="none" stroke={joint} strokeWidth={2.2} strokeOpacity={0.45} strokeLinecap="round" />
    </>
  );
}

function renderTileFloor(floor: FloorMaterial, size: number): ReactNode {
  const grout = floor.detail ?? "#858077";
  const accent = floor.accent ?? "#c8c3b8";
  const highlight = floor.highlight ?? "#e5e0d6";
  const count = 4;
  const step = size / count;
  const nodes: ReactNode[] = [<rect key="grout" width={size} height={size} fill={grout} />];

  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      const x = col * step + 3;
      const y = row * step + 3;
      const w = step - 6;
      const even = (row + col) % 2 === 0;
      nodes.push(
        <g key={`${row}-${col}`}>
          <rect x={x} y={y} width={w} height={w} rx={2} fill={even ? floor.fill : accent} />
          <path d={`M${x + 3} ${y + w - 3} V${y + 3} H${x + w - 3}`} fill="none" stroke={highlight} strokeWidth={3.5} strokeOpacity={0.42} />
          <path d={`M${x + w - 3} ${y + 3} V${y + w - 3} H${x + 3}`} fill="none" stroke={floor.shadow ?? "#68645c"} strokeWidth={3} strokeOpacity={0.22} />
          {even && (row === 1 || row === 3) && (
            <path d={`M${x + 18} ${y + 32} L${x + 48} ${y + 18}`} stroke={highlight} strokeWidth={5} strokeOpacity={0.24} strokeLinecap="round" />
          )}
        </g>,
      );
    }
  }

  return <>{nodes}</>;
}

function renderCarpet(floor: FloorMaterial, size: number): ReactNode {
  const rand = seeded(hashId(floor.id) + 193);
  const accent = floor.accent ?? tint(floor.fill, 0.14);
  const shadow = floor.shadow ?? tint(floor.fill, -0.32);
  const nodes: ReactNode[] = [<rect key="bg" width={size} height={size} fill={floor.fill} />];

  // Soft mottled pile variation.
  for (let i = 0; i < 12; i += 1) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = 50 + rand() * 70;
    const ry = 35 + rand() * 55;
    for (const [wx, wy] of wrappedOffsets(cx, cy, Math.max(rx, ry), size)) {
      nodes.push(<ellipse key={`m-${i}-${wx}-${wy}`} cx={r1(wx)} cy={r1(wy)} rx={r1(rx)} ry={r1(ry)} fill={i % 2 === 0 ? accent : shadow} fillOpacity={0.1} />);
    }
  }

  // Subtle diagonal woven fabric cross-hatch.
  for (let i = -size; i < size * 2; i += 25) {
    nodes.push(<line key={`d1-${i}`} x1={i} y1={0} x2={i + size} y2={size} stroke={floor.detail} strokeWidth={2.5} strokeOpacity={0.34} />);
    nodes.push(<line key={`d2-${i}`} x1={i + size} y1={0} x2={i} y2={size} stroke={accent} strokeWidth={1.6} strokeOpacity={0.18} />);
  }

  for (let i = 0; i < 42; i += 1) {
    nodes.push(<circle key={`p-${i}`} cx={r1(rand() * size)} cy={r1(rand() * size)} r={r1(1.5 + rand() * 1.8)} fill={i % 2 === 0 ? floor.highlight ?? accent : shadow} fillOpacity={0.22} />);
  }

  return <>{nodes}</>;
}

function renderParquet(floor: FloorMaterial, size: number): ReactNode {
  const rand = seeded(hashId(floor.id) + 211);
  const seam = floor.shadow ?? "#3d2a16";
  const highlight = floor.highlight ?? "#c4a073";
  const half = size / 2;
  const slats = 4;
  const slatSize = half / slats;
  const nodes: ReactNode[] = [<rect key="seam" width={size} height={size} fill={seam} />];

  for (let by = 0; by < 2; by += 1) {
    for (let bx = 0; bx < 2; bx += 1) {
      const originX = bx * half;
      const originY = by * half;
      const horizontal = (bx + by) % 2 === 0;
      for (let i = 0; i < slats; i += 1) {
        const tone = tint(i % 2 === 0 ? floor.fill : floor.accent ?? floor.fill, (rand() - 0.5) * 0.14);
        const x = horizontal ? originX + 2 : originX + i * slatSize + 2;
        const y = horizontal ? originY + i * slatSize + 2 : originY + 2;
        const w = horizontal ? half - 4 : slatSize - 4;
        const h = horizontal ? slatSize - 4 : half - 4;
        nodes.push(
          <g key={`${bx}-${by}-${i}`}>
            <rect x={x} y={y} width={w} height={h} rx={2} fill={tone} />
            {horizontal ? (
              <>
                <line x1={x + 4} y1={y + 4} x2={x + w - 4} y2={y + 4} stroke={highlight} strokeWidth={2.5} strokeOpacity={0.25} />
                <line x1={x + 6} y1={y + h * 0.48} x2={x + w - 6} y2={y + h * 0.48} stroke={floor.detail} strokeWidth={1.8} strokeOpacity={0.4} />
              </>
            ) : (
              <>
                <line x1={x + 4} y1={y + 4} x2={x + 4} y2={y + h - 4} stroke={highlight} strokeWidth={2.5} strokeOpacity={0.25} />
                <line x1={x + w * 0.48} y1={y + 6} x2={x + w * 0.48} y2={y + h - 6} stroke={floor.detail} strokeWidth={1.8} strokeOpacity={0.4} />
              </>
            )}
          </g>,
        );
      }
    }
  }

  return <>{nodes}</>;
}

/** Procedural, seamless SVG floor texture for the pattern `<defs>` block. */
export function renderFloorPattern(floor: FloorMaterial): ReactNode {
  const size = floor.tileSize ?? 240;
  const stroke = floor.detail;
  switch (floor.pattern) {
    case "grass": return renderGrass(floor, size, false);
    case "park_grass": return renderGrass(floor, size, true);
    case "dirt": return renderDirt(floor, size);
    case "cobblestone": return renderCobblestone(floor, size);
    case "planks": return renderWoodPlanks(floor, size);
    case "stone_floor": return renderStoneFloor(floor, size);
    case "water": return renderWater(floor, size);
    case "asphalt": return renderAsphaltBase(floor, size, false);
    case "road_lines": return renderAsphaltBase(floor, size, true);
    case "sidewalk": return renderSidewalk(floor, size);
    case "tile_floor": return renderTileFloor(floor, size);
    case "carpet": return renderCarpet(floor, size);
    case "parquet": return renderParquet(floor, size);
    case "bricks": return <><rect width={size} height={size} fill={floor.fill} /><path d="M0 0H240M0 80H240M0 160H240M60 0V80M180 0V80M120 80V160M0 80V160M60 160V240M180 160V240" stroke={stroke} strokeWidth="7" /></>;
    case "tiles": return <><rect width={size} height={size} fill={floor.fill} /><path d="M0 0H240V240M120 0V240M0 120H240" stroke={stroke} strokeWidth="5" fill="none" /></>;
    case "waves": return <><rect width={size} height={size} fill={floor.fill} /><path d="M0 60q30-30 60 0t60 0 60 0 60 0M0 180q30-30 60 0t60 0 60 0 60 0" stroke={stroke} strokeWidth="8" fill="none" /></>;
    case "stripes": return <><rect width={size} height={size} fill={floor.fill} /><rect x="0" y="108" width="140" height="24" fill={stroke} /></>;
    case "hatch": return <><rect width={size} height={size} fill={floor.fill} /><path d="M0 240L240 0M-60 60L60-60M180 300L300 180" stroke={stroke} strokeWidth="6" /></>;
    case "dots": return <><rect width={size} height={size} fill={floor.fill} /><circle cx="50" cy="60" r="10" fill={stroke} /><circle cx="170" cy="40" r="7" fill={stroke} /><circle cx="120" cy="150" r="9" fill={stroke} /><circle cx="210" cy="200" r="8" fill={stroke} /><circle cx="30" cy="200" r="6" fill={stroke} /></>;
    default: return <rect width={size} height={size} fill={floor.fill} />;
  }
}

/** Shared prop-shape renderer used by both the map canvas and the side-panel palette. */
export function renderPropShapes(shapes: PropShape[]): ReactNode {
  return shapes.map((shape, index) => {
    switch (shape.shape) {
      case "rect": {
        const cx = shape.x + shape.w / 2;
        const cy = shape.y + shape.h / 2;
        return (
          <rect
            key={index}
            x={shape.x}
            y={shape.y}
            width={shape.w}
            height={shape.h}
            rx={shape.r}
            fill={shape.fill}
            fillOpacity={shape.opacity}
            stroke={shape.stroke}
            strokeWidth={shape.stroke ? shape.strokeWidth ?? 2 : undefined}
            transform={shape.rotate ? `rotate(${shape.rotate} ${cx} ${cy})` : undefined}
          />
        );
      }
      case "circle":
        return (
          <circle
            key={index}
            cx={shape.cx}
            cy={shape.cy}
            r={shape.r}
            fill={shape.fill}
            fillOpacity={shape.opacity}
            stroke={shape.stroke}
            strokeWidth={shape.stroke ? shape.strokeWidth ?? 2 : undefined}
          />
        );
      case "ellipse":
        return (
          <ellipse
            key={index}
            cx={shape.cx}
            cy={shape.cy}
            rx={shape.rx}
            ry={shape.ry}
            fill={shape.fill}
            fillOpacity={shape.opacity}
            stroke={shape.stroke}
            strokeWidth={shape.stroke ? shape.strokeWidth ?? 2 : undefined}
            transform={shape.rotate ? `rotate(${shape.rotate} ${shape.cx} ${shape.cy})` : undefined}
          />
        );
      case "polygon":
        return (
          <polygon
            key={index}
            points={shape.points}
            fill={shape.fill}
            fillOpacity={shape.opacity}
            stroke={shape.stroke}
            strokeWidth={shape.stroke ? shape.strokeWidth ?? 2 : undefined}
          />
        );
      case "path":
        return (
          <path
            key={index}
            d={shape.d}
            fill={shape.fill}
            fillOpacity={shape.fill !== "none" ? shape.opacity : undefined}
            stroke={shape.stroke}
            strokeOpacity={shape.stroke ? shape.opacity : undefined}
            strokeWidth={shape.stroke ? shape.strokeWidth ?? 2 : undefined}
            strokeLinecap={shape.linecap}
            strokeLinejoin={shape.linejoin}
          />
        );
      case "line":
        return (
          <line
            key={index}
            x1={shape.x1}
            y1={shape.y1}
            x2={shape.x2}
            y2={shape.y2}
            stroke={shape.stroke}
            strokeWidth={shape.width}
            strokeOpacity={shape.opacity}
            strokeLinecap={shape.linecap}
          />
        );
    }
  });
}

/** Multi-pass SVG wall rendering: drop shadow, outer mortar/edge, core fill, and surface texture cues. */
export function renderWallLayers(wall: WallMaterial, points: string, thickness: number, selected: boolean): ReactNode {
  const cap = wall.style === "chain_fence" ? "butt" : "round";
  const highlight = wall.highlight ?? tint(wall.color, 0.25);
  const detail = wall.detail ?? tint(wall.color, -0.28);

  return (
    <>
      {selected && (
        <polyline
          points={points}
          fill="none"
          stroke="#f0c77f"
          strokeWidth={thickness + 56}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.55}
        />
      )}
      {wall.style !== "chain_fence" && (
        <polyline
          points={points}
          transform="translate(18 22)"
          fill="none"
          stroke="#050608"
          strokeOpacity={0.34}
          strokeWidth={thickness + 18}
          strokeLinecap={cap}
          strokeLinejoin="round"
          strokeDasharray={wall.dash}
        />
      )}
      <polyline
        points={points}
        fill="none"
        stroke={wall.edge}
        strokeWidth={thickness + 16}
        strokeLinecap={cap}
        strokeLinejoin="round"
        strokeDasharray={wall.dash}
      />
      <polyline
        points={points}
        fill="none"
        stroke={wall.color}
        strokeWidth={thickness}
        strokeLinecap={cap}
        strokeLinejoin="round"
        strokeDasharray={wall.dash}
      />
      {(wall.style === "stone" || wall.style === "ruin") && (
        <polyline
          points={points}
          fill="none"
          stroke={detail}
          strokeWidth={Math.max(4, thickness * 0.72)}
          strokeLinecap="butt"
          strokeLinejoin="round"
          strokeOpacity={0.55}
          strokeDasharray={wall.style === "ruin" ? "10 85 10 110" : "8 78"}
        />
      )}
      {wall.style === "brick" && (
        <polyline
          points={points}
          fill="none"
          stroke={detail}
          strokeWidth={Math.max(4, thickness * 0.68)}
          strokeLinecap="butt"
          strokeLinejoin="round"
          strokeOpacity={0.62}
          strokeDasharray="6 42"
        />
      )}
      {wall.style === "concrete" && (
        <polyline
          points={points}
          fill="none"
          stroke={detail}
          strokeWidth={Math.max(4, thickness * 0.66)}
          strokeLinecap="butt"
          strokeLinejoin="round"
          strokeOpacity={0.45}
          strokeDasharray="6 140"
        />
      )}
      {wall.style === "wood" && (
        <polyline
          points={points}
          fill="none"
          stroke={detail}
          strokeWidth={Math.max(3, thickness * 0.16)}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity={0.6}
        />
      )}
      {wall.style === "palisade" && (
        <polyline
          points={points}
          fill="none"
          stroke={highlight}
          strokeWidth={Math.max(6, thickness * 0.42)}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity={0.38}
          strokeDasharray="16 69"
        />
      )}
      {wall.style === "glass" ? (
        <polyline
          points={points}
          fill="none"
          stroke={highlight}
          strokeWidth={Math.max(4, thickness * 0.34)}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity={0.7}
          strokeDasharray="90 55"
        />
      ) : (
        <polyline
          points={points}
          fill="none"
          stroke={highlight}
          strokeWidth={Math.max(3, thickness * 0.24)}
          strokeLinecap={cap}
          strokeLinejoin="round"
          strokeOpacity={wall.style === "chain_fence" ? 0.65 : 0.34}
          strokeDasharray={wall.dash}
        />
      )}
    </>
  );
}

/** Detailed top-down SVG door with frame jambs, material styling, swing arc, and padlock icon. */
export function renderDoorGraphic(
  style: DoorStyle,
  width: number,
  depth: number,
  state: "open" | "closed" | "locked",
  selected: boolean,
  floorFill: string,
): ReactNode {
  const half = width / 2;
  const leafH = depth * 0.52;
  const frame = style.frame ?? "#1b1712";
  const accent = style.accent ?? tint(style.color, -0.3);

  return (
    <>
      <rect x={-half - 12} y={-depth / 2 - 8} width={width + 24} height={depth + 16} fill={floorFill} />
      {/* Door frame jambs */}
      {!style.secret && <>
        <rect x={-half - 14} y={-depth * 0.48} width={18} height={depth * 0.96} rx={3} fill={frame} />
        <rect x={half - 4} y={-depth * 0.48} width={18} height={depth * 0.96} rx={3} fill={frame} />
      </>}
      {state === "open" ? (
        <>
          <path
            d={`M${-half} 0 A${width} ${width} 0 0 1 ${half} ${-width}`}
            fill="none"
            stroke={style.color}
            strokeWidth={12}
            strokeOpacity={0.68}
            strokeDasharray="28 22"
          />
          <line x1={-half} y1={0} x2={-half} y2={-width} stroke={frame} strokeWidth={34} strokeLinecap="round" />
          <line x1={-half} y1={0} x2={-half} y2={-width} stroke={style.color} strokeWidth={22} strokeLinecap="round" />
          <circle cx={-half} cy={0} r={14} fill={accent} stroke={frame} strokeWidth={5} />
          {selected && <circle cx={0} cy={0} r={42} fill="none" stroke="#f0c77f" strokeWidth={14} />}
        </>
      ) : (
        <>
          <rect
            x={-half}
            y={-leafH / 2}
            width={width}
            height={leafH}
            rx={6}
            fill={style.color}
            stroke={selected ? "#f0c77f" : frame}
            strokeWidth={selected ? 22 : 9}
            strokeDasharray={style.secret ? "32 20" : undefined}
          />
          {style.kind === "iron_gate" && (
            <>
              <line x1={-half + 12} y1={0} x2={half - 12} y2={0} stroke={frame} strokeWidth={10} />
              {[-0.32, -0.16, 0, 0.16, 0.32].map((ratio) => (
                <circle key={ratio} cx={width * ratio} cy={0} r={10} fill={accent} stroke={frame} strokeWidth={4} />
              ))}
            </>
          )}
          {style.kind === "rolling_shutter" && (
            <>
              <line x1={-half + 10} y1={-leafH * 0.22} x2={half - 10} y2={-leafH * 0.22} stroke={accent} strokeWidth={6} />
              <line x1={-half + 10} y1={leafH * 0.22} x2={half - 10} y2={leafH * 0.22} stroke={accent} strokeWidth={6} />
            </>
          )}
          {style.kind === "glass_door" && (
            <line x1={-half + 24} y1={-leafH * 0.24} x2={half - 24} y2={leafH * 0.24} stroke={accent} strokeWidth={9} strokeOpacity={0.75} strokeLinecap="round" />
          )}
          {(style.kind === "wooden" || style.kind === "door") && (
            <>
              <line x1={-half + 16} y1={-leafH * 0.2} x2={half - 16} y2={-leafH * 0.2} stroke={accent} strokeWidth={6} strokeOpacity={0.65} />
              <circle cx={half - 34} cy={leafH * 0.28} r={9} fill="#d9b14a" stroke={frame} strokeWidth={3} />
            </>
          )}
          {style.secret && (
            <path d="M-24 -10 L0 12 L24 -10" fill="none" stroke="#f0c77f" strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" strokeOpacity={0.75} />
          )}
          {state === "locked" && (
            <g transform="translate(0 0)">
              <path d="M-13 -4 V-15 A13 13 0 0 1 13 -15 V-4" fill="none" stroke="#e5c158" strokeWidth={7} strokeLinecap="round" />
              <rect x={-22} y={-8} width={44} height={32} rx={7} fill="#d9b14a" stroke="#1b1712" strokeWidth={6} />
              <circle cx={0} cy={8} r={5} fill="#1b1712" />
            </g>
          )}
        </>
      )}
    </>
  );
}
