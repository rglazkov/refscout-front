"use client";

import * as React from "react";
import { useDropzone } from "react-dropzone";
import { CheckIcon, TypeIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { limits } from "@/lib/docs";
import { isApplePlatform, pasteKeyWorks } from "@/lib/keyboard";

import { DropOverlay } from "./drop-overlay";
import { ManuscriptIcon } from "./manuscript-icon";
import { RefusalLine } from "./refusal-line";
import { type RefusalNotice } from "./use-intake";

/**
 * The drop zone. Inside it is a real `<input type="file" multiple>`, so the
 * system's own file dialogue is what opens and nothing is reimplemented;
 * react-dropzone supplies the drag handling around it.
 *
 * The field itself is not a control anybody reaches. It is rendered at zero
 * size and outside the tab order - that is what `getInputProps` produces, and
 * it is the right shape: the visible "Choose files" button is the control, it
 * is labelled, and it opens the dialogue by calling `open()`. So the field is
 * hidden from a screen reader as well, rather than sitting in the tree under
 * the label its library gives it, which is an English string in a product whose
 * every other word comes from the dictionary.
 *
 * It has two shapes. On the empty first screen it is the largest object there:
 * a column with the picture of a manuscript, every way of bringing a text in,
 * the sample, and what the product promises about the text. Once a document is
 * in the buffer it is a strip above the list, holding only the ways in, because
 * the person has already found out what the rest says.
 *
 * While the zone is on screen the whole window takes a file as well: the layer
 * that stretches over the page when a file is dragged in is the zone's own.
 */
/** Every format the product reads. */
const ACCEPTED = ".pdf,.docx,.txt,.md,.tex,.bib,.gls,.zip";

export function DropZone({
  onFiles,
  onPaste,
  onSample,
  refusals,
  busy,
  compact,
}: {
  readonly onFiles: (files: readonly File[]) => void;
  readonly onPaste: () => void;
  /** Puts the sample manuscript into the buffer; rejects when it cannot be fetched. */
  readonly onSample: () => Promise<void>;
  readonly refusals: readonly RefusalNotice[];
  readonly busy: boolean;
  /**
   * Once the buffer has a document the zone becomes a strip above the list; it
   * never leaves.
   */
  readonly compact: boolean;
}) {
  const t = useTranslations("workspace.dropzone");
  const zone = React.useRef<HTMLDivElement | null>(null);
  const [sample, setSample] = React.useState<"idle" | "loading" | "failed">("idle");

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop: (accepted: File[]) => onFiles(accepted),
    noClick: true,
    noKeyboard: true,
  });

  const loadSample = () => {
    setSample("loading");
    onSample().then(
      () => setSample("idle"),
      () => setSample("failed"),
    );
  };

  /*
   * The key the person's own keyboard pastes with, named wherever pressing it
   * works. It answers on the whole screen, so on the empty screen it is said
   * under the buttons and over a buffer at the end of their row.
   */
  const pasteHint = pasteKeyWorks() ? (
    <>
      {t("orPaste")}{" "}
      <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
        {isApplePlatform() ? t("pasteShortcutApple") : t("pasteShortcut")}
      </kbd>
    </>
  ) : null;

  return (
    <div ref={zone}>
      <div
        {...getRootProps()}
        data-testid="drop-zone"
        data-drag-active={isDragActive}
        data-compact={compact ? "" : undefined}
        className="drop-zone"
      >
        <input
          {...getInputProps()}
          accept={ACCEPTED}
          aria-hidden="true"
          aria-label={undefined}
          data-testid="file-input"
        />

        {/* The picture shrinks as the zone travels to the strip, on the clock
            of the journey, so the zone arrives as one object rather than
            swapping its picture on landing. */}
        <ManuscriptIcon
          className={cn(
            "transition-[width,height] duration-[var(--motion-slow)] ease-[var(--ease-out)]",
            compact ? "size-9" : "size-[4.5rem] nav:size-[6.5rem]",
          )}
        />

        <h2
          className={cn(
            "font-serif leading-[1.1] font-semibold tracking-display",
            compact ? "text-xl" : "text-2xl",
          )}
        >
          {compact ? t("titleMore") : t("title")}
        </h2>

        {compact ? (
          <p className="hidden font-mono text-2xs text-muted-foreground nav:block">
            {t("formats")}
          </p>
        ) : null}

        <div className="drop-zone-actions">
          <Button type="button" size={compact ? "lg" : "xl"} onClick={open}>
            {busy ? t("reading") : t("choose")}
          </Button>
          {/* Inside the zone, beside "choose files": bringing a file, dropping
              one and typing the text in are three ways of doing the same thing,
              and the zone is where the screen says so. On the empty screen the
              button speaks to somebody who came without a file; over a buffer
              that already holds one, it is simply what it does. */}
          <Button
            type="button"
            variant="outlinedOnPopover"
            size={compact ? "lg" : "xl"}
            onClick={onPaste}
          >
            <TypeIcon aria-hidden="true" />
            {compact ? t("paste") : t("pasteFirst")}
          </Button>
          {compact && pasteHint !== null ? (
            <span className="hidden text-sm text-muted-foreground nav:inline">
              {pasteHint}
            </span>
          ) : null}
        </div>

        {compact ? null : (
          <>
            {pasteHint === null ? null : (
              <p className="-mt-1.5 text-sm text-muted-foreground">{pasteHint}</p>
            )}
            <p className="-mt-1.5 text-xs text-muted-foreground">{t("noSignUp")}</p>

            {/* The sample goes into the buffer by the path a file takes, so
                what the person sees next is the product as they will use it. */}
            <Button
              type="button"
              variant="text"
              className="text-primary"
              disabled={sample === "loading"}
              onClick={loadSample}
              data-testid="try-sample"
            >
              {sample === "loading" ? t("sampleLoading") : t("sample")}
            </Button>
            {sample === "failed" ? (
              <p role="alert" className="-mt-2 text-xs text-critical">
                {t("sampleFailed")}
              </p>
            ) : null}

            {/* Two lines and two roles, because the face follows the role of
                the text. The formats are values - a closed list of tokens,
                scanned rather than read - and they are monospaced. What follows
                is a sentence addressed to a person, so it is set in the
                ordinary face, and only the quantities inside it are monospaced:
                a whole sentence in the monospaced face reads as the output of a
                program rather than as something said to somebody. */}
            <div className="flex flex-col items-center gap-1 text-xs text-muted-foreground">
              {/* Balanced, because on a phone the row wraps and an unbalanced
                  break leaves the last format alone on a line of its own. */}
              <p className="font-mono tracking-wide text-balance">{t("formats")}</p>
              <p>
                {t.rich("limits", {
                  maxSizeMb: Math.round(limits.maxFileBytes / (1024 * 1024)),
                  maxDocuments: limits.maxDocuments,
                  v: (chunks) => <span className="font-mono">{chunks}</span>,
                })}
              </p>
            </div>

            <ul className="flex flex-col items-center gap-1.5 text-xs text-muted-foreground">
              <li className="flex items-start gap-2 text-left">
                <CheckIcon
                  aria-hidden="true"
                  className="mt-px size-4 shrink-0 text-primary"
                />
                {t("promiseLive")}
              </li>
              <li className="flex items-start gap-2 text-left">
                <CheckIcon
                  aria-hidden="true"
                  className="mt-px size-4 shrink-0 text-primary"
                />
                {t("promiseStored")}
              </li>
            </ul>
          </>
        )}
      </div>

      {refusals.length === 0 ? null : (
        <ul
          role="alert"
          data-testid="intake-refusals"
          className="mt-3 space-y-1 rounded-lg border border-critical-border bg-critical-soft p-3 text-sm text-critical"
        >
          {refusals.map((notice, index) => (
            <li key={`${notice.name}-${index}`}>
              <RefusalLine notice={notice} />
            </li>
          ))}
        </ul>
      )}

      <DropOverlay zone={zone} onFiles={onFiles} />
    </div>
  );
}
