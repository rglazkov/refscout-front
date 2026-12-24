import { ExternalLinkIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { richTags } from "@/lib/i18n";

/**
 * Why a reference is worth checking: two measured figures, and what the product
 * does about each kind of mistake.
 *
 * A figure stands on the card with the study it comes from, as a link: a number
 * about invented references that could not itself be checked would be a poor
 * advertisement for checking them.
 */
const HEADING_ID = "why-title";

const STUDY = "https://pmc.ncbi.nlm.nih.gov/articles/PMC12658395/";
const ANALYSIS =
  "https://retractionwatch.com/2026/05/07/one-in-277-pubmed-indexed-papers-in-2026-shows-fabricated-references-says-analysis/";

export async function WhyItMatters() {
  const t = await getTranslations("workspace.why");
  const mono = (chunks: ReactNode) => <span className="font-mono text-sm">{chunks}</span>;
  // Written out key by key, so that each sentence can be traced from the
  // dictionary to the place it is said.
  const figures = [
    {
      figure: t("chatbotFigure"),
      body: t("chatbotBody"),
      source: t("chatbotSource"),
      href: STUDY,
    },
    {
      figure: t("papersFigure"),
      body: t("papersBody"),
      source: t("papersSource"),
      href: ANALYSIS,
    },
  ];
  const answers = [
    { id: "live", title: t("liveTitle"), body: t("liveBody") },
    { id: "errors", title: t("errorsTitle"), body: t.rich("errorsBody", { mono }) },
  ];

  return (
    <section aria-labelledby={HEADING_ID} className="px-3 pt-16">
      <h2
        id={HEADING_ID}
        className="font-serif text-2xl leading-[1.08] font-semibold tracking-display text-balance"
      >
        {t.rich("title", richTags)}
      </h2>

      <ul className="mt-6 grid grid-cols-1 gap-3 nav:grid-cols-2">
        {figures.map(({ figure, body, source, href }) => (
          <li
            key={href}
            className="flex flex-col gap-3 rounded-[2rem] bg-card px-5 py-6 nav:px-7"
          >
            <p className="flex flex-col gap-3">
              <span className="font-mono text-3xl leading-none font-semibold tracking-tight">
                {figure}
              </span>{" "}
              <span className="text-lg text-pretty">{body}</span>
            </p>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-auto inline-flex items-center gap-1.5 self-start rounded-sm text-sm text-muted-foreground underline decoration-foreground/40 underline-offset-4 hover:text-foreground"
            >
              {source}
              <ExternalLinkIcon className="size-3.5 shrink-0" aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>

      <ul className="mt-8 grid grid-cols-1 gap-6 nav:grid-cols-2">
        {answers.map(({ id, title, body }) => (
          <li key={id} className="flex flex-col gap-1.5 border-t border-border pt-4">
            <h3 className="font-serif text-xl leading-snug font-semibold tracking-display">
              {title}
            </h3>
            <p className="text-muted-foreground">{body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
