/**
 * Som da ruptura, gerado pelo Web Audio (modelo do Atlas), sem arquivo externo.
 * O contexto só nasce em `unlockRuptureSound`, chamado depois de um gesto da pessoa.
 */
let context: AudioContext | null = null;

export function unlockRuptureSound(create: () => AudioContext = () => new AudioContext()): void {
  try {
    context ??= create();
    void context.resume();
  } catch {
    context = null; // navegador sem Web Audio: o alerta continua só na tela
  }
}

/** Devolve `false` quando ninguém interagiu ainda ou o navegador mantém o áudio suspenso. */
export function playRuptureSound(): boolean {
  if (!context || context.state !== "running") return false;
  const now = context.currentTime;
  const gain = context.createGain();
  const oscillator = context.createOscillator();
  oscillator.type = "triangle";
  oscillator.frequency.setValueAtTime(126, now);
  oscillator.frequency.exponentialRampToValueAtTime(82, now + 0.62);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.06, now + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.72);
  return true;
}
