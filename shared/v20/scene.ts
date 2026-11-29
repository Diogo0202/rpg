export const SCENE_RULES = {
  initiative: { label: "Iniciativa", fields: ["Destreza", "Raciocínio", "Resultado do d10", "Penalidade de ferimentos", "Rapidez disponível para iniciativa"], page: 271 },
  resisted: { label: "Ação resistida", fields: ["Sucessos do personagem", "Sucessos do oponente"], page: 252 },
  extended: { label: "Ação prolongada", fields: ["Sucessos acumulados", "Sucessos nesta tentativa", "Meta da ação"], page: 251 },
  soak: { label: "Absorção", fields: ["Níveis de dano antes da absorção", "Sucessos de absorção"], page: 272 },
} as const;
export type SceneMode = keyof typeof SCENE_RULES;

export function sceneResult(mode: SceneMode, values: number[], halveBashing = false): string {
  if (values.length !== SCENE_RULES[mode].fields.length || values.some((value) => !Number.isSafeInteger(value) || value < 0)) {
    return "Preencha os campos com números inteiros a partir de zero.";
  }
  const [first, second, third, fourth] = values;
  switch (mode) {
    case "initiative":
      if (third < 1 || third > 10) return "O resultado do d10 precisa estar entre 1 e 10.";
      return `Iniciativa: ${first + second + third - fourth + values[4]}.`;
    case "resisted":
      if (first === second) return "Empate. Nenhum lado obteve sucessos líquidos.";
      return `${first > second ? "Personagem" : "Oponente"} vence com ${Math.abs(first - second)} sucesso(s) líquido(s).`;
    case "extended": {
      if (third < 1) return "A meta precisa ser de pelo menos um sucesso.";
      const total = first + second;
      return total >= third ? `Meta atingida com ${total} sucessos.` : `${total} de ${third} sucessos. Faltam ${third - total}.`;
    }
    case "soak": {
      const remaining = Math.max(0, first - second);
      if (remaining === 0) return "Todo o dano foi absorvido.";
      if (halveBashing) {
        return `Em Aplicar dano, informe ${remaining} contundente(s). A ficha marcará ${Math.floor(remaining / 2)} nível(is).`;
      }
      return `Dano após absorção: ${remaining}.`;
    }
  }
}
