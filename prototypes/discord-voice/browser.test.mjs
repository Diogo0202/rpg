import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { mkdtemp, rm, rmdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { after, test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { AccessToken, TrackSource } from "livekit-server-sdk";
import { createHandler } from "./http.mjs";
import { connectLiveKit } from "./livekit-leg.mjs";

const modulePath = process.env.TEST_PLAYWRIGHT_MODULE;
const livekitUrl = process.env.TEST_LIVEKIT_URL;

if (livekitUrl && modulePath)
  after(async () => {
    await (await import("@livekit/rtc-node")).dispose();
  });

function pcmTone(frequency, amplitude = 12000) {
  const frame = Buffer.alloc(1920);
  for (let i = 0; i < 960; i++)
    frame.writeInt16LE(
      Math.round(amplitude * Math.sin((2 * Math.PI * frequency * i) / 48000)),
      i * 2,
    );
  return frame;
}

function wavTone(frequency, seconds = 12) {
  const samples = 48000 * seconds;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVE", 8);
  wav.write("fmt ", 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(48000, 24);
  wav.writeUInt32LE(96000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++)
    wav.writeInt16LE(
      Math.round(9000 * Math.sin((2 * Math.PI * frequency * i) / 48000)),
      44 + i * 2,
    );
  return wav;
}

function dominantFrequency(frame) {
  let energy = 0;
  for (let i = 0; i < 960; i++) energy += frame.readInt16LE(i * 2) ** 2;
  if (energy < 1e7) return null;
  const candidates = [400, 600, 800, 1000, 1200]
    .map((frequency) => {
      let sin = 0,
        cos = 0;
      for (let i = 0; i < 960; i++) {
        const value = frame.readInt16LE(i * 2),
          angle = (2 * Math.PI * frequency * i) / 48000;
        sin += value * Math.sin(angle);
        cos += value * Math.cos(angle);
      }
      return { frequency, strength: Math.hypot(sin, cos) };
    })
    .sort((a, b) => b.strength - a.strength);
  return candidates[0].strength > 400000 ? candidates[0].frequency : null;
}

async function accessToken(room, identity) {
  const token = new AccessToken("devkey", "secret", { identity, ttl: "5m" });
  token.addGrant({
    room,
    roomJoin: true,
    canPublish: true,
    canPublishSources: [TrackSource.MICROPHONE],
    canSubscribe: true,
  });
  return token.toJwt();
}

test(
  "Chromium joins the real page, carries microphone audio, isolates rooms, and keeps listening when muted",
  {
    skip: !livekitUrl || !modulePath,
    timeout: 90000,
  },
  async (t) => {
    const playwright = await import(pathToFileURL(modulePath).href);
    const { chromium } = playwright;
    let browser;
    const temp = await mkdtemp(join(tmpdir(), "atlas-voice-browser-"));
    const wav = join(temp, "fake-mic.wav");
    const rooms = {
      a: "atlas-browser-a-" + process.pid,
      b: "atlas-browser-b-" + process.pid,
    };
    const codes = {
      a: "browser-test-room-a-0123456789abcdef",
      b: "browser-test-room-b-0123456789abcdef",
    };
    const handler = createHandler({
      rooms: { a: { accessCode: codes.a }, b: { accessCode: codes.b } },
      livekit: { url: livekitUrl, key: "devkey", secret: "secret" },
      activeRoom: (key) => rooms[key],
    });
    const server = createServer(handler);
    const simulated = [];
    const simulatorErrors = [];
    let pageA, pageB;
    t.after(async () => {
      await Promise.allSettled([
        pageA?.context().close(),
        pageB?.context().close(),
        browser?.close(),
      ]);
      await Promise.allSettled(
        simulated.map(({ close, timer }) => {
          clearInterval(timer);
          return close();
        }),
      );
      await new Promise((resolve) => server.close(resolve));
      await rm(wav, { force: true });
      await rmdir(temp);
    });
    await writeFile(wav, wavTone(400));
    server.listen(0, "127.0.0.1");
    await once(server, "listening");

    for (const [key, frequency] of [
      ["a", 600],
      ["b", 1000],
    ]) {
      const received = new Set();
      const client = await connectLiveKit({
        url: livekitUrl,
        token: await accessToken(rooms[key], "discord-sim-" + key),
        onPcm(frame) {
          const found = dominantFrequency(frame);
          if (found) received.add(found);
        },
        onFailure: (error) => simulatorErrors.push(error),
      });
      const pcm = pcmTone(frequency);
      const timer = setInterval(() => client.writePcm(pcm), 20);
      simulated.push({ close: client.close, timer, received });
    }

    browser = await chromium.launch({
      headless: true,
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
        `--use-file-for-fake-audio-capture=${wav}`,
        "--autoplay-policy=no-user-gesture-required",
      ],
    });
    const openRoom = async (key) => {
      const context = await browser.newContext({ permissions: ["microphone"] });
      const page = await context.newPage();
      await page.addInitScript(() => {
        window.__audioState = {
          subscribed: 0,
          peak: 0,
          activeSamples: 0,
          roomTones: { a: 0, b: 0 },
          attached: 0,
          context: "missing",
        };
        const inspect = (element) => {
          if (element.tagName !== "AUDIO" || element.dataset.inspected) return;
          element.dataset.inspected = "1";
          window.__audioState.attached++;
          try {
            const ctx = new AudioContext();
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 4096;
            if (!element.srcObject) return;
            ctx.createMediaStreamSource(element.srcObject).connect(analyser);
            window.__audioState.context = ctx.state;
            const bins = new Uint8Array(analyser.frequencyBinCount);
            const sample = () => {
              analyser.getByteFrequencyData(bins);
              let peak = 0,
                value = 0;
              for (let i = 0; i < bins.length; i++)
                if (bins[i] > value) {
                  value = bins[i];
                  peak = (i * ctx.sampleRate) / analyser.fftSize;
                }
              window.__audioState.context = ctx.state;
              if (value > 8) {
                window.__audioState.peak = peak;
                window.__audioState.activeSamples++;
                if (peak > 570 && peak < 630) window.__audioState.roomTones.a++;
                if (peak > 970 && peak < 1030)
                  window.__audioState.roomTones.b++;
              }
              requestAnimationFrame(sample);
            };
            void ctx.resume();
            sample();
          } catch {}
        };
        new MutationObserver((records) =>
          records.forEach((record) => record.addedNodes.forEach(inspect)),
        ).observe(document, { childList: true, subtree: true });
      });
      await page.goto(`http://127.0.0.1:${server.address().port}/`);
      await page.evaluate(() => {
        const roomEvent = window.LivekitClient.RoomEvent;
        const originalRoom = window.LivekitClient.Room;
        const wrapped = function (...args) {
          const room = new originalRoom(...args);
          room.on(
            roomEvent.TrackSubscribed,
            () => window.__audioState.subscribed++,
          );
          return room;
        };
        Object.assign(wrapped, originalRoom);
        window.LivekitClient.Room = wrapped;
      });
      await page
        .locator(`input[name="room"][value="${key}"]`)
        .locator("xpath=..")
        .click();
      await page.locator("#access-code").fill(codes[key]);
      await page.locator("#join-button").click();
      await page.locator("#controls:not([hidden])").waitFor({ timeout: 20000 });
      return { context, page };
    };

    t.diagnostic("LiveKit simulators and local /api/join server ready");
    ({ page: pageA } = await openRoom("a"));
    t.diagnostic("Chromium connected to room A");
    ({ page: pageB } = await openRoom("b"));
    t.diagnostic("Chromium connected to room B");
    const waitFor = async (
      page,
      predicate,
      description,
      timeout = 22000,
      argument = null,
    ) => {
      await page
        .waitForFunction(predicate, argument, { timeout })
        .catch(async (error) => {
          const state = await page.evaluate(() => ({
            ...window.__audioState,
            audio: [...document.querySelectorAll("audio")].map((el) => ({
              paused: el.paused,
              currentTime: el.currentTime,
              readyState: el.readyState,
              muted: el.muted,
              tracks: el.srcObject?.getAudioTracks().map((track) => ({
                readyState: track.readyState,
                enabled: track.enabled,
                muted: track.muted,
              })),
            })),
          }));
          throw new Error(
            `${description}; estado observado ${JSON.stringify(state)}; ${error.message}`,
          );
        });
    };
    await waitFor(
      pageA,
      () =>
        window.__audioState.subscribed > 0 &&
        window.__audioState.roomTones.a > 30,
      "A não recebeu áudio decodificado de 600 Hz",
    );
    await waitFor(
      pageB,
      () =>
        window.__audioState.subscribed > 0 &&
        window.__audioState.roomTones.b > 30,
      "B não recebeu áudio decodificado de 1000 Hz",
    );

    await pageA.locator("#mic-button").click();
    await pageA
      .waitForFunction(
        () =>
          document.querySelector("#mic-button").getAttribute("aria-pressed") ===
          "true",
        null,
        { timeout: 12000 },
      )
      .catch(async () => {
        throw new Error(
          `A página recusou o microfone: ${await pageA.locator("#status").textContent()} ${await pageA.locator("#mic-help").textContent()}`,
        );
      });
    await delay(2500);
    assert(
      simulated[0].received.has(400),
      `Discord simulado de A não recebeu o microfone Chromium; frequências ${[...simulated[0].received]}`,
    );
    assert(
      !simulated[1].received.has(400),
      `Áudio do microfone A vazou para B: ${[...simulated[1].received]}`,
    );

    await pageA.locator("#mic-button").click();
    await pageA.locator('#mic-button[aria-pressed="false"]').waitFor();
    await delay(800);
    simulated[0].received.clear();
    const playbackAfterMute = await pageA.evaluate(() => ({
      samples: window.__audioState.roomTones.a,
      time: document.querySelector("audio")?.currentTime,
    }));
    await delay(1800);
    await waitFor(
      pageA,
      (before) => {
        const audio = document.querySelector("audio");
        return (
          window.__audioState.roomTones.a > before.samples + 30 &&
          audio &&
          !audio.paused &&
          !audio.muted &&
          audio.volume > 0 &&
          audio.currentTime > before.time + 0.5
        );
      },
      "A parou de receber novos quadros depois de desligar o microfone",
      22000,
      playbackAfterMute,
    );
    assert.deepEqual(
      [...simulated[0].received],
      [],
      "Microfone continuou transmitindo depois de desligado",
    );
    assert.deepEqual(
      simulatorErrors,
      [],
      "Um participante simulado perdeu a conexão",
    );
    assert.equal(
      await pageA.evaluate(() => window.__audioState.roomTones.b),
      0,
    );
    assert.equal(
      await pageB.evaluate(() => window.__audioState.roomTones.a),
      0,
    );
    assert(
      !simulated[1].received.has(400),
      "Áudio do microfone A vazou para B",
    );
  },
);
