// @vitest-environment node
import { describe, expect, it } from "vitest";
import { hashFiles } from "../../tools/file-versions.mjs";
import { versionedUrl } from "./file-versions";
import versions from "./file-versions.json";
import { SOUNDS } from "./sounds";

describe("file versions", () => {
  it("match the files in public/ (run `pnpm versions` if this fails)", () => {
    expect(versions).toEqual(hashFiles());
  });

  it("are part of every recording's address", () => {
    const recordings = SOUNDS.filter((sound) => sound.kind === "recording");
    expect(recordings.length).toBeGreaterThan(0);
    for (const { url } of recordings) {
      expect(url).toMatch(/^\/sounds\/[^?]+\.ogg\?v=[0-9a-f]{10}$/);
    }
  });

  it("leaves an unknown path alone", () => {
    expect(versionedUrl("/icon.svg")).toBe("/icon.svg");
  });
});
