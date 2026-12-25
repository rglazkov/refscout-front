import { formatHex, parse, rgb, wcagContrast } from "culori";
import { describe, expect, it } from "vitest";

import { brand } from "../../brand.config";
import { wordmark } from "../../brand.wordmark";
import {
  explicitDarkTokens,
  lightTokens,
  systemDarkTokens,
  themes,
} from "./utils/tokens";

/**
 * Contrast is computed by a test rather than judged by a reviewer's eye.
 * Accessibility degrades imperceptibly and comes back as complaints, so the
 * threshold is checked in both themes and on
 * every pair - including the card-against-ground step.
 */
function ratio(tokens: Readonly<Record<string, string>>, a: string, b: string): number {
  const first = tokens[a];
  const second = tokens[b];
  if (first === undefined || second === undefined) {
    throw new Error(`No such token: ${first === undefined ? a : b}`);
  }
  return wcagContrast(first, second);
}

/** Text on a background: the AA threshold. */
const textPairs: ReadonlyArray<readonly [string, string]> = [
  ["--foreground", "--background"],
  ["--foreground", "--card"],
  ["--foreground", "--muted"],
  ["--muted-foreground", "--background"],
  ["--muted-foreground", "--card"],
  ["--muted-foreground", "--muted"],
  // Secondary text inside a finding stands on the finding's tinted ground.
  ["--muted-foreground", "--critical-soft"],
  ["--muted-foreground", "--warning-soft"],
  ["--primary-foreground", "--primary"],
  ["--primary-soft-foreground", "--primary-soft"],
  ["--critical", "--critical-soft"],
  ["--warning", "--warning-soft"],
  ["--ok", "--ok-soft"],
  ["--primary", "--primary-soft"],
  // The line of explanation on a ticked row of the disclosure form.
  ["--muted-foreground", "--primary-soft"],
  ["--critical", "--card"],
  ["--warning", "--card"],
  ["--ok", "--card"],
  ["--primary", "--card"],
  ["--primary", "--background"],
  /*
   * The syntax palette is ink on the editor's own surface, which is the card.
   * It is held to the text threshold rather than to the one for decoration: a
   * field name in a bibliography is read, and it is read for as long as the
   * proof-reading takes.
   */
  ["--syntax-keyword", "--card"],
  ["--syntax-name", "--card"],
  ["--syntax-string", "--card"],
  ["--syntax-number", "--card"],
  /*
   * And the same ink on the fill under a selection. Selecting a paragraph is
   * how a person reads it again, copies it or replaces it, so the text under
   * the fill is read for exactly as long as the text beside it - which a fill
   * mixed towards the middle of the scale makes impossible, in one theme or the
   * other.
   */
  ["--foreground", "--editor-selection"],
  ["--syntax-keyword", "--editor-selection"],
  ["--syntax-name", "--editor-selection"],
  ["--syntax-string", "--editor-selection"],
  ["--syntax-number", "--editor-selection"],
];

/**
 * The covers of the blog. The title and the summary of an opened post stand on
 * the ground of its cover, so the ink is held to the threshold for text, and so
 * is the pencil, which writes words there.
 */
const coverPairs: ReadonlyArray<readonly [string, string]> = [
  ...["--cover-peach", "--cover-blue", "--cover-pink", "--cover-paper"].flatMap(
    (ground) => [["--foreground", ground] as const, ["--pencil", ground] as const],
  ),
  ["--cover-ink-foreground", "--cover-ink"],
  ["--cover-ink-pencil", "--cover-ink"],
  // The markers of the lists inside a post.
  ["--pencil", "--background"],
];

/** Borders and focus: the threshold for non-text elements. */
const uiPairs: ReadonlyArray<readonly [string, string]> = [
  ["--ring", "--background"],
  ["--ring", "--card"],
  ["--input", "--card"],
  ["--input", "--background"],
  // The line around a selection is what makes it unmistakable, so it is the
  // part held to the threshold for shapes rather than the fill it encloses.
  ["--editor-selection-line", "--editor-selection"],
];

/**
 * The page ground under one spot of the glow, at the spot's centre, where it is
 * at its full strength. The three spots sit at three far-apart corners of the
 * first screen and fade out before they meet, so the brightest points of the
 * glow are these three, one spot each.
 */
function underSpot(tokens: Readonly<Record<string, string>>, spot: string): string {
  const ground = rgb(parse(tokens["--background"] ?? ""));
  const glow = rgb(parse(tokens[spot] ?? ""));
  if (ground === undefined || glow === undefined)
    throw new Error(`No such token: ${spot}`);
  const alpha = glow.alpha ?? 1;
  return formatHex({
    mode: "rgb",
    r: glow.r * alpha + ground.r * (1 - alpha),
    g: glow.g * alpha + ground.g * (1 - alpha),
    b: glow.b * alpha + ground.b * (1 - alpha),
  });
}

describe.each(themes)("contrast, %s theme", (_name, tokens) => {
  /*
   * The heading, its accent, the line above it and the lead of the first
   * screen stand straight on the glow - the one place in the product where
   * text has no surface of its own under it.
   */
  it.each(
    ["--foreground", "--primary"].flatMap((text) =>
      ["--aurora-1", "--aurora-2", "--aurora-3"].map((spot) => [text, spot] as const),
    ),
  )("%s on the brightest point of %s is at least 4.5", (text, spot) => {
    expect(
      wcagContrast(tokens[text] ?? "", underSpot(tokens, spot)),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it.each(textPairs)("%s on %s is at least 4.5", (foreground, background) => {
    expect(ratio(tokens, foreground, background)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(coverPairs)("%s on the cover %s is at least 4.5", (ink, ground) => {
    expect(ratio(tokens, ink, ground)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(uiPairs)("%s on %s is at least 3", (foreground, background) => {
    expect(ratio(tokens, foreground, background)).toBeGreaterThanOrEqual(3);
  });

  it("a selection is visible on the surface it sits on", () => {
    // Low enough to leave the text its contrast, high enough that a selection
    // made and then looked away from is still findable. The fill and the card
    // are on the same side of the scale by design, so this step is small and
    // the line above carries the rest.
    expect(ratio(tokens, "--editor-selection", "--card")).toBeGreaterThanOrEqual(1.4);
  });

  it("the page ground differs from the card", () => {
    // This is most often forgotten in the light theme, and the interface goes
    // flat with white cards on a near-white background.
    expect(ratio(tokens, "--card", "--background")).toBeGreaterThanOrEqual(1.15);
  });

  /**
   * A secondary control has to be seen against whatever it stands on, and the
   * two things it stands on are far apart. One shared fill cannot do both: it
   * clears one surface exactly by merging with the other, which is what a
   * shared --muted did in the dark theme. So each control surface is checked
   * against its own parent - held to the same step that separates a card from
   * the page - and the label is checked on top of it.
   */
  it.each([
    ["--control-ground", "--background"],
    ["--control-card", "--card"],
    ["--control-popover", "--popover"],
  ])("%s stands out from %s", (control, parent) => {
    expect(ratio(tokens, control, parent)).toBeGreaterThanOrEqual(1.15);
  });

  /**
   * Hover is a film laid over the control's own fill, not a step away from
   * the parent: on a white control standing on paper the film brings it close
   * to the paper, and the control's border keeps its edge. What the film has
   * to do is be seen to happen.
   */
  it.each([
    ["--control-ground-hover", "--control-ground"],
    ["--control-card-hover", "--control-card"],
  ])("%s is visibly different from %s", (hovered, resting) => {
    expect(ratio(tokens, hovered, resting)).toBeGreaterThanOrEqual(1.1);
  });

  it.each([
    ["--foreground", "--control-ground"],
    ["--foreground", "--control-card"],
    ["--foreground", "--control-popover"],
    ["--foreground", "--control-ground-hover"],
    ["--foreground", "--control-card-hover"],
  ])("%s on %s is at least 4.5", (foreground, control) => {
    expect(ratio(tokens, foreground, control)).toBeGreaterThanOrEqual(4.5);
  });

  /**
   * The severity scale is one scale: the badge, the bar, the panel and the
   * counter dot all read from --critical and --warning, and there is no second,
   * brighter set beside it. The two dots are told apart by form - filled and
   * ringed - rather than by colour, so nothing here has to hold them apart.
   */
  it("there is no second severity scale to drift from the first", () => {
    for (const token of ["--critical-dot", "--warning-dot"]) {
      expect(tokens[token]).toBeUndefined();
    }
  });

  it("the syntax palette is not the severity scale wearing another name", () => {
    // Colour carries meaning in this product: a red word is a problem. A field
    // name is not a problem, so the palette that paints one shares no value
    // with the scale that paints the other, nor with the accent.
    const syntax = [
      "--syntax-keyword",
      "--syntax-name",
      "--syntax-string",
      "--syntax-number",
    ];
    const meaning = ["--critical", "--warning", "--ok", "--primary"];
    for (const role of syntax) {
      for (const scale of meaning) {
        expect(tokens[role]).not.toBe(tokens[scale]);
      }
    }
  });

  it("the severity colours do not match the accent", () => {
    for (const severity of ["--critical", "--warning", "--ok"] as const) {
      expect(tokens[severity]).not.toBe(tokens["--primary"]);
    }
  });
});

describe("the dark theme is written identically in both copies", () => {
  it("the system copy and the explicit copy agree", () => {
    expect(systemDarkTokens).toEqual(explicitDarkTokens);
  });
});

describe("the product colour", () => {
  const group = [
    "--primary",
    "--primary-foreground",
    "--primary-soft",
    "--primary-soft-foreground",
    "--aurora-1",
    "--aurora-2",
    "--aurora-3",
  ];

  it("is set in both themes", () => {
    for (const token of group) {
      expect(lightTokens[token]).toBeDefined();
      expect(explicitDarkTokens[token]).toBeDefined();
    }
  });
});

describe("the address-bar colour", () => {
  it("matches the ground of each theme", () => {
    expect(brand.themeColor.light).toBe(lightTokens["--background"]);
    expect(brand.themeColor.dark).toBe(explicitDarkTokens["--background"]);
  });
});

describe("the drawn name", () => {
  it("spells the name in the config", () => {
    // Outlines cannot be read back, so a rename would leave the old name drawn.
    expect(wordmark.spells).toBe(brand.name);
  });
});

describe("the mark on the tab icon and the social image", () => {
  // Written out in brand.config.ts because a PNG cannot hold a CSS variable.
  // Written out is how it drifts, so it is held to the tokens here.
  it("is the accent and the text on it", () => {
    expect(brand.mark.background).toBe(lightTokens["--primary"]);
    expect(brand.mark.foreground).toBe(lightTokens["--primary-foreground"]);
  });

  it("reads on its own tile in both themes", () => {
    // One image serves both themes, so the glyph has to clear the threshold
    // against its tile - not against whatever the tab strip happens to be.
    expect(wcagContrast(brand.mark.foreground, brand.mark.background)).toBeGreaterThan(3);
  });
});
