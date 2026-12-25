"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

/**
 * A sentence the server wrote, with its identifiers put into words.
 *
 * A finding's detail is the module's own sentence and it names things the way
 * the module's code does: "sentence_case, title_case", "openalex,
 * semantic_scholar". Only identifiers that are known are replaced - a database
 * by its name, a style of capitals by its words - so a key of the person's own
 * bibliography that happens to hold an underscore is left exactly as it is.
 */
export function usePlainDetail(): (detail: string) => string {
  const t = useTranslations("sources");
  return React.useCallback(
    (detail: string) =>
      detail.replace(/[a-z]+(?:_[a-z]+)*/g, (word) => {
        const id = word.replaceAll("_", "");
        if (t.has(id)) return t(id);
        return LETTER_CASES.has(word) ? word.replaceAll("_", " ") : word;
      }),
    [t],
  );
}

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
