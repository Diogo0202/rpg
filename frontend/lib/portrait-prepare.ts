/**
 * Photo preparation shared by the web app and the offline mobile app.
 * This module must not import a Supabase client.
 */
import {
  cropRect, DEFAULT_FRAMING, PORTRAIT_MAX_STORED_BYTES, PORTRAIT_SIZE, portraitSizes, validatePortraitFile,
  type PortraitFraming,
} from "./portraits";

/** Abre a foto já girada conforme o EXIF; recusa arquivo inválido com mensagem em português. */
export async function decodePortrait(file: File): Promise<ImageBitmap> {
  const problem = validatePortraitFile(file);
  if (problem) throw new Error(problem);
  try { return await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch { throw new Error("Não foi possível abrir esta imagem. Tente outra foto."); }
}

/** Desenha o recorte num canvas e devolve WebP. Recodificar descarta o EXIF (GPS inclusive). */
async function encodeSquare(bitmap: ImageBitmap, rect: { sx: number; sy: number; size: number }, size: number): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Seu navegador não permitiu preparar a foto.");
  context.drawImage(bitmap, rect.sx, rect.sy, rect.size, rect.size, 0, 0, size, size);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.86));
  if (!blob || blob.type !== "image/webp") throw new Error("Seu navegador não gerou a foto em WebP. Tente outro navegador.");
  if (blob.size > PORTRAIT_MAX_STORED_BYTES) throw new Error("A foto preparada passou de 2 MB. Tente uma imagem mais simples.");
  return blob;
}

/** Só a principal 512×512; sem `framing`, o recorte é o quadrado central. O celular usa esta. */
export async function preparePortrait(file: File, framing: PortraitFraming = DEFAULT_FRAMING): Promise<Blob> {
  const bitmap = await decodePortrait(file);
  try { return await encodeSquare(bitmap, cropRect(bitmap.width, bitmap.height, framing), PORTRAIT_SIZE); }
  finally { bitmap.close(); }
}

/** Principal e variantes. Nenhuma variante fica maior que o recorte original. */
export async function preparePortraitSet(file: File, framing: PortraitFraming = DEFAULT_FRAMING): Promise<{ size: number; blob: Blob }[]> {
  const bitmap = await decodePortrait(file);
  try {
    const rect = cropRect(bitmap.width, bitmap.height, framing);
    const images: { size: number; blob: Blob }[] = [];
    for (const size of portraitSizes(rect.size)) {
      try { images.push({ size, blob: await encodeSquare(bitmap, rect, size) }); }
      // A principal é obrigatória; uma variante que não cabe fica de fora e a tela usa a principal.
      catch (error) { if (size === PORTRAIT_SIZE) throw error; }
    }
    return images;
  } finally { bitmap.close(); }
}
