import { fireEvent, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { useKeysInUse } from "./use-keys-in-use";

it("marks the page after a key, until the next touch", () => {
  const { dataset } = document.documentElement;
  const { unmount } = renderHook(() => useKeysInUse());
  expect(dataset.keys).toBeUndefined();

  fireEvent.keyDown(window, { key: "Tab" });
  expect(dataset.keys).toBe("");
  fireEvent.pointerDown(window);
  expect(dataset.keys).toBeUndefined();

  fireEvent.keyDown(window, { key: "Tab" });
  unmount();
  expect(dataset.keys).toBeUndefined();
});
