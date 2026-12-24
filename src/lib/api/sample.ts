import { publicPath } from "@/lib/public-path";

/** The name the sample carries in the buffer, the same in every language. */
export const SAMPLE_NAME = "sample-manuscript.tex";

/**
 * The sample manuscript of a language, as a file.
 *
 * It is a static file served with the site, one per language, and it is handed
 * back as a `File` so that it enters the buffer by exactly the path a file the
 * person brought takes: the same reading, the same card, the same checks. A
 * sample with a path of its own would show a product that is not quite the one
 * the person will use.
 */
export async function getSampleFile(locale: string): Promise<File> {
  const response = await fetch(publicPath(`/samples/${locale}/${SAMPLE_NAME}`));
  if (!response.ok) throw new Error(`Sample not served: ${response.status}`);
  const text = await response.text();
  return new File([text], SAMPLE_NAME, { type: "text/plain" });
}
