import { wordmark } from "../../../brand.wordmark";
import { logoGrid, logoMark, type LogoDrawing } from "./logo-shapes";

type LogoProps = {
  readonly className?: string;
  readonly title?: string;
};

/**
 * Drawn in currentColor on no ground of its own, so the parent says what colour
 * the logo is and one drawing serves both themes. There is no raster version of
 * it in the repository - the icons and the social image are rasterised from the
 * same geometry at build time.
 */
function Drawing({
  drawing,
  width,
  height,
  className,
  title,
}: LogoProps & {
  readonly drawing: LogoDrawing;
  readonly width: number;
  readonly height: number;
}) {
  return (
    <svg
      className={className}
      viewBox={`0 0 ${String(width)} ${String(height)}`}
      role={title ? "img" : "presentation"}
      aria-hidden={title ? undefined : true}
    >
      {title ? <title>{title}</title> : null}
      <path
        d={drawing.brackets.d}
        fill="none"
        stroke="currentColor"
        strokeWidth={drawing.brackets.width}
      />
      <path d={drawing.letters} fill="currentColor" />
    </svg>
  );
}

/** The mark alone, for a place too narrow for the name. */
export function Logo(props: LogoProps) {
  return <Drawing drawing={logoMark} width={logoGrid} height={logoGrid} {...props} />;
}

/** The whole name, with the mark as its first letter. */
export function Wordmark(props: LogoProps) {
  return (
    <Drawing
      drawing={wordmark}
      width={wordmark.width}
      height={wordmark.height}
      {...props}
    />
  );
}
