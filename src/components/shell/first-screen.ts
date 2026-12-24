/**
 * The places on the first screen that the working screen fills in.
 *
 * The heading and the lead are written into the page's HTML, because that is
 * what a search engine and a first paint see; the drop zone and the buttons
 * for the two modes belong to the working screen, which is loaded in the
 * browser. Both halves stand in one grid, so the page reserves two empty cells
 * in it and the working screen draws into them. The names are shared here so
 * the two sides cannot drift apart.
 */
export const FIRST_SCREEN_SLOTS = {
  zone: "first-screen-zone",
  modes: "first-screen-modes",
} as const;
