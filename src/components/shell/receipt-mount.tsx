"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { NextIntlClientProvider, useLocale } from "next-intl";
import type { AbstractIntlMessages } from "next-intl";

import { startApiSource } from "@/lib/api";
import { loadMessages } from "@/lib/i18n";

/**
 * The mount point of the receipt page. The receipt is read from the server by
 * the code in the address, and that address only exists in a browser - the
 * page is built once, ahead of time, for every code there will ever be.
 */
const ReceiptScreen = dynamic(
  () =>
    import("@/features/receipt/receipt-screen").then((module) => module.ReceiptScreen),
  { ssr: false },
);

export function ReceiptMount() {
  const locale = useLocale();
  const [messages, setMessages] = React.useState<AbstractIntlMessages | null>(null);

  React.useEffect(() => {
    let live = true;
    void loadMessages(locale).then((loaded) => {
      if (live) setMessages(loaded);
    });
    return () => {
      live = false;
    };
  }, [locale]);

  // As on the account page: started as the screen is drawn, and waited for by
  // the request rather than by the screen.
  React.useEffect(() => {
    void startApiSource().catch(() => undefined);
  }, []);

  if (messages === null) return null;

  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <ReceiptScreen />
    </NextIntlClientProvider>
  );
}
