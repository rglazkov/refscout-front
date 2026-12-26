# Manuscript checking client

A statically built front end: `next build` produces an `out/` folder, and there
is no Node in production. The product name, the domain and the palette live in
`brand.config.ts` and in `src/messages/` - they do not appear in the code.

**What works today: the findings come back as findings.** A person drops a PDF,
a `.docx`, a `.txt`, `.md`, `.bib`, `.tex` or `.gls`, or a LaTeX project in a
`.zip`, sees a card with the checks it proposes, opens the text and corrects it, reads the plan, runs the
check, watches it stage by stage, and gets the findings grouped by document -
each one saying where it is in words, a page, an entry of a bibliography, the
sentence the module was reading. They mark one as dealt with or turn it down,
and take the report and the text away as files.

**The file comes back in the format it was brought in.** A `.docx` comes back a
`.docx`, assembled here out of the markdown the person has been correcting -
headings, lists, tables and footnotes kept, the original layout and its pictures
not, which the button says where it is pressed rather than in a help page. A
`.tex`, a `.bib` and a `.md` come back as the characters they went in as, down
to the byte-order mark and the line ending, because they were never anything but
text and printing them back through a library would reformat somebody else's
file. A PDF and text that was typed come back as `.txt`, having no format of
their own. That is what closes the loop: correct the text, save the file, drop
it into the next check.

**The findings themselves come back as a PDF.** One button on the results
screen, one file, the whole job in it: every document, every check, every
finding with its line, its page, the sentence it was found in and whatever the
person marked as dealt with. It is set in the product's own faces on A4 and
written in the browser like everything else here, which is what lets it quote a
manuscript the server never received. The faces travel inside the file, so a
report over a Cyrillic or Greek document is set rather than blank on a machine
that has never seen those fonts.

**A bibliography is read here as well as sent.** Its entries are found -
citation-js for a `.bib`, unified-latex for a bibliography written inside a
`.tex` - which is what lets a finding that names an entry key be shown against
that entry, and what puts a key written twice on the card before anything is
sent or paid for. A file that will not read as a whole is still an ordinary
text: it is sent and checked as it is, and the card says that this reading of it
is off rather than showing an empty list that would pass for a clean bill of
health.

**Two more tools sit beside the checks, and neither starts from a document in
the buffer.** A search takes a topic and gives back real papers from ten
bibliographic databases: the query string is the whole of what leaves the tab,
and the order of the answer, every filter over it and the `.bib` of what was
kept are worked out here. A comparison takes two versions - a `.docx` against
the PDF it was printed to, a thesis against last week's thesis - marks what
changed in both panes, and reaches no server at all. Each is a mode of the
working screen with one way in, the pair of buttons that stand beside "paste
text" while the buffer is empty, and one way out, "Back"; entering either and
coming back leaves the buffer exactly as it was.

**The file never leaves the browser.** Every format is read in a worker - pdf.js
for PDF, mammoth and turndown for Word, our own code for the formats that are
already text, and citation-js and unified-latex over that text for the structure
a bibliography has - and only the extracted text is ever sent. That makes the quality of the reading ours and
visible: a document that would not read keeps its card, says why in numbers and
offers a way out that can be taken there - a password, another attempt, another
file, or the text typed in by hand.

**Nothing brought or written is lost between sessions.** The buffer, the
corrections, the ticks, the plan, the draft of a paste, a running job and the
findings already received live in IndexedDB and come back on the next start -
and it makes no difference whether that start was a reload, a tab the browser
restored, the way back from signing in or the way back from the payment
provider. Each transaction of the editor is written as it is made, as a few
dozen bytes of what changed rather than as a rewrite of six megabytes on a
timer, so the window in which an applied edit lives only in the tab is the
latency of the commit and is widened by nothing - not by a queue either, since
a slice that is written whole replaces its own queued write instead of lining
up behind it, which is what keeps that window one commit long rather than
twenty; the whole text is written down
again when the journal has grown enough to be worth replacing. Undo therefore
survives a reload too, which falls out of writing the changes rather than the
string. There is no `beforeunload` anywhere, because there is no unsaved state
to warn about. One tab holds the right to write, on a lock the browser releases
when a tab closes or dies, and the others show a curtain with one press that
brings the work over. Where the browser gives no storage at all - a private
window, an exhausted quota - the application works entirely in the tab and says
so, because the alternative is somebody finding out afterwards. Nothing anywhere
promises that the documents will be waiting: a browser evicts storage when it is
short of room, and what is ours to say is that we remove what has not been
touched for thirty days and that _Delete saved documents_ removes everything now.

**The application opens without a network.** The shell is precached by a service
worker built from the finished output, so a tab opened on a train shows the
manuscript rather than a blank page - which is the point, since the only copy of
it is in this browser and the only way to reach it is through this application.
Requests to the API are not intercepted at all: a cached analysis of an
unpublished manuscript would be a second copy living outside the storage that
_Delete saved documents_ empties, and a stale result served as a fresh one is
the kind of failure that looks like success. The parsers are cached as they are
used rather than precached, so a first visit does not pay for pdf.js: a document
already read is read, corrected and downloaded offline always, and a new file is
parsed offline only by a parser this browser has already fetched. A new build
never replaces the code under an open document - it waits, and says it is
waiting.

The shell and the mock cannot both be installed, and that is a fact about the
development build rather than a compromise. A scope belongs to one service
worker, and against the contract's own bodies that worker is the mock's; so the
shell is registered only where the mock is absent, which is every build that
talks to a real server. The browser test that reloads with no network therefore
brings its document in first and takes the scope afterwards - and it runs in one
engine, because Chromium driven over the debugging protocol never hands a
navigation to a service worker and simply hangs. That is the driver rather than
the browser: Chrome launched by hand serves those navigations out of the cache,
with the server switched off and nothing crossing the network.

**Two of the checks are paid, and the boundary is drawn once.** PreSubmit and
Cite are locked where the checks are ticked rather than after a form has been
filled in; the lock stays focusable, says why in the words of the reason the
server gave, and offers the one thing that removes that reason - signing in for
somebody who is not, and Pro for everybody else. Which checks are paid and
what the lock's window offers come out of `src/lib/entitlements.ts`, and a test
holds the pricing page's list of free checks to the same table, so the three
cannot drift apart. Nothing is counted
here: the days of access are spent by the server, `GET /entitlements` answers
whether access is open right now, and the line under the run button repeats that
answer and no arithmetic of ours. The lock is a hint and never the protection -
a submission asking for a check the account may not have is refused whole by the
server, the buffer and the ticks untouched, and that is a test rather than a
sentence.

**The account is four errands and no dashboard.** Signing in goes through
Google, GitHub or ORCID and is entirely the server's flow; the page shows the
address, the state of paid access, a link into the payment provider, the export
of what the server holds, the deletion of the account and the way out. There is
no history of checks and no library of documents, because results are not
addressable and the server deletes a manuscript's text within an hour of the
check. Signing out empties this browser - the buffer, the texts, the findings and
every cached answer - since the reason that button exists is a shared computer.

**The backend does not exist yet, and three things are owed the moment it does.**
A body of real size has to go through a stand in the same week the parsing
works: the compression, the timeouts and the refusals of a fifty-document
submission are answered by a real proxy and a real server or by nobody. The seam
with a live module is what the current work is for - everything on this side of
it is built and tested against the contract's own examples, but the question it
answers is the first reply from a real check. All four checks are wired the same
way and drawn by the same screen, and the two with a language model in them are
the slowest to arrive, so they are the ones most likely to answer `skipped` for
a while: that is a state the interface already draws, and the day the server
starts answering with findings instead, nothing here changes. And a search is
the third: the databases behind it are the server's, so what the list actually
looks like - how many answer, how often two of them time out - is a question
only a stand answers. Until then no claim here rests on a module or a database
having actually run.

**A finding's place is worked out here and is given up rather than guessed.**
The module sends offsets counted over the text it was given, and every body says
which text that was: the hash and the length the server recomputed. Against them
stands what we kept when we sent it (`src/lib/docs/snapshot.ts`), and the two
have to agree before a single number in that body is used. When they do not -
or when the body declares an offset unit the contract does not define - the
findings are all still shown, and shown without places, with the identifier of
the request on the card. The reason is that a highlight standing on coordinates
from another version of the text looks exactly like a correct one, so a finding
about page 4 quietly appears on page 5 and is read as our work rather than as a
defect. A list without places is a useful result; a place that is wrong costs
the trust in every place beside it.

**From there the finding lands on the text, and the text can be corrected under
it.** `src/lib/anchor/` turns each place a module sent into a place on the live
document: the offsets change unit once, at one boundary, from the code points of
the wire into the units a JavaScript string is made of; they catch up with
whatever was typed while the check ran; and then the text at them is compared
with the fragment the module quoted. Where it matches, that is the place. Where
it does not, the fragment is looked up by its own words and the neighbours that
came with it - as they are, composed, and with everything a text pipeline
flattens flattened - over an index of the document rather than by scanning it,
because a body can carry hundreds of thousands of places and a manuscript three
million characters. The whole pass runs in a worker. What comes back is a place
with a status, so a failure to find one is a card saying so rather than a
highlight in the wrong paragraph, and the share of relocated and lost places per
module is a number in telemetry rather than a letter to support.

**The findings are drawn over the text and the text stays editable.** The
highlights are a layer - the document is not changed by a character - and they
move with it: a paragraph inserted above a hundred findings shifts all hundred
by exactly its length, and an edit across one takes that highlight off, because
the module judged characters that are no longer there. The card stays, says so,
and keeps its way back to the place. Beside the text is the list of its
findings, walked with the arrows, and a press on either side selects the other.
Where a module sent a replacement there is a button that applies it as an
ordinary edit, so undo takes it back the way it takes back typing; where nothing
could be placed there is a way to point at the place by hand. None of this
starts a check: correcting the text changes only what will be downloaded.

**Connecting a module is its codes in the dictionary and one renderer of its
details** (`src/features/results/details/`), and that is enforced rather than
asserted: a test fails on the name of a module appearing in the code the four of
them share. Cite is the one exception the test allows, and not about the shape
of its findings - it proposes sources rather than reporting problems, and a
claim with its candidates is a screenful, so its card opens over the page.

## Commands

Use Node.js 24.15 or newer within the 24.x release line, then run `npm ci`.
The browser tests also need `npx playwright install chromium firefox`.

**Two commands cover everything.** `npm run check` is every check that needs
neither a browser nor the network, and `npm run verify` is that plus the build
and the browser lane - what to run before opening a pull request.

| Command                   | What it does                                                                              |
| ------------------------- | ----------------------------------------------------------------------------------------- |
| `npm run check`           | Formatting, lint, types, the tests, and the contract against its generated output         |
| `npm run verify`          | `build`, e2e, and then how long the page takes to open: everything there is               |
| `npm run dev`             | Development                                                                               |
| `npm run build`           | Runs `check` first, then the static build into `out/`, the headers and the bundle budgets |
| `npm start`               | Serves the built static output (without headers - for a quick look)                       |
| `npm run typecheck`       | `tsc --noEmit`                                                                            |
| `npm run lint`            | ESLint directly, not through `next lint`                                                  |
| `npm test`                | Vitest: architecture tests, contrast, dictionaries, contract                              |
| `npx playwright test`     | e2e: theme without a flash, CSP violations, headers - desktop and mobile                  |
| `npm run size`            | The bundle budgets on their own; `npm run build` already runs this                        |
| `npm run size:update`     | Re-records those sizes after a change that legitimately grew a page                       |
| `npm run speed`           | How long the first screen takes to open, on its own; `verify` already runs this           |
| `npm run speed:update`    | Re-records that time after a change that legitimately slowed it, on an idle machine       |
| `npm run contract`        | Regenerates the wire types, zod schemas and mocks from the contract                       |
| `npm run post -- "Title"` | Starts a blog post from the template                                                      |
| `npm run fonts`           | Re-vendors the fonts from upstream; never runs during a build                             |
| `npm run brand:assets`    | Redraws the tab icon and the social image from `brand.config.ts`                          |
| `npm run pdfjs:assets`    | Copies pdf.js character maps, standard fonts and wasm into `public/pdfjs`                 |
| `npm run workers:build`   | Builds the workers from `src/workers` into `public/workers`                               |
| `npm run probe:workers`   | Serves a page that starts a worker, to check a browser the lane cannot                    |

`typecheck`, `lint`, `test`, `playwright test`, `size`, `speed` and `contract` are the
parts the two commands above are made of. They stay because a failing step is
quicker to iterate on its own - not because there is an order to remember.

**The workers are built before the build and before `dev`**, by `prebuild` and
`predev`. There is no watch on them: after changing anything under
`src/workers` or `src/lib/parse`, run `npm run workers:build` again, or restart
`npm run dev`. The page is served from `public/workers`, so a stale build is a
stale worker rather than a compile error, and that is worth knowing before
spending an afternoon on it.

**A build cannot skip the checks**: `prebuild` runs `check`, so `npm run build`
is formatting, lint, types, tests and contract drift, then the build, the
default language copied to the root, the headers and the budgets. The fast CI
lane is that one command and nothing else, which is what keeps CI and a
developer's machine from slowly disagreeing about what "green" means.

**Six browser projects, and the folder says who a test is for.** `desktop` and
`mobile` are Chromium and run `e2e/shared` plus their own folder. `firefox` runs
the files whose answer is the engine's: whether a worker starts and reads a
document, whether the panes of a comparison stay level, a file dragged over the
window, the zone flying to the strip, a dissertation-sized list of findings, a finished
check run again over its result, and ten documents at once. Playwright's Firefox is a patched build that quietly
ignores `type: "module"`, so what that project exercises is the classic
fallback, which is exactly the path a browser like that takes in the product.
`reduced-motion` runs the end-to-end flows again with motion turned off, where
anything that waited for an animation to finish would hang. `snapshots-desktop`
and `snapshots-390` take pictures of the home page, a buffer and the results in
both themes and compare them pixel by pixel.

**The pictures are kept per platform.** Text is drawn by the operating system,
so `e2e/snapshots/screens.spec.ts-snapshots/` holds a Windows and a Linux copy
of each. The Linux copies are taken in the Playwright image the nightly lane
runs in, and a change that moves a pixel on purpose updates both:

```sh
npx playwright test e2e/snapshots --update-snapshots
docker run --rm --ipc=host -v "$PWD:/work" -w /work \
  mcr.microsoft.com/playwright:v1.66.1-noble \
  npx playwright test e2e/snapshots --update-snapshots
```

**`npm run probe:workers` is the other half**, and it is the one that speaks for
a real browser: it serves a page that starts a worker and reads a document
through it, and prints what the browser reports. Open it in whatever you want to
check - the browser on your desk, an old Safari, a phone on the same network.

`verify` needs a build for e2e and makes one, so run it directly - the
`scripts/serve-out.mjs` server starts on its own and serves the files with the
same headers as production. Browsers install once with
`npx playwright install chromium firefox`.

**Which server answers is a variable, not a branch in the code.**
`NEXT_PUBLIC_API_SOURCE` selects `mock` or `stand`, and both go through the same
`src/lib/api/client.ts`. The mock is not a development-only version: it serves
the contract's own example bodies from a service worker in the tab, it is the
same set of handlers the fast tests use, and it is what makes offline work and a
green browser lane possible without a server. A build made with `stand` ships
none of it. Pointing the browser lane at a real stand is
`NEXT_PUBLIC_API_SOURCE=stand NEXT_PUBLIC_API_ORIGIN=… npm run verify`, which is
exactly what the nightly contract job runs once `API_STAND_URL` is set.

Two checks stay outside `check` on purpose. `npm audit` needs the network, so it
is a CI step rather than something that breaks a build on a train; and
`npm run fonts` reaches upstream, which is why it is a weekly pull request
instead of a build step.

## What here is not allowed to reach into what

A rule written in prose survives until the first deadline, so each of these has
an enforcer. The linter catches direct imports and the test in
`src/test/architecture.test.ts` catches the way around them through a
re-export; both are needed.

- There is no network anywhere except `src/lib/api` and `src/lib/telemetry`.
- The types in `src/lib/api/wire` never leave `src/lib/api`: the shape of
  somebody else's JSON must not leak into the screens.
- Telemetry has no access to the registry of document texts - neither directly
  nor through a chain of imports.
- Intake and extraction (`features/intake`) know nothing about the buffer.
- The texts of documents live in one module, `src/lib/docs/registry.ts`, outside
  React and outside any store. Five places may reach it: intake, which fills it;
  the editor, which changes it; storage, which keeps it; the API, at the moment
  of sending; and `lib/export`, which assembles the file handed back.
- The contents of documents may live in IndexedDB and nowhere else - not in a
  Zustand persist store, not in `localStorage`, not in the queue of unsent error
  reports and not in the cache of the offline shell, which is why that cache
  never sees a request bound for the API at all. The store where they are
  allowed is exactly one, `src/lib/storage`, and the queue of reports keeps a
  database of its own written by `src/lib/telemetry`. Both halves of that rule
  are held by a test over the source rather than by care at each write.
- The contents of `features/` are mounted only through `next/dynamic` with
  `ssr: false`. The static text of a page lives in `components/marketing/`,
  otherwise it never reaches the HTML.
- The workers are built by us, into `public/workers`, and loaded from a fixed
  address. The application bundler ships `new Worker(new URL(…))` as a bootstrap
  that reads its chunk list out of its own address, and that bootstrap does not
  start in Firefox - silently, which is the one way a worker must never fail.
  Each is built twice, as a module worker and as a classic script that needs no
  module support, and a worker that has not said `ready` in three seconds is
  replaced by the second rather than waited on.
- Nothing is parsed outside a worker, and nothing is assembled outside one.
  `src/lib/parse` is reachable from `src/workers` and from the tests alone, the
  libraries of both directions are named in that one folder, and no code a
  worker runs touches the DOM or the network - the class of risk that comes with
  reading strangers' binary formats has moved from the server into the tab, and
  the worker is the box it is kept in. citation-js brings Node's HTTP clients
  with it for the addresses it can also read from; the worker build replaces
  them with a function that throws, so the box has no way out even where a
  library expected one.
- Comparing two versions cannot reach the layer that sends: the mode has
  nothing to send, and the architecture test says so rather than the prose. The
  comparison itself runs in its own worker, because it is one pass over both
  texts in full - a thesis against a thesis is six million characters, and on
  the thread the panes are drawn on that is seconds of a frozen tab with the
  caret in it.
- A bibliographic record is drawn by one component, wherever it appears. A
  search result and a candidate proposed for a claim are the same record in the
  contract, and two cards for it would differ by the second edit.
- There is one markdown parser in the project, and it is markdown-it. It arrived
  with the `.docx` export path, where `render()` builds the HTML the Word
  assembler reads, and the same library's tokens are what a preview is drawn
  from - one library answering both, so that what is shown and what is written
  out cannot disagree about where a heading ends. That HTML string exists for
  the length of one function and reaches no DOM.
- No text lives in component code - only dictionary keys; no colours live in the
  code - only `src/app/tokens.css`; the product name does not appear in `src/`.
- The dictionary is split where the product is. The provider at the root carries
  the namespaces the site's own pages read (`shellNamespaces` in
  `src/lib/i18n/messages.ts`); everything the working screen says - the cards,
  the states of an extraction, the findings, every refusal the server can give -
  is most of the dictionary and arrives in the chunk that screen arrives in, for
  the one language being read. Handed whole to the root, all of it is written
  into the HTML of every address, and the page of the privacy policy is served
  with the wording of a password prompt. A test holds the boundary in both
  directions, because a namespace read by a page and missing from the shell is a
  placeholder that appears only in a browser.
- Every text a developer reads here explains itself. No pointers into the
  planning documents - no section marks, no stage codes - because they are
  edited outside this repository and their numbering moves, so such a sentence
  becomes wrong without anything here noticing. Where a reference was carrying
  the explanation, the replacement is to say the thing itself. A test greps for
  them.
- One module writes to `localStorage`: `src/lib/theme`, plus the switch for
  automatic reports in `src/lib/telemetry`. Nothing of a document goes there.
- `crypto.randomUUID` and `crypto.subtle` are reached through
  `src/lib/webcrypto.ts` and nowhere else. Both exist only in a secure context -
  https and localhost - so a build opened over plain http from another machine,
  which `probe:workers` invites by name, has neither. Called directly they take
  out the identifier every document is given, the key that makes a submission
  repeatable and the hash every finding’s place is checked against; that module
  has a way through for both, and a grep test holds the rule.
- The password flows and the administration panel are not in this bundle at all,
  not even behind a flag that is off. Code that ships names the addresses it
  calls, and an address named in public JavaScript is one anybody can start
  knocking on: a reset arrives as a link to a server address, and the
  administration panel is a separate subdomain and a separate build. A test
  fails on either of them appearing in hand-written source.

## How to add and how to remove a check

A check is a file too: `content/en/features/scout.mdx`.

```mdx
---
order: 1 # position in the lists
icon: search # the card icon: search, code, message, shield, type, columns, check
name: Scout # the short name used on cards
summary: One sentence under the name on the card.
title: Scout — multi-source literature search # the page title, optional
description: The page subtitle and the description used in search results, optional
---

The text of the page follows.
```

Every place the check is mentioned comes out of that file: the card at the
bottom of the workspace screen, the card in the `/features/` list, the
`/features/scout/` page itself and the sitemap entry.

**Removing it means deleting the file.** Both cards, the address and the sitemap
entry disappear with it: there is nowhere left to read them from. Links to the
removed page from other texts will not break silently - a test walks every text
and fails if a link points at a page that does not exist.

## How to add a language

Two things, and neither of them is a route:

1. an entry in `locales` in `src/lib/i18n/routing.ts`;
2. `src/messages/{locale}.json` beside `en.json`, with the same keys - a test
   fails on a language that is a few keys behind, so a half-translated language
   cannot be published in silence.

The pages follow on their own. There is one tree, `src/app/[locale]/`, and its
folders are expanded from that list at build time. `hreflang`, the sitemap and
the links in the header and footer read the same list, so they start describing
the new language the moment it exists - and cannot describe one that does not.

**The third thing is the switcher**, and it is the only part not already built.
It belongs in the header beside the theme toggle and is left out while there is
one language, because a menu with a single row asks a question with one answer.
Its pieces are in place: `unlocalizedPath` in `src/lib/seo` turns the address
being read into the same page in another language - switching has to leave the
reader where they were - and its words wait in the `language` namespace of the
dictionaries, declared in `src/test/messages.test.ts` as text written ahead of
its screen.

**The tree does not hold the body of any page**: the route files delegate to
`src/components/pages/`, and a test fails on a page that renders markup of its
own or that lives outside `[locale]`.

Page text is per language as well: `content/{locale}/…`. A language whose
folder does not describe a check simply gets no page for that check, rather
than a page in the wrong language.

### Why the root is a copy

Every language is generated under its own prefix, `/en/` included, and
`scripts/postbuild-root-locale.mjs` then copies the default language's folder
to the top of `out/`. That is what makes `/privacy/` exist at all.

It looks roundabout until you try the alternatives. next-intl serves a default
language without a prefix through its `as-needed` mode, which rests on
middleware, and a static export has none. Building a second, unprefixed tree
beside this one works, but it makes two root layouts - and Next reloads the
whole document when navigation crosses between them, so switching language
would stop being instant, which is the one thing the language switcher must be.

The canonical form is the unprefixed one: `canonical`, `hreflang` and the
sitemap all name it, because `localizedPath` gives the default language no
prefix. The prefixed copy is left in place and advertised nowhere.

Nothing in the router produces the root, so nothing but a check notices when
the copy stops happening - which is why `/` and `/en/` are compared byte for
byte both in the e2e suite and by `scripts/check-headers.mjs` against a
deployed environment.

## How to add the text of a page

The rule follows from the URL: **the page path without slashes is the file
name.**

| Page               | File                            |
| ------------------ | ------------------------------- |
| `/privacy/`        | `content/en/privacy.mdx`        |
| `/mcp/`            | `content/en/mcp.mdx`            |
| `/features/scout/` | `content/en/features/scout.mdx` |

Front matter is optional here, but if `title` and `description` are set they
become the page title, the subtitle and the metadata - and then the page
describes itself in a single file. Without front matter, whatever is in the
dictionary is used.

While the file is missing, the page says the text is being prepared - a normal
state rather than a breakage. The opposite is checked too: a file no address
answers to fails a test. Otherwise text that had been written would sit silently
in the repository, never appearing on the site.

Such a file creates no new addresses: a page like `/privacy/` is also a
navigation entry, metadata and a decision about search indexing, so it is
declared in the list of routes (`src/lib/seo/routes.ts`). The checks are a
deliberate exception: there a new file is supposed to create a page.

## How to publish a blog post

A post is one file, `content/en/guides/{address}.mdx`, and the file is all there
is to do. The card in the `/guides/` list, the place on the home page, the page
of the post with its cover, the "Read next" row under the other posts, the
sitemap entry and what a search engine is told about the article are all laid
out from it when the site is built.

### Step by step

1. **Start from the template.** Either let the command make the file, with the
   title, today's date and the address filled in:

   ```bash
   npm run post -- "How to cite a preprint"
   # content/en/guides/how-to-cite-a-preprint.mdx
   ```

   or copy `content/post-template.mdx` into `content/en/guides/` by hand. The
   name of the file is the address of the post: lower-case Latin letters, digits
   and hyphens, ending in `.mdx`.

2. **Fill in the top of the file**, between the two `---` lines. The template
   explains every field where it stands; lines there that start with `#` are
   notes and are never shown.
3. **Write the text** under the second `---`, in place of the sample.
4. **Look at it**: `npm run dev`, then `http://localhost:3000/en/guides/`.
5. **Put the file on the `main` branch**, with git or on GitHub with "Add file →
   Upload files" in the `content/en/guides/` folder. That starts the build, and
   the build publishes the site.

Steps 1 and 4 need the project installed; the rest does not. A post can be
written and published from GitHub alone, by copying the template there.

### A whole post

```mdx
---
title: "How to cite a preprint"
summary: "When a preprint may be cited, and what the entry has to say."
date: 2026-01-15
tags: [References]
cover:
  sign: "v2"
  note: "published?"
  mark: circle
---

The first paragraph is set larger and opens with a tall first letter.

## Is there a published version?

Look it up by title, or run the list through [BibCheck](/features/bibcheck/).

1. Open the preprint's page.
2. Follow the link to the journal, if there is one.
```

### The fields

| Field     | Required | What it holds                                                                                         |
| --------- | -------- | ----------------------------------------------------------------------------------------------------- |
| `title`   | yes      | The title. Keep it between quotation marks: a bare colon breaks the file.                             |
| `summary` | yes      | One or two sentences, shown under the title and in search results.                                    |
| `date`    | yes      | The day of publication, `YYYY-MM-DD`. The newest post opens the list and the home page.               |
| `updated` | no       | The day of the last revision, shown on the page of the post.                                          |
| `tags`    | no       | A list. The first is the topic beside the date: References, BibTeX, LaTeX, Submission, AI assistants. |
| `cover`   | no       | The cover, described below.                                                                           |
| `quote`   | no       | A line from the post, up to 90 characters, shown in place of the cover's sign.                        |

The time a post takes to read is counted from its text. A post is published as
soon as its file is built, whatever day `date` names.

### The cover

A cover is written as text and drawn by the build, so there is no picture to
make. One description serves both themes: the colours come from the theme the
reader has on.

- **`sign`** - the large sign, up to 8 characters, always between quotation
  marks. A list of two or three, `["[1]", "[2]", "[3]"]`, becomes a column with
  every row ticked and the last one ringed.
- **`note`** - a few words in pencil, up to 32 characters.
- **`mark`** - what the pencil does to a single sign:

  | `mark`      | What is drawn                                    | Example                                 |
  | ----------- | ------------------------------------------------ | --------------------------------------- |
  | `underline` | A stroke under the sign                          | `sign: "DOI"`                           |
  | `wave`      | A wavy line, as under something doubtful         | `sign: "[?]"`                           |
  | `circle`    | A ring round the sign, the note below it         | `sign: "[1]"`, `note: "source?"`        |
  | `arrow`     | An arrow from the note to the sign               | `sign: "@"`, `note: "exists?"`          |
  | `insert`    | The note written in above the sign, with a caret | `sign: "CNN"`, `note: "neural network"` |
  | `bubble`    | A speech bubble round the sign                   | `sign: "Ask"`                           |

- **`tone`** - the ground: `peach`, `blue`, `ink`, `pink` or `paper`.

Everything here may be left out. Without `tone` the build picks a ground that
differs from the neighbouring post's, without `mark` a sign is underlined or,
when it has a note, gets the note written in above it, and without `cover` at
all the sign is the first letter of the title.

A quotation takes the place of the sign, and in the list such a post may be
shown as its quotation. The words between `<em>` and `</em>` are underlined in
pencil:

```yaml
quote: "“The fake ones don’t look <em>fake</em>.”"
```

### The text

Ordinary markdown: paragraphs, `**bold**`, `_italic_`, `` `code` ``, links,
lists and tables. Three things are worth knowing:

- `## Headings` divide the text into parts. The title is already on the cover and
  is not repeated in the text.
- A link to a page of this site is written from the root and ends in a slash:
  `[BibCheck](/features/bibcheck/)`.
- `<` and `{` are markup here. Write `\<` and `\{` for the characters themselves:
  `p \< 0.05`.

### When something is wrong

A misspelt field, a missing date, a file name that cannot be an address or a
link to a page that does not exist stops the build, and the site stays as it
was. The error names the file, the field and what is allowed:

```text
The front matter of en/guides/how-to-cite-a-preprint.mdx has the wrong shape:
cover.sign.0 - Too big: expected string to have <=8 characters
```

On GitHub it is in the "Actions" tab, in the run marked red. To see it before
the file is sent, run `npx vitest run src/test/content.test.ts`.

**Changing a post** means editing its file and setting `updated`; renaming the
file changes its address. **Removing a post** means deleting its file, as with a
check.

## Blocks inside the texts

Ordinary markdown is enough almost everywhere. Beyond it, three blocks are
available:

```mdx
<Card title="What Scout does">- First item - Second item</Card>

<Badges items={["Semantic Scholar", "OpenAlex", "Crossref"]} />

<Callout>A line with a call to action.</Callout>
```

There are deliberately few of them: a file holding text should stay text rather
than become layout.

## The API contract

The contract is one OpenAPI document, and it is written and agreed with the
backend developer outside this repository. Nothing here is the place to edit
it:

```text
the agreed API document           edited there, not here
  -> npm run contract:extract     lifts the OpenAPI block out of it
       contract/refscout-api.yaml committed, because CI cannot reach
                                  the document it came from
  -> npm run contract             regenerates everything below
       src/lib/api/wire/          the types and the zod schemas
       src/test/msw/handlers.gen.ts   the mocks
```

The extraction is deliberately not part of `npm run contract`: the document it
reads lives outside this repository, so a checkout in CI does not have it, and
the committed YAML is what every other step reads. CI re-runs `npm run contract`
and fails if the generated files have drifted from it.

**The mocks are the contract's own `examples`.** A response with no example
serves nothing, and that shows up as a missing handler rather than as a
fabricated body: there is no body to invent that would still be the contract.
The cases that have to exist are a clean finish, a partial failure, a whole job
failed, a skipped module, a finding pointing across documents, a Cite result
with both groups, and anchors of a kind this version of the schema does not
define. Adding a case means adding an example to the contract.

Nothing in the contract has been confirmed by the other side yet, so expect it
to move. It costs little when it does: no application code names a wire type -
the linter and the architecture test see to that - so a renamed schema reaches
exactly one hand-written file, `src/test/contract.test.ts`.

## How long the first screen may take to open

`speed.json` holds how long a first visit waits until the drop zone can take a
file, and **`npm run verify` measures it last**, after the browser lane and with
nothing beside it. It is the median of seven openings with nothing cached, in
Chromium, on a processor slowed four times and with 150 ms added to every
request. A series over the limit is measured again, up to three times, and the
quickest counts: a busy machine can only add to the time, so a page that really
became slower is over the limit in all three. The number is for comparing the page with itself: it is not the time a
visitor's own phone would show.

Two limits stand over it, and they answer different questions:

- **the recorded time plus `headroomPercent`** catches one change that slowed the
  page. Machines differ, so each kind has a number of its own - `win32`, `ci` -
  and `npm run speed:update` records it again, by a person and on an idle
  machine. A kind nobody has recorded yet prints its time and is held by the
  ceiling alone;
- **`ceilingMs`** catches a page that slows down a little with every recording.
  It holds on every machine, `speed:update` refuses to record a time over it, and
  it is only changed by hand.

The connection is not made narrower, because the local server sends files
uncompressed and the time would be of bytes nobody downloads. What a page weighs
is the next section.

## What a page is allowed to weigh

`budget.json` holds what each page actually cost when it was last measured, and
**`npm run build` checks it** - the post-build step says by how much a page went
over and prints the command that records a new size, so nobody has to remember
either. Re-recording is a person's job (`npm run size:update`) inside the change
that made the page heavier: the new number then arrives as a line in a diff
somebody can ask about, instead of as a limit quietly raised to fit.

Two pages are recorded, and the pair is the point. `/` is what a first visit
pays, being the landing page and the working screen at once; `/privacy/` is an
ordinary static page. **The difference between the two is what the working
screen adds on top of the shell**, and when that difference starts growing,
something that should arrive on demand is arriving up front.

**The third entry counts both builds of the workers, so it is larger than what
any one person downloads: a browser takes the module build or the classic one,
never both. The third entry is everything that arrives later**: every chunk the build
produced that no page asks for up front - pdf.js, mammoth, turndown, CodeMirror,
citation-js, unified-latex, markdown-it and the Word assembler.
It is one number rather than a cap per chunk, because the question worth asking
is how much the on-demand half has grown, and a per-chunk cap answers that only
for the chunk somebody thought to name. What keeps any of it out of the first
screen is the architecture test, not a budget.

## What the product says about itself

`src/lib/telemetry` is the one module that sends anything without a person
pressing a button, and every rule around it follows from that.

**Nothing of a document reaches it, and the type is what says so.** An event has
a `context` of numbers and flags - a string there is the door a fragment of
somebody's manuscript eventually arrives through - and a `code` that is an
enumeration plus a path, never a value. Exactly one free-text field exists, and
it is the sentence a person typed into the report form knowing they were typing
it. A run with one manuscript proves the absence of one substring for one
document, so the check is the shape of the event and not the run:
`src/test/telemetry.test.ts` walks every kind of event and reads the bodies the
receiver was actually handed.

**Collection may not fail and may not loop.** `track()` never throws, and a
failure inside the sender is swallowed instead of reported - an error report
that produces an error report is a recursion landing on the one person whose tab
has already broken. Identical events are collapsed by fingerprint with a count,
and a session has a ceiling on how many _different_ things it may report.

**A record leaves the queue on a confirmed send and never on an attempt.**
Unsent events wait in a database of their own (`refscout-telemetry`), so a
connection that drops while the answer is on its way loses nothing, and a
session that ended in a crash delivers its events on the next visit. The tab
going away is handled by `sendBeacon` on `pagehide` and on the first
`visibilitychange` to hidden - which is the event that matters on a phone, where
the tab is backgrounded first and killed later without a word. Batches go as
`text/plain` for the same reason: a request made during an unload has to be a
simple cross-origin one, and `application/json` earns a preflight there is no
time left for.

**There are two switches, and either one stops it.** The person's, a checkbox in
the footer of every page, remembered in `localStorage` beside the theme and
dropping the queue when it is turned off; and the receiver's, `collect: 'off'`
in the answer to a batch, so collection that has started causing trouble stops
without an emergency release. Neither touches "Report a problem", where what
will be sent is on screen with a tick beside every line before anything goes.

**Telemetry cannot reach the API layer or the texts.** Both are held by
`src/test/architecture.test.ts` rather than by care. The sender still has to obey
the switch that decides which server answers, so the shell hands it a callback
(`src/components/shell/feedback-mount.tsx`) instead of the module reaching for
one - and the callback is called only when a batch is actually due, so a page
nothing went wrong on loads none of it.

## The corpus of documents

The parsers are run against a corpus, and every document in it is built from
bytes in `src/test/corpus/` - a PDF with a broken cross-reference table, one
protected with a password, one whose pages are pictures, three hundred pages of
prose, a Word file with a table and a footnote, an archive that unpacks to
hundreds of megabytes. **No manuscript of anybody's is in this repository**, and
the way that stays true by accident as well as on purpose is that there is
nowhere to put one: a file somebody sends us is an unpublished work, and its
place is not in a git history. That is also why a bad parse reports numbers to
telemetry and never the text that produced it.

**What is checked are invariants, never a reference text.** A test comparing
extraction against a stored string turns red on every pdf.js release over one
space that moved; people stop fixing it, and then they turn it off. So the
questions are the ones that stay true across versions: how many pages, roughly
how much text, are the phrases still there, what share of it is printable, are
there replacement characters, did the metadata come out. For the formats that
are already text the invariant is exact instead: what was read is the file, byte
for byte, once the line endings are normalised. There is one encoding in the
product and it is UTF-8: a `.txt` is decoded like any other file, nothing
records what its bytes were written in, and nothing offers to change it.

**The way out is checked by going round the circle, not against a stored file.**
A `.docx` from the corpus is read, written back out and read again, and what is
compared is the structure that survived - headings, lists, tables, footnotes;
a stored file would turn red on the assembler's next release over one attribute
that moved. For the formats that are already text the circle is exact: the bytes
written out are the bytes that came in, the byte-order mark and the line ending
included. That last one runs against a browser's globals rather than Node's
(`src/test/docx-round-trip.test.ts`), because the assembler ships a build per
environment and the product uses the browser one.

Two things need a browser and live in the browser lane
(`e2e/shared/manuscripts.spec.ts`): that a worker starts at all, and that a
document written in Chinese is readable - which it is only if `public/pdfjs`
was copied, because without the character maps it extracts as an empty string
and is reported as a scan.

## Fonts

The font files are committed to `public/fonts` and the `@font-face` rules in
`src/app/fonts.css` are generated beside them. **A build reads them off the disk
and fetches nothing**, which is what `font-src 'self'` in the CSP says and what
keeps a release working when a package is withdrawn or a host is down.

They still stay current without anyone tracking versions:
`.github/workflows/fonts.yml` runs `npm run fonts` weekly and opens a pull
request when a family has moved. A face's metrics can change between releases,
so that arrives as a diff to look at rather than as something a deploy did.

Two choices in `scripts/sync-fonts.mjs` are worth knowing about. Literata is
taken on its optical-size files, so a heading and a footnote are drawn for
their sizes rather than being one drawing scaled - which costs about 58 kB on a
page that shows prose, a number no budget here is watching. And the generated
stylesheet ends with a face that is not ours: Georgia, with its box bent to
Literata's metrics, so that the moment the web font arrives is not a jump of
the whole page.

## Headers and the CSP

`config/security-headers.mjs` is the single source of truth. The post-build step
computes the hashes of each page's inline scripts, substitutes them into
`script-src` and writes `out/_headers` together with the reference file
`out/security-headers.json`. `scripts/check-headers.mjs <address>` compares a
deployed environment against that reference: a policy applied only in the
repository protects nobody.
