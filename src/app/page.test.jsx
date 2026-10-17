import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import HomePage from "./page";

// The mixer is client-only and covered by its own tests.
vi.mock("@/features/mixer/ClientMixer", () => ({ default: () => null }));

describe("HomePage", () => {
  it("renders the app name as the main heading", () => {
    render(<HomePage />);

    expect(screen.getByRole("heading", { level: 1, name: "ringrelief" })).toBeInTheDocument();
  });
});
