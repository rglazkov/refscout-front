import { ViewTransition } from "react";

/**
 * One page giving way to another. Every page is wrapped in this, so that
 * following a link fades a picture of the old page out over the new one, while
 * the header stays where it is. Only the departure is named here: the new page
 * arrives as itself rather than as a picture, and `PageArrival` moves it.
 *
 * It stands in each page rather than once in the document around them: the
 * document survives a navigation, and only something that is itself mounted and
 * unmounted has a departure.
 *
 * `default="none"` keeps it out of everything that happens inside a page - a
 * list that grows, a part that finishes loading. The movement itself is in
 * `globals.css`, under the class named here. A browser without view transitions
 * changes the page at once, as it would without this.
 */
export function PageTransition({ children }: { readonly children: React.ReactNode }) {
  return (
    <ViewTransition exit="page" default="none">
      {children}
    </ViewTransition>
  );
}
