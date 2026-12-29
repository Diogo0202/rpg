/**
 * Renderizador de pixel art das animações de Estado. O modelo segue o do Effekseer (MIT): emissor com vida,
 * posição por velocidade e aceleração, curvas por chave, surgimento e sumiço, anéis e fitas. Nada do código
 * nem das texturas dele entra aqui. Tudo é determinístico e fecha em loop: o quadro N é igual ao quadro 0.
 */

/** Quadro padrão. O retrato redondo do personagem fica centrado no pivô, com este raio. */
export const FRAME = { width: 72, height: 84, pivot: [36, 50], portraitRadius: 22, fps: 12 };

/** Gerador fixo por semente: mesma arte em qualquer máquina. */
export function rng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

export const TAU = Math.PI * 2;
export const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeIn = (t) => t * t;
export const easeOut = (t) => 1 - (1 - t) * (1 - t);
export const easeInOut = (t) => t * t * (3 - 2 * t);
/** 0..1..0 em uma volta: pulso que fecha em loop. */
export const pulse = (phase) => 0.5 - 0.5 * Math.cos(phase * TAU);

/** Curva por chaves [fase 0..1, valor], suavizada, como a FCurve do Effekseer. Repita o 1º valor no fim. */
export function curve(keys, phase) {
  const at = ((phase % 1) + 1) % 1;
  for (let index = 1; index < keys.length; index++) {
    const [start, from] = keys[index - 1];
    const [end, to] = keys[index];
    if (at <= end) return lerp(from, to, easeInOut(end === start ? 1 : clamp((at - start) / (end - start))));
  }
  return keys.at(-1)[1];
}

/** Opacidade com surgimento e sumiço, dados como fração da vida. */
export function fade(age, fadeIn = 0.15, fadeOut = 0.35) {
  return clamp(Math.min(fadeIn ? age / fadeIn : 1, fadeOut ? (1 - age) / fadeOut : 1));
}

function parse(color) {
  if (Array.isArray(color)) return color;
  const hex = color.slice(1);
  return [0, 2, 4].map((index) => parseInt(hex.slice(index, index + 2), 16));
}

export function mix(a, b, t) {
  const [from, to] = [parse(a), parse(b)];
  return from.map((channel, index) => Math.round(lerp(channel, to[index], t)));
}

export class Canvas {
  constructor(width = FRAME.width, height = FRAME.height) {
    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
  }

  alphaAt(x, y) {
    return x < 0 || y < 0 || x >= this.width || y >= this.height ? 0 : this.data[(y * this.width + x) * 4 + 3];
  }

  /** Pinta um pixel. `add` soma luz sem escurecer o que está embaixo (AlphaBlend Add). */
  px(x, y, color, alpha = 1, add = false) {
    const column = Math.round(x);
    const row = Math.round(y);
    if (column < 0 || row < 0 || column >= this.width || row >= this.height || alpha <= 0) return;
    const at = (row * this.width + column) * 4;
    const source = parse(color);
    // Quatro níveis de opacidade mantêm a cara de pixel art e o arquivo leve.
    const a = Math.min(1, Math.ceil(alpha * 4) / 4);
    const below = this.data[at + 3] / 255;
    const out = a + below * (1 - a);
    for (let channel = 0; channel < 3; channel++) {
      const old = this.data[at + channel];
      this.data[at + channel] = add && below > 0
        ? old + source[channel] * a
        : (source[channel] * a + old * below * (1 - a)) / out;
    }
    this.data[at + 3] = out * 255;
  }

  line(x0, y0, x1, y1, color, alpha = 1, width = 1) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    const seen = new Set();
    for (let step = 0; step <= steps; step++) {
      const x = Math.round(lerp(x0, x1, step / steps));
      const y = Math.round(lerp(y0, y1, step / steps));
      for (let dx = 0; dx < width; dx++) for (let dy = 0; dy < width; dy++) {
        const key = `${x + dx},${y + dy}`;
        if (!seen.has(key)) { seen.add(key); this.px(x + dx, y + dy, color, alpha); }
      }
    }
  }

  /** Fita: segue os pontos e muda de largura e cor ao longo dela. */
  ribbon(points, { width = () => 1, color, alpha = () => 1 }) {
    const seen = new Set();
    for (let index = 1; index < points.length; index++) {
      const [x0, y0] = points[index - 1];
      const [x1, y1] = points[index];
      const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5));
      for (let step = 0; step <= steps; step++) {
        const along = (index - 1 + step / steps) / (points.length - 1);
        const radius = width(along) / 2;
        const cx = lerp(x0, x1, step / steps);
        const cy = lerp(y0, y1, step / steps);
        for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
          const key = `${x},${y}`;
          if (seen.has(key) || Math.hypot(x - cx, y - cy) > Math.max(radius, 0.5)) continue;
          seen.add(key);
          this.px(x, y, typeof color === "function" ? color(along) : color, alpha(along));
        }
      }
    }
  }

  disc(cx, cy, radius, color, alpha = 1, add = false) {
    this.ellipse(cx, cy, radius, radius, color, alpha, add);
  }

  ellipse(cx, cy, rx, ry, color, alpha = 1, add = false) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) this.px(x, y, color, alpha, add);
    }
  }

  /** Anel ou arco; ângulos em voltas (0 = direita, 0.25 = baixo). */
  ring(cx, cy, radius, color, { alpha = 1, width = 1, from = 0, to = 1, flatten = 1, add = false } = {}) {
    const seen = new Set();
    const steps = Math.ceil(TAU * (radius + width) * Math.abs(to - from) * 1.6);
    for (let layer = 0; layer < width; layer++) for (let step = 0; step <= steps; step++) {
      const angle = lerp(from, to, step / steps) * TAU;
      const x = Math.round(cx + Math.cos(angle) * (radius + layer));
      const y = Math.round(cy + Math.sin(angle) * (radius + layer) * flatten);
      const key = `${x},${y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      this.px(x, y, typeof color === "function" ? color(step / steps) : color, typeof alpha === "function" ? alpha(step / steps) : alpha, add);
    }
  }

  /** Desenho por linhas de texto; cada letra é uma cor de `palette`, ponto é vazio. (x, y) é o centro. */
  sprite(art, palette, x, y, { alpha = 1, flip = false, scale = 1 } = {}) {
    const width = Math.max(...art.map((row) => row.length));
    const left = Math.round(x - (width * scale) / 2);
    const top = Math.round(y - (art.length * scale) / 2);
    art.forEach((row, line) => [...row].forEach((letter, column) => {
      const color = palette[letter];
      if (!color) return;
      const at = flip ? width - 1 - column : column;
      for (let dx = 0; dx < scale; dx++) for (let dy = 0; dy < scale; dy++) this.px(left + at * scale + dx, top + line * scale + dy, color, alpha);
    }));
  }

  /** Contorno de 1 px em volta do que já foi pintado: mantém o símbolo legível em fundo claro e escuro. */
  outline(color, alpha = 1, threshold = 128) {
    const edge = [];
    for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) {
      if (this.alphaAt(x, y) >= threshold) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => this.alphaAt(x + dx, y + dy) >= threshold)) edge.push([x, y]);
    }
    for (const [x, y] of edge) this.px(x, y, color, alpha);
  }

  /** Cola outra tela por cima. Desenhe o símbolo numa tela própria para contorná-lo sozinho. */
  paste(other, dx = 0, dy = 0, alpha = 1) {
    for (let y = 0; y < other.height; y++) for (let x = 0; x < other.width; x++) {
      const at = (y * other.width + x) * 4;
      if (other.data[at + 3]) this.px(x + dx, y + dy, [other.data[at], other.data[at + 1], other.data[at + 2]], (other.data[at + 3] / 255) * alpha);
    }
  }
}

/**
 * Emissor em loop. Cada partícula nasce em um ponto fixo do ciclo, então a volta emenda sozinha.
 * `spawn(random, index)` dá posição inicial, velocidade e aceleração por quadro (campos ausentes = 0).
 * `draw(canvas, particle)` recebe também age (0..1), x e y atuais.
 */
export function emit(canvas, { seed, count, life, frame, frames, spawn, draw }) {
  if (life > frames) throw new Error("a vida da partícula não pode passar do ciclo");
  for (let index = 0; index < count; index++) {
    const random = rng(seed * 7919 + index);
    const born = (index * frames) / count;
    const time = (((frame - born) % frames) + frames) % frames;
    if (time >= life) continue;
    const start = spawn(random, index);
    draw(canvas, {
      ...start, index, age: time / life,
      x: start.x + (start.vx ?? 0) * time + ((start.ax ?? 0) * time * time) / 2,
      y: start.y + (start.vy ?? 0) * time + ((start.ay ?? 0) * time * time) / 2,
    });
  }
}
