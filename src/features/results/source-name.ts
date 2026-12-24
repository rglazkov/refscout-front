"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

/** A database by the name the dictionary gives it, or by its identifier. */
export function useSourceName(): (source: string) => string {
  const t = useTranslations("sources");
  return React.useCallback((source: string) => (t.has(source) ? t(source) : source), [t]);
}
