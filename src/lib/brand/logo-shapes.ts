/**
 * The mark, as geometry rather than as markup: a checked citation. A rounded
 * square in the product colour holds square brackets around a tick, the way a
 * reference stands in the text as [1] - and this one has been checked.
 *
 * The component in `logo.tsx` draws it, and so does
 * `scripts/generate-brand-assets.mjs`, which rasterises the tab icon and the
 * social image at build time and cannot use a React component. Written once
 * here, the two stay the same drawing - and this file holds no JSX so that a
 * plain Node script can read it.
 *
 * The grid is 48 units. The square runs from 3 to 45 with corners of 13; the
 * brackets are lines 3.6 wide and the tick 4, all with round ends and joins.
 * At 16 pixels, the size of a tab icon, a unit is a third of a pixel, and the
 * strokes still land at more than a pixel each.
 */
export const logoShapes = {
  viewBox: "0 0 48 48",
  grid: 48,
  tile: { x: 3, y: 3, size: 42, radius: 13 },
  strokes: [
    { d: "M17 13h-4v22h4M31 13h4v22h-4", width: 3.6 },
    { d: "M18.6 24.6l4 4 7-8.6", width: 4 },
  ],
} as const;

/** The brackets and the tick as SVG paths, in one colour. */
export function logoStrokes(color: string): string {
  return logoShapes.strokes
    .map(
      (stroke) =>
        `<path d="${stroke.d}" fill="none" stroke="${color}" stroke-width="${stroke.width}"` +
        ` stroke-linecap="round" stroke-linejoin="round"/>`,
    )
    .join("");
}

/**
 * The whole mark as SVG elements in the 48 grid, for the build-time
 * rasteriser. `fullBleed` fills the grid edge to edge with square corners, for
 * the home-screen icon: the platform rounds that one itself, and a tile of our
 * own inside it would be drawn as a smaller tile on a black square.
 */
export function logoMarkup({
  background,
  foreground,
  fullBleed = false,
}: {
  readonly background: string;
  readonly foreground: string;
  readonly fullBleed?: boolean;
}): string {
  const { tile, grid } = logoShapes;
  const ground = fullBleed
    ? `<rect width="${grid}" height="${grid}" fill="${background}"/>`
    : `<rect x="${tile.x}" y="${tile.y}" width="${tile.size}" height="${tile.size}"` +
      ` rx="${tile.radius}" fill="${background}"/>`;
  return ground + logoStrokes(foreground);
}
