import { cn } from "@/lib/cn";

/**
 * A stack of manuscript pages with an upload badge: the picture of what the
 * drop zone takes. Drawn in the product colour and its tonal fill, so it
 * changes with the theme like everything else, and it is decoration - the
 * heading beside it says the same thing in words.
 */
export function ManuscriptIcon({ className }: { readonly className?: string }) {
  return (
    <svg viewBox="0 0 96 96" aria-hidden="true" className={cn("flex-none", className)}>
      <rect
        className="fill-primary-soft"
        x="20"
        y="16"
        width="46"
        height="62"
        rx="6"
        transform="rotate(-9 43 47)"
      />
      <path
        className="fill-popover stroke-primary"
        d="M30 12h26l14 14v52a6 6 0 0 1-6 6H30a6 6 0 0 1-6-6V18a6 6 0 0 1 6-6z"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        className="fill-none stroke-primary"
        d="M56 12v10a4 4 0 0 0 4 4h10"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        className="stroke-primary-soft"
        d="M33 38h22M33 47h28M33 56h16"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <circle className="fill-primary" cx="68" cy="72" r="16" />
      <path
        className="fill-none stroke-primary-foreground"
        d="M68 80V64m0 0-6 6m6-6 6 6"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
