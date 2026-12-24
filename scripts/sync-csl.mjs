/**
 * Refreshes the citation styles and their locale in `src/lib/parse/csl` from
 * the Citation Style Language project, where the style authors publish them.
 *
 * The files are committed, and the build reads them off the disk: a bibliography
 * set in APA has to come out the same whether or not GitHub is reachable that
 * day. So this is not part of the build. `.github/workflows/styles.yml` runs it
 * weekly and opens a pull request when a style has moved, with the snapshots of
 * every style's output regenerated beside it - a change in how a style sets a
 * reference arrives as a diff of reference lists somebody reads before merging.
 * Run it by hand with `npm run csl`.
 *
 * Nothing is written until every file has downloaded, so the set on disk is
 * never half one release and half another.
 */
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const target = path.join(here, "..", "src", "lib", "parse", "csl");

const STYLES = "https://raw.githubusercontent.com/citation-style-language/styles/master";
const LOCALES =
  "https://raw.githubusercontent.com/citation-style-language/locales/master";

/**
 * The file each style of the download menu is set with. Vancouver is published
 * as the National Library of Medicine's citation-sequence style, and Chicago as
 * the bibliography of its notes-and-bibliography system.
 */
const FILES = [
  { name: "apa.csl", url: `${STYLES}/apa.csl` },
  { name: "ieee.csl", url: `${STYLES}/ieee.csl` },
  { name: "nlm-citation-sequence.csl", url: `${STYLES}/nlm-citation-sequence.csl` },
  {
    name: "chicago-notes-bibliography.csl",
    url: `${STYLES}/chicago-notes-bibliography.csl`,
  },
  {
    name: "modern-language-association.csl",
    url: `${STYLES}/modern-language-association.csl`,
  },
  { name: "locales-en-US.xml", url: `${LOCALES}/locales-en-US.xml` },
];

const downloaded = await Promise.all(
  FILES.map(async ({ name, url }) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    const text = await response.text();
    // A style or a locale is an XML document; anything else is an error page
    // served with a success status, and it must not replace a working file.
    if (!/^\s*<\?xml/.test(text)) throw new Error(`${url} is not an XML document`);
    return { name, text };
  }),
);

for (const { name, text } of downloaded) {
  await writeFile(path.join(target, name), text);
}

console.log(`Refreshed ${downloaded.length} files in src/lib/parse/csl`);
