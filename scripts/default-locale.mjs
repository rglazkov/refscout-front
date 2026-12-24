import { readFileSync } from "node:fs";

const ROUTING = "src/lib/i18n/routing.ts";

/**
 * The default language, read out of the source rather than repeated here: two
 * places naming it is two places to change, and the one that gets forgotten is
 * the one in a build script.
 */
export function readDefaultLocale() {
  const source = readFileSync(ROUTING, "utf8");
  const found = /export const defaultLocale: Locale = "([a-z-]+)";/.exec(source);
  if (found === null) {
    console.error(`Cannot read defaultLocale from ${ROUTING}.`);
    console.error("If its declaration moved, this step has to follow it.");
    process.exit(1);
  }
  return found[1];
}
