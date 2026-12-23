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

  it("copies damaged text aside once, before the first write that replaces it", () => {
    const storage = createSafeStorage();
    localStorage.setItem("k", '[{"name":"Nig');
    expect(readJson(storage, "k")).toBeNull();
    expect(localStorage.getItem("k:damaged")).toBeNull(); // reading changes nothing

    writeJson(storage, "k", ["new"]);
    writeJson(storage, "k", ["newer"]);
    expect(localStorage.getItem("k")).toBe('["newer"]');
    expect(localStorage.getItem("k:damaged")).toBe('[{"name":"Nig');
  });

  it("treats the wrong kind of value as damaged, but not an empty or a good one", () => {
    const storage = createSafeStorage();
    for (const [key, text] of Object.entries({ wrong: '{"a":1}', empty: "", good: "[1]" })) {
      localStorage.setItem(key, text);
      writeJson(storage, key, []);
    }
    expect(localStorage.getItem("wrong:damaged")).toBe('{"a":1}');
    expect(localStorage.getItem("empty:damaged")).toBeNull();
    expect(localStorage.getItem("good:damaged")).toBeNull();
  });

  it("leaves damaged text alone when there is no room for the copy", () => {
    const data = new Map([["k", "{broken"]]);
    const storage = createSafeStorage(() => ({
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, text) => {
        if (key.endsWith(":damaged")) throw new Error("full");
        data.set(key, text);
      },
    }));
    expect(writeJson(storage, "k", { a: 1 })).toBe(false);
    expect(data.get("k")).toBe("{broken");
    expect(readJson(storage, "k")).toEqual({ a: 1 }); // kept for the visit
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
