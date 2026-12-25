import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // On CI the failures are named in the log, and the report the workflow keeps
  // for download carries their traces.
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  /*
   * Longer than a test's own longest wait, which is a minute: several of them
   * wait that long for a document to be read, because the second engine takes
   * the fallback path for workers and a dissertation-shaped fixture is slow on
   * it. At the default of thirty seconds the test was killed before its own
   * wait could elapse - so the wait was decoration, and the failure it produced
   * named the assertion rather than the slowness. Reached only when something
   * has genuinely stalled; a passing run is nowhere near it.
   */
  timeout: 90_000,
  /*
   * Two, rather than the default half of the machine's cores, and the number is
   * not arbitrary: it is what the four-core runner this project builds on
   * already gives, so a local run and a CI run now measure the same thing.
   *
   * It matters because of what a test here costs. Nearly every one drives a
   * real parser in a real worker - megabytes of script fetched, evaluated and
   * handed a document - and three browser projects doing that at once saturate
   * an ordinary machine. What then fails is a navigation waiting for its load
   * event, in whichever file happened to be running: a red suite that says
   * nothing about the product and teaches whoever ran it that red means
   * nothing. The processor was the bottleneck either way, so the whole run
   * costs about a minute more.
   */
  workers: 2,
  use: {
    baseURL: `http://localhost:${PORT}`,
    /*
     * A local run has no retries, so a trace recorded only on a retry is never
     * recorded at all - and a failure that does not come back when the test is
     * run again leaves nothing to find its cause in. Locally every test is
     * traced and the trace is kept only when the test fails. CI retries once,
     * and it is the first attempt that is recorded there: a failure that does
     * not come back on the retry is exactly the one whose cause has to be read
     * from the trace, and a trace of the retry shows a test that passed.
     */
    trace: process.env.CI ? "retain-on-first-failure" : "retain-on-failure",
  },
  expect: {
    /*
     * Longer than the default of five seconds, which a busy machine reaches with
     * nothing wrong. The page is painted at once and its controls follow when
     * the scripts have run: about two seconds in the second engine on an idle
     * machine, and three to five and a half when every core is taken, with the
     * scripts still arriving the whole time. A passing check does not wait for
     * this, so what the number decides is only how long a real absence takes to
     * be called one.
     */
    timeout: 15_000,
    /*
     * A picture is compared with motion stopped and the caret hidden, at one
     * pixel per CSS pixel: an animation caught halfway or a blinking caret is a
     * difference nobody made, and a phone's device pixel ratio would make every
     * picture four times the size for no extra information.
     */
    toHaveScreenshot: { animations: "disabled", caret: "hide", scale: "css" },
  },
  /*
   * The folder says who the test is for, and each project runs its own folder
   * and the shared one. `e2e/shared` is what both widths run; `e2e/desktop` is
   * what exists on the wide screen alone - the row of header links the narrow
   * header replaces with a menu button, and hover, which a touch screen does
   * not have; `e2e/mobile` is what the narrow screen has of its own, which is
   * mostly width given back to the content. `e2e/firefox` is the one folder
   * named after an engine rather than a width, and it holds what only that
   * engine can be asked *through this driver*: Chromium driven over the
   * debugging protocol never delivers a navigation to a service worker, so the
   * page hangs and a reload with no network - the whole question an offline
   * shell exists for - cannot be performed there. Chrome itself is fine, which
   * was checked by hand outside any driver: three reloads under the worker and
   * one more with the server killed all came back without touching the network.
   *
   * A test for something a width or an engine does not have is not written for
   * all of them and then excluded: it is put in the folder of the one that has
   * it.
   */
  projects: [
    /*
     * Anchored on `e2e/` and written as expressions rather than as folder
     * globs. A glob is matched against the absolute path, and this checkout
     * lives under a folder named Desktop - so a glob naming the desktop folder
     * matched every file there is, and the narrow suite silently ran nothing.
     */
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: /e2e[\\/](mobile|firefox|snapshots|speed)[\\/]/,
    },
    /*
     * The second engine, and it earns its place: the one defect this milestone
     * shipped that no test caught was a worker that would not start in Firefox,
     * and it failed in silence. Playwright ships a patched Firefox that will not
     * run a module worker at all, so what runs here is the fallback path - which
     * is exactly the path a browser like that takes in the product.
     */
    {
      name: "firefox",
      use: { ...devices["Desktop Firefox"] },
      /*
       * Sixteen files, and all sixteen are about the engine. The first asks whether a
       * worker starts here and reads every kind of document. The second asks
       * whether the two panes of a comparison stay level, which rests on how
       * the browser measures text - the one part of the layout that is a
       * different answer in a different engine. The third is the reporting of
       * problems, and it belongs here for the same reason as the first: what it
       * rests on - a batch delivered while the tab is closing, a queue in
       * IndexedDB, a key combination read by its code - differs between engines,
       * and every one of its failures is silent by design. The fourth is the
       * preview, where the editor is taken off the screen while the drawn page
       * stands in front of it and put back afterwards: whether it measures
       * itself again on the way back is the browser's answer and not ours, and
       * an editor that came back mismeasured would be a blank field where a
       * manuscript was. The fifth is the card standing inside the text, which
       * rests on three things the engine decides: whether a widget the editor
       * measures keeps its height, whether the focus survives inside a region
       * marked as not editable, and whether the buttons in there are reachable
       * at all - and Firefox is the engine with a history of answering the last
       * two differently. And the sixth is the tab opened with no network, which
       * only this engine can be asked here: Chromium driven over the debugging
       * protocol never delivers a navigation to a service worker, so the reload
       * that is the whole point of an offline shell hangs rather than failing.
       * That is the driver and not the browser - real Chrome serves those
       * navigations out of the cache - but a test cannot be written against a
       * hang, so the reload is asked of the engine that answers it. The seventh
       * is a file dragged over the window, where the order in which the drag
       * events arrive, and whether a drop reaches the layer over the page, are
       * the engine's to decide. The eighth is the first document arriving,
       * where the drop zone flies frame by frame to a place that the engine's
       * own transition is moving at the same time, and the two have to land
       * together. And the ninth is a list of findings at the size of a
       * dissertation, drawn a slice at a time in the idle time the engine gives
       * and skipped below the fold by its own rendering, where a row the engine
       * never got round to would be a finding nobody sees. The tenth is the
       * same flow at the size it is used at - ten documents dropped at once,
       * two of them dissertations - where how fast a long document is read and
       * what a drag of many files delivers are again the engine's answers.
       * The eleventh is the venue on a document's card, where a list opened over
       * the card keeps the focus in its search field while the arrow keys walk
       * its rows, and a file dropped on the field has to reach it - both the
       * engine's to decide, and both silent when they go wrong. The twelfth is
       * the verification receipt: a PDF written in the report's worker, which
       * in this engine is the fallback worker, and a page that reads it back.
       * The thirteenth is the previous check: a finished check set aside in
       * IndexedDB and brought back after a reload, edits included, where what
       * the engine's database keeps across a reload is the whole question.
       * And the fourteenth is a LaTeX project in an archive, opened and put
       * together in the parsers' worker, which in this engine is the fallback
       * worker as well. The fifteenth is a finished check run again over what
       * it left open, where the result has to stand through polls, a reload and
       * a new body, and what holds it is again what this engine's database gives
       * back. The sixteenth is one page giving way to another and one theme to
       * the other, both drawn by the engine from pictures it takes of the window:
       * whether it takes them, and whether a press reaches the page beneath
       * them, is its own answer.
       * What the rest of the
       * suite asks - contrast, wording, the shape of the flow - does not turn on
       * the engine, and running it twice would buy re-tuned assertions rather
       * than confidence.
       */
      testMatch:
        /(e2e[\\/]firefox[\\/]|(worker-start|diff-alignment|report|preview|inline-card|drop-overlay|first-document|findings-list|many-documents|presubmit-venue|receipt|previous-check|latex-project|check-again|page-motion)\.spec\.ts)/,
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"] },
      testIgnore: /e2e[\\/](desktop|firefox|snapshots|speed)[\\/]/,
    },
    /*
     * The flow with motion turned off, as somebody who asked their system for
     * less motion gets it. Every movement in the product has a reduced form -
     * the zone is in the strip at once, the layer over the page appears whole,
     * a control changes shape without a spring - and the danger in that form is
     * not that it looks different but that something waited for an animation
     * that never runs: a list that opens on `animationend`, a focus moved when a
     * transition finishes. Those break only here, so the files that walk the
     * flow end to end are run here as well.
     *
     * The files that measure a movement frame by frame are not on the list:
     * each of them carries its own reduced-motion case beside the one it
     * measures, and asks that case the question that belongs to it.
     */
    {
      name: "reduced-motion",
      use: { ...devices["Desktop Chrome"], reducedMotion: "reduce" },
      testMatch:
        /[\\/](first-screen|first-screen-columns|workspace|modes|paste|dialog|select|editor|inline-card|preview|findings-list|report|added-checks|progress|control-shape|many-documents)\.spec\.ts$/,
    },
    /*
     * The pictures of the redesigned screens, at the two widths the design was
     * drawn at: a laptop, and a phone 390 pixels wide. They are projects of
     * their own because a picture is taken at one size and in one engine on
     * purpose - the same picture taken by every project would be a picture of
     * how engines differ, not of whether the screen changed.
     */
    {
      name: "snapshots-desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
      testMatch: /e2e[\\/]snapshots[\\/]/,
    },
    {
      name: "snapshots-390",
      use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } },
      testMatch: /e2e[\\/]snapshots[\\/]/,
    },
  ],
  webServer: {
    // The headers come from the post-build step: without them the CSP test
    // would be asserting against nothing.
    command: "node scripts/serve-out.mjs",
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
