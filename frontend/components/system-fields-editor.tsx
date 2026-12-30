"use client";

import { SYSTEM_FIELD_LIMITS, type SystemFieldRow } from "../lib/generation-fields";

/** Editor de campos de sistema com os mesmos limites do gerador. */
export function SystemFieldsEditor({ rows, onChange, legend }: { rows: SystemFieldRow[]; onChange: (rows: SystemFieldRow[]) => void; legend: string }) {
  const update = (index: number, patch: Partial<SystemFieldRow>) => onChange(rows.map((row, position) => position === index ? { ...row, ...patch } : row));
  return <fieldset className="generation-map-options">
    <legend>{legend}</legend>
    {rows.map((row, index) => <div className="generation-actions" key={index}>
      <input aria-label={`Nome do campo ${index + 1}`} value={row.key} maxLength={SYSTEM_FIELD_LIMITS.maxKeyLength} placeholder="Nome (ex.: Nível)" onChange={(event) => update(index, { key: event.target.value })} />
      <input aria-label={`Valor do campo ${index + 1}`} value={row.value} maxLength={SYSTEM_FIELD_LIMITS.maxValueLength} placeholder="Valor" onChange={(event) => update(index, { value: event.target.value })} />
      <button className="quiet" type="button" aria-label={`Remover campo ${index + 1}`} onClick={() => onChange(rows.filter((_, position) => position !== index))}>Remover</button>
    </div>)}
    <button className="quiet" type="button" disabled={rows.length >= SYSTEM_FIELD_LIMITS.maxKeys} onClick={() => onChange([...rows, { key: "", value: "" }])}>Adicionar campo</button>
  </fieldset>;
}
