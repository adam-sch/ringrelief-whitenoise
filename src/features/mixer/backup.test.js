import { describe, expect, it } from "vitest";
import { backupFileName, createBackup, mergeMixes, parseBackup } from "./backup";

const mix = (volume) => ({ masterVolume: volume, sounds: { gone: { enabled: true } } });
const data = {
  mixer: mix(0.1),
  mixes: [{ name: "Night", mix: mix(0.2) }],
  stars: { gone: true, tone: false },
};
/** A backup file with some of its fields changed. */
const fileWith = (changes) => JSON.stringify({ ...JSON.parse(createBackup(data)), ...changes });

describe("backup files", () => {
  it("round-trips, sounds it doesn't know included", () => {
    expect(JSON.parse(createBackup(data))).toEqual({ app: "ringrelief", version: 1, ...data });
    expect(parseBackup(createBackup(data))).toEqual({ ...data, skipped: 0 });
  });

  it("is named after the day", () => {
    expect(backupFileName(new Date(2026, 0, 5))).toBe("ringrelief-backup-2026-01-05.json");
  });

  it("refuses files that aren't usable backups, saying why", () => {
    for (const text of ["", "not json", "null", "[]", "{}", fileWith({ app: "other" })]) {
      expect(() => parseBackup(text)).toThrow("not a ringrelief backup");
    }
    expect(() => parseBackup(fileWith({ version: 2 }))).toThrow("newer version");
    for (const changes of [
      { version: "1" },
      { mixer: null },
      { mixes: {} },
      { stars: null },
      { stars: "tone" },
    ]) {
      expect(() => parseBackup(fileWith(changes))).toThrow("damaged");
    }
  });

  it("leaves out damaged mixes and stars", () => {
    const { mixes, stars, skipped } = parseBackup(
      fileWith({
        mixes: [{ name: "Night", mix: null }, { name: " ", mix: mix(1) }, null, ...data.mixes],
        stars: { tone: "yes", "pink-noise": true },
      }),
    );
    expect(mixes).toEqual(data.mixes);
    expect(skipped).toBe(3);
    expect(stars).toEqual({ "pink-noise": true });
  });

  it("merges mixes by name; the restored one wins", () => {
    const current = [
      { name: "night", mix: mix(0.9) },
      { name: "Focus", mix: mix(0.8) },
    ];
    expect(mergeMixes(current, [...data.mixes, { name: "Rain", mix: mix(0.3) }])).toEqual({
      mixes: [
        { name: "Night", mix: mix(0.2) },
        { name: "Focus", mix: mix(0.8) },
        { name: "Rain", mix: mix(0.3) },
      ],
      added: 1,
      replaced: 1,
    });
  });
});
