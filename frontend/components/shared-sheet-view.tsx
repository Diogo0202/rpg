"use client";

import { useEffect, useState } from "react";

import { getSharedSheet } from "../lib/data/share";
import { browserDb } from "../lib/data/browser";
import { damageTypeLabel } from "../lib/damage-types";
import { downloadGzip, downloadText } from "../lib/download";
import { gzipText } from "../lib/gzip";
import { validateBackup, type SheetBackup } from "../lib/sheet-backup";
import { readableFields } from "../lib/sheet-history";
import { tokenFromHash } from "../lib/sheet-share";
import type { SheetTemplate } from "../../shared/rules/sheet-template";
import styles from "./shared-sheet-view.module.css";

type State = { kind: "loading" } | { kind: "unavailable" } | { kind: "failed" } | { kind: "sheet"; sheet: SheetBackup };

/** Leitura sem conta. Tudo o que chega é texto não confiável e passa pelo React. */
export function SharedSheetView() {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let request = 0;
    async function load() {
      const current = ++request;
      const token = tokenFromHash(window.location.hash);
      setState({ kind: "loading" });
      if (!token) { setState({ kind: "unavailable" }); return; }
      try {
        const { data, error } = await getSharedSheet(browserDb(), token);
        if (current !== request) return;
        if (error) setState({ kind: "failed" });
        else if (!data) setState({ kind: "unavailable" });
        else setState({ kind: "sheet", sheet: validateBackup(data) });
      } catch {
        if (current === request) setState({ kind: "failed" });
      }
    }
    void load();
    window.addEventListener("hashchange", load);
    return () => { request += 1; window.removeEventListener("hashchange", load); };
  }, []);

  if (state.kind !== "sheet") {
    return <main className={styles.page}>
      <p role="status">{state.kind === "loading" ? "Abrindo a ficha…"
        : state.kind === "unavailable" ? "Este link não está disponível. Peça um novo a quem o enviou."
        : "Não foi possível abrir a ficha agora. Tente recarregar a página."}</p>
    </main>;
  }

  const { sheet } = state;
  const fileName = sheet.name.replace(/[^\p{L}\p{N}_-]+/gu, "-");
  const fields = readableFields(sheet.template as unknown as SheetTemplate, sheet.values);
  const inventory = sheet.inventory ?? [];
  return <main className={styles.page}>
    <header>
      <p className={styles.eyebrow}>FICHA COMPARTILHADA / SOMENTE LEITURA</p>
      <h1>{sheet.name}</h1>
      <p>{sheet.template.name}, versão {sheet.template.version}</p>
      <div className={styles.actions}>
        <button type="button" onClick={() => downloadText(`${fileName}.json`, JSON.stringify(sheet, null, 2))}>Baixar JSON</button>
        <button type="button" onClick={async () => downloadGzip(`${fileName}.json.gz`, await gzipText(JSON.stringify(sheet)))}>Baixar .json.gz</button>
      </div>
    </header>
    <section aria-label="Valores da ficha">
      <h2>Ficha</h2>
      {fields.length === 0 ? <p>Nenhum campo preenchido.</p> : <dl>{fields.map((field) => <div key={field.id}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl>}
    </section>
    <section aria-label="Efeitos">
      <h2>Efeitos</h2>
      {sheet.effects.length === 0 ? <p>Nenhum efeito.</p> : <ul>{sheet.effects.map((effect) => <li key={effect.id}>{effect.label} ({effect.delta >= 0 ? "+" : ""}{effect.delta}){effect.enabled ? "" : ", inativo"}</li>)}</ul>}
    </section>
    <section aria-label="Inventário">
      <h2>Inventário</h2>
      {inventory.length === 0 ? <p>Nenhum item.</p> : <ul>{inventory.map((item, index) => <li key={index}>
        <strong>{item.name}</strong>, quantidade {item.quantity}
        {item.category === "weapon" ? `, dano +${item.damage_bonus} (${damageTypeLabel(item.damage_type)})` : ""}
        {item.protection ? `, proteção ${item.protection}` : ""}
        {item.equipped ? ", em uso" : ""}
        {item.notes ? <p>{item.notes}</p> : null}
      </li>)}</ul>}
    </section>
  </main>;
}
