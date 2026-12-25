"use client";

import * as React from "react";

import { available, database, DATABASE, VERSION } from "./db";
import { DRAFT_KEY } from "./records";
import { subscribeToWrites } from "./writer";

/**
 * Whether this browser is holding any text of the person's: a document, of the
 * current check or the previous one, or a draft typed into the paste overlay.
 * Everything else that is stored is about one of those.
 *
 * It is asked on every page, so it leaves a browser that never stored anything
 * as it was: a database that does not exist is not created to be found empty.
 * One written by another version of the product is not opened either. Opening it
 * would carry it over or discard it, which is the working screen's to do and to
 * report - and what an older version left behind is there to be deleted.
 */
export async function holdsText(): Promise<boolean> {
  if (!available()) return false;
  try {
    if (typeof indexedDB.databases === "function") {
      const found = (await indexedDB.databases()).find(({ name }) => name === DATABASE);
      if (found === undefined) return false;
      if (found.version !== VERSION) return true;
    }
    const db = await database();
    if ((await db.count("documents")) > 0) return true;
    const draft = (await db.get("session", DRAFT_KEY)) as
      { readonly text?: unknown } | undefined;
    return typeof draft?.text === "string" && draft.text !== "";
  } catch {
    // Storage that will not answer has nothing in it that could be shown, and
    // the refusal is recorded where the database is opened.
    return false;
  }
}

/**
 * The same answer as a screen reads it, kept true while the page is open. It is
 * asked again after every write of this tab, and on the way back to the tab,
 * because another one may have written in the meantime.
 */
export function useHoldsText(): boolean {
  const [holds, setHolds] = React.useState(false);

  React.useEffect(() => {
    let live = true;
    let asking = false;
    let again = false;
    // One question at a time. Typing writes on every key, and the writes that
    // land while an answer is on its way are covered by one more question.
    const ask = async () => {
      if (asking) {
        again = true;
        return;
      }
      asking = true;
      do {
        again = false;
        const answer = await holdsText();
        if (live) setHolds(answer);
      } while (again && live);
      asking = false;
    };
    const askNow = () => void ask();

    askNow();
    const unsubscribe = subscribeToWrites(askNow);
    document.addEventListener("visibilitychange", askNow);
    return () => {
      live = false;
      unsubscribe();
      document.removeEventListener("visibilitychange", askNow);
    };
  }, []);

  return holds;
}
