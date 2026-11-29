/** Texto do erro capturado, ou o aviso padrão quando o valor não é um `Error`. */
export const errorMessage = (caught: unknown, fallback: string) => (caught instanceof Error ? caught.message : fallback);
