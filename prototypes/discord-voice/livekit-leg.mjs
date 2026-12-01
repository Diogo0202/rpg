// @livekit/rtc-node 1.2.3 was the latest version observed on 2026-11-30.
// Keep this isolated from the application package until the bridge is integrated.

const SAMPLE_RATE = 48_000;
const CHANNELS = 1;
const FRAME_MS = 20;
const FRAME_SAMPLES = (SAMPLE_RATE * FRAME_MS) / 1_000;
const FRAME_BYTES = FRAME_SAMPLES * Int16Array.BYTES_PER_ELEMENT;

function normalizePcm(frame) {
  const source = frame.data;
  const channels = frame.numChannels ?? frame.channels ?? CHANNELS;
  const sourceSamples = frame.samplesPerChannel ?? Math.floor(source.length / channels);
  const output = Buffer.alloc(FRAME_BYTES);

  for (let index = 0; index < FRAME_SAMPLES; index += 1) {
    const sourceIndex = Math.min(sourceSamples - 1, Math.floor((index * sourceSamples) / FRAME_SAMPLES));
    let sample = 0;
    for (let channel = 0; channel < channels; channel += 1) {
      sample += source[sourceIndex * channels + channel] ?? 0;
    }
    output.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(sample / channels))), index * 2);
  }

  return output;
}

function toInt16View(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.byteLength !== FRAME_BYTES) {
    throw new TypeError(`writePcm expects a ${FRAME_BYTES}-byte PCM frame`);
  }
  // The SDK hands the native layer the address of the entire backing buffer.
  // Keep one dedicated buffer per frame so pooled buffers cannot leak other audio.
  const samples = new Int16Array(FRAME_SAMPLES);
  for (let index = 0; index < FRAME_SAMPLES; index += 1) {
    samples[index] = buffer.readInt16LE(index * 2);
  }
  return samples;
}

export async function connectLiveKit({ url, token, onPcm, onFailure }) {
  if (typeof onPcm !== 'function') throw new TypeError('onPcm must be a function');
  if (typeof onFailure !== 'function') throw new TypeError('onFailure must be a function');

  const {
    AudioFrame,
    AudioSource,
    AudioStream,
    LocalAudioTrack,
    Room,
    RoomEvent,
    TrackKind,
    TrackPublishOptions,
    TrackSource,
  } = await import('@livekit/rtc-node');

  const room = new Room();
  const source = new AudioSource(SAMPLE_RATE, CHANNELS, FRAME_MS * 2);
  const outgoingTrack = LocalAudioTrack.createAudioTrack('discord-bridge', source);
  const publishOptions = new TrackPublishOptions();
  publishOptions.source = TrackSource.SOURCE_MICROPHONE;

  let closed = false;
  let reportingFailure = false;
  let capturePending = false;
  let closing;
  const readers = new Set();

  const reportFailure = (error) => {
    if (closed || reportingFailure) return;
    reportingFailure = true;
    try {
      onFailure(error instanceof Error ? error : new Error(String(error)));
    } catch {
      // Failure reporting must not create a second unhandled failure.
    }
  };

  const stopReaders = () => {
    for (const reader of readers) void reader.cancel().catch(() => {});
    readers.clear();
  };

  function close() {
    if (closing) return closing;
    closed = true;
    stopReaders();
    closing = (async () => {
      await Promise.allSettled([room.disconnect()]);
      await Promise.allSettled([outgoingTrack.close(), source.close()]);
    })();
    return closing;
  }

  room.on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
    if (closed || track.kind !== TrackKind.KIND_AUDIO) return;
    if (participant.identity === room.localParticipant?.identity) return;

    void (async () => {
      let reader;
      try {
        const stream = new AudioStream(track, {
          sampleRate: SAMPLE_RATE,
          numChannels: CHANNELS,
          frameSizeMs: FRAME_MS,
        });
        reader = stream.getReader();
        readers.add(reader);
        while (!closed) {
          const { value, done } = await reader.read();
          if (done || closed) break;
          const pcm = normalizePcm(value);
          try {
            onPcm(pcm, participant.identity);
          } catch (error) {
            reportFailure(error);
          }
        }
      } catch (error) {
        if (!closed) reportFailure(error);
      } finally {
        readers.delete(reader);
        try {
          reader?.releaseLock();
        } catch {
          // The stream may already have released its reader during disconnect.
        }
      }
    })();
  });

  room.on(RoomEvent.Disconnected, () => {
    if (!closed) reportFailure(new Error('LiveKit disconnected'));
  });

  try {
    await room.connect(url, token, { autoSubscribe: true });
    if (closed) throw new Error('LiveKit disconnected while connecting');
    await room.localParticipant.publishTrack(outgoingTrack, publishOptions);
  } catch (error) {
    await close();
    throw error;
  }

  return {
    writePcm(frame) {
      if (closed || capturePending || source.closed) return false;

      let samples;
      try {
        samples = toInt16View(frame);
      } catch (error) {
        reportFailure(error);
        return false;
      }

      // Drop during native capture backpressure. This keeps at most one call in flight.
      if (source.queuedDuration >= FRAME_MS * 2) return false;
      capturePending = true;
      void source.captureFrame(new AudioFrame(samples, SAMPLE_RATE, CHANNELS, FRAME_SAMPLES))
        .catch(reportFailure)
        .finally(() => { capturePending = false; });
      return true;
    },
    close,
  };
}
