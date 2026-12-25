import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { fakeBind } from "../testing/fake-bind";
import { MasterPanel } from "./MasterPanel";
import { Notices } from "./Notices";

const nothing = {
  error: null,
  onDismiss: () => {},
  sharedLink: null,
  onAcceptShared: () => {},
  onDismissShared: () => {},
  recent: null,
  onUndo: () => {},
  savingFailed: false,
};

describe("Notices", () => {
  it("takes no room when there is nothing to say", () => {
    const { container } = render(<Notices {...nothing} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("offers to try again only when that can help", async () => {
    const user = userEvent.setup();
    const onReload = vi.fn();
    const onDismiss = vi.fn();
    const { rerender } = render(
      <Notices {...nothing} error="It failed." onReload={onReload} onDismiss={onDismiss} />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("It failed.");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(onReload).toHaveBeenCalledOnce();
    expect(onDismiss).toHaveBeenCalledOnce();
    rerender(<Notices {...nothing} error="It failed." />);
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("offers a shared mix, or says that it can't be read", async () => {
    const user = userEvent.setup();
    const onAcceptShared = vi.fn();
    const { rerender } = render(
      <Notices {...nothing} sharedLink={{ mix: {} }} onAcceptShared={onAcceptShared} />,
    );
    const shared = within(screen.getByRole("region", { name: "Shared mix" }));
    await user.click(shared.getByRole("button", { name: "Load it" }));
    expect(onAcceptShared).toHaveBeenCalled();
    expect(shared.getByRole("button", { name: "Not now" })).toBeInTheDocument();
    rerender(<Notices {...nothing} sharedLink={{ mix: null }} />);
    expect(shared.queryByRole("button", { name: "Load it" })).toBeNull();
    expect(shared.getByText(/could not be read/)).toBeInTheDocument();
  });
});

describe("MasterPanel", () => {
  it("sets the volume now as the maximum, and removes it", async () => {
    const user = userEvent.setup();
    const props = { open: true, onClose: () => {}, onSet: vi.fn(), onRemove: vi.fn() };
    const balance = fakeBind("master", "balance");
    const { rerender } = render(
      <MasterPanel {...props} balance={balance} cap={null} volume={0.4} />,
    );
    await user.click(screen.getByRole("button", { name: "Set 40% as maximum volume" }));
    expect(props.onSet).toHaveBeenCalled();
    rerender(<MasterPanel {...props} balance={balance} cap={0.4} volume={0.3} />);
    await user.click(screen.getByRole("button", { name: "Remove maximum" }));
    expect(props.onRemove).toHaveBeenCalled();
    rerender(<MasterPanel {...props} balance={balance} cap={null} volume={0} />);
    expect(screen.getByRole("button", { name: /as maximum volume/ })).toBeDisabled();
  });
});
