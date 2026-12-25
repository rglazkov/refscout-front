/** The whole of it, in milliseconds, from the first movement to the last. */
export const CELEBRATION_MS = 1400;

const COLOURS = ["--pencil", "--ok", "--cover-ink-pencil", "--primary"] as const;
const PIECES = 26;

/**
 * One short burst inside the line that says every reference matches: small
 * squares and brackets leave the tick and fade, and the tick gives one beat.
 *
 * It stays inside the line, which clips it, so it never passes over a button,
 * and behind the words, so they can be read from the first moment.
 * The browser's own animations carry it: no library, no style sheet of its own,
 * and nothing the security policy has to allow. The pieces are taken out of the
 * page at the end.
 */
export function celebrate(line: HTMLElement): void {
  // An engine without them keeps the tick and the sentence.
  if (typeof line.animate !== "function") return;

  const layer = document.createElement("span");
  layer.setAttribute("aria-hidden", "true");
  layer.dataset.testid = "celebration";
  layer.style.cssText = "position:absolute;inset:0;pointer-events:none";

  const mark = line.querySelector("[data-celebration-origin]");
  const from = mark?.getBoundingClientRect();
  const box = line.getBoundingClientRect();
  const x = from === undefined ? 32 : from.left - box.left + from.width / 2;
  const y = box.height / 2;

  for (let index = 0; index < PIECES; index += 1) {
    const piece = document.createElement("span");
    const colour = `var(${COLOURS[index % COLOURS.length] ?? "--ok"})`;
    const side = 6 + (index % 3) * 2;
    piece.style.cssText =
      `position:absolute;left:${String(x)}px;top:${String(y)}px;` +
      `width:${String(side)}px;height:${String(side)}px;opacity:0;`;
    // Every third piece is a bracket and the rest are squares.
    if (index % 3 === 0) {
      piece.style.border = `2px solid ${colour}`;
      piece.style.borderRight = "0";
      piece.style.width = `${String(side / 2)}px`;
    } else {
      piece.style.background = colour;
      piece.style.borderRadius = "1px";
    }
    layer.append(piece);

    const spread = (index + 1) / PIECES;
    const reach = (box.width - x) * spread * (0.8 + Math.random() * 0.2);
    const rise = (Math.random() - 0.5) * box.height * 1.1;
    const turn = (Math.random() - 0.5) * 540;
    const delay = Math.random() * 150;
    piece.animate(
      [
        { transform: "translate(0, 0) rotate(0)", opacity: 1 },
        {
          transform: `translate(${String(reach * 0.8)}px, ${String(rise)}px) rotate(${String(turn * 0.7)}deg)`,
          opacity: 1,
          offset: 0.55,
        },
        {
          transform: `translate(${String(reach)}px, ${String(rise + 14)}px) rotate(${String(turn)}deg)`,
          opacity: 0,
        },
      ],
      {
        duration: CELEBRATION_MS - delay,
        delay,
        easing: "cubic-bezier(0.15, 0.7, 0.3, 1)",
      },
    );
  }

  line.prepend(layer);
  window.setTimeout(() => layer.remove(), CELEBRATION_MS);

  mark?.animate(
    [
      { transform: "scale(1)" },
      { transform: "scale(1.22)", offset: 0.35 },
      { transform: "scale(1)" },
    ],
    { duration: 600, easing: "ease-out" },
  );
}
