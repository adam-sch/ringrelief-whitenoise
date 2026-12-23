import { describe, expect, it } from "vitest";
import { createSafeStorage, readJson, writeJson } from "./safe-storage";

describe("safe storage", () => {
  it("reads and writes the real storage", () => {
    const storage = createSafeStorage();
    expect(writeJson(storage, "k", { a: 1 })).toBe(true);
    expect(localStorage.getItem("k")).toBe('{"a":1}');
    expect(readJson(storage, "k")).toEqual({ a: 1 });
  });

  it("keeps values in memory, and says so, when even reaching storage throws", () => {
    const storage = createSafeStorage(() => {
      throw new Error("blocked");
    });
    expect(readJson(storage, "k")).toBeNull();
    expect(writeJson(storage, "k", [1])).toBe(false);
    expect(readJson(storage, "k")).toEqual([1]);
  });

  it("drops a value it could not write once another tab has written", () => {
    let full = true;
    const data = new Map([["k", '"old"']]);
    const storage = createSafeStorage(() => ({
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, text) => {
        if (full) throw new Error("full");
        data.set(key, text);
      },
    }));
    expect(writeJson(storage, "k", "mine")).toBe(false);
    expect(readJson(storage, "k")).toBe("mine");

    data.set("k", '"theirs"');
    expect(readJson(storage, "k")).toBe("theirs");

    full = false;
    expect(writeJson(storage, "k", "mine again")).toBe(true);
    expect(readJson(storage, "k")).toBe("mine again");
  });
});
