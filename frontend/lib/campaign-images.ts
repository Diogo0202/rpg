"use client";

import { useEffect, useState } from "react";

import { objectBody } from "./api/http.ts";
import { sessionJson, sessionSend } from "./api/session.ts";
import { createClient } from "./supabase/client";

export const IMAGE_BUCKET = "campaign-images";
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const IMAGE_SIZES = [
  { id: "1024x1024", label: "Quadrada (1024 × 1024)", width: 1024, height: 1024 },
  { id: "1536x1024", label: "Paisagem (1536 × 1024)", width: 1536, height: 1024 },
  { id: "1024x1536", label: "Retrato (1024 × 1536)", width: 1024, height: 1536 },
];
/** O link assinado vale 10 minutos: quem perde o acesso não guarda um endereço por horas. */
const SIGNED_SECONDS = 600;

export type ImagesUsage = { images: number; bytes: number; account_bytes: number; max_images: number; max_bytes: number; max_account_bytes: number };
export type ImagesConfig = {
  upload: boolean; generation: boolean; provider?: string; model?: string; notice?: string;
  budget_monthly_usd?: number; usage?: ImagesUsage;
};

const base = (campaignId: string) => `/api/v1/campaigns/${encodeURIComponent(campaignId)}/images`;

export function imageProblem(file: { size: number; type: string }): string | null {
  if (!IMAGE_TYPES.includes(file.type)) return "Envie um arquivo PNG, JPEG ou WebP.";
  if (file.size > IMAGE_MAX_BYTES) return "A imagem passa de 5 MB.";
  return null;
}

const size = (bytes: number) => {
  const megabytes = bytes / (1024 * 1024);
  const [value, unit] = megabytes >= 1024 ? [megabytes / 1024, "GB"] : [megabytes, "MB"];
  return `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${unit}`;
};

export function usageLine(usage: ImagesUsage): string {
  return `Uso: ${usage.images} de ${usage.max_images} imagens e ${size(usage.bytes)} de ${size(usage.max_bytes)} nesta campanha; `
    + `${size(usage.account_bytes)} de ${size(usage.max_account_bytes)} na conta do dono, somando as campanhas.`;
}

export function imagesConfig(campaignId: string): Promise<ImagesConfig> {
  return sessionJson<ImagesConfig>(`${base(campaignId)}/config`);
}

export async function uploadImage(campaignId: string, file: File, title: string, license: string): Promise<void> {
  const problem = imageProblem(file);
  if (problem) throw new Error(problem);
  const query = new URLSearchParams({ title, license });
  await sessionJson(`${base(campaignId)}?${query}`, { method: "POST", rawBody: file, headers: { "Content-Type": file.type }, timeoutMs: 60_000 });
}

export async function generateImage(campaignId: string, body: { prompt: string; title: string; width: number; height: number; idempotency_key: string }): Promise<void> {
  await sessionJson(`${base(campaignId)}/generate`, { method: "POST", body, timeoutMs: 60_000 });
}

export async function deleteImage(campaignId: string, imageId: string): Promise<void> {
  const result = await sessionSend(`${base(campaignId)}/${encodeURIComponent(imageId)}`, { method: "DELETE" });
  if (result.ok) return;
  const detail = objectBody(result.body).detail;
  throw new Error(typeof detail === "string" ? detail : "Não foi possível apagar a imagem.");
}

/** Links assinados dos arquivos que esta conta pode ler; o que o Storage recusar fica de fora. */
export function useImageUrls(paths: Array<string | null>): Record<string, string> {
  const key = [...new Set(paths.filter((path): path is string => Boolean(path)))].sort().join("|");
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    let active = true;
    if (!key) { setUrls({}); return; }
    void createClient().storage.from(IMAGE_BUCKET).createSignedUrls(key.split("|"), SIGNED_SECONDS).then(({ data }) => {
      if (!active) return;
      setUrls(Object.fromEntries((data ?? []).flatMap((item) => item.path && item.signedUrl ? [[item.path, item.signedUrl]] : [])));
    });
    return () => { active = false; };
  }, [key]);
  return urls;
}
