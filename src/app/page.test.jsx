import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import HomePage from "./page";

const mainHeading = () => screen.getByRole("heading", { level: 1, name: "ringrelief" });

describe("HomePage", () => {
  // The mixer renders in the browser only, so the name has to be there before it as well.
  it("renders the app name as the main heading, before and after the mixer arrives", async () => {
    render(<HomePage />);
    expect(mainHeading()).toBeInTheDocument();

    await waitFor(() => expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument(), {
      timeout: 5000,
    });
    expect(mainHeading()).toBeInTheDocument();
  });
});
