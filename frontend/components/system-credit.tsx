import { systemCredit } from "../../shared/rules/system-credits";

/** Crédito e licença do sistema da ficha aberta. Não renderiza nada para os demais. */
export function SystemCredit({ systemKey }: { systemKey?: string | null }) {
  const credit = systemCredit(systemKey);
  if (!credit) return null;
  return <footer style={{ marginTop: 18, fontSize: "0.8rem", opacity: 0.8 }}>
    <p>{credit.title} · {credit.authors} · <a href={credit.licenseUrl} target="_blank" rel="noopener noreferrer license">{credit.license}</a></p>
    <p>{credit.notice}</p>
  </footer>;
}
