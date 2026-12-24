/**
 * What every test with a DOM waits by.
 *
 * `waitFor` and `findBy` give up after a second unless told otherwise, and a
 * second is less than a component fetched on demand can take: the form for
 * reporting a problem is read, transformed and built inside that wait, and with
 * a browser suite running beside the tests that alone was measured at over a
 * second. A longer bound costs a passing test nothing, because each wait ends
 * the moment what it waits for is there.
 */
if (typeof document !== "undefined") {
  const { configure } = await import("@testing-library/react");
  configure({ asyncUtilTimeout: 15_000 });
}

export {};
