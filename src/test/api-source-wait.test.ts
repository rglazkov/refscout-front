import { setupServer } from "msw/node";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { getEntitlements } from "@/lib/api";

import { handlers, resetMockServer } from "./msw/handlers";

/**
 * A request waits for the mock, and the screen does not.
 *
 * In a build wired to the mock, a request that left before the mock's service
 * worker was in control of the tab would go to the real address - on a static
 * host, a page of HTML where an answer was expected. So every request waits for
 * the mock to be in control before it leaves. The screen used to do that waiting
 * instead, which meant a mock slow to start, or one that never did, was a tab
 * with nothing drawn in it at all.
 *
 * Here the mock's start is a promise the test holds, so each of the three
 * things a request may meet while it waits can be arranged on purpose: the
 * start arriving, the person pressing "Stop", and a start that fails.
 */
const start = vi.hoisted(() => {
  const state = {
    settle: (_outcome: "started" | "failed"): void => undefined,
    promise: Promise.resolve(),
  };
  return {
    state,
    hold(): void {
      state.promise = new Promise<void>((resolve, reject) => {
        state.settle = (outcome) =>
          outcome === "started" ? resolve() : reject(new Error("no worker"));
      });
      // The test decides when it settles; nothing here is left unattended.
      state.promise.catch(() => undefined);
    },
  };
});

vi.mock("@/lib/api/source", () => ({
  apiSource: "mock",
  startApiSource: () => start.state.promise,
  apiSourceToWaitFor: () => start.state.promise,
}));

const server = setupServer(...handlers);
const sent: string[] = [];

beforeAll(() => {
  server.listen({ onUnhandledFrame: "error" });
  server.events.on("request:start", ({ request }) => {
    sent.push(new URL(request.url).pathname);
  });
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

beforeEach(() => {
  resetMockServer();
  sent.length = 0;
  start.hold();
});

/** Long enough for a request that was going to leave to have left. */
function moment(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 50));
}

describe("a request in a build wired to the mock", () => {
  it("leaves once the mock is in control, and not before", async () => {
    const answer = getEntitlements();
    await moment();
    expect(sent).toEqual([]);

    start.state.settle("started");
    await expect(answer).resolves.toBeDefined();
    expect(sent).toEqual(["/entitlements"]);
  });

  it("can be stopped while it is still waiting", async () => {
    const stop = new AbortController();
    const answer = getEntitlements({ signal: stop.signal });
    await moment();

    stop.abort();
    await expect(answer).rejects.toMatchObject({ name: "AbortError" });

    // The mock arriving afterwards does not send a request nobody wants.
    start.state.settle("started");
    await moment();
    expect(sent).toEqual([]);
  });

  it("is not held back by a mock that will not start", async () => {
    const answer = getEntitlements();
    start.state.settle("failed");

    // It goes, and meets whatever is at the address - here the test's own
    // server, standing in for a network with nothing to answer it.
    await expect(answer).resolves.toBeDefined();
    expect(sent).toEqual(["/entitlements"]);
  });
});
