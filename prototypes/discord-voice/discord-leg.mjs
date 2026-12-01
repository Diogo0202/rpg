import { Readable } from 'node:stream';
import { Client, GatewayIntentBits } from 'discord.js';
import { resolveDiscordVoiceChannel } from './discord-channel.mjs';
import OpusScript from 'opusscript';
import {
  EndBehaviorType,
  NoSubscriberBehavior,
  StreamType,
  VoiceConnectionStatus,
  createAudioPlayer,
  createAudioResource,
  entersState,
  joinVoiceChannel,
} from '@discordjs/voice';

const SAMPLE_RATE = 48_000;
const CHANNELS = 1;
const FRAME_MS = 20;
const SAMPLES_PER_FRAME = SAMPLE_RATE * FRAME_MS / 1_000;
const PCM_BYTES_PER_FRAME = SAMPLES_PER_FRAME * CHANNELS * 2;
const MAX_QUEUED_FRAMES = 4;
const MAX_REMOTE_SPEAKERS = 64;
const READY_TIMEOUT_MS = 30_000;
const REMOTE_SILENCE_MS = 1_000;

/**
 * Connects one isolated Discord bot client to one voice channel.
 * PCM frames are mono, signed 16-bit little-endian, 48 kHz, exactly 20 ms.
 */
export async function connectDiscord({ token, guildId, channelId, group, onPcm, onFailure }) {
  if (!token || !guildId || !channelId || !group) throw new TypeError('token, guildId, channelId and group are required');
  if (typeof onPcm !== 'function') throw new TypeError('onPcm must be a function');
  if (typeof onFailure !== 'function') throw new TypeError('onFailure must be a function');

  const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates] });
  const encoder = new OpusScript(SAMPLE_RATE, CHANNELS, OpusScript.Application.Audio);
  const pcmSource = new Readable({
    objectMode: true,
    highWaterMark: MAX_QUEUED_FRAMES,
    read() {},
  });
  const player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Stop } });
  const resource = createAudioResource(pcmSource, { inputType: StreamType.Opus });
  const remote = new Map();
  let connection;
  let closed = false;
  let reportedFailure = false;

  const reportFailure = (error) => {
    if (closed || reportedFailure) return;
    reportedFailure = true;
    try {
      Promise.resolve(onFailure(error instanceof Error ? error : new Error(String(error)))).catch(() => {});
    } catch {}
  };

  const destroyRemote = (userId, state) => {
    if (remote.get(userId) !== state) return;
    remote.delete(userId);
    state.stream.destroy();
    try { state.decoder.delete(); } catch {}
  };

  const startRemote = (receiver, userId) => {
    if (closed || !userId || userId === client.user?.id || remote.has(userId)) return;
    if (remote.size >= MAX_REMOTE_SPEAKERS) return;

    let stream;
    let decoder;
    try {
      stream = receiver.subscribe(userId, {
        end: { behavior: EndBehaviorType.AfterSilence, duration: REMOTE_SILENCE_MS },
      });
      decoder = new OpusScript(SAMPLE_RATE, CHANNELS, OpusScript.Application.Audio);
    } catch (error) {
      stream?.destroy();
      reportFailure(error);
      return;
    }

    const state = { stream, decoder, pending: Buffer.alloc(0) };
    remote.set(userId, state);
    stream.on('data', (packet) => {
      if (closed || remote.get(userId) !== state || !checkBoundChannel()) return;
      try {
        const decoded = decoder.decode(packet);
        if (!decoded?.length) return;
        state.pending = state.pending.length
          ? Buffer.concat([state.pending, decoded])
          : Buffer.from(decoded);
        while (state.pending.length >= PCM_BYTES_PER_FRAME) {
          const frame = Buffer.from(state.pending.subarray(0, PCM_BYTES_PER_FRAME));
          state.pending = state.pending.subarray(PCM_BYTES_PER_FRAME);
          try { onPcm(frame, userId); } catch (error) { reportFailure(error); }
        }
      } catch (error) {
        reportFailure(error);
        destroyRemote(userId, state);
      }
    });
    stream.once('error', (error) => {
      if (!closed) reportFailure(error);
      destroyRemote(userId, state);
    });
    stream.once('close', () => destroyRemote(userId, state));
    stream.once('end', () => destroyRemote(userId, state));
  };

  const cleanup = async () => {
    if (closed) return;
    closed = true;
    for (const [userId, state] of remote) destroyRemote(userId, state);
    pcmSource.destroy();
    try { player.stop(true); } catch {}
    try { connection?.destroy(); } catch {}
    try { encoder.delete(); } catch {}
    try { await client.destroy(); } catch {}
  };

  function checkBoundChannel(observed = connection?.joinConfig.channelId) {
    if (observed === channelId) return true;
    reportFailure(new Error('Discord bot left the configured channel'));
    // Drop the media connection before the other leg can forward another frame.
    void cleanup();
    return false;
  }

  try {
    client.on('error', reportFailure);
    client.on('voiceStateUpdate', (_oldState, state) => {
      if (!closed && connection && state.id === client.user?.id && state.guild.id === guildId) {
        checkBoundChannel(state.channelId);
      }
    });
    await client.login(token);
    const { guild } = await resolveDiscordVoiceChannel(client, { guildId, channelId });

    connection = joinVoiceChannel({
      channelId,
      guildId,
      group,
      adapterCreator: guild.voiceAdapterCreator,
      selfDeaf: false,
      selfMute: false,
    });
    connection.on('error', reportFailure);
    player.on('error', reportFailure);
    connection.subscribe(player);
    await entersState(connection, VoiceConnectionStatus.Ready, READY_TIMEOUT_MS);
    if (closed || reportedFailure || !checkBoundChannel()) {
      throw new Error('Discord voice connection is unavailable in the configured channel');
    }
    player.play(resource);

    connection.receiver.speaking.on('start', (userId) => startRemote(connection.receiver, userId));
    connection.on(VoiceConnectionStatus.Disconnected, () => {
      if (!closed) {
        reportFailure(new Error('Discord voice connection disconnected'));
        void cleanup();
      }
    });

    const writePcm = (frame) => {
      if (closed) throw new Error('Discord leg is closed');
      if (!checkBoundChannel()) return;
      if (!Buffer.isBuffer(frame) || frame.length !== PCM_BYTES_PER_FRAME) {
        throw new TypeError(`PCM frame must be a ${PCM_BYTES_PER_FRAME}-byte Buffer`);
      }
      if (pcmSource.readableLength >= MAX_QUEUED_FRAMES) return;
      pcmSource.push(encoder.encode(frame, SAMPLES_PER_FRAME));
    };

    return { writePcm, close: cleanup };
  } catch (error) {
    await cleanup();
    throw error;
  }
}
