/**
 * How loud can it get? Renders loops through the same last stage as the app (limiter.js) at
 * full volume, offline in Chromium, and prints peak, average and the steepest rise.
 *
 *   PLAYWRIGHT_BROWSERS_PATH=… node tools/audit/loudest.mjs [address of a running app]
 *
 * dBFS: 0 is the most a phone can be told to play. What reaches the ear depends on the phone's
 * own volume and on the headphones, which no web page can know.
 */
import { readdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const app = process.argv[2] ?? "http://localhost:3300/";
// As in src/lib/audio/constants.js.
const LIMITER = { threshold: -3, knee: 0, ratio: 20, attack: 0.003, release: 0.25 };
const TRIM_DB = -0.6 * 2.85;
const loops = readdirSync("public/sounds");

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(app);

/** @param {string[]} names of loops that play together @param {number} gain of each */
const render = (names, gain) =>
  page.evaluate(
    async ([files, level, limiter, trimDb]) => {
      const RATE = 48_000;
      const SECONDS = 60;
      const context = new OfflineAudioContext(2, RATE * SECONDS, RATE);
      const compressor = context.createDynamicsCompressor();
      for (const [name, value] of Object.entries(limiter)) compressor[name].value = value;
      const trim = context.createGain();
      trim.gain.value = 10 ** (trimDb / 20);
      compressor.connect(trim).connect(context.destination);
      for (const file of files) {
        const data = await (await fetch(`/sounds/${file}`)).arrayBuffer();
        const source = context.createBufferSource();
        source.buffer = await context.decodeAudioData(data);
        source.loop = true;
        const volume = context.createGain();
        volume.gain.value = level;
        source.connect(volume).connect(compressor);
        source.start();
      }
      const out = await context.startRendering();
      const [left, right] = [out.getChannelData(0), out.getChannelData(1)];
      const block = RATE / 10;
      let peak = 0;
      let total = 0;
      const levels = [];
      for (let from = 0; from + block <= left.length; from += block) {
        let sum = 0;
        for (let i = from; i < from + block; i++) {
          peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
          sum += (left[i] ** 2 + right[i] ** 2) / 2;
        }
        total += sum;
        levels.push(10 * Math.log10(sum / block + 1e-12));
      }
      // How far 0.3 s can rise above the 3 s before it: what startles a sleeper.
      let rise = 0;
      for (let i = 31; i + 3 <= levels.length; i++) {
        const now = (levels[i] + levels[i + 1] + levels[i + 2]) / 3;
        const before = levels.slice(i - 30, i).reduce((a, b) => a + b) / 30;
        rise = Math.max(rise, now - before);
      }
      return {
        peak: 20 * Math.log10(peak),
        average: 10 * Math.log10(total / left.length),
        rise,
      };
    },
    [names, gain, LIMITER, TRIM_DB],
  );

const rows = [];
for (const file of loops) rows.push({ file, ...(await render([file], 1)) });
const one = (value) => value.toFixed(1).padStart(6);
const print = ({ file, peak, average, rise }) =>
  console.log(
    `${file.padEnd(36)} peak ${one(peak)}  average ${one(average)}  rise ${one(rise)} dB`,
  );
rows.sort((a, b) => b.rise - a.rise);
console.log("Largest sudden rises, each loop alone at full volume (dBFS):");
rows.slice(0, 15).forEach(print);
console.log("Loudest and quietest loop on average:");
rows.sort((a, b) => b.average - a.average);
[rows[0], rows.at(-1)].forEach(print);
console.log("Twelve at once, all at full volume:");
const twelve = rows.slice(0, 12).map(({ file }) => file);
print({ file: "the twelve loudest", ...(await render(twelve, 1)) });
await browser.close();
