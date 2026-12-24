import { expect, test } from "@playwright/test";

/**
 * The mock is started on every page of a build that uses it, and starting it
 * must not reload the page. The library does that to a page which finds its
 * worker running and not in control of it, and whatever has been done on the
 * page by then - a pressed link, a dropped file - is undone.
 *
 * A page opened while the worker is still starting is in that state for a
 * moment, which no test can time. A page reloaded past the cache is in it every
 * time, as long as another tab is open: the worker removes itself when the last
 * page it answers for goes away.
 */
test("the mock takes a page over without reloading it", async ({ page, context }) => {
  const other = await context.newPage();
  await other.goto("/");
  await other.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.goto("/");
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  // Counted in the page, so that every document it goes through is seen.
  await page.addInitScript(() => {
    const seen = JSON.parse(sessionStorage.getItem("documents") ?? "[]") as boolean[];
    seen.push(navigator.serviceWorker.controller !== null);
    sessionStorage.setItem("documents", JSON.stringify(seen));
  });
  const session = await context.newCDPSession(page);
  const loaded = page.waitForEvent("load");
  await session.send("Page.reload", { ignoreCache: true });
  await loaded;

  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.waitForLoadState("networkidle");
  const documents = await page.evaluate(
    () => JSON.parse(sessionStorage.getItem("documents") ?? "[]") as boolean[],
  );
  expect(documents, "one document, and it was not controlled when it opened").toEqual([
    false,
  ]);
});
