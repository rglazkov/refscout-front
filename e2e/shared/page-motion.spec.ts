import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * Changing the page and changing the theme are one movement each, drawn by the
 * browser from two pictures of the window. What can go wrong is silent: with no
 * movement at all the page still changes, so these tests ask the browser which
 * animations it ran rather than whether the destination was reached.
 */
type Ran = { readonly part: string; readonly name: string; readonly ms: number };

declare global {
  interface Window {
    ran: Ran[][];
    arrived: string[];
  }
}

/** Records every view transition the page starts and every arrival of a page. */
async function record(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.ran = [];
    window.arrived = [];
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = (options) => {
      const transition = start(options);
      transition.ready.then(
        () => {
          window.ran.push(
            document.getAnimations().flatMap((animation) => {
              // The browser also lists the layers that only stand still, as
              // animations with no name.
              if (!(animation instanceof CSSAnimation)) return [];
              const effect = animation.effect;
              if (!(effect instanceof KeyframeEffect)) return [];
              if (!effect.pseudoElement?.startsWith("::view-transition")) return [];
              return [
                {
                  part: effect.pseudoElement,
                  name: animation.animationName,
                  ms: Number(effect.getComputedTiming().duration),
                },
              ];
            }),
          );
        },
        () => {},
      );
      return transition;
    };
    document.addEventListener("animationstart", (event) => {
      if (event.target instanceof HTMLElement && event.target.tagName === "MAIN")
        window.arrived.push(event.animationName);
    });
  });
}

const ran = (page: Page): Promise<Ran[][]> => page.evaluate(() => window.ran);
const arrived = (page: Page): Promise<string[]> => page.evaluate(() => window.arrived);

const termsLink = (page: Page) =>
  page.getByRole("contentinfo").getByRole("link", { name: "Terms" });
const themeButton = (page: Page, name: "Light" | "Dark") =>
  page.getByRole("group", { name: "Theme" }).getByRole("button", { name });

async function openPrivacy(page: Page): Promise<void> {
  await page.goto("/privacy/");
  await page.waitForLoadState("networkidle");
}

/** From a page with no working screen to another, by a link both widths show. */
async function openPrivacyThenTerms(page: Page): Promise<void> {
  await openPrivacy(page);
  await termsLink(page).click();
  await expect(page).toHaveURL(/\/terms\/$/);
}

/**
 * Stretches the movement to seconds, so that a press made during it is made
 * during it on a slow machine as well.
 */
async function slowly(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.documentElement.style.setProperty("--motion-morph", "6s");
  });
}

/** A real press at real coordinates, which is where a picture would swallow it. */
async function pressAt(page: Page, target: Locator): Promise<void> {
  const box = await target.boundingBox();
  if (box === null) throw new Error("the control is not on the page");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

test("a followed link fades one page out over the next, on one clock", async ({
  page,
}) => {
  await record(page);
  await openPrivacyThenTerms(page);

  await expect.poll(async () => (await ran(page)).length).toBe(1);
  await expect.poll(() => arrived(page)).toEqual(["page-rise"]);
  const parts = (await ran(page))[0] ?? [];
  expect(parts.map((part) => part.name)).toContain("page-leave");
  // The header is a layer of its own, so the old page fades beneath it.
  expect(parts.some((part) => part.part.includes("old(site-header)"))).toBe(true);
  // Nothing new is a picture: a picture takes no presses.
  expect(parts.filter((part) => part.part.includes("-new("))).toEqual([]);

  // One duration for every layer, and none of the product's motion is longer
  // than three tenths of a second.
  const durations = new Set(parts.map((part) => part.ms));
  expect(durations.size).toBe(1);
  expect(Math.max(...durations)).toBeLessThanOrEqual(300);
  expect(Math.min(...durations)).toBeGreaterThan(100);
  await expect(page.locator("html")).not.toHaveAttribute("data-page-arriving");
});

test("the page that Back returns to arrives by itself", async ({ page }) => {
  await record(page);
  await openPrivacyThenTerms(page);
  await expect.poll(() => arrived(page)).toEqual(["page-rise"]);
  await expect(page.locator("html")).not.toHaveAttribute("data-page-arriving");

  await page.goBack();
  await expect(page).toHaveURL(/\/privacy\/$/);
  await expect.poll(() => arrived(page)).toEqual(["page-rise", "page-arrive"]);
  await expect(page.locator("html")).not.toHaveAttribute("data-page-arriving");
  expect(await ran(page)).toHaveLength(1);

  // The next link is an ordinary one again.
  await termsLink(page).click();
  await expect(page).toHaveURL(/\/terms\/$/);
  await expect
    .poll(() => arrived(page))
    .toEqual(["page-rise", "page-arrive", "page-rise"]);
});

test("Back pressed while a page is still arriving has an arrival of its own", async ({
  page,
}) => {
  await record(page);
  await openPrivacy(page);
  await page.evaluate(() => {
    document.documentElement.style.setProperty("--motion-morph", "2s");
  });
  await termsLink(page).click();
  // Until the movement is under way there is nothing for Back to interrupt.
  await expect.poll(() => arrived(page)).toEqual(["page-rise"]);

  await page.goBack();
  await expect(page).toHaveURL(/\/privacy\/$/);
  await expect.poll(() => arrived(page)).toEqual(["page-rise", "page-arrive"]);
  await expect(page.locator("html")).not.toHaveAttribute("data-page-arriving");
});

test("the header and the page answer a press while pages change", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await openPrivacy(page);
  await slowly(page);
  await termsLink(page).click();
  await expect(page.locator("html")).toHaveAttribute("data-page-arriving", "covered");

  // What a press in the middle of the window would land on, asked until the
  // browser has taken its picture and started to fade it, and only counted
  // while the fade is still going on.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const at = document.elementFromPoint(
          window.innerWidth / 2,
          window.innerHeight / 2,
        );
        const fading = document
          .getAnimations()
          .some(
            (animation) =>
              animation instanceof CSSAnimation &&
              animation.animationName === "page-leave",
          );
        return fading && at !== null && at.closest("main") !== null;
      }),
    )
    .toBe(true);
  await pressAt(page, themeButton(page, "Dark"));
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("the theme fades as one picture of the window", async ({ page }) => {
  await record(page);
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/privacy/");
  await themeButton(page, "Dark").click();

  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect.poll(async () => (await ran(page)).length).toBe(1);
  const parts = (await ran(page))[0] ?? [];
  expect(new Set(parts.map((part) => part.part))).toEqual(
    new Set(["::view-transition-old(root)"]),
  );
  await expect(page.locator("html")).not.toHaveAttribute("data-theme-fading");

  // The theme that is already on has nothing to fade to.
  await themeButton(page, "Dark").click();
  await expect(themeButton(page, "Dark")).toHaveAttribute("aria-pressed", "true");
  expect(await ran(page)).toHaveLength(1);
});

test("two quick presses on the theme end on the second", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/privacy/");
  await expect(themeButton(page, "Light")).toHaveAttribute("aria-pressed", "true");

  // Within one frame: the first swap has not reached the page when the second
  // press comes.
  await page.getByRole("group", { name: "Theme" }).evaluate((group) => {
    const [light, dark] = group.querySelectorAll("button");
    dark?.click();
    light?.click();
  });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("html")).not.toHaveAttribute("data-theme-fading");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("light");
});

test("the switch answers a press while the theme is still fading", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/privacy/");
  await slowly(page);
  await themeButton(page, "Dark").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme-fading", "covered");

  await pressAt(page, themeButton(page, "Light"));
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("with motion turned off nothing is seen to move", async ({ page }) => {
  await record(page);
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
  await openPrivacyThenTerms(page);
  await themeButton(page, "Dark").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).not.toHaveAttribute("data-theme-fading");

  for (const parts of await ran(page))
    for (const part of parts) expect(part.ms).toBeLessThan(1);

  await page.goBack();
  await expect(page).toHaveURL(/\/privacy\/$/);
  await expect(page.locator("html")).not.toHaveAttribute("data-page-arriving");
});
