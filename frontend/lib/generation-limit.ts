/** Aviso do 429 nas rotas de geração. Mapa e conteúdo dividem a mesma cota no servidor. */
import { detailOf, type ApiResponse } from "./api/http.ts";

// Texto de backend/app/security.py para os limites por conta e por rede.
const RATE_LIMIT_DETAIL = "limite de requisicoes excedido";

export function generationLimitMessage({ body, headers }: Pick<ApiResponse, "body" | "headers">): string {
  const seconds = Math.ceil(Number(headers.get("Retry-After")));
  const wait = Number.isFinite(seconds) && seconds > 0
    ? `Tente de novo em ${seconds} ${seconds === 1 ? "segundo" : "segundos"}.`
    : "Espere até um minuto e tente de novo.";
  // Pedidos simultâneos e outros 429 não esgotam a cota de gerações.
  return detailOf(body) === RATE_LIMIT_DETAIL
    ? `Limite de gerações atingido. Cada conta faz até 8 gerações por minuto, somando mapas e conteúdo. ${wait}`
    : `O servidor está com pedidos demais agora. ${wait}`;
}
