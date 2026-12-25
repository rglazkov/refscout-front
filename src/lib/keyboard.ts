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

/**
 * Whether pressing the paste key brings a text or a file into the page, which
 * is what makes a hint about it worth showing.
 *
 * It takes a keyboard, and no browser says whether there is one. A pointer that
 * hovers and points finely is the nearest sign: a computer has it, and so does
 * a tablet set up with a keyboard and a touchpad, while a phone or a tablet in
 * the hand does not.
 *
 * An iPad is the exception, with a keyboard or without. Every browser there
 * pastes only into a field being typed in, so the key pressed over the page
 * does nothing. It reports itself as a Mac, and is told from one by its touch
 * screen, which no Mac has.
 */
export function pasteKeyWorks(): boolean {
  if (typeof navigator === "undefined" || typeof window === "undefined") return false;
  if (isApplePlatform() && navigator.maxTouchPoints > 1) return false;
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}
