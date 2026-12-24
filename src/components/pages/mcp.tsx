import {
  Assistant,
  Assistants,
  ServerAddress,
} from "@/components/marketing/assistant-setup";
import { PageContent } from "@/components/marketing/page-content";
import { type Locale } from "@/lib/i18n";

/**
 * The address and the switch between assistants are handed to this page's text
 * alone. In the list every long text shares they would put their script on the
 * legal pages and the blog as well, which have no use for it.
 */
const blocks = { ServerAddress, Assistants, Assistant };

export function McpPage({ locale }: { readonly locale: Locale }) {
  return <PageContent route="/mcp/" titleKey="mcp" locale={locale} components={blocks} />;
}
