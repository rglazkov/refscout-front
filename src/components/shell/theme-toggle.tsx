"use client";

import { useSyncExternalStore } from "react";
import { MoonIcon, SunIcon, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { chooseTheme, resolveTheme, subscribeToTheme, type Theme } from "@/lib/theme";

/**
 * Two positions: light and dark. There is no separate "system" position in the
 * toggle - on a first visit whatever the environment says is selected, and
 * until the user touches the toggle the page follows the system.
 *
 * It is the same connected group as every other switch in the product - the
 * `.segmented` and `.segment` rules in globals.css - and differs in one thing
 * only: which position is on is decided by CSS, not by React state. Each
 * position carries the theme it stands for, and the rules light it up under the
 * same condition the colour tokens use, so the highlight is already correct on
 * the first paint - before hydration and without a choice being made on the
 * server. The state is needed only for `aria-pressed`, which cannot be expressed
 * in CSS, and it is kept out of the look for that reason: before hydration it
 * holds the server's guess, and the look would be wrong for a dark page.
 *
 * The hint is a tooltip rather than a `title`: `title` never appears on a touch
 * device, never appears on keyboard focus, and cannot be styled. The bubble is
 * hidden from assistive technology on purpose - the button is already named by
 * the same word, and `title` used to have it announced twice, once as the name
 * and once as the description.
 */
const options: ReadonlyArray<{ readonly value: Theme; readonly Icon: LucideIcon }> = [
  { value: "light", Icon: SunIcon },
  { value: "dark", Icon: MoonIcon },
];

/** There is no theme on the server; the real one arrives right after hydration. */
function serverTheme(): Theme {
  return "light";
}

export function ThemeToggle() {
  const t = useTranslations("theme");
  const theme = useSyncExternalStore(subscribeToTheme, resolveTheme, serverTheme);

  return (
    <div role="group" aria-label={t("label")} data-icons="" className="segmented">
      {options.map(({ value, Icon }) => (
        <Tooltip key={value}>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-pressed={theme === value}
              data-theme-position={value}
              onClick={() => {
                chooseTheme(value);
              }}
              className="segment"
            >
              <Icon className="size-4" aria-hidden="true" />
              <span className="sr-only">{t(value)}</span>
            </button>
          </TooltipTrigger>
          <TooltipContent aria-hidden="true">{t(value)}</TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
}
