/**
 * The brand is a swappable layer. This file lives outside `src/` because the
 * product name never appears inside `src/`: a test greps the source for
 * it, and rebranding has to be an edit to one file rather than to a hundred
 * components.
 *
 * In the dictionaries the name is substituted through the {brandName}
 * parameter instead of being written into the text. The absolute site address
 * is not here - it comes from the NEXT_PUBLIC_SITE_URL environment variable,
 * because staging and production differ.
 */
export const brand = {
  /** Also drawn as outlines in brand.wordmark.ts; a new name needs a new drawing. */
  name: "RefScout",
  supportEmail: "support@refscout.app",
  /** The public server an AI assistant connects to. */
  mcpServer: "https://mcp.refscout.app/mcp",
  /** Legal entity shown on the /privacy page and in the footer of every page. */
  legalEntity: "Insectivora Oy",
  /** Where that entity is registered, named beside it in the footer. */
  legalCountry: "Finland",
  /**
   * The browser address-bar colour for each theme. This is the only place
   * outside src/app/tokens.css where a colour is written as a literal value:
   * <meta name="theme-color"> is HTML, and a CSS variable cannot be
   * substituted into it. The values must match --background of both themes,
   * which a test verifies.
   */
  themeColor: {
    light: "#ffffff",
    dark: "#0d0b0a",
  },
  /**
   * The tab icon and the social image are rasterised at build time, and a PNG
   * cannot hold a CSS variable any more than a <meta> tag can - which is the
   * same reason themeColor is written out above. The two values are the light
   * theme's --primary and --primary-foreground, and a test holds them to it.
   * One image serves both themes: the tile carries its own ground, so it does
   * not depend on the colour of the tab strip behind it.
   */
  mark: {
    background: "#24262b",
    foreground: "#ffffff",
  },
  /**
   * The accounts a shared link is attributed to. Only X reads one: it prints
   * the handle on the card as the publisher, through `twitter:site`. Facebook,
   * Instagram, WhatsApp and Telegram attribute a card to the domain and ask
   * for nothing here.
   *
   * Empty while there is no account, and the tag is then left out rather than
   * written empty - a card unfurls perfectly well without it. Filling this in
   * is the whole of what registering a handle costs us.
   */
  social: {
    /** The handle with its @, e.g. "@refscout". */
    x: "",
  },
} as const;

export type Brand = typeof brand;
