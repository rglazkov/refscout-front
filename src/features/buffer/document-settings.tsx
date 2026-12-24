"use client";

import { checks } from "@/features/checks";
import { type BufferItem } from "@/lib/domain";

/**
 * Everything a check needs besides the text, on the card of the document it
 * will read. Two things live here and they are the same kind of thing: the
 * settings of the check, and the other text it reads.
 *
 * Both belong to the document rather than to the job. A buffer holding two
 * manuscripts is an ordinary buffer, and two manuscripts have two subject areas
 * and two bibliographies; one set of switches over the whole run could not say
 * that, and would leave the person guessing which document it applied to.
 *
 * Only the checks ticked on this document appear. The panel answers "what will
 * happen to this file", so a section for a check that will not run on it is an
 * answer to a question nobody asked.
 */
export function DocumentSettings({ item }: { readonly item: BufferItem }) {
  return (
    /* A recessed tray with a panel per check standing on it. Four checks worth
       of switches in one bordered box is a single sheet a person has to read
       from the top to find the one section they came for; separating them costs
       nothing and makes the panel scannable. Each panel is the one the check's
       own record names, so a check joins this tray without a line here. */
    <div className="mt-2 space-y-2.5 rounded-lg border bg-muted p-2.5">
      {checks
        .filter((check) => item.checks.includes(check.id))
        .map(({ id, Settings }) => (
          <Settings key={id} item={item} />
        ))}
    </div>
  );
}
