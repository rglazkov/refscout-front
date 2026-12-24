import { publicPath } from "@/lib/public-path";

/**
 * Which server answers is a switch, not a branch in the code.
 *
 * `stand` is the real API named by `NEXT_PUBLIC_API_ORIGIN`; `mock` is the
 * contract's own bodies served from a service worker in this tab. Both go
 * through the same `client.ts`, so no part of the application contains an `if`
 * about the data source, and switching between them needs no edit at all.
 *
 * The comparison is against a value the bundler inlines, so a build made for
 * the stand drops the import below and ships none of the mock.
 */
export const apiSource: "mock" | "stand" =
  process.env.NEXT_PUBLIC_API_SOURCE === "stand" ? "stand" : "mock";

/*
 * Named rather than left to the default, which is the site root. Under a
 * project page the whole site lives one folder down, and a worker looked for at
 * the root is not there - so the mock never starts, and every request the
 * product makes leaves for an address that answers nothing. A script served
 * from that folder may claim it as its scope, and that is the scope the pages
 * under it need.
 *
 * The script is ours, and the library's worker is inside it: ours lets the
 * files the page and its workers are built from go straight to the network,
 * which a module worker in Firefox cannot start without.
 */
const worker = () => ({
  url: publicPath("/mock-api-worker.js"),
  options: { scope: publicPath("/") },
});

/**
 * Waits until the mock's worker answers for this page.
 *
 * The library reloads a page that finds the worker registered and not yet in
 * control of it, and that is an ordinary moment: the page before this one
 * registered the worker, and this one was opened while it was still starting.
 * A reload there undoes whatever has just been done - a pressed link, a dropped
 * file. So the page asks the worker to take it over, and the library is started
 * when that has happened and there is nothing left for it to reload.
 */
async function underControl(): Promise<void> {
  const { serviceWorker } = navigator;
  if (serviceWorker.controller !== null) return;
  const taken = new Promise<void>((resolve) => {
    serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true });
  });
  const { url, options } = worker();
  const registration = await serviceWorker.register(url, options);
  // A worker that is only starting takes its pages over by itself; one that is
  // running already does so when it is asked.
  registration.active?.postMessage("take-over");
  if (navigator.serviceWorker.controller === null) await taken;
}

let started: Promise<void> | null = null;

/**
 * Starts the mock and resolves once it is intercepting. Every request awaits
 * it before it leaves: a request that left before the worker was in control
 * would go to the real address, which in a test run is somebody else's server.
 *
 * The screen does not await it. A worker is registered here, and how long that
 * takes is the browser's business - on a busy machine, seconds - so a screen
 * that waited for it was a blank tab for as long as it took, and for ever when
 * the registration never answered. Calling this early is still worth it: the
 * screens call it as they are drawn, so that by the time somebody asks for
 * something the mock is usually already there.
 */
export function startApiSource(): Promise<void> {
  if (typeof window === "undefined" || apiSource === "stand") return Promise.resolve();
  started ??= (async () => {
    const [{ setupWorker }, { handlers }] = await Promise.all([
      import("msw/browser"),
      import("@/test/msw/handlers"),
    ]);
    await underControl();
    await setupWorker(...handlers).start({
      quiet: true,
      // Anything this project did not ask for goes to the network as usual;
      // the worker is here to answer our API, not to police the page.
      onUnhandledFrame: "bypass",
      serviceWorker: worker(),
    });
  })();
  return started;
}

/**
 * What a request has to wait for before it may leave, or `null` when there is
 * nothing to wait for - the real server needs no starting, and neither does a
 * page with no window. A request asks this rather than which source is in use,
 * so the client holds no branch about the source, and a request to the real
 * server still leaves in the tick it was made in.
 */
export function apiSourceToWaitFor(): Promise<void> | null {
  if (typeof window === "undefined" || apiSource === "stand") return null;
  return startApiSource();
}
