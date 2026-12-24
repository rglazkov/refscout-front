"use client";

import * as React from "react";
import { CopyIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

/** How long the button says that the text was copied. */
const COPIED_MS = 1600;

/**
 * Copies one piece of a page and says so on itself. The words come from the
 * page's text file, like the piece it copies.
 */
export function CopyButton({
  text,
  copy,
  copied,
  label,
}: {
  readonly text: string;
  readonly copy: string;
  readonly copied: string;
  /**
   * The id of the heading over the text, on a page with several of these
   * buttons: read out after the word on the button, it tells them apart.
   */
  readonly label?: string;
}) {
  const id = React.useId();
  const [done, setDone] = React.useState(false);

  return (
    <Button
      type="button"
      id={id}
      size="xs"
      variant="outlinedOnCard"
      aria-labelledby={label === undefined ? undefined : `${id} ${label}`}
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setDone(true);
          window.setTimeout(() => setDone(false), COPIED_MS);
        });
      }}
    >
      <CopyIcon aria-hidden="true" />
      {done ? copied : copy}
    </Button>
  );
}
