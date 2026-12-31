import { createClient } from "./supabase/client";
import { PORTRAIT_BUCKET, portraitObjectPath, portraitObjectPaths, portraitVariantPath, PORTRAIT_SIZE, type PortraitFraming } from "./portraits";
import { preparePortrait, preparePortraitSet } from "./portrait-prepare";

export { preparePortrait };

/**
 * Envia a principal e as variantes para a pasta de quem envia e devolve o caminho
 * da principal. Se um envio falha, o que já subiu é apagado.
 */
export async function uploadPortrait(campaignId: string, uploaderId: string, file: File, framing?: PortraitFraming): Promise<string> {
  const images = await preparePortraitSet(file, framing);
  const path = portraitObjectPath(campaignId, uploaderId, crypto.randomUUID());
  const bucket = createClient().storage.from(PORTRAIT_BUCKET);
  try {
    for (const { size, blob } of images) {
      const { error } = await bucket.upload(portraitVariantPath(path, size), blob, { contentType: "image/webp", upsert: false });
      if (error) throw error;
    }
  } catch {
    await removePortrait(path);
    throw new Error("Não foi possível enviar a foto. Confira se você participa desta campanha.");
  }
  return path;
}

/**
 * Apaga a principal e as variantes. O banco recusa apagar foto que uma ficha
 * ainda aponta; uma falha só deixa um objeto órfão.
 */
export async function removePortrait(path: string): Promise<void> {
  await createClient().storage.from(PORTRAIT_BUCKET).remove(portraitObjectPaths(path)).catch(() => undefined);
}

const SIGNED_SECONDS = 3600;
const cache = new Map<string, { url: string; expires: number }>();

/**
 * Signed URLs are cached for 50 of their 60 minutes. Com `size` menor, pede a
 * variante e cai na principal quando ela não existe (fotos antigas). A chave do
 * resultado é sempre o caminho da principal.
 */
export async function portraitUrls(paths: string[], size: number = PORTRAIT_SIZE): Promise<Record<string, string>> {
  const unique = [...new Set(paths)];
  const result = await signedUrls(unique.map((path) => portraitVariantPath(path, size)));
  const fallback = await signedUrls(unique.filter((path) => !result[portraitVariantPath(path, size)]));
  return Object.fromEntries(unique.flatMap((path) => {
    const url = result[portraitVariantPath(path, size)] ?? fallback[path];
    return url ? [[path, url]] : [];
  }));
}

async function signedUrls(objects: string[]): Promise<Record<string, string>> {
  const now = Date.now();
  const result: Record<string, string> = {};
  const missing: string[] = [];
  for (const path of objects) {
    const hit = cache.get(path);
    if (hit && hit.expires > now) result[path] = hit.url;
    else missing.push(path);
  }
  if (missing.length) {
    const { data } = await createClient().storage.from(PORTRAIT_BUCKET).createSignedUrls(missing, SIGNED_SECONDS);
    for (const item of data ?? []) {
      if (item.path && item.signedUrl) {
        cache.set(item.path, { url: item.signedUrl, expires: now + 50 * 60_000 });
        result[item.path] = item.signedUrl;
      }
    }
  }
  return result;
}
