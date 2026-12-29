import { systemCredit } from "../../../../shared/rules/system-credits.ts";

/** Crédito e licença do sistema da ficha aberta. Não renderiza nada para os demais. */
export function SystemCredit({ systemKey }: { systemKey?: string | null }) {
  const credit = systemCredit(systemKey);
  if (!credit) return null;
  return <footer className="text-xs text-ink-muted">
    <p>{credit.title} · {credit.authors} · <a className="underline" href={credit.licenseUrl} target="_blank" rel="noopener noreferrer license">{credit.license}</a></p>
    <p>{credit.notice}</p>
  </footer>;
}
