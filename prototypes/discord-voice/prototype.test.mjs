import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { after, test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { AccessToken, TrackSource } from "livekit-server-sdk";
import { ChannelType, PermissionFlagsBits, PermissionsBitField } from "discord.js";
import { connectBridge, Mixer } from "./bridge.mjs";
import { readConfig } from "./config.mjs";
import { resolveDiscordVoiceChannel } from "./discord-channel.mjs";
import { createHandler } from "./http.mjs";
import { connectLiveKit } from "./livekit-leg.mjs";

if (process.env.TEST_LIVEKIT_URL) {
  after(async () => { await (await import("@livekit/rtc-node")).dispose(); });
}

function frame(value) {
  const data = Buffer.alloc(1920);
  for (let offset = 0; offset < data.length; offset += 2) data.writeInt16LE(value, offset);
  return data;
}

test("mixes overlapping speakers, preserves sequential frames, and bounds the queue", () => {
  const mixer = new Mixer();
  mixer.add(frame(30000), "narrator");
  mixer.add(frame(12000), "player");
  mixer.add(frame(100), "player");
  assert.equal(mixer.next().readInt16LE(), 32767);
  assert.equal(mixer.next().readInt16LE(), 100);
  assert.equal(mixer.next().readInt16LE(), 0);
  for (let i = 0; i < 100; i++) mixer.add(frame(i), "player");
  assert.equal(mixer.next().readInt16LE(), 96);
});

test("rejects reuse of a Discord bot in two channels in the same server", () => {
  assert.throws(() => readConfig({
    LIVEKIT_URL: "ws://127.0.0.1:17880",
    DISCORD_GUILD_ID: "001234567890123456",
    DISCORD_CHANNEL_A_ID: "011234567890123456",
    DISCORD_CHANNEL_B_ID: "021234567890123456",
    ROOM_A_ACCESS_CODE: "fake-access-code-for-a-only",
    ROOM_B_ACCESS_CODE: "fake-access-code-for-b-only",
    DISCORD_BOT_A_TOKEN: "same-token",
    DISCORD_BOT_B_TOKEN: "Bot same-token",
  }), /canais e bots distintos/);
});

test("only accepts a regular voice channel and checks the bot's permissions", async () => {
  const bot = { id: "bot" };
  const target = { guildId: "guild", channelId: "channel" };
  const permissions = new PermissionsBitField([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect]);
  const channel = {
    type: ChannelType.GuildStageVoice,
    guildId: target.guildId,
    permissionsFor(member) {
      assert.equal(member, bot);
      return permissions;
    },
  };
  const guild = {
    channels: { fetch: async (id) => id === target.channelId ? channel : null },
    members: { fetchMe: async () => bot },
  };
  const client = { guilds: { fetch: async () => guild } };
  await assert.rejects(resolveDiscordVoiceChannel(client, target), /canal de voz comum/);
  channel.type = ChannelType.GuildVoice;
  await assert.rejects(resolveDiscordVoiceChannel(client, target), /Permissões ausentes no canal: Falar/);
  permissions.add(PermissionFlagsBits.Speak);
  assert.deepEqual(await resolveDiscordVoiceChannel(client, target), { guild, channel });
});

test("join credentials are confined to an active room and to the microphone", async (t) => {
  const codeA = "fake-access-code-for-a-only";
  const livekit = { url: "ws://127.0.0.1:17880", key: "fake-key", secret: "fake-test-secret" };
  const handler = createHandler({
    rooms: { a: { accessCode: codeA }, b: { accessCode: "fake-access-code-for-b-only" } },
    livekit,
    activeRoom: (room) => room === "a" ? "active-room-a" : null,
  });
  const server = createServer(handler);
  t.after(() => server.close());
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  const join = (room, accessCode) => fetch(base + "/api/join", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ room, accessCode }),
  });
  assert.equal((await join("b", codeA)).status, 403);
  assert.equal((await join("b", "fake-access-code-for-b-only")).status, 503);
  const response = await join("a", codeA);
  assert.equal(response.status, 200);
  const { token, url } = await response.json();
  assert.equal(url, livekit.url);
  const jwt = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
  assert.equal(jwt.video.room, "active-room-a");
  assert.deepEqual(jwt.video.canPublishSources, ["microphone"]);
  assert.equal(jwt.video.canPublishData, false);
  assert.equal((await fetch(base + "/")).status, 200);
  assert.equal((await fetch(base + "/vendor/livekit-client.umd.js")).status, 200);
});

async function makeToken(room, identity) {
  const token = new AccessToken("devkey", "secret", { identity });
  token.addGrant({ room, roomJoin: true, canPublishSources: [TrackSource.MICROPHONE] });
  return token.toJwt();
}

function tone(frequency) {
  const data = Buffer.alloc(1920);
  for (let sample = 0; sample < 960; sample++) {
    data.writeInt16LE(Math.round(12000 * Math.sin(2 * Math.PI * frequency * sample / 48000)), sample * 2);
  }
  return data;
}

function peakFrequency(data) {
  let energy = 0;
  for (let sample = 0; sample < 960; sample++) energy += data.readInt16LE(sample * 2) ** 2;
  const peaks = [400, 600, 800, 1000].map((frequency) => {
    let sine = 0;
    let cosine = 0;
    for (let sample = 0; sample < 960; sample++) {
      const val = data.readInt16LE(sample * 2);
      const angle = 2 * Math.PI * frequency * sample / 48000;
      sine += val * Math.sin(angle);
      cosine += val * Math.cos(angle);
    }
    return { frequency, strength: Math.hypot(sine, cosine) };
  }).sort((a, b) => b.strength - a.strength);
  const correlation = peaks[0].strength / Math.sqrt(energy * 480);
  return peaks[0].strength > 800000 && correlation > 0.85 ? peaks[0].frequency : null;
}

test("two LiveKit rooms carry distinct audio in both directions and close independently", {
  skip: !process.env.TEST_LIVEKIT_URL,
  timeout: 60_000,
}, async (t) => {
  const url = process.env.TEST_LIVEKIT_URL;
  const setup = async (suffix, toDiscord, toAtlas) => {
    const room = "test-atlas-" + suffix + "-" + process.pid;
    const heard = { atlas: new Set(), discord: new Set() };
    const errors = [];
    const bridge = await connectBridge({
      discord: {},
      livekit: { url, token: await makeToken(room, "bridge") },
      connectLiveKit,
      connectDiscord: async ({ onPcm }) => {
        const packet = tone(toAtlas);
        const interval = setInterval(() => onPcm(packet, "discord-user"), 20);
        return {
          writePcm(data) {
            const frequency = peakFrequency(data);
            if (frequency) heard.discord.add(frequency);
          },
          close() { clearInterval(interval); },
        };
      },
      onFailure() { errors.push("bridge"); },
    });
    t.after(() => bridge.close());
    const client = await connectLiveKit({
      url,
      token: await makeToken(room, "atlas-player"),
      onPcm(data) {
        const frequency = peakFrequency(data);
        if (frequency) heard.atlas.add(frequency);
      },
      onFailure() { errors.push("client"); },
    });
    t.after(() => client.close());
    const packet = tone(toDiscord);
    const interval = setInterval(() => client.writePcm(packet), 20);
    t.after(() => clearInterval(interval));
    return { heard, errors, close: bridge.close };
  };

  const [a, b] = await Promise.all([setup("a", 400, 600), setup("b", 800, 1000)]);
  const deadline = Date.now() + 12000;
  while ([a, b].some(({ heard }) => !heard.atlas.size || !heard.discord.size) && Date.now() < deadline) {
    await delay(100);
  }
  assert.deepEqual(a.errors, []);
  assert.deepEqual(b.errors, []);
  assert.deepEqual([...a.heard.atlas], [600]);
  assert.deepEqual([...a.heard.discord], [400]);
  assert.deepEqual([...b.heard.atlas], [1000]);
  assert.deepEqual([...b.heard.discord], [800]);
  await a.close();
  b.heard.atlas.clear();
  b.heard.discord.clear();
  const last = Date.now() + 4000;
  while ((!b.heard.atlas.size || !b.heard.discord.size) && Date.now() < last) await delay(100);
  assert.deepEqual([...b.heard.atlas], [1000]);
  assert.deepEqual([...b.heard.discord], [800]);
});
