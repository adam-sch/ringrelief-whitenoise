import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MoonLogo } from "./MoonLogo";

describe("MoonLogo", () => {
  it("is hidden from screen readers when decorative", () => {
    const { container } = render(<MoonLogo />);
    expect(screen.queryByRole("img")).toBeNull();
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("is a named image when given a title", () => {
    render(<MoonLogo title="ringrelief" size={64} />);
    const logo = screen.getByRole("img", { name: "ringrelief" });
    expect(logo).toHaveAttribute("width", "64");
  });
});
