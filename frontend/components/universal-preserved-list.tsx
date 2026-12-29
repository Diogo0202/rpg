"use client";

import type { UniversalDocument } from "../lib/universal-sheet";
import styles from "./local-vault-panel.module.css";

export type PreservedRow = { id: string; document: UniversalDocument; reason: string; warnings: string[] };

type Props = {
  rows: PreservedRow[];
  busy: boolean;
  onExport: (document: UniversalDocument) => void;
  onDelete: (id: string) => void;
};

/** Fichas do formato universal que o Nexus guarda sem abrir: consulta, exportação e exclusão. */
export function UniversalPreservedList({ rows, busy, onExport, onDelete }: Props) {
  if (!rows.length) return null;
  return <section className={styles.report} aria-labelledby="vault-preserved-title">
    <h4 id="vault-preserved-title">Guardadas sem alteração</h4>
    <p className={styles.muted}>Estas fichas entram no cofre universal. O cofre completo no formato Nexus não as inclui.</p>
    {rows.map(({ id, document, reason, warnings }) => <article key={id} className={styles.record} aria-label={`Ficha guardada ${document.name}`}>
      <h5>{document.name} · {document.system.id}</h5>
      <p className={styles.muted}>{reason}</p>
      {warnings.length > 0 && <ul className={styles.warnings}>{warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>}
      <details>
        <summary>Inventário ({document.inventory.length})</summary>
        <ul>{document.inventory.map((item, index) => <li key={index}>{String(item.name)} × {String(item.quantity)}{item.equipped ? " (equipado)" : ""}</li>)}</ul>
      </details>
      <details>
        <summary>Efeitos ({document.effects.length})</summary>
        <ul>{document.effects.map((effect) => <li key={effect.id}>{effect.label}: {effect.delta > 0 ? "+" : ""}{effect.delta}{effect.enabled ? "" : " (desligado)"}</li>)}</ul>
      </details>
      <div className={styles.actions}>
        <button type="button" disabled={busy} onClick={() => onExport(document)}>Exportar ficha guardada</button>
        <button type="button" className={styles.danger} disabled={busy} onClick={() => onDelete(id)}>Excluir ficha guardada</button>
      </div>
    </article>)}
  </section>;
}
