/**
 * The list of routes is the source both for the sitemap and for the check that
 * every page has metadata. A new page that never made it here turns CI red.
 */
export type RouteId =
  | "home"
  | "features"
  | "guides"
  | "mcp"
  | "pricing"
  | "account"
  | "privacy"
  | "terms"
  | "aiUse"
  | "receipt";

export type RouteDefinition = {
  readonly id: RouteId;
  /** The path without a language prefix, always with a trailing slash. */
  readonly path: string;
  /** Pages that must appear neither in the sitemap nor in search results. */
  readonly indexable: boolean;
};

export const routes: readonly RouteDefinition[] = [
  { id: "home", path: "/", indexable: true },
  { id: "features", path: "/features/", indexable: true },
  // The blog. The interface calls it Blog; the address keeps the name the old
  // site gave it, because search engines already know its posts there.
  { id: "guides", path: "/guides/", indexable: true },
  // How to connect an AI assistant to the public server.
  { id: "mcp", path: "/mcp/", indexable: true },
  { id: "pricing", path: "/pricing/", indexable: true },
  { id: "account", path: "/account/", indexable: false },
  { id: "privacy", path: "/privacy/", indexable: true },
  { id: "terms", path: "/terms/", indexable: true },
  // Where the product uses a language model and where it does not. It is linked
  // from the footer of every page.
  { id: "aiUse", path: "/ai-use/", indexable: true },
  // The page the QR code on a verification receipt leads to, with the signed
  // token in the fragment. Each address is somebody's check, so none of it is
  // for a search engine. The build also writes it as /check-report.html, the
  // address the server signs into every receipt.
  { id: "receipt", path: "/check-report/", indexable: false },
];
