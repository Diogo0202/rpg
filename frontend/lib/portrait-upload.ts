import { createClient } from "./supabase/client";
import { PORTRAIT_BUCKET, portraitObjectPath } from "./portraits";
import { preparePortrait } from "./portrait-prepare";

export { preparePortrait };

/** Uploads into the uploader's own campaign folder and returns the object path. */
export async function uploadPortrait(campaignId: string, uploaderId: string, file: File): Promise<string> {
  const blob = await preparePortrait(file);
  const path = portraitObjectPath(campaignId, uploaderId, crypto.randomUUID());
  const { error } = await createClient().storage.from(PORTRAIT_BUCKET).upload(path, blob, { contentType: "image/webp", upsert: false });
  if (error) throw new Error("Não foi possível enviar a foto. Confira se você participa desta campanha.");
  return path;
}

/** Removes an upload that no sheet ended up referencing; a failure only leaves an orphan object. */
export async function removePortrait(path: string): Promise<void> {
  await createClient().storage.from(PORTRAIT_BUCKET).remove([path]).catch(() => undefined);
}

const SIGNED_SECONDS = 3600;
const cache = new Map<string, { url: string; expires: number }>();

/** Signed URLs are cached for 50 of their 60 minutes. */
export async function portraitUrls(paths: string[]): Promise<Record<string, string>> {
  const now = Date.now();
  const result: Record<string, string> = {};
  const missing: string[] = [];
  for (const path of new Set(paths)) {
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
