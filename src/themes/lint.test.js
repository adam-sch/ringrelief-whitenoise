// @vitest-environment node
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const eslint = new ESLint();
async function problems(code, filePath = "src/themes/lantern/scene.js") {
  const [{ messages }] = await eslint.lintText(code, { filePath });
  return messages.map((message) => message.ruleId);
}
const RULE = "themes/only-draws";

describe("lint for themes", { timeout: 30_000 }, () => {
  it("keeps a theme away from the sound, the storage and the page", async () => {
    for (const code of [
      'import { SOUNDS } from "@/data/sounds";\nexport const all = SOUNDS;',
      'import { createEngine } from "../../lib/audio/engine";\nexport const e = createEngine;',
      'export * from "../../features/mixer/safe-storage";',
      'import { useState } from "react";\nexport const a = useState;',
      'export const later = () => import("../water/scene");',
      'export const a = () => document.querySelector("audio").pause();',
      "export const a = () => window.localStorage;",
      "export const a = () => localStorage.clear();",
      "export const a = () => globalThis;",
      "export const a = () => setTimeout(() => {}, 1);",
      "export const a = () => new Audio();",
      "export const a = () => Date.now();",
      "export const a = (g) => g.canvas.remove();",
      'export const a = (g) => g["canvas"];',
      "export const a = () => Math.random();",
    ]) {
      expect(await problems(code), code).toContain(RULE);
    }
  });

  it("allows what a scene needs, and leaves other files alone", async () => {
    const scene =
      'import { hash } from "../kit/math";\n' +
      "export const scene = (kit) => ({ kit, at: new Map([[Math.sin(1), hash(1)]]), n: Infinity });";
    expect(await problems(scene)).toEqual([]);
    expect(await problems("export const a = () => document.title;", "src/lib/other.js")).toEqual(
      [],
    );
  });
});
