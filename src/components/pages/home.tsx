import { getTranslations } from "next-intl/server";

import { AssistantBlock } from "@/components/marketing/assistant-block";
import { BlogStrip } from "@/components/marketing/blog-strip";
import { CheckedAgainst } from "@/components/marketing/checked-against";
import { Differences } from "@/components/marketing/differences";
import { ExampleResult } from "@/components/marketing/example-result";
import { SubmissionAndPricing } from "@/components/marketing/submission-and-pricing";
import { TaskTiles } from "@/components/marketing/task-tiles";
import { WhyItMatters } from "@/components/marketing/why-it-matters";
import { FIRST_SCREEN_SLOTS } from "@/components/shell/first-screen";
import { preloadFont } from "@/components/shell/preload-font";
import { WorkspaceMount } from "@/components/shell/workspace-mount";
import { ZoneBoundary } from "@/components/shell/zone-boundary";
import { site } from "@/lib/brand";
import { richTags, type Locale } from "@/lib/i18n";
import { JsonLd, softwareApplicationJsonLd } from "@/lib/seo/json-ld";

/**
 * The workspace screen, and the landing page with it: the first screen with the
 * drop zone, the working screen under it, and what the product does below.
 *
 * The body of every page lives here rather than in `app/`, because each page
 * exists at two addresses - `/` for the default language and `/{locale}/` for
 * the rest - and a screen written twice is a screen that will differ by the
 * second edit.
 */
export async function HomePage({ locale }: { readonly locale: Locale }) {
  const t = await getTranslations("workspace");
  // The first heading carries its accent in italic, and it is the first thing
  // on the screen: fetched only when the stylesheet is read, the italic would
  // arrive a beat after the upright words around it.
  preloadFont("literata-latin-opsz-italic");

  return (
    <div className="home-workspace mx-auto max-w-6xl px-4 pt-4 pb-12 nav:pt-8">
      {/* What the address is, told to a crawler in its own vocabulary: the
          start page is the product, and the metadata beside it says only what
          the page is called. */}
      <JsonLd data={await softwareApplicationJsonLd(locale)} />
      <div className="workspace-empty-only">
        <div>
          {/* Two columns on a wide screen: the words on the left, the drop
              zone on the right. The zone and the mode buttons are the working
              screen's, which draws them into the two empty cells here. */}
          <div className="first-screen">
            {/* The heading and the lead are read rather than operated, so the
                pair is set in the serif as one region. */}
            <div className="first-head" data-region="reading">
              <p className="mb-[1.125rem] font-mono text-2xs tracking-[0.08em] text-primary uppercase">
                {t("eyebrow")}
              </p>
              <h1 className="text-3xl leading-[1.02] font-semibold tracking-display text-balance nav:text-4xl [&_em]:text-primary">
                {t.rich("title", richTags)}
              </h1>
            </div>
            {/* The lead keeps a measure of its own: past roughly sixty
                characters the eye loses the line it came from on the way
                back. */}
            <p
              className="first-lead text-lg leading-[1.55] text-pretty"
              data-region="reading"
            >
              {t("lead", { brandName: site.name })}
            </p>
            <div className="first-zone" id={FIRST_SCREEN_SLOTS.zone} />
            <div className="first-modes" id={FIRST_SCREEN_SLOTS.modes} />
          </div>
        </div>
      </div>

      {/* The outermost net. The zones inside the workspace carry their own, so
          what reaches this one is a failure of the screen itself rather than of
          any part of it. */}
      <ZoneBoundary zone="workspace">
        <WorkspaceMount />
      </ZoneBoundary>

      {/* What the product is, for whoever arrived without a manuscript in
          hand: what comes back, why it matters, what a pass finds, where the references are
          looked up, how to use it from an assistant, how it differs, the newest posts, and what a reference
          check costs. All of it is built once and sent as HTML; none of it
          adds a script to the page. */}
      <div className="workspace-empty-only workspace-empty-index">
        <div>
          <ExampleResult />
          <WhyItMatters />
          <TaskTiles locale={locale} />
          <CheckedAgainst />
          <AssistantBlock locale={locale} />
          <Differences />
          <BlogStrip locale={locale} />
          <SubmissionAndPricing locale={locale} />
        </div>
      </div>
    </div>
  );
}
