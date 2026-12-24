import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export type TokenSet = Readonly<Record<string, string>>;

const TOKENS_FILE = resolve(process.cwd(), "src/app/tokens.css");

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * The declarations of the rule whose selector is exactly `selector`. The match
 * is anchored at both ends - to the start of a line and to the brace - because
 * the selectors nest inside one another as text: `:root` is the opening of
 * `:root[data-theme="dark"]`.
 */
function parseBlock(css: string, selector: string): TokenSet {
  const header = new RegExp(`^\\s*${escapeRegExp(selector)}\\s*\\{`, "m").exec(css);
  if (header === null) throw new Error(`Token block not found: ${selector}`);
  const open = header.index + header[0].length - 1;
  let depth = 0;
  let end = open;
  for (let i = open; i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    if (css[i] === "}") {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  const body = css.slice(open + 1, end);
  const tokens: Record<string, string> = {};
  for (const match of body.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)) {
    const name = match[1];
    const value = match[2];
    // A value long enough to be wrapped carries the indentation of the block
    // it sits in, and the two dark copies are nested to different depths, so
    // the run of whitespace is collapsed before the copies are compared.
    if (name !== undefined && value !== undefined) {
      tokens[name] = value.trim().replace(/\s+/g, " ");
    }
  }
  return tokens;
}

/**
 * A token whose whole value is `var(--other)` takes the other token's value,
 * the way the browser resolves it on the element both are declared on. The
 * focus ring is written this way so that it follows the product colour.
 */
function resolveReferences(tokens: TokenSet): TokenSet {
  const resolved: Record<string, string> = { ...tokens };
  for (const name of Object.keys(resolved)) {
    const seen = new Set<string>([name]);
    let value = resolved[name];
    let reference = value === undefined ? null : /^var\((--[a-z0-9-]+)\)$/.exec(value);
    while (reference !== null && reference[1] !== undefined) {
      const target = reference[1];
      if (seen.has(target)) throw new Error(`Circular token reference: ${name}`);
      seen.add(target);
      value = tokens[target];
      if (value === undefined) throw new Error(`No such token: ${target}`);
      reference = /^var\((--[a-z0-9-]+)\)$/.exec(value);
    }
    if (value !== undefined) resolved[name] = value;
  }
  return resolved;
}

const css = readFileSync(TOKENS_FILE, "utf8");

/** The light theme, as written, references unresolved. */
export const lightTokens = parseBlock(css, ":root");

/** The dark theme selected by the system preference, as written. */
export const systemDarkTokens = parseBlock(css, ':root:not([data-theme="light"])');

/** The dark theme selected explicitly, as written. */
export const explicitDarkTokens = parseBlock(css, ':root[data-theme="dark"]');

/**
 * The full set of tokens the page resolves in one theme, every reference
 * followed. In the dark theme the light block is the base as well, because
 * :root applies in both themes and the dark block only overrides it.
 */
export function resolvedTokens(theme: "light" | "dark"): TokenSet {
  const base =
    theme === "light" ? lightTokens : { ...lightTokens, ...explicitDarkTokens };
  return resolveReferences(base);
}

/** Both themes, labelled for describe.each. */
export const themes: ReadonlyArray<readonly [string, TokenSet]> = (
  ["light", "dark"] as const
).map((theme) => [theme, resolvedTokens(theme)] as const);
