"use client";

import { useMemo, useState } from "react";

import { atlasReportDocument, convertAtlasText, type AtlasAnswers, type AtlasRecord, type AtlasStatus } from "../lib/atlas-import";
import { downloadText } from "../lib/download";
import styles from "./local-vault-panel.module.css";

const groups: [AtlasStatus, string][] = [["dropped", "Sem destino"], ["reshaped", "Convertido com mudança de forma"], ["converted", "Convertido"]];

type Props = {
  /** Texto de um arquivo do Atlas já reconhecido por convertAtlasText. */
  source: string;
  busy: boolean;
  onImport: (records: AtlasRecord[]) => void;
  onCancel: () => void;
};

export function AtlasImportReport({ source, busy, onImport, onCancel }: Props) {
  const [answers, setAnswers] = useState<AtlasAnswers>({});
  const [confirmed, setConfirmed] = useState(false);
  const records = useMemo(() => convertAtlasText(source, answers) ?? [], [source, answers]);
  const ready = records.filter((record) => record.backup);
  const refused = records.filter((record) => record.error);
  const pending = records.length - ready.length - refused.length;
  const losses = refused.length > 0 || records.some((record) => record.entries.some((entry) => entry.status === "dropped"));

  function answer(index: number, id: string, value: string) {
    setAnswers((current) => ({ ...current, [index]: { ...current[index], [id]: value } }));
    setConfirmed(false);
  }

  return <section className={styles.report} aria-labelledby="atlas-report-title">
    <h4 id="atlas-report-title">Relatório de compatibilidade do RPG Atlas</h4>
    <p className={styles.muted}>Nada foi salvo ainda. Guarde o arquivo original: o que aparece em “Sem destino” não vai para a cópia.</p>
    {records.map((record, index) => <article key={index} className={styles.record} aria-label={`Relatório de ${record.name}`}>
      <h5>{record.name}{record.system ? ` · ${record.system}` : ""}</h5>
      {record.error && <p className={styles.problem} role="alert">Não será importada: {record.error}</p>}
      {record.choices.map((choice) => <label key={choice.id} className={styles.choice}>
        <span><strong>{choice.label}{choice.required ? " (escolha obrigatória)" : " (opcional)"}</strong>{choice.reason}</span>
        <select disabled={busy} value={answers[index]?.[choice.id] ?? ""} onChange={(event) => answer(index, choice.id, event.target.value)}>
          <option value="">{choice.required ? "Escolha" : "Nenhum"}</option>
          {choice.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>)}
      {record.warnings.length > 0 && <ul className={styles.warnings}>{record.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>}
      {groups.map(([status, title]) => {
        const entries = record.entries.filter((entry) => entry.status === status);
        return <details key={status} open={status === "dropped"}>
          <summary>{title} ({entries.length})</summary>
          <ul>{entries.map((entry, position) => <li key={position}><code>{entry.path}</code> {entry.detail}<q>{entry.value}</q></li>)}</ul>
        </details>;
      })}
    </article>)}
    {losses && <label className={styles.confirm}>
      <input type="checkbox" disabled={busy} checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
      Li os dados sem destino{refused.length ? " e as fichas recusadas" : ""} e quero importar sem eles.
    </label>}
    {pending > 0 && <p className={styles.problem}>Faltam escolhas obrigatórias em {pending} ficha(s).</p>}
    <div className={styles.actions}>
      <button type="button" disabled={busy || !ready.length || pending > 0 || (losses && !confirmed)} onClick={() => onImport(ready)}>Importar {ready.length} ficha(s) do Atlas</button>
      <button type="button" disabled={busy || !records.length} onClick={() => downloadText("relatorio-atlas.json", JSON.stringify(atlasReportDocument(records), null, 2))}>Baixar relatório</button>
      <button type="button" disabled={busy} onClick={onCancel}>Cancelar</button>
    </div>
  </section>;
}
