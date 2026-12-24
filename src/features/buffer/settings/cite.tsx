"use client";

import * as React from "react";
import { PencilIcon, Trash2Icon, TypeIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/field";
import { countCodePoints, limits } from "@/lib/docs";
import { type BufferItem } from "@/lib/domain";
import { useBufferStore } from "@/stores";

import { PasteInEditor } from "../paste-in-editor";
import { Section } from "./section";

/**
 * Cite reads a piece of writing and proposes real sources for the claims in it,
 * so the setting that matters is which piece: the whole document, or a
 * paragraph or draft section pasted into the box. The box is a box rather than
 * a line because what goes into it is a passage of prose - a claim needs its
 * sentences around it before a source can be proposed for it.
 */
export function CiteSettings({ item }: { readonly item: BufferItem }) {
  const t = useTranslations("buffer.settings");
  const setOptions = useBufferStore((state) => state.setOptions);
  const options = item.options.cite;

  return (
    <Section module="cite">
      <label htmlFor={`cite-field-${item.id}`} className="block text-sm">
        {t("citeField")}
        <Input
          id={`cite-field-${item.id}`}
          aria-label={t("citeField")}
          surface="card"
          className="mt-1"
          placeholder={t("citeFieldPlaceholder")}
          data-testid="cite-field"
          value={options.field ?? ""}
          onChange={(event) => setOptions(item.id, "cite", { field: event.target.value })}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        {(["excerpt", "document"] as const).map((source) => (
          <Button
            key={source}
            type="button"
            size="xs"
            variant={options.source === source ? "filled" : "outlinedOnCard"}
            aria-pressed={options.source === source}
            data-testid={`cite-source-${source}`}
            onClick={() => setOptions(item.id, "cite", { source })}
          >
            {t(`citeSource.${source}`)}
          </Button>
        ))}
      </div>

      {options.source === "excerpt" ? (
        <Excerpt item={item} />
      ) : (
        <p className="text-xs text-muted-foreground">{t("citeWholeDocument")}</p>
      )}

      <label htmlFor={`max-per-claim-${item.id}`} className="block text-sm">
        {t("maxPerClaim")}
        <Input
          id={`max-per-claim-${item.id}`}
          aria-label={t("maxPerClaim")}
          type="number"
          min={1}
          max={20}
          surface="card"
          className="mt-1 font-mono"
          value={options.maxPerClaim}
          onChange={(event) =>
            setOptions(item.id, "cite", {
              maxPerClaim: Math.max(1, Number(event.target.value) || 1),
            })
          }
        />
      </label>
      <label htmlFor={`instructions-${item.id}`} className="block text-sm">
        {t("instructions")}
        <Textarea
          id={`instructions-${item.id}`}
          aria-label={t("instructions")}
          rows={3}
          surface="card"
          className="mt-1"
          value={options.instructions ?? ""}
          onChange={(event) =>
            setOptions(item.id, "cite", { instructions: event.target.value })
          }
        />
      </label>
    </Section>
  );
}

/**
 * The passage Cite reads. What goes in here is a paragraph or a draft section,
 * so it is written in the editor a document is read in - the same box the
 * bibliography and the requirements are pasted into - and the card shows what
 * is in the slot rather than a sliver of it.
 */
function Excerpt({ item }: { readonly item: BufferItem }) {
  const t = useTranslations("buffer.settings");
  const format = useFormatter();
  const setOptions = useBufferStore((state) => state.setOptions);
  const [writing, setWriting] = React.useState(false);
  const excerpt = item.options.cite.excerpt ?? "";
  const chars = countCodePoints(excerpt);
  const tooLong = chars > limits.maxCiteExcerptChars;

  return (
    <div className="space-y-1.5">
      <p className="text-sm">{t("excerpt")}</p>

      {excerpt === "" ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md border-[1.5px] border-dashed border-input px-2.5 py-2">
          <span className="flex-1 text-xs text-muted-foreground">
            {t("excerptEmpty")}
          </span>
          <Button
            type="button"
            variant="outlinedOnCard"
            size="xs"
            data-testid="cite-excerpt-write"
            onClick={() => setWriting(true)}
          >
            <TypeIcon aria-hidden="true" />
            {t("excerptPaste")}
          </Button>
        </div>
      ) : (
        <div
          className="flex flex-wrap items-center gap-2 rounded-md border bg-control-card px-2.5 py-2"
          data-testid="cite-excerpt"
        >
          <span className="min-w-0 flex-1 truncate text-sm">{firstLine(excerpt)}</span>
          <span className="font-mono text-xs text-muted-foreground">
            {t("excerptVolume", { chars: format.number(chars) })}
          </span>
          {/* On a control fill, so it takes the other surface. */}
          <Button
            type="button"
            variant="outlined"
            size="xs"
            data-testid="cite-excerpt-write"
            onClick={() => setWriting(true)}
          >
            <PencilIcon aria-hidden="true" />
            {t("excerptOpen")}
          </Button>
          <Button
            type="button"
            variant="text"
            size="icon-sm"
            aria-label={t("excerptClear")}
            onClick={() => setOptions(item.id, "cite", { excerpt: "" })}
          >
            <Trash2Icon aria-hidden="true" />
          </Button>
        </div>
      )}

      {tooLong ? (
        <p role="alert" className="text-xs text-critical">
          {t("excerptTooLong", { limit: limits.maxCiteExcerptChars })}
        </p>
      ) : null}

      <PasteInEditor
        open={writing}
        title={t("excerpt")}
        initial={excerpt}
        confirmLabel={t("excerptUse")}
        onClose={() => setWriting(false)}
        onDone={(text) => setOptions(item.id, "cite", { excerpt: text })}
      />
    </div>
  );
}

/** The opening of the passage, so the filled slot says which passage it holds. */
function firstLine(text: string): string {
  const line = text.trim().split(/\r?\n/, 1)[0] ?? "";
  return line.length > 120 ? `${line.slice(0, 120)}…` : line;
}
