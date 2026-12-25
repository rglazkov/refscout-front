"use client";

import * as React from "react";

/**
 * Whether this click asks for the page it is already on: a plain press of the
 * main button on a link to the same address. A press with a modifier opens a
 * tab, a link with a hash leads to a place on the page, and a link with a
 * target opens elsewhere, so none of those is a way back.
 */
function asksForThisPage(event: MouseEvent): boolean {
  if (event.defaultPrevented || event.button !== 0) return false;
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return false;
  if (!(event.target instanceof Element)) return false;

  const link = event.target.closest<HTMLAnchorElement>("a[href]");
  if (link === null || link.target !== "" || link.hash !== "") return false;
  return (
    link.origin === window.location.origin && link.pathname === window.location.pathname
  );
}

/**
 * Leads out of Scout and out of the comparison by the logo in the header.
 *
 * The two are modes of the start page and not pages, so the logo links to the
 * address the person is already on and the router has nothing to do. The header
 * belongs to every page and knows nothing of modes, which is why the click is
 * read here, and only while a mode is open. Only the mode changes: the
 * documents, the results and a check under way stay as they are.
 *
 * The click is read on its way down. On its way up the router has already
 * prevented the default of every link of its own.
 */
export function useLogoLeavesMode(open: boolean, leave: () => void): void {
  React.useEffect(() => {
    if (!open) return;
    const press = (event: MouseEvent) => {
      if (!asksForThisPage(event)) return;
      leave();
      window.scrollTo(0, 0);
    };
    document.addEventListener("click", press, true);
    return () => document.removeEventListener("click", press, true);
  }, [open, leave]);
}
