const SAMPLES = 960;
const FRAME_BYTES = SAMPLES * 2;
const MAX_PENDING = 4;
const MAX_SPEAKERS = 32;
const SILENCE = Buffer.alloc(FRAME_BYTES);

export class Mixer {
  #pending = new Map();

  add(frame, speaker = "") {
    if (!Buffer.isBuffer(frame) || frame.length !== FRAME_BYTES) return;
    let queue = this.#pending.get(speaker);
    if (!queue) {
      if (this.#pending.size >= MAX_SPEAKERS) return;
      this.#pending.set(speaker, queue = []);
    }
    if (queue.length === MAX_PENDING) queue.shift();
    queue.push(Buffer.from(frame));
  }

  next() {
    const frames = [];
    for (const [speaker, queue] of this.#pending) {
      frames.push(queue.shift());
      if (!queue.length) this.#pending.delete(speaker);
    }
    if (!frames.length) return SILENCE;
    if (frames.length === 1) return frames[0];

    const mixed = Buffer.allocUnsafe(FRAME_BYTES);
    for (let offset = 0; offset < FRAME_BYTES; offset += 2) {
      const sum = frames.reduce((total, frame) => total + frame.readInt16LE(offset), 0);
      mixed.writeInt16LE(Math.max(-32768, Math.min(32767, sum)), offset);
    }
    return mixed;
  }
}

export async function connectBridge({ discord, livekit, connectDiscord, connectLiveKit, onFailure }) {
  const toDiscord = new Mixer();
  const toLiveKit = new Mixer();
  let timer;
  let stopped = false;
  let failed = false;
  let entries = [];

  async function close() {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    await Promise.allSettled(entries.map((leg) => leg.close()));
  }

  function fail() {
    if (stopped || failed) return;
    failed = true;
    onFailure();
  }

  try {
    const results = await Promise.allSettled([
      connectDiscord({ ...discord, onPcm: (frame, speaker) => toLiveKit.add(frame, speaker), onFailure: fail }),
      connectLiveKit({ ...livekit, onPcm: (frame, speaker) => toDiscord.add(frame, speaker), onFailure: fail }),
    ]);
    entries = results.filter((result) => result.status === "fulfilled").map((result) => result.value);
    if (entries.length !== 2 || failed) throw new Error("Uma conexão de voz falhou.");
    const [discordLeg, livekitLeg] = entries;
    timer = setInterval(() => {
      try {
        discordLeg.writePcm(toDiscord.next());
        livekitLeg.writePcm(toLiveKit.next());
      } catch {
        fail();
      }
    }, 20);
    return { close };
  } catch (error) {
    await close();
    throw error;
  }
}
