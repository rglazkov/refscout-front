import { afterEach, describe, expect, it, vi } from "vitest";

import { isApplePlatform } from "@/lib/keyboard";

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
