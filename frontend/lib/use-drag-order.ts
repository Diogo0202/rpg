import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

/** Posição nova de um id numa lista; devolve a mesma lista quando nada muda. */
export function moveId(ids: readonly string[], id: string, to: number): readonly string[] {
  const from = ids.indexOf(id);
  const target = Math.max(0, Math.min(to, ids.length - 1));
  if (from < 0 || from === target) return ids;
  const next = [...ids];
  next.splice(from, 1);
  next.splice(target, 0, id);
  return next;
}

/**
 * Arrastar com Pointer Events (mouse, caneta e toque). Os itens marcam
 * `data-drag-id`; a lista só muda ao soltar, para o ponteiro não perder o alvo.
 * `scope` identifica a lista: se ele muda no meio do arraste, nada é solto.
 */
export function useDragOrder(onDrop: (id: string, overId: string) => void, scope?: string) {
  const [drag, setDrag] = useState<{ id: string; overId: string } | null>(null);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => { stop.current?.(); setDrag(null); }, [scope]);

  function start(id: string, event: ReactPointerEvent) {
    if (event.button !== 0 || stop.current) return;
    event.preventDefault();
    let overId = id;
    const { pointerId } = event;
    setDrag({ id, overId });
    const move = (moved: PointerEvent) => {
      if (moved.pointerId !== pointerId) return;
      // Listas longas: rola a página quando o ponteiro chega à borda.
      if (moved.clientY < 60) window.scrollBy(0, -16);
      else if (moved.clientY > window.innerHeight - 60) window.scrollBy(0, 16);
      const over = document.elementFromPoint(moved.clientX, moved.clientY)?.closest<HTMLElement>("[data-drag-id]")?.dataset.dragId;
      if (over && over !== overId) { overId = over; setDrag({ id, overId }); }
    };
    const finish = (commit: boolean) => {
      stop.current?.();
      setDrag(null);
      if (commit && overId !== id) onDrop(id, overId);
    };
    const up = (released: PointerEvent) => { if (released.pointerId === pointerId) finish(true); };
    const cancel = (cancelled: PointerEvent) => { if (cancelled.pointerId === pointerId) finish(false); };
    const key = (pressed: KeyboardEvent) => { if (pressed.key === "Escape") finish(false); };
    stop.current = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key);
      stop.current = null;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key);
  }

  return { drag, start };
}
