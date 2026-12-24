"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  DollarSignIcon,
  MenuIcon,
  NewspaperIcon,
  ShieldIcon,
  type LucideIcon,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/cn";
import { defaultLocale, isLocale } from "@/lib/i18n";
import { localizedPath, routes, type RouteId } from "@/lib/seo";

/**
 * The header items in two renderings of one list: as a row while it fits, and
 * behind a menu button once it does not (the `nav` breakpoint, 45rem).
 *
 * The items do not disappear on a narrow screen, they move: a section that
 * cannot be reached from a phone simply does not exist for half of the
 * visitors.
 *
 * "Tools" is the word for the features route and "Blog" the word for the
 * guides route: both addresses stay what the old site called them, which
 * search engines and old links already know. The disclosure is handled by the popover primitive, which keeps
 * aria-expanded, focus, Escape and outside-click dismissal on its own.
 */
const items: ReadonlyArray<{ readonly id: RouteId; readonly Icon: LucideIcon }> = [
  { id: "features", Icon: ShieldIcon },
  { id: "guides", Icon: NewspaperIcon },
  { id: "pricing", Icon: DollarSignIcon },
];

function useItems() {
  const pathname = usePathname();
  const active = useLocale();
  const locale = isLocale(active) ? active : defaultLocale;

  return items.flatMap(({ id, Icon }) => {
    const route = routes.find((candidate) => candidate.id === id);
    if (route === undefined) return [];
    const href = localizedPath(route.path, locale);
    return [{ id, Icon, href, current: pathname === href }];
  });
}

/** The row of items: visible while there is width for it. */
export function SiteNavLinks() {
  const t = useTranslations("nav");
  const resolved = useItems();

  return (
    <nav className="ms-2 hidden items-center gap-1 nav:flex">
      {resolved.map(({ id, href, current }) => (
        <Link
          key={id}
          href={href}
          aria-current={current ? "page" : undefined}
          // Pills with the controls' own shape and state film: hover and press
          // change the colour and pull the corners in, and nothing moves.
          className={cn(
            "control-shape inline-flex h-10 items-center px-3.5 text-sm font-medium text-nav-foreground [--control-h:2.5rem]",
            "hover:text-foreground active:text-foreground",
            current && "bg-primary-soft font-semibold text-primary-soft-foreground",
          )}
        >
          {t(id)}
        </Link>
      ))}
    </nav>
  );
}

/** The same items behind a button: shown once the row no longer fits. */
export function SiteNavMenu() {
  const t = useTranslations("nav");
  const resolved = useItems();

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outlined"
          size="icon-sm"
          // While the panel is open the trigger keeps the pressed film, so the
          // button and what came out of it read as one thing.
          className="nav:hidden"
          aria-label={t("menu")}
        >
          <MenuIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-56 p-1.5"
        // The menu opens on its first section, put there by hand: left to
        // itself, the popover skips links when it picks where the focus goes.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          if (event.currentTarget instanceof HTMLElement)
            event.currentTarget.querySelector<HTMLElement>("a[href]")?.focus();
        }}
      >
        <ul>
          {resolved.map(({ id, Icon, href, current }) => (
            <li key={id}>
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-sm px-2 py-2 text-sm transition-colors",
                  "hover:bg-accent-bg active:bg-accent-bg",
                  current && "bg-primary-soft font-semibold text-primary-soft-foreground",
                )}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                {t(id)}
              </Link>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
