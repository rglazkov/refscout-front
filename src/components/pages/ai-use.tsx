import { DisclosureForm } from "@/components/marketing/disclosure-form";
import { PageContent } from "@/components/marketing/page-content";
import { type Locale } from "@/lib/i18n";

/**
 * The form is handed to this page's text alone: in the list every long text
 * shares, it would put its script on the legal pages and the blog as well.
 */
const blocks = { DisclosureForm };

export function AiUsePage({ locale }: { readonly locale: Locale }) {
  return (
    <PageContent route="/ai-use/" titleKey="aiUse" locale={locale} components={blocks} />
  );
}
