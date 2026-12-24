import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    /*
     * A citation style and a CSL locale are imported as their text, the way the
     * worker builder reads them, so the formatter is tested with the same files
     * it ships with.
     */
    {
      name: "csl-as-text",
      transform(code, id) {
        return /\.(csl|xml)$/.test(id)
          ? { code: `export default ${JSON.stringify(code)};`, map: null }
          : null;
      },
    },
  ],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    // PDF generation and jsdom imports compete for CPU and memory. Keep their
    // concurrency bounded so lazy component imports meet the same timeouts
    // locally and in CI.
    maxWorkers: 2,
    /*
     * How long a test may take before it is called hung. The bound is there for
     * a test that will never end, and not to measure the machine: a form
     * fetched on demand and an archive unpacked whole are ordinary work that
     * takes several times longer beside a browser suite than it takes alone.
     * The wait for a single element is bounded the same way in the setup file,
     * and stays well inside this one, so a wait that fails says what it was
     * waiting for.
     */
    testTimeout: 40_000,
    hookTimeout: 40_000,
    setupFiles: ["src/test/setup.ts"],
    /*
     * Two kinds of test, and one runner. The component tests are .tsx and ask
     * for jsdom in a comment at the top of the file; everything else runs in
     * plain Node, which is what keeps the fast lane fast.
     */
    include: ["src/test/**/*.test.ts", "src/test/**/*.test.tsx"],
    /*
     * The API origin, which the application reads from the environment. Node
     * has no notion of the page's own origin, so a relative address is not a
     * URL here; naming a stand-shaped one keeps the client under test exactly
     * as it ships, with an absolute address and a cross-origin request.
     *
     * And the source is the stand, because that is what the tests are: the
     * requests go to that address, and `msw/node` answers them there. Left to
     * the default, every request in a test with a DOM would first try to start
     * the browser's mock - a service worker, in a runner that has none.
     */
    env: {
      NEXT_PUBLIC_API_ORIGIN: "https://api.test.invalid",
      NEXT_PUBLIC_API_SOURCE: "stand",
    },
  },
});
