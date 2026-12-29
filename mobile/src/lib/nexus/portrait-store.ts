/**
 * Fotos preparadas que moram neste aparelho, separadas por conta e campanha.
 * No modo local é o endereço definitivo; no modo conectado é a fila de envio.
 * A foto fica fora do outbox, que não aceita retrato e tem limite de 32 KB.
 */
import { prefDelete, prefDeletePrefix, prefEntries, prefSet } from "./prefs";

export type PortraitScope = { accountId: string; campaignId: string };
/** `token` distingue uma foto nova escolhida enquanto a anterior ainda subia. */
export type StoredPortrait = { data: ArrayBuffer; type: string; token: string };

const PREFIX = "nexus-portrait-v1:";
const scopePrefix = ({ accountId, campaignId }: PortraitScope) =>
  `${PREFIX}${accountId}:${campaignId}:`;

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export function onPortraitsChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function storePortrait(
  scope: PortraitScope,
  sheetId: string,
  photo: Blob,
): Promise<void> {
  const value: StoredPortrait = {
    data: await photo.arrayBuffer(),
    type: photo.type || "image/webp",
    token: crypto.randomUUID(),
  };
  await prefSet(scopePrefix(scope) + sheetId, value);
  notify();
}

export async function listPortraits(
  scope: PortraitScope,
): Promise<Array<[string, StoredPortrait]>> {
  const prefix = scopePrefix(scope);
  return (await prefEntries<StoredPortrait>(prefix)).map(([key, value]) => [
    key.slice(prefix.length),
    value,
  ]);
}

/** Com `token`, apaga só se a foto guardada ainda for aquela. */
export async function deletePortrait(
  scope: PortraitScope,
  sheetId: string,
  token?: string,
): Promise<void> {
  await prefDelete<StoredPortrait>(
    scopePrefix(scope) + sheetId,
    token ? (value) => value.token === token : undefined,
  );
  notify();
}

/** Sem campanha, apaga todas as fotos guardadas da conta. */
export async function clearPortraits(accountId: string, campaignId?: string): Promise<void> {
  await prefDeletePrefix(
    campaignId ? scopePrefix({ accountId, campaignId }) : `${PREFIX}${accountId}:`,
  );
  notify();
}
