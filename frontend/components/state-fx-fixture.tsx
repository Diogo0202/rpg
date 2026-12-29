"use client";

import { useEffect, useRef, useState } from "react";

import { seedFrom } from "../../shared/dice3d/random";
import { STATE_FX_LIST } from "../../shared/state-fx/catalog";
import { drawFx, drawIcon } from "../../shared/state-fx/draw";
import { createFx, stepFx, warmupFx, type FxInstance } from "../../shared/state-fx/engine";
import { drawSheet, sheetImage } from "../../shared/state-fx/sheets";
import type { StateFx } from "../../shared/state-fx/types";

/**
 * Development-only gallery. Query: ?only=id,id  ?t=seconds (one frozen, deterministic frame)
 * ?bare=1 (no portrait stand-in).
 */
type Options = { only: string[] | null; t: number | null; bare: boolean };

const THEMES = [{ name: "claro", background: "#faf9f4", text: "#172020", portrait: "#c9c4b5" }, { name: "escuro", background: "#161d1c", text: "#edf0e6", portrait: "#46534f" }] as const;
const SIZES = [64, 160] as const;

function paint(canvas: HTMLCanvasElement, instance: FxInstance, size: number, portrait: string | null, image: HTMLImageElement | null) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const ratio = canvas.width / size;
  context.clearRect(0, 0, canvas.width, canvas.height);
  drawFx(context, instance, "back", { size, pixelRatio: ratio });
  if (portrait) {
    const unit = canvas.width / 2;
    context.save();
    context.fillStyle = portrait;
    context.beginPath();
    context.arc(unit, unit, unit * 0.54, 0, Math.PI * 2);
    context.fill();
    context.clip();
    context.globalCompositeOperation = "destination-out";
    context.globalAlpha = 0.35;
    context.beginPath();
    context.arc(unit, unit * 0.86, unit * 0.2, 0, Math.PI * 2);
    context.ellipse(unit, unit * 1.5, unit * 0.38, unit * 0.34, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }
  drawFx(context, instance, "front", { size, pixelRatio: ratio });
  if (instance.fx.sheet) drawSheet(context, instance.fx.sheet, image, instance.time, canvas.width, portrait !== null);
}

function Badge({ fx, size, portrait, options }: { fx: StateFx; size: number; portrait: string; options: Options }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    canvas.width = canvas.height = Math.round(size * window.devicePixelRatio);
    const fill = options.bare ? null : portrait;
    const instance = createFx(fx, seedFrom(fx.id));
    warmupFx(instance, options.t ?? undefined);
    const image = fx.sheet ? sheetImage(fx.sheet, () => paint(canvas, instance, size, fill, image)) : null;
    if (options.t !== null) {
      paint(canvas, instance, size, fill, image);
      return;
    }
    let frame = 0;
    let last = performance.now();
    let visible = true;
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    observer.observe(canvas);
    const tick = (now: number) => {
      if (visible) {
        stepFx(instance, (now - last) / 1000);
        paint(canvas, instance, size, fill, image);
      }
      last = now;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [fx, size, portrait, options]);
  return <canvas ref={ref} style={{ width: size, height: size }} role="img" aria-label={`${fx.label} em ${size} px`} />;
}

function Icon({ fx }: { fx: StateFx }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = ref.current?.getContext("2d");
    context?.clearRect(0, 0, 32, 32);
    drawIcon(context, fx.icon, fx.tone, 32);
  }, [fx]);
  return <canvas ref={ref} width={32} height={32} style={{ width: 16, height: 16 }} aria-hidden="true" />;
}

export function StateFxFixture() {
  const [options, setOptions] = useState<Options | null>(null);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const t = query.get("t");
    setOptions({ only: query.get("only")?.split(",") ?? null, t: t === null ? null : Math.min(60, Math.max(0, Number(t) || 0)), bare: query.has("bare") });
  }, []);
  const list = options ? STATE_FX_LIST.filter((fx) => !options.only || options.only.includes(fx.id)) : [];
  return <main style={{ padding: 16 }} data-ready={options ? "true" : undefined}>
    <h1 style={{ fontSize: 24 }}>Animações de estados ({list.length})</h1>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
      {options && list.map((fx) => <section key={fx.id} data-fx={fx.id} style={{ border: "1px solid #c9c4b5" }}>
        {THEMES.map((theme) => <div key={theme.name} style={{ display: "flex", alignItems: "center", gap: 16, padding: 12, background: theme.background, color: theme.text }}>
          {SIZES.map((size) => <Badge key={size} fx={fx} size={size} portrait={theme.portrait} options={options} />)}
          <span style={{ width: 90, fontSize: 12, display: "flex", alignItems: "center", gap: 6 }}><Icon fx={fx} />{fx.label}</span>
        </div>)}
      </section>)}
    </div>
  </main>;
}
