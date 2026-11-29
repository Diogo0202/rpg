export const V20_ROLL_PATH = "/api/v1/system-rolls/vampire-v20";

export type V20Roll = {
  dice: number[];
  difficulty: number;
  raw_successes: number;
  ones: number;
  successes: number;
  outcome: "success" | "failure" | "botch";
  willpower_spent: boolean;
};

export function resolveV20Roll(dice: number[], difficulty: number, specialty: boolean, willpower = false): V20Roll {
  const raw_successes = dice.filter((face) => face >= difficulty).length + (specialty ? dice.filter((face) => face === 10).length : 0);
  const ones = dice.filter((face) => face === 1).length;
  const successes = Math.max(0, raw_successes - ones) + Number(willpower);
  const outcome = successes ? "success" : raw_successes === 0 && ones ? "botch" : "failure";
  return { dice, difficulty, raw_successes, ones, successes, outcome, willpower_spent: willpower };
}

export function localV20Roll(pool: number, difficulty: number, specialty: boolean): V20Roll {
  const dice = Array.from({ length: pool }, () => Math.floor(Math.random() * 10) + 1);
  return resolveV20Roll(dice, difficulty, specialty);
}

const verdicts = { success: "Sucesso", failure: "Falha", botch: "Falha crítica" };
export function describeV20Roll(result: V20Roll): string {
  return `${verdicts[result.outcome]} · ${result.successes} sucesso(s) · dificuldade ${result.difficulty} · dados ${result.dice.join(" · ")}`;
}

export const V20_ACTIONS = [
  { id: "sangue_inicial", label: "Rolar sangue inicial", input: "none" },
  { id: "sangue", label: "Gastar sangue", input: "turn" },
  { id: "cura", label: "Curar ferimentos", input: "turn" },
  { id: "dano", label: "Aplicar dano", input: "damage" },
  { id: "acordar", label: "Acordar", input: "night" },
  { id: "frenesi", label: "Testar frenesi", input: "difficulty" },
  { id: "rotschreck", label: "Testar Rötschreck", input: "difficulty" },
  { id: "degeneracao", label: "Testar degeneração", input: "difficultyNote" },
  { id: "alimentar", label: "Registrar alimentação", input: "amountNote" },
  { id: "torpor", label: "Registrar torpor", input: "note" },
  { id: "despertar", label: "Sair do torpor", input: "note" },
  { id: "laco_sangue", label: "Registrar laço de sangue", input: "bond" },
  { id: "diablerie", label: "Registrar diablerie", input: "subject" },
  { id: "morte_final", label: "Registrar morte final", input: "note" },
] as const;
