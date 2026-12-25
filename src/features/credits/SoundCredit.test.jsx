import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SoundCredit } from "./SoundCredit";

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

describe("SoundCredit", () => {
  it("credits a recording with a link to its source and license", () => {
    render(<SoundCredit sound={rain} />);

    expect(screen.getByRole("link", { name: "“Rain on a roof”" })).toHaveAttribute(
      "href",
      "https://freesound.org/s/1/",
    );
    expect(screen.getByRole("link", { name: "CC BY 4.0" })).toHaveAttribute(
      "href",
      "https://creativecommons.org/licenses/by/4.0/",
    );
    expect(screen.getByText(/by someone.*Trimmed, crossfaded/)).toBeInTheDocument();
  });

  it("renders nothing for a sound the app generates", () => {
    const { container } = render(
      <SoundCredit sound={{ id: "tone", label: "Tone", kind: "tone" }} />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
