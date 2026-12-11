import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Credits from "./Credits";

const rain = {
  id: "rain",
  label: "Rain",
  kind: "recording",
  url: "/sounds/rain.ogg",
  credit: {
    title: "Rain on a roof",
    author: "someone",
    url: "https://freesound.org/s/1/",
    license: "CC-BY-4.0",
  },
};

describe("Credits", () => {
  it("credits each recording with a link to its source and license", () => {
    render(<Credits sounds={[rain]} />);

    expect(screen.getByRole("heading", { name: "Sound credits" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "“Rain on a roof”" })).toHaveAttribute(
      "href",
      "https://freesound.org/s/1/",
    );
    expect(screen.getByRole("link", { name: "CC BY 4.0" })).toHaveAttribute(
      "href",
      "https://creativecommons.org/licenses/by/4.0/",
    );
  });

  it("renders nothing when there are no recordings", () => {
    const { container } = render(
      <Credits sounds={[{ id: "tone", label: "Tone", kind: "tone" }]} />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
