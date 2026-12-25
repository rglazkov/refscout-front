"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";

const ATTRIBUTE = "data-page-arriving";

/**
 * The arrival of a page. The page itself moves, not a picture of it: a picture
 * takes no presses, and somebody who already knows where they are going should
 * not have to wait for the movement to end.
 *
 * It comes in two forms. After a followed link the browser fades a picture of
 * the old page out on top, and the new one only has to rise beneath it. After
 * Back and Forward there is no such picture - React changes the page at once
 * for them, so that the browser can put the scroll position back - and the page
 * fades in by itself. A browser without view transitions gets the second form
 * for every navigation.
 *
 * A swipe back that the browser has animated itself is left alone: a second
 * movement after the first would read as a stutter.
 */
export function PageArrival() {
  const pathname = usePathname();
  const traversal = useRef<"none" | "ours" | "browser">("none");
  const shown = useRef<string | null>(null);

  useEffect(() => {
    // Captured, so that it is heard before the router's own listener, which
    // may change the page before the next listener gets its turn.
    const onPopState = (event: PopStateEvent): void => {
      if (window.location.pathname === shown.current) return;
      traversal.current = event.hasUAVisualTransition ? "browser" : "ours";
    };
    window.addEventListener("popstate", onPopState, { capture: true });
    return () => {
      window.removeEventListener("popstate", onPopState, { capture: true });
    };
  }, []);

  // Before the paint: a frame later the page would be seen whole, vanish, and
  // only then arrive. It is also the moment between the browser's picture of
  // the old page and its look at the new one, which the styles rely on.
  useLayoutEffect(() => {
    const how = traversal.current;
    traversal.current = "none";
    const here = window.location.pathname;
    const changed = shown.current !== null && shown.current !== here;
    shown.current = here;

    const root = document.documentElement;
    const main = document.querySelector("main");
    if (!changed || how === "browser" || main === null) return;

    const covered = how === "none" && typeof document.startViewTransition === "function";
    const settle = (): void => {
      root.removeAttribute(ATTRIBUTE);
      main.removeEventListener("animationend", onEnd);
      main.removeEventListener("animationcancel", onEnd);
    };
    // Animations inside the page end here too, and so does the arrival this one
    // cut short: Back pressed mid-movement cancels the old animation after the
    // new one is asked for, and its event must not end the new one.
    const name = covered ? "page-rise" : "page-arrive";
    const onEnd = (event: AnimationEvent): void => {
      if (event.target === main && event.animationName === name) settle();
    };
    root.setAttribute(ATTRIBUTE, covered ? "covered" : "alone");
    main.addEventListener("animationend", onEnd);
    main.addEventListener("animationcancel", onEnd);
    return settle;
  }, [pathname]);

  return null;
}
