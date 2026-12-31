import { MAX_SHEET_BACKUP_BYTES, MAX_VAULT_DOCUMENTS, SHEET_BACKUP_FORMAT } from "./sheet-backup.ts";

export const MAX_BACKUP_FILE_BYTES = MAX_SHEET_BACKUP_BYTES * MAX_VAULT_DOCUMENTS;
// O JSON indentado é maior que o compacto, que validateBackup limita a 1 MB.
export const MAX_SHEET_FILE_BYTES = MAX_SHEET_BACKUP_BYTES * 8;
const SHEET_HEAD = new RegExp(`^\\s*\\{\\s*"format"\\s*:\\s*"${SHEET_BACKUP_FORMAT}"`);
const tooBig = (limit: number) => new Error(`O arquivo ultrapassa o limite de ${limit / 1_048_576} MB.`);

export async function gzipText(text: string): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * Lê um backup em JSON puro ou gzip. O limite conta os bytes já descomprimidos e
 * interrompe a leitura ao passar dele: uma ficha avulsa (reconhecida pelo começo
 * do arquivo) é lida até 8 MB, o restante até 50 MB.
 */
export async function readBackupFile(file: Blob): Promise<string> {
  const magic = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  const gzipped = magic[0] === 0x1f && magic[1] === 0x8b;
  if (!gzipped && file.size > MAX_BACKUP_FILE_BYTES) throw tooBig(MAX_BACKUP_FILE_BYTES);
  const source = gzipped ? file.stream().pipeThrough(new DecompressionStream("gzip")) : file.stream();
  const reader = source.getReader();
  const decoder = new TextDecoder();
  const parts: string[] = [];
  let total = 0;
  let limit = MAX_BACKUP_FILE_BYTES;
  let head = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      const text = decoder.decode(value, { stream: true });
      if (head.length < 200) {
        head += text.slice(0, 200);
        if (SHEET_HEAD.test(head)) limit = MAX_SHEET_FILE_BYTES;
      }
      if (total > limit) throw tooBig(limit);
      parts.push(text);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    if (error instanceof TypeError) throw new Error("O arquivo compactado está incompleto ou corrompido.");
    throw error;
  }
  return parts.join("") + decoder.decode();
}
