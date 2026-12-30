export const SHARE_PATH = "/compartilhar";
export const SHARE_LIFETIMES = [
  { hours: 1, label: "1 hora" },
  { hours: 24, label: "1 dia" },
  { hours: 168, label: "7 dias" },
  { hours: 720, label: "30 dias" },
] as const;

/** O token vai no fragmento, que o navegador não envia ao servidor da página. */
export function shareUrl(origin: string, token: string): string {
  return `${origin}${SHARE_PATH}#${token}`;
}

export function tokenFromHash(hash: string): string | null {
  const token = hash.replace(/^#/, "");
  return /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
}
