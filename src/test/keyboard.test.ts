import { afterEach, describe, expect, it, vi } from "vitest";

import { isApplePlatform, pasteKeyWorks } from "@/lib/keyboard";

// The paste hint names Command on Apple keyboards and Control on every other
// one, so the platform has to be told apart in each browser that reports it.
describe("isApplePlatform", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    [
      "Chromium on a Mac",
      { userAgentData: { platform: "macOS" }, platform: "MacIntel" },
      true,
    ],
    ["Safari and Firefox on a Mac", { platform: "MacIntel" }, true],
    ["an iPhone", { platform: "iPhone" }, true],
    ["an iPad", { platform: "iPad" }, true],
    [
      "Chromium on Windows",
      { userAgentData: { platform: "Windows" }, platform: "Win32" },
      false,
    ],
    ["Firefox on Linux", { platform: "Linux x86_64" }, false],
    [
      "Chromium on Android",
      { userAgentData: { platform: "Android" }, platform: "Linux armv8l" },
      false,
    ],
  ])("tells the keyboard apart on %s", (_name, navigator, apple) => {
    vi.stubGlobal("navigator", navigator);
    expect(isApplePlatform()).toBe(apple);
  });
});

// The hint is shown where the key does something: with a pointer that belongs
// to a keyboard, and never on an iPad, whose browsers paste only into a field.
describe("pasteKeyWorks", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const mac = { platform: "MacIntel" };
  it.each([
    ["a Mac", { ...mac, maxTouchPoints: 0 }, true, true],
    [
      "a Windows laptop with a touch screen",
      { platform: "Win32", maxTouchPoints: 10 },
      true,
      true,
    ],
    [
      "an Android tablet with a touchpad",
      { platform: "Linux armv8l", maxTouchPoints: 5 },
      true,
      true,
    ],
    ["an Android phone", { platform: "Linux armv8l", maxTouchPoints: 5 }, false, false],
    ["an iPad in the hand", { ...mac, maxTouchPoints: 5 }, false, false],
    [
      "an iPad with a keyboard and a touchpad",
      { ...mac, maxTouchPoints: 5 },
      true,
      false,
    ],
  ])("on %s", (_name, navigator, finePointer, works) => {
    vi.stubGlobal("navigator", navigator);
    vi.stubGlobal("window", { matchMedia: () => ({ matches: finePointer }) });
    expect(pasteKeyWorks()).toBe(works);
  });
});
