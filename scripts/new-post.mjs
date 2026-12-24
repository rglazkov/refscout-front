import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { readDefaultLocale } from "./default-locale.mjs";

/**
 * Starts a blog post: `npm run post -- "The title of the post"`.
 *
 * Copies the template under the address the title makes, with the title and
 * today's date filled in. It is a convenience and nothing depends on it - the
 * template copied by hand is the same post.
 */
const title = process.argv.slice(2).join(" ").trim();
if (title === "") {
  console.error('Say what the post is called: npm run post -- "The title of the post"');
  process.exit(1);
}

const slug = title
  .normalize("NFKD")
  .replace(/[\p{M}'’]/gu, "")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-|-$/g, "");
if (slug === "") {
  console.error(
    "The title has no Latin letters to make an address from. Copy content/post-template.mdx by hand and name the file yourself.",
  );
  process.exit(1);
}

// The day where the author is, not the day in Greenwich.
const now = new Date();
const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
  .map((part) => String(part).padStart(2, "0"))
  .join("-");

const text = readFileSync("content/post-template.mdx", "utf8")
  .replace(/^title: .*$/m, () => `title: ${JSON.stringify(title)}`)
  .replace(/^date: .*$/m, `date: ${today}`);

const folder = join("content", readDefaultLocale(), "guides");
const file = join(folder, `${slug}.mdx`);
mkdirSync(folder, { recursive: true });
try {
  // `wx` refuses to write over a post that already has this address.
  writeFileSync(file, text, { flag: "wx" });
} catch (error) {
  if (error?.code !== "EEXIST") throw error;
  console.error(`There is already a post at ${file}.`);
  process.exit(1);
}
console.log(`${file}\nWrite the text, then push the file: the build lays out the rest.`);
