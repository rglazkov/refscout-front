import { llmsText } from "@/lib/seo/llms";

export const dynamic = "force-static";

/** The product described for a language model, in the plain text it reads best. */
export function GET(): Response {
  return new Response(llmsText(), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
