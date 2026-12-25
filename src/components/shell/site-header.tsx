import Link from "next/link";
import { useTranslations } from "next-intl";

import { AccountLinkMount } from "@/components/shell/account-link-mount";
import { SiteNavLinks, SiteNavMenu } from "@/components/shell/site-nav";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { Logo, site, Wordmark } from "@/lib/brand";
import { type Locale } from "@/lib/i18n";
import { localizedPath } from "@/lib/seo";

/**
 * A floating pill: the mark and the name, the sections, the theme switch and
 * the way into the account. There are no per-tool tabs here and
 * none will appear at any stage: the product is one checker with several
 * built-in capabilities, not a row of separate tools.
 *
 * The pill stands clear of the window's edges and lets the page through: the
 * fill is thin and the page behind it is blurred, so what scrolls under it is
 * seen as moving behind glass rather than cut off at a bar. The fill sits on
 * the <header> itself and nowhere below it - the contrast test hides
 * everything inside the header and measures what is left, which has to be the
 * whole of what stands behind the links.
 *
 * The tint is not the same in both themes. What passes under the header is
 * dark text on a light ground in the light theme and light text on a dark
 * ground in the dark one, so it collides with the header's own links from
 * opposite directions. The light theme buys its transparency by darkening the
 * links (`--nav-foreground`); the dark theme keeps a denser tint, because its
 * links cannot be lightened much further without turning into body text. The
 * desktop test measures the pixels actually behind the letters at every scroll
 * position, in both themes, and holds the ratio at AA.
 */
export function SiteHeader({ locale }: { readonly locale: Locale }) {
  const t = useTranslations("nav");

  return (
    <header className="site-header sticky top-2 z-40 mx-auto mt-2 flex h-14 w-[calc(100%-1rem)] max-w-6xl items-center gap-[clamp(0.25rem,(100vw-14rem)*0.12,0.5rem)] rounded-full border border-border/70 bg-background/20 ps-3 pe-1.5 backdrop-blur-[18px] backdrop-saturate-[1.4] max-[14.5rem]:ps-1.5 nav:top-2.5 nav:mt-3 nav:w-[calc(100%-1.75rem)] nav:gap-4 nav:ps-4 dark:bg-background/60">
      {/* The link is given whatever width the controls leave, and shows the
          whole name where the name fits it and the mark alone where it does
          not. It is the space really left that decides, and not the width of
          the window: a narrow phone, a zoomed page and larger text in the
          controls all come to the same answer. The name gives way because it is
          the one thing here nobody has to press. Whichever of the two is shown,
          its own title names the link. */}
      <div className="@container flex min-w-8 flex-1 max-[14.5rem]:min-w-7 nav:[container-type:normal] nav:flex-none">
        <Link
          href={localizedPath("/", locale)}
          className="flex shrink-0 items-center rounded-full"
        >
          <Wordmark
            className="hidden h-8 w-auto text-primary nav:block nav:h-9 @min-[7rem]:block"
            title={t("home", { brandName: site.name })}
          />
          <Logo
            className="size-8 text-primary max-[14.5rem]:size-7 nav:hidden @min-[7rem]:hidden"
            title={t("home", { brandName: site.name })}
          />
        </Link>
      </div>

      <SiteNavLinks />

      {/* The language switcher belongs here, beside the theme. It is not
          mounted while there is one language: a menu with a single row is a
          control that asks a question with one answer. The parts it needs are
          in place - the locale list, `unlocalizedPath` and its words in the
          dictionary - so it arrives with the second language rather than
          before it.

          The controls stand clear of each other, so that a finger aimed at one
          does not land on its neighbour. Each also answers a press above and
          below itself, over the height of the pill, which is taller than a
          fingertip needs while the controls drawn in it are not.

          On a page too narrow for the row the controls draw closer together
          and lose inner space before anything leaves the pill. The narrowest
          pages are phones at twice their size, where a control that is small
          here is large under the finger. */}
      <div className="site-header-controls ms-auto flex items-center max-[14.5rem]:gap-0.5 nav:gap-4 [&_:is(a,button)]:relative [&_:is(a,button)]:after:absolute [&_:is(a,button)]:after:inset-x-0 [&_:is(a,button)]:after:-inset-y-2 max-[14.5rem]:[&>button]:w-7">
        <SiteNavMenu />
        <ThemeToggle />
        {/* The one control in the header whose word depends on the server's
            answer. It is served as the way in and says so; once the session
            is known, somebody who is already signed in reads the name of the
            place it leads to instead of an offer they have already taken. */}
        <AccountLinkMount
          href={localizedPath("/account/", locale)}
          signedOut={t("signIn")}
          signedIn={t("account")}
          className="px-[clamp(0.25rem,(100vw-14rem)*0.16,0.875rem)] max-[14.5rem]:text-xs"
        />
      </div>
    </header>
  );
}
