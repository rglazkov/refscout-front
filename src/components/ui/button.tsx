import type * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";

import { cn } from "@/lib/cn";

/*
 * Every button in the product takes its shape from `.control-shape` in
 * globals.css: a pill at rest, corners pulled in while pressed, squarer when it
 * is a toggle that is on. Hover and press lay the state film over the fill; the
 * fill itself, the border and the box never change, so a state is a change of
 * colour and corners and nothing around the button moves. That is why no
 * variant below carries a hover or an active colour of its own.
 *
 * The height is written twice on purpose: once as the box (`h-*`) and once as
 * `--control-h`, which the shape reads to make the pill's corners exactly half
 * the height. A button given another height from outside keeps its pill only
 * if both are changed, which is a reason to pick a size rather than override.
 *
 * The box is a floor and not a fixed height. A button is never wider than the
 * row it stands in, and a label that does not fit there - a phone zoomed in, or
 * its text set larger - takes a second line and the button grows by it. While
 * there is room the label stays on one line, because the button does not
 * shrink to make space for its neighbours.
 */
const buttonVariants = cva(
  "control-shape inline-flex shrink-0 items-center justify-center gap-2 border border-transparent max-w-full text-center text-balance font-sans text-sm font-semibold disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        /* The one action a screen or a section is for. */
        filled: "bg-primary text-primary-foreground",
        /* A second action that still belongs to the product, and the "on" fill
           of a toggle that is a softer statement than the main action. */
        tonal: "bg-primary-soft text-primary-soft-foreground",
        /*
         * A secondary control carries its own surface, and there are two of
         * them because a control has to be seen against whatever it is standing
         * on. `outlined` is for the page ground, `outlinedOnCard` for inside a
         * card; each fill sits a full step from its own parent, and one shared
         * fill cannot do both - it clears one surface exactly by merging with
         * the other. The border is the input colour, which clears both surfaces
         * at the contrast a control's boundary needs.
         */
        outlined: "border-input bg-control-ground text-foreground",
        outlinedOnCard: "border-input bg-control-card text-foreground",
        /* Inside a surface drawn in the popover colour: a floating panel, or
           the drop zone, which is its own opaque surface over the page. */
        outlinedOnPopover: "border-input bg-control-popover text-foreground",
        /* No fill at rest: the state film alone shows it is a control. */
        text: "bg-transparent text-foreground",
        destructive: "bg-destructive text-destructive-foreground",
        /* A link set as a button keeps the look of a link: no fill, no film, no
           corners to move, and an underline under the pointer. */
        link: "bg-none text-primary underline-offset-4 hover:underline",
      },
      size: {
        /* Forty pixels: the header and the ordinary secondary actions. */
        default: "min-h-10 px-[1.125rem] py-1 [--control-h:2.5rem] has-[>svg]:px-4",
        /*
         * The smallest control in the product, and its height is a floor rather
         * than a taste. A pointer target has to be at least 24 px in both
         * directions (WCAG 2.2, Target Size (Minimum)), and a control set
         * exactly at the limit has no room left: the next tightening of a
         * padding, or an icon-only variant a shade smaller, takes it under
         * without anything failing. So it sits a step above the floor. It is
         * kept for the dense rows of a finding card, where a 36 px button would
         * make every finding a line taller.
         */
        xs: "min-h-7 gap-1.5 px-2.5 py-0.5 text-xs [--control-h:1.75rem] has-[>svg]:px-2 [&_svg:not([class*='size-'])]:size-3",
        /* Thirty-six: chips and small actions on a card. */
        sm: "min-h-9 gap-1.5 px-3.5 py-1 [--control-h:2.25rem] has-[>svg]:px-3",
        /* Forty-eight: the actions of a section. */
        lg: "min-h-12 px-[1.375rem] py-1.5 text-base [--control-h:3rem] has-[>svg]:px-5",
        /* Fifty-six: the main action of a screen, so that the end of the screen
           has an obvious end. */
        xl: "min-h-14 px-7 py-1.5 text-base [--control-h:3.5rem] has-[>svg]:px-6",
        icon: "size-10 [--control-h:2.5rem]",
        // Square, so the same floor applies to both of its sides at once.
        "icon-xs": "size-7 [--control-h:1.75rem] [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-9 [--control-h:2.25rem]",
        "icon-lg": "size-12 [--control-h:3rem]",
      },
    },
    defaultVariants: {
      variant: "filled",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "filled",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
