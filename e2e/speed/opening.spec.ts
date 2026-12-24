import { readFileSync, writeFileSync } from "node:fs";

import { type Browser, expect, test } from "@playwright/test";

const FILE = "speed.json";

type Recorded = { readonly measuredAt: string; readonly ms: number };

type Speed = {
  readonly comment: string;
  readonly ceilingMs: number;
  readonly headroomPercent: number;
  readonly opening: Readonly<Record<string, Recorded>>;
};

/** An odd number, so that the median is one of the openings and not a mean of two. */
const OPENINGS = 7;

/**
 * How many times seven openings are taken before the page is called slow.
 * Whatever else the machine is doing can only add to a time, never take away
 * from it, so a page that has become slower is over the limit in every series
 * and a machine that was busy for a minute is not. The quickest series is the
 * one closest to the page itself.
 */
const SERIES = 3;

/**
 * An ordinary phone on an ordinary connection. The delay is on every request,
 * which is what makes scripts that wait for one another show. The width of the
 * connection is left alone: the local server sends files uncompressed, so a
 * narrow one would measure bytes nobody downloads, and what a page weighs is
 * already held by the bundle budgets.
 */
const PROCESSOR_SLOWDOWN = 4;
const REQUEST_DELAY_MS = 150;

/** Times differ between machines, so each kind keeps a number of its own. */
const machine = process.env.CI ? "ci" : process.platform;

/**
 * One opening with nothing cached, from the start of the navigation to the
 * moment the drop zone can take a file. The page is painted earlier than that;
 * the zone is drawn by the scripts, so its field being there is what says that
 * they have run.
 */
async function open(browser: Browser): Promise<number> {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    // Documents asked for, not changes of address: the router writes the address
    // again when it starts, and nothing is loaded by that.
    let documents = 0;
    page.on("request", (request) => {
      if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
        documents += 1;
      }
    });
    await page.addInitScript(() => {
      const store = window as unknown as { readyAt?: number };
      const look = () => {
        if (document.querySelector("[data-testid=file-input]") === null) return;
        store.readyAt = performance.now();
        observer.disconnect();
      };
      const observer = new MutationObserver(look);
      observer.observe(document, { childList: true, subtree: true });
    });

    const session = await context.newCDPSession(page);
    await session.send("Network.enable");
    await session.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: REQUEST_DELAY_MS,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
    await session.send("Emulation.setCPUThrottlingRate", { rate: PROCESSOR_SLOWDOWN });

    await page.goto("/");
    await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: 60_000 });
    const readyAt = await page.evaluate(
      () => (window as unknown as { readyAt?: number }).readyAt,
    );
    // The clock starts again with every document, so a page that reloaded
    // itself would report only its second half.
    expect(documents, "the page opened once and did not reload itself").toBe(1);
    if (readyAt === undefined) throw new Error("the drop zone was never seen arriving");
    return readyAt;
  } finally {
    await context.close();
  }
}

/** The median of seven openings, printed with the times it was taken from. */
async function series(browser: Browser): Promise<number> {
  const times: number[] = [];
  for (let index = 0; index < OPENINGS; index += 1) times.push(await open(browser));
  const sorted = times.toSorted((a, b) => a - b).map((time) => Math.round(time));
  const median = sorted[Math.floor(OPENINGS / 2)] ?? Number.NaN;
  console.log(`Opening: ${median} ms, the median of ${sorted.join(", ")}`);
  return median;
}

test("the first screen is ready to take a file in time", async ({ browser }) => {
  const speed = JSON.parse(readFileSync(FILE, "utf8")) as Speed;

  // The first opening also starts the browser and warms the server, and neither
  // is the page.
  await open(browser);

  const recording = process.env.SPEED_RECORD === "1";
  // A kind of machine nobody has measured on yet is held by the ceiling alone.
  const recorded = recording ? undefined : speed.opening[machine];
  const limit =
    recorded === undefined
      ? speed.ceilingMs
      : Math.min(
          speed.ceilingMs,
          Math.round(recorded.ms * (1 + speed.headroomPercent / 100)),
        );
  console.log(
    `Limit on ${machine}: ${limit} ms ` +
      `(recorded ${speed.opening[machine]?.ms ?? "nothing yet"}, ceiling ${speed.ceilingMs})`,
  );

  let median = await series(browser);
  for (let taken = 1; taken < SERIES && median > limit; taken += 1) {
    median = Math.min(median, await series(browser));
  }

  expect(
    median,
    `The first screen took ${median} ms, over the ceiling of ${speed.ceilingMs} ms. ` +
      "Measure again on an idle machine with `npm run speed`; if it stays, the page " +
      "has to get faster. The ceiling is only ever changed by hand.",
  ).toBeLessThanOrEqual(speed.ceilingMs);

  if (recording) {
    const measuredAt = new Date().toISOString().slice(0, 10);
    const opening = { ...speed.opening, [machine]: { measuredAt, ms: median } };
    writeFileSync(FILE, `${JSON.stringify({ ...speed, opening }, null, 2)}\n`, "utf8");
    console.log(`Recorded in ${FILE}.`);
    return;
  }

  if (recorded === undefined) return;
  expect(
    median,
    `The first screen took ${median} ms; ${recorded.ms} ms is recorded, and ` +
      `${speed.headroomPercent}% over it is allowed. Measure again on an idle machine ` +
      "with `npm run speed`; if the slowdown is the point of this change, record it " +
      "with `npm run speed:update`.",
  ).toBeLessThanOrEqual(limit);
});
