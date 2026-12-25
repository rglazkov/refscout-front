// @vitest-environment jsdom
import type * as React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LaunchRow } from "@/features/job/launch-row";
import { type BufferItem, defaultOptions, type Entitlements } from "@/lib/domain";
import { useBufferStore, useEntitlementsStore } from "@/stores";

import messages from "../messages/en.json";

/**
 * The run button when nothing can run. It was drawn exactly like the one that
 * works and answered a press with silence until the reason appeared below it;
 * a person read that as a broken page. It now looks off, and the reason - the
 * one thing to do about it - stands beside it before anything is pressed.
 */
afterEach(cleanup);

const ANONYMOUS: Entitlements = {
  role: "anonymous",
  access: false,
  modules: {
    bibcheck: { allowed: true },
    glossary: { allowed: true },
    presubmit: { allowed: false, lockReason: "requires-account" },
    cite: { allowed: false, lockReason: "requires-account" },
  },
};

function itemWith(checks: BufferItem["checks"], readable = true): BufferItem {
  return {
    id: "doc-1",
    origin: "file",
    name: "paper.pdf",
    rawName: "paper.pdf",
    sourceSize: 40,
    sourceFormat: "pdf",
    detected: "text",
    checks,
    checksTouched: true,
    role: "manuscript",
    companions: {},
    options: defaultOptions,
    extract: {
      state: readable ? "ready" : "failed",
      chars: readable ? 40 : 0,
      words: readable ? 6 : 0,
      edited: false,
      sha256: "0".repeat(64),
    },
    localFindings: [],
  };
}

function launch(items: readonly BufferItem[], onRun = vi.fn()) {
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <LaunchRow items={items} pending={false} failure={null} onRun={onRun} />
    </NextIntlClientProvider>,
  );
  return onRun;
}

beforeEach(() => {
  useEntitlementsStore.getState().set(ANONYMOUS);
  useBufferStore.setState({ items: [] });
});

describe("a run button that cannot run", () => {
  it("looks off and says why before it is pressed", () => {
    launch([itemWith([])]);
    const button = screen.getByRole("button", { name: /Run the check/ });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(button.className).toContain("cursor-not-allowed");
    expect(button.className).toMatch(/opacity-\d+/);
    expect(screen.getByTestId("run-blocked").textContent).toBe(
      messages.job.blocked.noChecks,
    );
    // The count of what will be sent gives way to the reason: "0 documents"
    // beside a dead button explains nothing.
    expect(screen.queryByTestId("launch-line")).toBeNull();
  });

  it("stays a real button: reachable, and a press repeats the reason aloud", () => {
    const onRun = launch([itemWith([])]);
    const button = screen.getByRole("button", { name: /Run the check/ });
    expect(button.hasAttribute("disabled")).toBe(false);
    fireEvent.click(button);
    expect(onRun).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toBe(messages.job.blocked.noChecks);
  });

  it("names the free check when only locked checks are ticked", () => {
    launch([itemWith(["presubmit", "cite"])]);
    expect(screen.getByTestId("run-blocked").textContent).toBe(
      messages.job.blocked.locked,
    );
  });

  it("says so when no text could be read at all", () => {
    launch([itemWith(["bibcheck"], false)]);
    expect(screen.getByTestId("run-blocked").textContent).toBe(
      messages.job.blocked.noText,
    );
  });
});

describe("a run button that can run", () => {
  it("looks and works like one", () => {
    const onRun = launch([itemWith(["bibcheck"])]);
    const button = screen.getByTestId("run");
    expect(button.getAttribute("aria-disabled")).toBeNull();
    expect(button.className).not.toContain("cursor-not-allowed");
    expect(screen.queryByTestId("run-blocked")).toBeNull();
    expect(screen.getByTestId("launch-line")).toBeDefined();
    fireEvent.click(button);
    expect(onRun).toHaveBeenCalledTimes(1);
  });
});
