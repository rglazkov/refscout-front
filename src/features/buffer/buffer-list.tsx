"use client";

import * as React from "react";
import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { m } from "motion/react";

import { motionMs, motionTransition } from "@/components/motion/transitions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { cn } from "@/lib/cn";
import {
  mainItems,
  totalChars,
  useBufferStore,
  useEntitlementsStore,
  useUiStore,
} from "@/stores";
import { sendingItems } from "@/features/plan/compute";

import { DocumentCard } from "./document-card";

/**
 * The buffer: its heading, its two counters, and the list.
 *
 * The heading counts two things in two sentences. "In the buffer" and "Will be
 * sent" diverge the moment a document fails to parse or has its last tick
 * removed, and one number here would mean different things on adjacent
 * lines.
 */
export function BufferList() {
  const t = useTranslations("buffer");
  const format = useFormatter();
  const all = useBufferStore((state) => state.items);
  const clear = useBufferStore((state) => state.clear);
  // The list is a list of documents. What hangs off one - the bibliography, the
  // glossary file, the venue's requirements - is shown and removed on that
  // document's own card, and is not a row here.
  const present = mainItems(all);
  /*
   * The last document leaving folds the list away rather than taking it off the
   * screen at once: the list closes on the same movement that brings the first
   * screen back, so it keeps showing what it held until it is closed. What it
   * holds by then is out of reach - the fold around it is inert - and it is
   * let go as soon as the fold is over.
   */
  const [held, setHeld] = React.useState(all);
  const [folding, setFolding] = React.useState(false);
  const holding = mainItems(held).length > 0;
  if (present.length > 0 && held !== all) setHeld(all);
  if (present.length > 0 && folding) setFolding(false);
  if (present.length === 0 && holding && !folding) setFolding(true);
  React.useEffect(() => {
    if (!folding) return;
    const timer = window.setTimeout(() => {
      setHeld([]);
      setFolding(false);
    }, motionMs.slow);
    return () => window.clearTimeout(timer);
  }, [folding]);
  const items = present.length > 0 ? present : mainItems(held);
  const entitlements = useEntitlementsStore((state) => state.entitlements);
  const collapsed = useUiStore((state) => state.docListCollapsed);
  const setCollapsed = useUiStore((state) => state.setDocListCollapsed);
  const heading = React.useRef<HTMLButtonElement | null>(null);
  const list = React.useRef<HTMLUListElement | null>(null);
  const [gatherShifts, setGatherShifts] = React.useState<ReadonlyMap<string, number>>(
    () => new Map(),
  );
  const [confirmingClear, setConfirmingClear] = React.useState(false);

  // The same computation the line under the button uses: a check that access
  // is closed for drops out of both numbers or out of neither.
  const sending = sendingItems(all, entitlements);

  // A folded buffer opens itself when a document is added: otherwise dragging a
  // file in looks like nothing happened, and the next thing the person does is
  // drop it a second time.
  const count = items.length;
  const previous = React.useRef(count);
  React.useEffect(() => {
    if (count > previous.current) setCollapsed(false);
    previous.current = count;
  }, [count, setCollapsed]);

  const foldList = () => {
    const rows = Array.from(
      list.current?.querySelectorAll<HTMLElement>("[data-doc-id]") ?? [],
    );
    const firstTop = rows[0]?.getBoundingClientRect().top ?? 0;
    setGatherShifts(
      new Map(
        rows.map((row) => [
          row.dataset.docId ?? "",
          row.getBoundingClientRect().top - firstTop,
        ]),
      ),
    );
    setCollapsed(true);
  };

  if (items.length === 0) return null;

  return (
    <section className="mt-6" aria-labelledby="buffer-heading">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        {/* The caret and the word are one button, so the target is the size of
            the word rather than the size of the icon. */}
        <Button
          ref={heading}
          id="buffer-heading"
          type="button"
          variant="text"
          size="sm"
          className="-ms-1.5 min-h-0 gap-1.5 px-1.5 py-0.5 font-serif text-xl font-semibold tracking-display"
          aria-expanded={!collapsed}
          aria-controls="buffer-list"
          onClick={() => (collapsed ? setCollapsed(false) : foldList())}
        >
          <ChevronDownIcon
            className={cn(
              "transition-transform duration-[var(--motion-fast)] ease-[var(--ease-out)]",
              collapsed && "-rotate-90",
            )}
            aria-hidden="true"
          />
          {t("heading")}
        </Button>

        <Button
          type="button"
          variant="text"
          size="sm"
          onClick={() => setConfirmingClear(true)}
        >
          {t("clearAll")}
        </Button>
      </div>

      {/* The counters stay outside the button. They are the last numbers read
          before sending, they get selected and copied, and inside the button
          they would become part of its name - which would then change with
          every tick. */}
      <p
        className="mt-1 ps-5 font-mono text-sm text-muted-foreground"
        data-testid="buffer-counts"
      >
        {t("inBuffer", {
          documents: items.length,
          chars: format.number(totalChars(items)),
        })}
      </p>
      <p
        className="ps-5 font-mono text-sm text-muted-foreground"
        data-testid="sending-counts"
      >
        {t("willSend", {
          documents: sending.length,
          chars: format.number(totalChars(sending)),
        })}
      </p>

      {/* Clearing destroys every text in this browser, and there is nowhere to
          get any of it back from. The question is a dialogue: it takes the
          focus, puts the two answers side by side and gives the focus back. */}
      <ConfirmDialog
        open={confirmingClear}
        onOpenChange={setConfirmingClear}
        title={t("clearConfirmTitle")}
        body={t("clearConfirm", { documents: items.length })}
        confirmLabel={t("clearConfirmYes")}
        cancelLabel={t("cancel")}
        testId="clear-confirm"
        onConfirm={clear}
      />

      {collapsed ? (
        /* A folded list leaves a spine. Without it the screen says "5 documents
           in the buffer" and shows none, which reads as documents having gone
           missing rather than as a list being folded. */
        <div className="relative mt-3">
          <button
            type="button"
            data-testid="buffer-spine"
            aria-expanded={false}
            aria-controls="buffer-list"
            className="flex w-full items-center gap-2 rounded-lg border bg-card px-3 py-2 text-start text-sm hover:bg-accent-bg"
            onClick={() => {
              setCollapsed(false);
              // Unfolding from the spine removes the spine, so the focus is
              // handed to the heading: it controls the same list and stays.
              heading.current?.focus();
            }}
          >
            <ChevronRightIcon className="size-4 shrink-0" aria-hidden="true" />
            <span className="shrink-0 font-mono font-medium">
              {t("spineCount", { documents: items.length })}
            </span>
            <span className="hidden min-w-0 flex-1 truncate font-mono text-muted-foreground nav:inline">
              {items
                .slice(0, 3)
                .map((item) => item.name)
                .join(", ")}
              {items.length > 3 ? ` +${items.length - 3}` : ""}
            </span>
            <span className="ms-auto shrink-0 font-semibold text-primary">
              {t("show")}
            </span>
          </button>
          <div
            className="mx-2 h-1 rounded-b-lg border-x border-b bg-card"
            aria-hidden="true"
          />
          <div
            className="mx-4 h-1 rounded-b-lg border-x border-b bg-card"
            aria-hidden="true"
          />
        </div>
      ) : null}

      <m.ul
        ref={list}
        id="buffer-list"
        initial={false}
        animate={{ height: collapsed ? 0 : "auto" }}
        transition={motionTransition.gather}
        aria-hidden={collapsed}
        inert={collapsed}
        className="mt-3 overflow-hidden rounded-xl border bg-card shadow-sm"
      >
        {items.map((item, index) => (
          <DocumentCard
            key={item.id}
            item={item}
            gather={{
              collapsed,
              shift: gatherShifts.get(item.id) ?? 0,
              index,
            }}
          />
        ))}
      </m.ul>

      <p className="mt-2 text-xs text-muted-foreground">{t("nameOpensText")}</p>
    </section>
  );
}
