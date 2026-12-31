import { adSenseCspSources } from "./ads.ts";
import { getClarityConfig } from "./clarity.ts";

type Directives = Record<string, string[]>;

const serialize = (directives: Directives) =>
  Object.entries(directives).map(([name, sources]) => [name, ...sources].join(" ")).join("; ");

/** Origem de uma URL do ambiente; vazio ou inválido não entra na política. */
function envOrigin(value: string | undefined): URL | null {
  try {
    const url = new URL(value?.trim() ?? "");
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

/** O que o navegador já bloqueia. Nada aqui depende de origem externa. */
const ENFORCED_CSP: Directives = {
  "base-uri": ["'self'"],
  "object-src": ["'none'"],
  "frame-ancestors": ["'none'"],
};

/**
 * Política completa, só em observação: a violação aparece no console e nada é bloqueado.
 * 'unsafe-inline' fica nos scripts porque o Next.js injeta scripts sem nonce nas páginas estáticas.
 */
function observedCsp(development: boolean): Directives {
  const api = envOrigin(process.env.NEXT_PUBLIC_API_URL);
  const supabase = envOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const directives: Directives = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'"],
    "style-src": ["'self'", "'unsafe-inline'"],
    "font-src": ["'self'", "data:"],
    // Capas do Spotify e trilhas informadas pelo narrador podem vir de qualquer origem HTTPS.
    "img-src": ["'self'", "data:", "blob:", "https:"],
    "media-src": ["'self'", "blob:", "https:"],
    "connect-src": ["'self'"],
    "worker-src": ["'self'", "blob:"],
    "frame-src": ["https://open.spotify.com"],
    "form-action": ["'self'"],
    ...ENFORCED_CSP,
  };
  if (api) directives["connect-src"].push(api.origin);
  if (supabase) {
    // O Realtime usa WebSocket no mesmo host do projeto.
    directives["connect-src"].push(supabase.origin, supabase.origin.replace(/^http/, "ws"));
    if (supabase.protocol === "http:") directives["img-src"].push(supabase.origin);
  }
  if (getClarityConfig().enabled) {
    directives["script-src"].push("https://*.clarity.ms");
    directives["connect-src"].push("https://*.clarity.ms", "https://c.bing.com");
  }
  for (const [name, sources] of Object.entries(adSenseCspSources())) directives[name].push(...sources);
  if (development) {
    directives["script-src"].push("'unsafe-eval'");
    directives["connect-src"].push("ws:");
  }
  return directives;
}

/** Cabeçalhos de segurança de todas as respostas do site. Lidos pelo next.config.ts no build. */
export function securityHeaders(development = process.env.NODE_ENV === "development") {
  return [
    { key: "Content-Security-Policy", value: serialize(ENFORCED_CSP) },
    { key: "Content-Security-Policy-Report-Only", value: serialize(observedCsp(development)) },
    // Navegadores sem frame-ancestors.
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=()" },
    // Sem includeSubDomains nem preload: a regra vale só para o host que respondeu.
    { key: "Strict-Transport-Security", value: "max-age=31536000" },
  ];
}
