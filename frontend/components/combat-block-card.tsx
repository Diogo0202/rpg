import type { ReactNode } from "react";

import { combatBlockRow, combatBlockRows } from "../lib/combat-block";
import type { CombatBlock } from "../lib/generated-content";

/** GER-05: bloco de combate com a situação de cada número. `children` recebe as ações de quem usa o cartão. */
export function CombatBlockCard({ block, children }: { block: CombatBlock; children?: ReactNode }) {
  const rule = combatBlockRow(block, "initiative_rule", "Regra de iniciativa", block.initiative_rule);
  return <div className="generation-secret" aria-label="Bloco de combate">
    <strong>Bloco de combate · {block.system_label} · {block.tier_label} (só para você)</strong>
    <dl className="generated-details">
      {combatBlockRows(block).map((row) => <div key={row.key}>
        <dt>{row.label}</dt>
        <dd>{row.value} <small title={row.reason || undefined}>({row.status})</small></dd>
      </div>)}
    </dl>
    <p>{rule.value} <small title={rule.reason || undefined}>({rule.status})</small></p>
    <p>{block.provenance ? block.review_note : "Bloco antigo, sem procedência: conferir no livro do sistema antes de usar."}</p>
    {block.abilities.length > 0 && <>
      <p><strong>Habilidades</strong> (sugestões do projeto, não vêm do livro)</p>
      <ul>{block.abilities.map((ability) => <li key={ability}>{ability}</li>)}</ul>
    </>}
    {children}
  </div>;
}
