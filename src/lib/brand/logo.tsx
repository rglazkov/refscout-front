import { useId } from "react";

import { logoShapes } from "./logo-shapes";

type LogoProps = {
  readonly className?: string;
  readonly title?: string;
};

/**
 * The square is drawn in currentColor and the brackets and tick are cut out of
 * it with a mask, so whatever stands behind the mark shows through them. That
 * keeps the component free of any knowledge of the theme: the
 * parent says what colour the square is, the page supplies the lines, and one
 * drawing serves both themes. There is no raster version
 * of it in the repository - the tab icon and the social image are rasterised
 * from the same geometry at build time.
 */
export function Logo({ className, title }: LogoProps) {
  // Two marks on one page must not share a mask: the second would draw through
  // the first one's cut-out.
  const mask = `logo-cut-${useId().replace(/:/g, "")}`;
  const { tile, grid } = logoShapes;

  return (
    <svg
      className={className}
      viewBox={logoShapes.viewBox}
      role={title ? "img" : "presentation"}
      aria-hidden={title ? undefined : true}
    >
      {title ? <title>{title}</title> : null}
      <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width={grid} height={grid}>
        <rect width={grid} height={grid} fill="white" />
        {logoShapes.strokes.map((stroke) => (
          <path
            key={stroke.d}
            d={stroke.d}
            fill="none"
            stroke="black"
            strokeWidth={stroke.width}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </mask>
      <rect
        x={tile.x}
        y={tile.y}
        width={tile.size}
        height={tile.size}
        rx={tile.radius}
        fill="currentColor"
        mask={`url(#${mask})`}
      />
    </svg>
  );
}
