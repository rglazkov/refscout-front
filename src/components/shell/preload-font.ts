import ReactDOM from "react-dom";

import { publicPath } from "@/lib/public-path";

/**
 * Asks for one vendored font slice ahead of the stylesheet. Every page gets the
 * three upright Latin slices from the document shell; a page that sets something else above the
 * fold - the italic accent in the home page's first heading - asks for that
 * slice itself, so the other pages do not pay for a face they never draw.
 */
export function preloadFont(file: string): void {
  ReactDOM.preload(publicPath(`/fonts/${file}.woff2`), {
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  });
}
