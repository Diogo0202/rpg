"use client";

import { useState } from "react";
import catalog from "../../../../shared/v20/catalog.json";
import { SCENE_RULES, sceneResult, type SceneMode } from "../../../../shared/v20/scene";

const entries = [
  ...catalog.clans.map((item) => ({ ...item, kind: "clã", source: "v20-core", summary: item.weakness })),
  ...[...catalog.disciplines, ...catalog.lineageDisciplines].map((item) => ({ ...item, kind: "disciplina", source: "v20-core", summary: "" })),
  ...catalog.paths.map((item) => ({ ...item, kind: "trilha", source: "v20-core", summary: "" })),
  ...catalog.entries,
];
const categories = [...new Set(entries.map(({ kind }) => kind))].sort((a, b) => a.localeCompare(b, "pt-BR"));
const normalize = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function V20Compendium() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [limit, setLimit] = useState(30);
  const term = normalize(query.trim());
  const found = entries.filter((item) => (!category || category === item.kind) && normalize(item.label).includes(term));
  return <><SceneCalculator /><details className="v20-compendium">
    <summary>Compêndio V20</summary>
    <label>Buscar por nome<input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setLimit(30); }} /></label>
    <label>Categoria<select value={category} onChange={(event) => { setCategory(event.target.value); setLimit(30); }}>
      <option value="">Todas</option>
      {categories.map((item) => <option key={item} value={item}>{item}</option>)}
    </select></label>
    <p role="status">{found.length} entradas</p>
    <ul>{found.slice(0, limit).map((item) => {
      const source = catalog.sources.find(({ id }) => id === item.source);
      return <li key={item.kind + "-" + item.id}>
        <strong>{item.label}</strong> <span>{source?.label} · p. {item.page}</span>
        {item.summary && <p>{item.summary}</p>}
      </li>;
    })}</ul>
    {found.length > limit && <button type="button" onClick={() => setLimit(limit + 30)}>Mostrar mais</button>}
  </details></>;
}

function SceneCalculator() {
  const [mode, setMode] = useState<SceneMode>("initiative");
  const [inputs, setInputs] = useState<string[]>([]);
  const [halveBashing, setHalveBashing] = useState(false);
  const rule = SCENE_RULES[mode];
  const values = rule.fields.map((_, index) => inputs[index] ? Number(inputs[index]) : NaN);
  return <details>
    <summary>Resolver uma cena</summary>
    <label>Regra de mesa <select value={mode} onChange={(event) => {
      setMode(event.target.value as SceneMode);
      setInputs([]);
      setHalveBashing(false);
    }}>
      {Object.entries(SCENE_RULES).map(([id, option]) => <option key={id} value={id}>{option.label}</option>)}
    </select></label>
    <fieldset><legend>{rule.label} · p. {rule.page}</legend>
      {rule.fields.map((field, index) => <label key={field}>{field}
        <input type="number" min={mode === "initiative" && index === 2 ? 1 : 0}
          max={mode === "initiative" && index === 2 ? 10 : undefined} step={1}
          value={inputs[index] ?? ""} onChange={(event) => {
            const next = [...inputs];
            next[index] = event.target.value;
            setInputs(next);
          }} />
      </label>)}
      {mode === "soak" && <label><input type="checkbox" checked={halveBashing}
        onChange={(event) => setHalveBashing(event.target.checked)} /> Reduzir à metade o dano contundente comum contra vampiro</label>}
    </fieldset>
    {values.every(Number.isFinite) && <output aria-live="polite">{sceneResult(mode, values, halveBashing)}</output>}
  </details>;
}

