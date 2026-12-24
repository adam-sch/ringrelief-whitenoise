import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// jsdom has no modal dialogs and no scrolling. These stand-ins cover what the app uses.
// Browsers send `close` a moment later; sending it at once keeps the tests simple.
// Tests that run in the node environment have no elements at all.
if (typeof HTMLDialogElement !== "undefined") {
  HTMLDialogElement.prototype.showModal ??= function showModal() {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function close() {
    if (!this.hasAttribute("open")) return;
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
  Element.prototype.scrollIntoView ??= function scrollIntoView() {};
  // jsdom draws nothing: without this it logs an error for every canvas.
  HTMLCanvasElement.prototype.getContext = () => null;
  // It has no Web Animations either, so tests run as if reduced motion were asked for:
  // every glide arrives at once.
  window.matchMedia = (query) => ({ matches: query.includes("reduced-motion"), media: query });
}

afterEach(() => {
  cleanup();
  // Tests that run in the node environment have no localStorage.
  globalThis.localStorage?.clear();
});
