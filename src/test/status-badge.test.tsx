// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it } from "vitest";

import { StatusBadge } from "@/features/results/check-card";
import { type ModuleStatus } from "@/lib/domain";

import messages from "../messages/en.json";

const status = (score: number, critical = 0): ModuleStatus => ({
  state: "ok",
  attempt: 1,
  score,
  counts: { critical, warning: 0, info: 1 },
});

function badge(of: ModuleStatus, attention: number): string | null {
  const { container } = render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <StatusBadge status={of} attention={attention} />
    </NextIntlClientProvider>,
  );
  return container.textContent;
}

afterEach(cleanup);

describe("the word on a card", () => {
  it("is not Clear while a reference needs a look, whatever the score", () => {
    expect(badge(status(100), 1)).toBe("Take a look");
    expect(screen.queryByText("Clear")).toBeNull();
  });

  it("stays Clear when nothing is left to look at", () => {
    expect(badge(status(100), 0)).toBe("Clear");
  });

  it("keeps the stronger word when the score or a critical finding asks for it", () => {
    expect(badge(status(60), 3)).toBe("Needs work");
    expect(badge(status(95, 1), 1)).toBe("Needs work");
    expect(badge(status(30), 3)).toBe("Critical");
  });
});
