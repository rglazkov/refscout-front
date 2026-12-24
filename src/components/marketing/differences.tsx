import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { site } from "@/lib/brand";
import { richTags } from "@/lib/i18n";

/**
 * Three things that set the product apart, side by side under a rule each: how a
 * verdict is reached, what kind of manuscript it is made for, and what happens to
 * the text. Each is a short serif heading and one line of support, and every
 * claim in them is a fact about how the product works rather than a promise
 * about what it will find.
 */
const HEADING_ID = "differences-title";

export async function Differences() {
  const t = await getTranslations("workspace.differences");
  const mono = (chunks: ReactNode) => <span className="font-mono text-xs">{chunks}</span>;
  // Written out key by key, so that each sentence can be traced from the
  // dictionary to the place it is said.
  const items = [
    { id: "noModel", title: t("noModelTitle"), body: t("noModelBody") },
    { id: "latex", title: t("latexTitle"), body: t.rich("latexBody", { mono }) },
    { id: "storage", title: t("storageTitle"), body: t("storageBody") },
  ];

  return (
    <section aria-labelledby={HEADING_ID} className="px-3 pt-16">
      <h2
        id={HEADING_ID}
        className="font-serif text-2xl leading-[1.08] font-semibold tracking-display text-balance"
      >
        {t.rich("title", { ...richTags, brandName: site.name })}
      </h2>
      <ul className="mt-6 grid grid-cols-1 gap-6 nav:grid-cols-3">
        {items.map((item) => (
          <li key={item.id} className="flex flex-col gap-1.5 border-t border-border pt-4">
            <h3 className="font-serif text-xl leading-snug font-semibold tracking-display">
              {item.title}
            </h3>
            <p className="text-muted-foreground">{item.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
