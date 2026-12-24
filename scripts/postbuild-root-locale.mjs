import { cpSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { readDefaultLocale } from "./default-locale.mjs";

/**
 * Puts the default language at the root of `out/`.
 *
 * Every language is generated under its own prefix, so the build leaves
 * `out/en/privacy/` and no `out/privacy/`. This step copies the default
 * language's folder to the top, which is how the root comes to exist at all:
 * next-intl's way of serving a default language without a prefix is the
 * `as-needed` mode, and that rests on middleware, which a static export does
 * not have.
 *
 * The prefixed copy is left in place rather than deleted - it is what was
 * copied from, and removing it would make the two forms disagree the moment
 * anything cached one of them. Nothing advertises it: `canonical`, `hreflang`
 * and the sitemap all name the unprefixed form, because `localizedPath` gives
 * the default language no prefix.
 *
 * The two must stay byte-identical, which the header smoke test checks against
 * a deployed environment - a copy that silently stopped happening would
 * otherwise look like a working site right up until the root 404s.
 */
const OUT = "out";

const defaultLocale = readDefaultLocale();
const from = join(OUT, defaultLocale);

if (!existsSync(from)) {
  console.error(`The build produced no ${from}: the default language has no pages.`);
  process.exit(1);
}

cpSync(from, OUT, { recursive: true });
console.log(`Root: ${defaultLocale} copied to the top of ${OUT}/`);

/**
 * The receipt confirmation page under the file name the server signs into the
 * QR code of every verification receipt. A printed receipt cannot be changed,
 * so this address has to keep answering for as long as the paper exists, and a
 * static host serves it only as a file of that exact name.
 */
const CHECK_REPORT = join(OUT, "check-report", "index.html");
if (!existsSync(CHECK_REPORT)) {
  console.error(
    `The build produced no ${CHECK_REPORT}: receipts' QR codes would lead nowhere.`,
  );
  process.exit(1);
}
cpSync(CHECK_REPORT, join(OUT, "check-report.html"));
console.log(`Receipts: ${CHECK_REPORT} copied to ${OUT}/check-report.html`);

/**
 * Every blog post under the file name it was first published with,
 * /guides/{post}.html. Search engines and other people's pages link to those
 * addresses, and a static host answers them only with a file of that name. The
 * canonical link inside names the page's own address, so the two are one page
 * to a search engine.
 */
const GUIDES = join(OUT, "guides");
const posts = existsSync(GUIDES)
  ? readdirSync(GUIDES, { withFileTypes: true })
      .filter(
        (entry) =>
          entry.isDirectory() && existsSync(join(GUIDES, entry.name, "index.html")),
      )
      .map((entry) => entry.name)
  : [];
for (const post of posts) {
  cpSync(join(GUIDES, post, "index.html"), join(GUIDES, `${post}.html`));
}
console.log(`Blog: ${posts.length} posts also written as ${GUIDES}/{post}.html`);
