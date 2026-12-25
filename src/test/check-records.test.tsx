// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DocumentCard } from "@/features/buffer/document-card";
import { Progress } from "@/features/job/progress";
import { ResultsScreen } from "@/features/results/results-screen";
import type * as ChecksModule from "@/features/checks";
import { type CheckEntry, checks } from "@/features/checks";
import {
  type BufferItem,
  type Job,
  type ModuleId,
  defaultOptions,
  moduleIds,
} from "@/lib/domain";
import { useBufferStore, useEntitlementsStore, useUiStore } from "@/stores";

import messages from "../messages/en.json";

/**
 * A check is described in one place. The proof is a fifth check that exists
 * only in this file: its record is added to the list, its name is added to the
 * dictionary, and the document's card, the plan, the progress and the results
 * take it without a line changed in any of them.
 */
const { FIFTH, fifth } = vi.hoisted(() => {
  const id = "fifth" as ModuleId;
  const record: CheckEntry = {
    id,
    defaults: undefined,
    readsCompanion: false,
    tier: "free",
    trial: false,
    opensOver: false,
    counts: "findings",
    countsReferences: false,
    Settings: () => React.createElement("p", { "data-testid": "fifth-settings" }),
    PlanLine: () => React.createElement("p", { "data-testid": "fifth-plan" }),
    RanWith: () => React.createElement("p", { "data-testid": "fifth-ran-with" }),
  };
  return { FIFTH: id, fifth: record };
});

vi.mock("@/features/checks", async (original) => {
  const real = await original<typeof ChecksModule>();
  const all = [...real.checks, fifth];
  return {
    ...real,
    checks: all,
    checkOf: (id: string) => all.find((check) => check.id === id),
    checkIds: () => all.map((check) => check.id),
  };
});

const dictionary = {
  ...messages,
  capabilities: { ...messages.capabilities, fifth: "Fifth" },
};

function show(ui: React.ReactNode) {
  return render(
    <NextIntlClientProvider locale="en" messages={dictionary} timeZone="UTC">
      {ui}
    </NextIntlClientProvider>,
  );
}

const item: BufferItem = {
  id: "doc-1",
  origin: "file",
  name: "thesis.tex",
  rawName: "thesis.tex",
  sourceSize: 40,
  sourceFormat: "tex",
  detected: "latex",
  checks: [FIFTH],
  checksTouched: true,
  role: "manuscript",
  companions: {},
  options: defaultOptions,
  extract: { state: "ready", chars: 40, words: 6, edited: false, sha256: "0".repeat(64) },
  localFindings: [],
};

afterEach(cleanup);

beforeEach(() => {
  useEntitlementsStore.getState().clear();
  useUiStore.getState().closePaywall();
  useBufferStore.setState({ items: [item] });
});

describe("the records of the checks", () => {
  it("describe exactly the checks the API knows, in one order", () => {
    // The real list, not the one this file extends.
    const real = checks.filter((check) => check.id !== FIFTH).map((check) => check.id);
    expect(real).toEqual([...moduleIds]);
  });
});

describe("a fifth check joins every screen through its record alone", () => {
  it("gets a toggle, a settings panel and a line in the plan on the document's card", () => {
    show(<DocumentCard item={item} />);
    const card = screen.getByTestId("document-card");

    expect(within(card).getByRole("button", { name: /Fifth/ })).toBeTruthy();
    expect(within(card).getByTestId("fifth-plan")).toBeTruthy();

    fireEvent.click(within(card).getByTestId("configure"));
    expect(within(card).getByTestId("fifth-settings")).toBeTruthy();
  });

  it("shows its stage in the progress", () => {
    show(
      <Progress
        status={{
          id: "job-1",
          createdAt: "2026-12-23T10:00:00Z",
          state: "running",
          stages: [
            { id: "s1", labelKey: "stage.fifth", docId: "doc-1", state: "running" },
          ],
          documents: [],
        }}
        onCancel={() => {}}
      />,
    );
    expect(screen.getAllByTestId("stage-row")).toHaveLength(1);
  });

  it("gets a result card, with the settings it ran with", () => {
    const job: Job = {
      token: "token",
      results: {},
      status: {
        id: "job-1",
        createdAt: "2026-12-23T10:00:00Z",
        state: "finished",
        stages: [],
        documents: [
          {
            docId: "doc-1",
            name: "thesis.tex",
            role: "manuscript",
            textSha256: "0".repeat(64),
            cpLength: 40,
            modules: {
              [FIFTH]: {
                state: "ok",
                attempt: 1,
                score: 90,
                counts: { critical: 0, warning: 0, info: 0 },
                finishedAt: "2026-12-23T10:05:00Z",
              },
            },
          },
        ],
      },
    };

    show(
      <ResultsScreen
        job={job}
        running={false}
        onNewCheck={() => {}}
        onRecheck={() => {}}
      />,
    );

    const card = screen.getByTestId("check-card");
    expect(card.getAttribute("data-module")).toBe(FIFTH);
    expect(within(card).getByText("Fifth")).toBeTruthy();
    expect(within(card).getByTestId("fifth-ran-with")).toBeTruthy();
  });
});
