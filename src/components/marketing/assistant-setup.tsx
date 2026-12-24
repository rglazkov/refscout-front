"use client";

import * as React from "react";

import { CopyButton } from "@/components/marketing/copy-button";
import { Segmented } from "@/components/ui/segmented";

/**
 * The two live blocks of the page that connects an assistant: the server's
 * address with a button that copies it, and the switch between the setups. Their
 * words come from the page's own text file, so a translation of the page is one
 * file.
 */

export function ServerAddress({
  url,
  copy,
  copied,
}: {
  readonly url: string;
  readonly copy: string;
  readonly copied: string;
}) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card px-4 py-3">
      <span className="font-mono text-base wrap-anywhere" data-testid="server-address">
        {url}
      </span>
      <CopyButton text={url} copy={copy} copied={copied} />
    </div>
  );
}

/** Which assistant's setup is open; the panels read it to know whether they are. */
const Chosen = React.createContext<string | null>(null);

type AssistantOption = { readonly value: string; readonly label: string };

export function Assistants({
  label,
  options,
  children,
}: {
  readonly label: string;
  readonly options: readonly AssistantOption[];
  readonly children: React.ReactNode;
}) {
  const [chosen, setChosen] = React.useState(options[0]?.value ?? "");

  return (
    <div className="mt-4">
      <Segmented label={label} value={chosen} options={options} onChange={setChosen} />
      <Chosen.Provider value={chosen}>{children}</Chosen.Provider>
    </div>
  );
}

/**
 * One assistant's steps. Every setup is in the page's HTML and all but the
 * chosen one are hidden, so a search engine reads them all.
 */
export function Assistant({
  id,
  children,
}: {
  readonly id: string;
  readonly children: React.ReactNode;
}) {
  const chosen = React.useContext(Chosen);
  return (
    <div hidden={chosen !== id} data-testid={`assistant-${id}`}>
      {children}
    </div>
  );
}
