/*
 * The service worker the mock data source registers: the mock library's own
 * worker, with one rule put in front of it. The mock answers the requests the
 * page makes with `fetch`, and navigations; everything the browser loads by
 * itself - scripts, styles, fonts, pictures, and the files a worker is built
 * from - goes to the network as though no service worker were here.
 *
 * The library's worker does not tell those apart. It hands every request to
 * the page and waits to be told "let it through", and to find the page it first
 * asks the browser which client made the request. A module worker fetches the
 * files it imports before it has started, and those requests are the worker's
 * own - and Firefox answers a question about a worker only once that worker has
 * started, which it cannot do until those files arrive. Neither side moves, so
 * while the library's worker sees them, a module worker never starts in
 * Firefox. The detour through the page costs every other file a round trip as
 * well, and a page that is busy for a moment holds up its own scripts.
 *
 * Leaving those requests alone is what the library would have done with them
 * in the end: none of them is a request to the API, and the mock has no answer
 * for any of them. The listener below runs first because it is added before the
 * library is loaded, and stopping the event there means the library never sees
 * it. A fetch event that nobody answers goes to the network.
 */
self.addEventListener("fetch", (event) => {
  const { destination, mode } = event.request;
  if (destination === "" || mode === "navigate") return;
  event.stopImmediatePropagation();
});

/*
 * A page that finds this worker running and not in control of it asks to be
 * taken over. It happens to a page opened while the worker was starting, and to
 * one reloaded past the cache.
 */
self.addEventListener("message", (event) => {
  if (event.data !== "take-over") return;
  event.stopImmediatePropagation();
  event.waitUntil(self.clients.claim().catch(() => undefined));
});

// The library's worker exactly as `msw init` writes it, so that updating the
// library goes on replacing that file and nothing else.
importScripts("./mockServiceWorker.js");
