/**
 * The mark, as geometry rather than as markup: the first letter of the name in
 * square brackets, the way a reference stands in the text as [1].
 *
 * The component in `logo.tsx` draws it, the printed receipt draws it, and so
 * does `scripts/generate-brand-assets.mjs`, which rasterises the icons at build
 * time and cannot use a React component. Written once here, they stay the same
 * drawing - and this file holds no JSX so that a plain Node script can read it.
 *
 * A drawing is two shapes: the brackets are lines with square ends and corners,
 * and the letters are filled outlines, so no font has to be loaded for them.
 */
export type LogoDrawing = {
  readonly brackets: { readonly d: string; readonly width: number };
  readonly letters: string;
};

/** The square the mark is drawn in, and the tile that fills it on the icons. */
export const logoGrid = 32;
export const logoTileRadius = 6;

export const logoMark: LogoDrawing = {
  brackets: { d: "M10.4 6.2H6.2V25.8H10.4M21.6 6.2H25.8V25.8H21.6", width: 2.4 },
  letters:
    "M21.59 21.72 21.51 21.8Q21.45 21.8 21.2 21.79Q20.08 21.75 19.8 21.75Q19.39 21.75 18.48 21.8Q18.45 21.6 18.17 21.15L16.14 17.76L15.24 16.38Q15.06 16.13 14.75 15.89L14.84 15.61Q15.03 15.62 15.12 15.62Q15.92 15.62 16.38 15.36Q16.8 15.13 17.15 14.56Q17.5 13.99 17.5 13.2Q17.5 11.82 16.47 11.34Q15.98 11.11 15.04 11.11Q14.63 11.11 14.26 11.17Q14.17 11.97 14.17 13.9V18.17Q14.17 20.12 14.28 20.71Q14.32 20.94 14.56 21.01Q14.68 21.04 15.51 21.09L15.6 21.17V21.72L15.52 21.8Q14.71 21.75 13.01 21.75Q11.25 21.75 10.49 21.8L10.41 21.73V21.17L10.49 21.09Q11.32 21.04 11.45 21.01Q11.68 20.94 11.72 20.71Q11.83 20.12 11.83 18.17V13.85Q11.83 11.91 11.72 11.32Q11.68 11.08 11.45 11.02Q11.32 10.98 10.49 10.94L10.41 10.85V10.3L10.49 10.22Q11.29 10.27 13.01 10.27Q14 10.27 14.62 10.25Q15.86 10.2 16.47 10.2Q17.88 10.2 18.54 10.45Q19.44 10.8 19.74 11.61Q19.88 12.01 19.88 12.56Q19.88 14.78 17.38 15.71Q17.79 16.4 18.25 17.1L19.51 19.04Q20.62 20.75 20.99 20.99Q21.18 21.11 21.51 21.11L21.59 21.2Z",
};

/**
 * The same mark for a tab icon, which is shown at 16 and 32 pixels: heavier
 * brackets and a larger letter, set closer to the edge. At 16 pixels the
 * brackets of the drawing above would be little more than a pixel wide.
 */
export const logoMarkSmall: LogoDrawing = {
  brackets: { d: "M8.6 4.5H4.5V27.5H8.6M23.4 4.5H27.5V27.5H23.4", width: 3 },
  letters:
    "M23.47 23.64 23.36 23.75Q23.29 23.75 22.95 23.74Q21.45 23.68 21.08 23.68Q20.52 23.68 19.31 23.75Q19.27 23.49 18.9 22.88L16.19 18.36L14.98 16.51Q14.75 16.17 14.34 15.85L14.46 15.48Q14.71 15.49 14.83 15.49Q15.9 15.49 16.51 15.15Q17.06 14.84 17.53 14.08Q18 13.31 18 12.26Q18 10.41 16.63 9.77Q15.97 9.46 14.72 9.46Q14.17 9.46 13.67 9.55Q13.56 10.62 13.56 13.19V18.9Q13.56 21.5 13.7 22.29Q13.76 22.6 14.07 22.69Q14.24 22.73 15.35 22.8L15.46 22.91V23.64L15.36 23.75Q14.27 23.68 12 23.68Q9.65 23.68 8.64 23.75L8.53 23.65V22.91L8.64 22.8Q9.75 22.73 9.91 22.69Q10.23 22.6 10.29 22.29Q10.43 21.5 10.43 18.9V13.13Q10.43 10.53 10.29 9.75Q10.23 9.43 9.91 9.34Q9.75 9.3 8.64 9.23L8.53 9.12V8.38L8.64 8.28Q9.71 8.35 12 8.35Q13.33 8.35 14.16 8.32Q15.81 8.25 16.63 8.25Q18.52 8.25 19.4 8.59Q20.59 9.05 20.99 10.14Q21.19 10.67 21.19 11.4Q21.19 14.37 17.85 15.62Q18.4 16.53 19.01 17.47L20.69 20.06Q22.17 22.35 22.66 22.67Q22.91 22.83 23.36 22.83L23.47 22.94Z",
};

/** A drawing as SVG paths in one colour, for the build-time rasteriser. */
export function drawingMarkup({ brackets, letters }: LogoDrawing, color: string): string {
  return (
    `<path d="${brackets.d}" fill="none" stroke="${color}" stroke-width="${brackets.width}"/>` +
    `<path d="${letters}" fill="${color}"/>`
  );
}
