"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

/**
 * A sentence the server wrote, with its identifiers put into words.
 *
 * A finding's detail is the module's own sentence and it names things the way
 * the module's code does: "sentence_case, title_case", "openalex,
 * semantic_scholar". Only identifiers that are known are replaced - a database
 * by its name, a style of capitals by its words - and only where they stand as
 * words of their own, so an address, a DOI and a key of the person's own
 * bibliography are left exactly as they are.
 */
export function usePlainDetail(): (detail: string) => string {
  const t = useTranslations("sources");
  return React.useCallback(
    (detail: string) =>
      detail.replace(/[a-z]+(?:_[a-z]+)*/g, (word: string, at: number) => {
        if (!standsAlone(detail, at, word.length)) return word;
        const id = word.replaceAll("_", "");
        if (LETTER_CASES.has(word)) return word.replaceAll("_", " ");
        if (!t.has(id)) return word;
        if (!EVERYDAY_WORDS.has(word)) return t(id);
        // "core" is a database and an everyday word: it is the database where
        // another one stands beside it in a list.
        const beside = [
          /([a-z_]+),\s*$/.exec(detail.slice(0, at))?.[1],
          /^,\s*([a-z_]+)/.exec(detail.slice(at + word.length))?.[1],
        ];
        return beside.some(
          (next) => next !== undefined && t.has(next.replaceAll("_", "")),
        )
          ? t(id)
          : word;
      }),
    [t],
  );
}

/**
 * Whether the word at this place stands on its own. One joined to a digit, a
 * slash, a hyphen, a colon or a dot inside a name is a piece of a key, a DOI or
 * an address; the full stop and the colon that end a phrase are not.
 */
function standsAlone(detail: string, at: number, length: number): boolean {
  const before = detail.slice(Math.max(0, at - 1), at);
  const after = detail.slice(at + length, at + length + 2);
  return !/[\w\-/.:@#%&=?+]/.test(before) && !/^(?:[\w\-/@#%&=?+]|[.:][\w/])/.test(after);
}

const EVERYDAY_WORDS: ReadonlySet<string> = new Set(["core"]);

const LETTER_CASES: ReadonlySet<string> = new Set([
  "sentence_case",
  "title_case",
  "lower_case",
  "upper_case",
  "all_caps",
]);

/** A database by the name the dictionary gives it, or by its identifier. */
export function useSourceName(): (source: string) => string {
  const t = useTranslations("sources");
  return React.useCallback((source: string) => (t.has(source) ? t(source) : source), [t]);
}
