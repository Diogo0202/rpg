"use client";

import { useState, type TextareaHTMLAttributes } from "react";

import { linesDraft, linesToList } from "./template-model";

type LinesProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange"> & { items: string[]; onItems: (items: string[]) => void };

/** Lista editada como texto, um item por linha. */
export function LinesTextarea({ items, onItems, ...props }: LinesProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return <textarea {...props} value={linesDraft(draft, items)} onChange={(event) => { setDraft(event.target.value); onItems(linesToList(event.target.value)); }} />;
}

/** ID do campo: um valor recusado (vazio ou repetido) continua visível até a pessoa terminar de digitar. */
export function FieldIdInput({ id, onRename }: { id: string; onRename: (next: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return <input value={draft ?? id} maxLength={64} pattern="[a-z][a-z0-9_]{1,63}" onBlur={() => setDraft(null)} onChange={(event) => {
    const next = event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "");
    setDraft(next);
    onRename(next);
  }} />;
}
