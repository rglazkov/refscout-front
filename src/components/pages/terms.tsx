import { PageContent } from "@/components/marketing/page-content";
import { type Locale } from "@/lib/i18n";

export function TermsPage({ locale }: { readonly locale: Locale }) {
  return <PageContent route="/terms/" titleKey="terms" locale={locale} />;
}
