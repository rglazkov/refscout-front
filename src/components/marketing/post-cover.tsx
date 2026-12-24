import type { ReactNode } from "react";

import { cn } from "@/lib/cn";
import type { Cover } from "@/lib/content/covers";
import type { Guide } from "@/lib/content/guides";
import { accented } from "@/lib/i18n";

/**
 * The cover of a post, set from the few words its file gives: a sign in the
 * serif at poster size and an editor's pencil over it, on a tinted ground. It
 * is drawn at build time as SVG, so it costs the page no picture and no script,
 * takes its colours from the theme and stays sharp at any size.
 *
 * The drawing repeats what the title beside it says, so a screen reader is
 * spared it.
 */

/** The sheet every cover is laid out on. The box around it may be any shape. */
const WIDTH = 400;
const HEIGHT = 300;
const CENTRE = WIDTH / 2;

/**
 * How wide a character of the serif is, in ems, by its kind. The build has no
 * browser to measure with, so the size of a sign is worked out from these; they
 * are rounded up, because a sign a little small is fine and one that runs off
 * the cover is not.
 */
function emWidth(text: string): number {
  let width = 0;
  for (const char of text) {
    if (/[@%—…]/u.test(char)) width += 1;
    else if (/[MWmw]/u.test(char)) width += 0.98;
    else if (/[\p{Lu}&]/u.test(char)) width += 0.76;
    else if (/[[\]().,:;!'’|\\/iljtfr\s-]/u.test(char)) width += 0.42;
    else width += 0.6;
  }
  return width;
}

/** The largest size, up to `largest`, at which the text stays within `width`. */
function fit(text: string, width: number, largest: number): number {
  return Math.round(Math.min(largest, width / emWidth(text)));
}

/** The words set in so many lines, broken where the longest line is shortest. */
function broken(words: readonly string[], lines: number): readonly string[] {
  if (lines === 1 || words.length === 1) return [words.join(" ")];
  let best: readonly string[] = [words.join(" ")];
  for (let end = 1; end < words.length; end += 1) {
    const tried = [words.slice(0, end).join(" "), ...broken(words.slice(end), lines - 1)];
    if (longest(tried) < longest(best)) best = tried;
  }
  return best;
}

function longest(lines: readonly string[]): number {
  return Math.max(...lines.map(emWidth));
}

/** Below this size a note goes on to another line rather than get smaller. */
const SMALLEST_NOTE = 26;

function Sign({
  children,
  x = CENTRE,
  y,
  size,
  italic = false,
}: {
  readonly children: string;
  readonly x?: number;
  readonly y: number;
  readonly size: number;
  readonly italic?: boolean;
}) {
  return (
    <text
      x={x}
      y={y}
      fontSize={size}
      textAnchor="middle"
      className={cn("cover-sign", italic && "italic")}
    >
      {children}
    </text>
  );
}

/**
 * The words the pencil wrote. Where there is room for more than one line, a long
 * note takes as many as keep it readable, and `y` is the foot of the last of
 * them, or the middle of them all when `centred`.
 */
function Note({
  children,
  x = CENTRE,
  y,
  width,
  largest = 38,
  anchor = "middle",
  lines = 1,
  centred = false,
}: {
  readonly children: string | undefined;
  readonly x?: number;
  readonly y: number;
  readonly width: number;
  readonly largest?: number;
  readonly anchor?: "start" | "middle";
  readonly lines?: number;
  readonly centred?: boolean;
}) {
  if (children === undefined) return null;
  const words = children.split(/\s+/u);
  let set: readonly string[] = [];
  let size = 0;
  for (let count = 1; count <= lines && size < SMALLEST_NOTE; count += 1) {
    set = broken(words, count);
    // The italic runs narrower than the upright the widths are given for.
    size = Math.round(Math.min(largest, (width * 1.12) / longest(set)));
  }
  const leading = Math.round(size * 1.08);
  const above = (set.length - 1) * leading;
  const first = y - (centred ? above / 2 : above);

  return (
    <text fontSize={size} textAnchor={anchor} className="cover-note">
      {set.map((line, row) => (
        <tspan key={row} x={x} y={first + row * leading}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

function Pencil({ d }: { readonly d: string }) {
  return <path d={d} className="cover-pencil" />;
}

/** A stroke under a sign, bowed a little, as a hand draws it. */
function underline(width: number, y: number): string {
  const from = CENTRE - width / 2 - 8;
  return `M${from} ${y + 4}q${(width + 16) / 2} -14 ${width + 16} -2`;
}

/** The wavy stroke a proofreader puts under something doubtful. */
function wave(width: number, y: number): string {
  const humps = Math.max(4, 2 * Math.round((width + 40) / 56));
  const step = 28;
  return `M${CENTRE - (humps * step) / 2} ${y}q14-18 28 0${"t28 0".repeat(humps - 1)}`;
}

/** A ring that overshoots where it began, so it reads as drawn and not as set. */
function ring(cx: number, cy: number, rx: number, ry: number): string {
  const at = (dx: number, dy: number) =>
    `${Math.round(cx + rx * dx)} ${Math.round(cy + ry * dy)}`;
  return [
    `M${at(0.28, -0.93)}`,
    `C${at(-0.35, -1.12)} ${at(-1, -0.72)} ${at(-1, 0)}`,
    `C${at(-1, 0.66)} ${at(-0.42, 1)} ${at(0.04, 1)}`,
    `C${at(0.6, 1)} ${at(1, 0.6)} ${at(1, 0.02)}`,
    `C${at(1, -0.56)} ${at(0.5, -0.92)} ${at(-0.06, -0.86)}`,
  ].join("");
}

/** Several signs: a column gone through with a pencil, stopped at the last. */
function Checklist({ cover }: { readonly cover: Cover }) {
  const step = 90;
  const size = Math.round(Math.min(76, 126 / longest(cover.sign)));
  const first = HEIGHT / 2 - ((cover.sign.length - 1) * step) / 2 + 24;

  return (
    <>
      {cover.sign.map((sign, row) => {
        const y = first + row * step;
        const last = row === cover.sign.length - 1;
        return (
          <g key={row}>
            <Sign x={124} y={y} size={size}>
              {sign}
            </Sign>
            <Pencil
              d={
                last
                  ? ring(124, y - 22, 80, 44)
                  : `M222 ${y - 26}c8 6 12 12 17 20 13-25 29-42 53-57`
              }
            />
          </g>
        );
      })}
      <Note
        x={224}
        y={first + (cover.sign.length - 1) * step - 10}
        width={150}
        largest={42}
        anchor="start"
        lines={3}
        centred
      >
        {cover.note}
      </Note>
    </>
  );
}

function Drawing({ cover }: { readonly cover: Cover }) {
  const sign = cover.sign[0] ?? "";
  if (cover.sign.length > 1) return <Checklist cover={cover} />;

  switch (cover.mark) {
    case "arrow": {
      // A word reaches further towards the arrow than a single character does.
      const room = Array.from(sign).length > 1 ? 195 : 230;
      return (
        <>
          <Sign x={158} y={214} size={fit(sign, room, 230)}>
            {sign}
          </Sign>
          <Pencil d="M300 126c-10 22-22 36-44 46M274 172l-20 1 8-19" />
          <Note x={316} y={108} width={140} lines={3}>
            {cover.note}
          </Note>
        </>
      );
    }
    case "insert": {
      const size = fit(sign, 330, 150);
      return (
        <>
          <Sign y={218} size={size}>
            {sign}
          </Sign>
          <Pencil d={underline(emWidth(sign) * size * 0.88, 242)} />
          <Pencil d="M188 88l12-16 12 16" />
          <Note y={56} width={340} largest={34}>
            {cover.note}
          </Note>
        </>
      );
    }
    case "bubble": {
      const size = fit(sign, 236, 128);
      return (
        <>
          <Sign y={Math.round(130 + size * 0.36)} size={size} italic>
            {sign}
          </Sign>
          <Pencil d="M196 44C98 42 42 78 44 130c2 46 40 76 92 84-2 20-12 34-28 46 34-4 58-18 74-40 104 6 176-30 174-92C354 72 288 46 184 45" />
          <Note x={290} y={272} width={170} largest={30}>
            {cover.note}
          </Note>
        </>
      );
    }
    case "underline":
    case "wave":
    case "circle": {
      const noted = cover.note !== undefined;
      const size = fit(sign, 300, noted ? 150 : 180);
      const middle = noted ? 118 : 140;
      const baseline = Math.round(middle + size * 0.35);
      const below = baseline + Math.max(24, Math.round(size * 0.27));
      const width = emWidth(sign) * size * 0.88;
      // A bracket hangs below the line, so the middle of it is lower than that
      // of a capital, and the ring goes round the middle.
      const rise = /[[\](){}|/\\,;@gjpqy]/u.test(sign) ? 0.27 : 0.35;
      return (
        <>
          <Sign y={baseline} size={size}>
            {sign}
          </Sign>
          <Pencil
            d={
              cover.mark === "wave"
                ? wave(width, below)
                : cover.mark === "circle"
                  ? ring(
                      CENTRE,
                      baseline - size * rise,
                      Math.min(186, width / 2 + 34),
                      size * 0.64,
                    )
                  : underline(width, below)
            }
          />
          <Note y={278} width={340} largest={34}>
            {cover.note}
          </Note>
        </>
      );
    }
  }
}

/** The sheet on its own, for a surface that already has the cover's ground. */
export function CoverArt({
  cover,
  className,
}: {
  readonly cover: Cover;
  readonly className?: string;
}) {
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      aria-hidden="true"
      className={cn("cover-art", className)}
    >
      <Drawing cover={cover} />
    </svg>
  );
}

/** The quotation of a post, its stressed words underlined in pencil. */
export function quoteText(quote: string): ReactNode {
  return accented(quote);
}

/** The cover as a card carries it: a quotation when the post has one, a sign otherwise. */
export function PostCover({
  post,
  className,
}: {
  readonly post: Guide;
  readonly className?: string;
}) {
  if (post.quote !== undefined) {
    return (
      <span aria-hidden="true" className={cn("cover cover-glow", className)}>
        <span className={cn("cover-quote", post.quote.length > 50 && "cover-quote-long")}>
          {quoteText(post.quote)}
        </span>
      </span>
    );
  }
  return (
    <span className={cn("cover", className)} data-tone={post.cover.tone}>
      <CoverArt cover={post.cover} />
    </span>
  );
}
