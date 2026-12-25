import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * How long the server keeps a text is a promise, and it is made in a dozen
 * places. All of them say the same: deleted within one hour after the check.
 * The assistant server keeps nothing at all, so its pages are not read here.
 */
const PLACES = [
  "content/en/privacy.mdx",
  "content/en/terms.mdx",
  "src/messages/en.json",
  "src/lib/seo/llms.ts",
  ...readdirSync("content/en/features").map((name) => join("content/en/features", name)),
];

const OLD =
  /not stored after|stored\s+afterward|stored after\s+processing|is kept after|kept nowhere|not retained afterwards|No manuscript text stored/;

describe("how long a text is kept", () => {
  it.each(PLACES)("%s does not say that nothing is kept after the check", (path) => {
    expect(readFileSync(path, "utf8")).not.toMatch(OLD);
  });

  it.each([
    "content/en/privacy.mdx",
    "content/en/terms.mdx",
    "content/en/features/bibcheck.mdx",
    "content/en/features/cite.mdx",
    "content/en/features/glossary.mdx",
    "content/en/features/presubmit.mdx",
    "src/messages/en.json",
    "src/lib/seo/llms.ts",
  ])("%s names the hour", (path) => {
    expect(readFileSync(path, "utf8")).toMatch(/within\s+one\s+hour/);
  });
});
