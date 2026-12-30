"use client";

import { useEffect, useId, useRef, useState } from "react";

import { decodePortrait } from "../lib/portrait-prepare";
import { cropRect, DEFAULT_FRAMING, clampFraming, panFraming, PORTRAIT_MAX_ZOOM, type PortraitFraming } from "../lib/portraits";
import styles from "./portrait-cropper.module.css";

const VIEW = 320;
const PREVIEW = 96;

type Props = {
  file: File;
  initial?: PortraitFraming;
  busy?: boolean;
  onConfirm: (framing: PortraitFraming) => void;
  onCancel: () => void;
};

/** Escolha do enquadramento antes do envio. Nada sai do aparelho até o Confirmar. */
export function PortraitCropper({ file, initial = DEFAULT_FRAMING, busy, onConfirm, onCancel }: Props) {
  const zoomId = useId();
  const helpId = useId();
  const view = useRef<HTMLCanvasElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [framing, setFraming] = useState<PortraitFraming>(initial);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    let active = true;
    let opened: ImageBitmap | null = null;
    setBitmap(null);
    setProblem("");
    setFraming(initial);
    decodePortrait(file).then((result) => {
      if (!active) { result.close(); return; }
      opened = result;
      setBitmap(result);
    }).catch((error) => { if (active) setProblem(error instanceof Error ? error.message : "Não foi possível abrir esta imagem."); });
    return () => { active = false; opened?.close(); };
    // `initial` é só o ponto de partida de cada arquivo.
  }, [file]);

  useEffect(() => {
    if (!bitmap) return;
    const rect = cropRect(bitmap.width, bitmap.height, framing);
    for (const canvas of [view.current, preview.current]) {
      const context = canvas?.getContext("2d");
      if (!canvas || !context) continue;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, rect.sx, rect.sy, rect.size, rect.size, 0, 0, canvas.width, canvas.height);
    }
  }, [bitmap, framing]);

  useEffect(() => { if (bitmap) view.current?.focus(); }, [bitmap]);

  const update = (change: (current: PortraitFraming) => PortraitFraming) => {
    if (bitmap) setFraming((current) => clampFraming(bitmap.width, bitmap.height, change(current)));
  };
  const zoomBy = (factor: number) => update((current) => ({ ...current, zoom: current.zoom * factor }));
  const pan = (dx: number, dy: number) => {
    const size = view.current?.getBoundingClientRect().width || VIEW;
    if (bitmap) setFraming((current) => panFraming(bitmap.width, bitmap.height, current, dx, dy, size));
  };

  function move(event: React.PointerEvent<HTMLCanvasElement>) {
    const previous = pointers.current.get(event.pointerId);
    // Depois do Confirmar o envio usa o enquadramento confirmado: o quadro fica parado.
    if (!previous || busy) return;
    const next = { x: event.clientX, y: event.clientY };
    const other = [...pointers.current.entries()].find(([id]) => id !== event.pointerId)?.[1];
    pointers.current.set(event.pointerId, next);
    if (!other) { pan(next.x - previous.x, next.y - previous.y); return; }
    const before = Math.hypot(previous.x - other.x, previous.y - other.y);
    if (before > 0) zoomBy(Math.hypot(next.x - other.x, next.y - other.y) / before);
  }

  function key(event: React.KeyboardEvent<HTMLCanvasElement>) {
    if (busy) return;
    const step = (view.current?.getBoundingClientRect().width || VIEW) * (event.shiftKey ? 0.2 : 0.05);
    // A seta leva o recorte; por isso o sinal é o contrário do arraste da foto.
    const moves: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[event.key]) { event.preventDefault(); pan(...moves[event.key]); }
    else if (event.key === "+" || event.key === "=") { event.preventDefault(); zoomBy(1.1); }
    else if (event.key === "-") { event.preventDefault(); zoomBy(1 / 1.1); }
    else if (event.key === "Escape") { event.preventDefault(); onCancel(); }
  }

  const release = (event: React.PointerEvent<HTMLCanvasElement>) => { pointers.current.delete(event.pointerId); };

  return <div className={styles.cropper} role="group" aria-label="Enquadramento da foto">
    <p id={helpId} className={styles.help}>Arraste a foto ou use as setas para enquadrar. Para aproximar, use o controle de zoom, as teclas + e - ou o gesto de pinça.</p>
    {problem ? <p className={styles.error} role="alert">{problem}</p> : !bitmap ? <p className={styles.help} role="status">Abrindo a foto…</p> : null}
    <div className={styles.stage} hidden={!bitmap}>
      <canvas ref={view} className={styles.view} width={VIEW} height={VIEW} tabIndex={0} role="application" aria-label="Área de recorte da foto"
        aria-describedby={helpId}
        onPointerDown={(event) => {
          if (busy) return;
          event.currentTarget.setPointerCapture?.(event.pointerId);
          pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        }}
        onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} onKeyDown={key} />
      <figure className={styles.preview}>
        <canvas ref={preview} width={PREVIEW} height={PREVIEW} role="img" aria-label="Prévia do retrato" />
        <figcaption>Prévia</figcaption>
      </figure>
    </div>
    <label htmlFor={zoomId} className={styles.zoom}>Zoom
      <input id={zoomId} type="range" min={1} max={PORTRAIT_MAX_ZOOM} step={0.05} value={framing.zoom} disabled={!bitmap || busy}
        aria-valuetext={`${framing.zoom.toFixed(1).replace(".", ",")} vezes`}
        onChange={(event) => { const zoom = Number(event.target.value); update((current) => ({ ...current, zoom })); }} />
    </label>
    <div className={styles.actions}>
      <button type="button" disabled={!bitmap || busy} onClick={() => onConfirm(framing)}>Confirmar enquadramento</button>
      <button type="button" disabled={busy} onClick={onCancel}>Cancelar</button>
    </div>
  </div>;
}
