/**
 * Whether the keyboard in front of the person is an Apple one. On a Mac, an
 * iPad or an iPhone the paste key is Command, everywhere else it is Control,
 * and a hint naming the wrong key is a hint that does not work.
 *
 * The platform is read from User-Agent Client Hints where the browser offers
 * them and from `navigator.platform` where it does not: Safari and Firefox have
 * no Client Hints, and an iPad that asks for desktop pages reports itself
 * there as a Mac, which is the right answer for its keyboard.
 */
export function isApplePlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  const hints = (navigator as Navigator & { userAgentData?: { platform?: string } })
    .userAgentData;
  const platform = hints?.platform ?? navigator.platform;
  return /mac|iphone|ipad|ipod/i.test(platform);
}
