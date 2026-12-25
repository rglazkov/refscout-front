// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useLogoLeavesMode } from "@/features/buffer/use-logo-leaves-mode";
import { type WorkspaceMode, useBufferStore, useJobStore, useUiStore } from "@/stores";

/**
 * Scout and the comparison are modes of the start page, so the logo links to
 * the address the person is already on. The page prevents the default of every
 * link the way the router does, because the listener has to live with that.
 */
const LINKS = `
  <a href="/"><svg data-testid="logo"></svg></a>
  <a href="/#faq" data-testid="hash">Questions</a>
  <a href="/pricing/" data-testid="other-page">Pricing</a>
  <a href="/" target="_blank" data-testid="new-tab">New tab</a>
  <a href="https://example.org/" data-testid="other-site">Elsewhere</a>
`;

const router = (event: Event) => event.preventDefault();
const scrollTo = vi.fn();

function Screen() {
  const open = useUiStore((state) => state.mode !== "buffer");
  useLogoLeavesMode(open, leave);
  return null;
}
const leave = () => useUiStore.getState().setMode("buffer");

const mode = () => useUiStore.getState().mode;
const enter = (next: WorkspaceMode) => act(() => useUiStore.getState().setMode(next));

beforeEach(() => {
  scrollTo.mockClear();
  vi.stubGlobal("scrollTo", scrollTo);
  document.addEventListener("click", router);
  act(() => useUiStore.getState().setMode("buffer"));
  render(<Screen />);
  document.body.insertAdjacentHTML("beforeend", LINKS);
});
afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  document.removeEventListener("click", router);
  vi.unstubAllGlobals();
});

describe("the logo while a mode is open", () => {
  it.each(["scout", "diff"] as const)("leads out of %s, to the top", (from) => {
    enter(from);
    fireEvent.click(screen.getByTestId("logo"));
    expect(mode()).toBe("buffer");
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it("leaves the documents and the check as they were", () => {
    enter("scout");
    const { items } = useBufferStore.getState();
    const { job, earlier } = useJobStore.getState();
    fireEvent.click(screen.getByTestId("logo"));
    expect(useBufferStore.getState().items).toBe(items);
    expect(useJobStore.getState().job).toBe(job);
    expect(useJobStore.getState().earlier).toBe(earlier);
  });

  it.each(["ctrlKey", "metaKey", "shiftKey", "altKey"])(
    "leaves a press with %s to the browser",
    (key) => {
      enter("scout");
      fireEvent.click(screen.getByTestId("logo"), { [key]: true });
      expect(mode()).toBe("scout");
    },
  );

  it.each(["hash", "other-page", "new-tab", "other-site"])(
    "is not confused with a link that leads elsewhere: %s",
    (link) => {
      enter("diff");
      fireEvent.click(screen.getByTestId(link));
      expect(mode()).toBe("diff");
    },
  );

  it("is not listened to on the start screen", () => {
    fireEvent.click(screen.getByTestId("logo"));
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
