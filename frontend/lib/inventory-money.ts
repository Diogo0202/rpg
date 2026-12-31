/** Sistemas com dinheiro contado. O banco (private.money_field) decide o campo ao pagar; aqui é só para a tela. */
export const MONEY_FIELDS: Record<string, { field: string; label: string }> = {
  shadowlords: { field: "moedas", label: "Moedas" },
  "mork-borg": { field: "prata", label: "Prata" },
  "one-ring": { field: "tesouro", label: "Tesouro" },
};
