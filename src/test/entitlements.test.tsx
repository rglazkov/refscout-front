// @vitest-environment jsdom
import type * as React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { LaunchRow } from "@/features/job/launch-row";
import { AccessDialog } from "@/features/plan/access-dialog";
import {
  type BufferItem,
  type Entitlements,
  defaultOptions,
  moduleIds,
} from "@/lib/domain";
import {
  capabilities,
  isPaidModule,
  lockActionFor,
  paidModules,
  planPrice,
} from "@/lib/entitlements";
import { useEntitlementsStore, useUiStore } from "@/stores";

import messages from "../messages/en.json";

/**
 * One table of rights, held to by three places.
 *
 * The pricing page, the lock on a check and the window the lock opens all say
 * where the paid boundary runs. The disagreement between them is found by
 * whoever is paying - so each of the three is checked here against the table
 * rather than against a list repeated in the test.
 */
afterEach(cleanup);

function open(access: boolean): Entitlements {
  return {
    role: "paid",
    access,
    modules: Object.fromEntries(
      moduleIds.map((id) => [id, { allowed: true }]),
    ) as Entitlements["modules"],
  };
}

function itemWith(checks: BufferItem["checks"]): BufferItem {
  return {
    id: "doc-1",
    origin: "file",
    name: "thesis.tex",
    rawName: "thesis.tex",
    sourceSize: 40,
    sourceFormat: "tex",
    detected: "latex",
    checks,
    checksTouched: true,
    role: "manuscript",
    companions: {},
    options: defaultOptions,
    extract: {
      state: "ready",
      chars: 40,
      words: 6,
      edited: false,
      sha256: "0".repeat(64),
    },
    localFindings: [],
  };
}

function show(ui: React.ReactNode) {
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      {ui}
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  useEntitlementsStore.getState().clear();
  useUiStore.getState().closePaywall();
});

describe("the pricing page", () => {
  it("promises to keep free exactly the checks the table calls free", () => {
    // The page names more than the checks - a part of one, the public server -
    // so what is compared is the checks themselves: a check that moves tiers
    // without its line moving fails here, in either direction.
    const promised = Object.keys(messages.pricing.free.items);
    for (const { id, tier } of capabilities) {
      if (!(id in messages.capabilities)) continue;
      expect([id, promised.includes(id)]).toEqual([id, tier === "free"]);
    }
  });

  it("takes the price from the table rather than from the wording", () => {
    // A figure typed into a sentence is a second price, and the one a crawler
    // is given would go on quoting it after the real one changed.
    expect(typeof planPrice.amount).toBe("number");
    expect(JSON.stringify(messages.pricing)).not.toMatch(/[$€£]\s?\d/);
  });

  it("keeps the home page's promise that every reference check is free", () => {
    // The block at the foot of the home page says so in a sentence, and the
    // sentence is only true while the table puts the reference check on the
    // free side. The day it moves, this fails before the page goes on saying it.
    expect(isPaidModule("bibcheck")).toBe(false);
    expect(messages.workspace.pricingTeaser.title).toContain("free");
  });
});

describe("the launch row", () => {
  it("shows the access line for exactly the checks the table calls paid", () => {
    // Every module, against the table - so a list of paid modules written out
    // again inside the row would disagree with the table the moment one of them
    // moved, and would disagree here first.
    for (const check of moduleIds) {
      useEntitlementsStore.getState().set(open(true));
      show(
        <LaunchRow
          items={[itemWith([check])]}
          pending={false}
          failure={null}
          onRun={() => {}}
        />,
      );
      const line = screen.queryByTestId("paid-access-line");
      expect(line === null).toBe(!isPaidModule(check));
      cleanup();
    }
  });
});

describe("the window a lock opens", () => {
  it("takes its action from the table", () => {
    const paid = paidModules[0] ?? "cite";
    useEntitlementsStore.getState().set({
      ...open(false),
      modules: {
        ...open(false).modules,
        [paid]: { allowed: false, lockReason: "requires-account" },
      },
    });
    useUiStore.getState().openPaywall(paid);
    show(<AccessDialog />);

    expect(screen.getByTestId("lock-action").getAttribute("data-action")).toBe(
      lockActionFor("requires-account"),
    );
  });
});
