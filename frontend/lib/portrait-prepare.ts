/**
 * Photo preparation shared by the web app and the offline mobile app.
 * This module must not import a Supabase client.
 */
import { PORTRAIT_MAX_STORED_BYTES, PORTRAIT_SIZE, squareCrop, validatePortraitFile } from "./portraits";

/**
 * Re-encodes the photo as a 512×512 WebP on a canvas. Re-encoding drops EXIF
 * metadata such as GPS location before anything leaves the device.
 */
export async function preparePortrait(file: File): Promise<Blob> {
  const problem = validatePortraitFile(file);
  if (problem) throw new Error(problem);
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); }
  catch { throw new Error("Não foi possível abrir esta imagem. Tente outra foto."); }
  const { sx, sy, size } = squareCrop(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = PORTRAIT_SIZE;
  canvas.height = PORTRAIT_SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Seu navegador não permitiu preparar a foto.");
  context.drawImage(bitmap, sx, sy, size, size, 0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.86));
  if (!blob || blob.type !== "image/webp") throw new Error("Seu navegador não gerou a foto em WebP. Tente outro navegador.");
  if (blob.size > PORTRAIT_MAX_STORED_BYTES) throw new Error("A foto preparada passou de 2 MB. Tente uma imagem mais simples.");
  return blob;
}
