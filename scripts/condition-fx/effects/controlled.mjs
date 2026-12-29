// Controlado: cruzeta de marionete no alto, fios tensos até punhos presos no aro.
// Guia: GateOfCalve do Effekseer. Dele vem a estrutura grande e persistente com camadas de luz em períodos
// próprios; aqui a cruzeta manda e os brilhos escorrem pelos fios, fora do compasso do balanço dela.
import { Canvas, FRAME, TAU, curve, lerp } from "../engine.mjs";

const [CX, CY] = FRAME.pivot;
const INK = "#1c0d0a";
// Inclinação: tranco para um lado, segura, tranco para o outro.
const TILT = [[0, 0], [0.14, 1], [0.34, 0.85], [0.5, 0], [0.64, -1], [0.84, -0.85], [1, 0]];

function bar(layer, x0, y0, x1, y1) {
  const points = [[x0, y0], [x1, y1]];
  layer.ribbon(points, { width: () => 6, color: "#8a4f26" });
  layer.line(x0, y0 - 2, x1, y1 - 2, "#e0a060");
  layer.line(x0, y0 - 1, x1, y1 - 1, "#b97838");
  layer.line(x0, y0 + 2, x1, y1 + 2, "#512a14");
}

/** Punho de ferro: arco curto do aro, onde o fio se prende. */
function cuff(canvas, turn, lift) {
  const layer = new Canvas();
  layer.ring(CX, CY - lift, 21, "#7d2230", { width: 4, from: turn - 0.04, to: turn + 0.04 });
  layer.ring(CX, CY - lift, 23, "#d8485a", { from: turn - 0.03, to: turn + 0.03 });
  layer.outline(INK);
  canvas.paste(layer);
}

export default {
  id: "controlled",
  label: "Controlado",
  frames: 24,
  still: 4,
  severity: 4,
  draw(canvas, frame, frames) {
    const phase = frame / frames;
    const tilt = curve(TILT, phase);
    const sway = Math.round(2 * curve(TILT, phase - 0.06));
    const x = CX + sway;
    const slope = tilt * 0.19;
    const barY = (dx) => 11 + dx * slope;

    // Aro fino e apagado: o corpo que obedece.
    canvas.ring(CX, CY, 22, INK, { width: 3 });
    canvas.ring(CX, CY, 23, "#a97884");

    // Fios: [ponto na cruzeta, volta no aro, atraso do brilho].
    const strings = [
      [-24, 0.49, 0], [-13, 0.38, 0.4], [0, 0.75, 0.2], [13, 0.12, 0.6], [24, 0.01, 0.8],
    ].map(([dx, turn, delay]) => {
      // O lado que sobe na cruzeta ergue o punho.
      const lift = Math.round(-(dx * slope) * 0.6 + (dx === 0 ? Math.abs(tilt) : 0));
      const top = [x + dx, dx === 0 ? 20 : barY(dx) + 2];
      const end = [CX + Math.cos(turn * TAU) * 23, CY - lift + Math.sin(turn * TAU) * 23];
      return { turn, lift, top, end, delay };
    });
    for (const item of strings) cuff(canvas, item.turn, item.lift);

    const threads = new Canvas();
    for (const { top, end } of strings) threads.line(...top, ...end, "#ff8a94");
    threads.outline(INK);
    canvas.paste(threads);
    for (const { top, end, delay } of strings) {
      const t = (phase * 2 + delay) % 1;
      const glint = new Canvas();
      const gx = Math.round(lerp(top[0], end[0], t));
      const gy = Math.round(lerp(top[1], end[1], t));
      glint.line(gx, gy - 2, gx, gy + 2, "#ffc2a8");
      glint.line(gx - 1, gy, gx + 1, gy, "#fff6e8");
      glint.outline("#a8242f");
      canvas.paste(glint);
      const knot = new Canvas();
      knot.disc(Math.round(end[0]), Math.round(end[1]), 2, "#f1c35a");
      knot.px(end[0] - 1, end[1] - 1, "#fff3c0");
      knot.outline(INK);
      canvas.paste(knot);
    }

    const cross = new Canvas();
    bar(cross, x - 27, barY(-27), x + 27, barY(27));
    cross.outline(INK);
    canvas.paste(cross);
    // Trave transversal, vista em escorço, por cima.
    const spine = new Canvas();
    const lean = Math.round(tilt * 2);
    spine.ribbon([[x + lean, 4], [x, 20]], { width: () => 6, color: "#a0602e" });
    spine.line(x + lean - 2, 4, x - 2, 20, "#e0a060");
    spine.line(x + lean + 2, 4, x + 2, 20, "#512a14");
    spine.disc(x, barY(0), 2.5, "#f1c35a");
    spine.px(x - 1, barY(0) - 1, "#fff3c0");
    for (const [px, py] of [[x - 25, barY(-25)], [x + 25, barY(25)]]) spine.disc(px, py, 2, "#f1c35a");
    spine.outline(INK);
    canvas.paste(spine);
  },
};
