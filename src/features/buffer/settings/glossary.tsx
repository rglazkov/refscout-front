"use client";

import { useTranslations } from "next-intl";

import { Input } from "@/components/ui/field";
import { type BufferItem } from "@/lib/domain";
import { useBufferStore } from "@/stores";

import { AttachmentField } from "../attachment-field";
import { Section } from "./section";

/** Glossary's settings, and the glossary file it reads beside the document. */
export function GlossarySettings({ item }: { readonly item: BufferItem }) {
  const t = useTranslations("buffer.settings");
  const setOptions = useBufferStore((state) => state.setOptions);

  return (
    <Section module="glossary">
      <AttachmentField item={item} slot="glossary" />
      <label htmlFor={`domain-${item.id}`} className="block text-sm">
        {t("domain")}
        <Input
          id={`domain-${item.id}`}
          aria-label={t("domain")}
          surface="card"
          className="mt-1"
          value={item.options.glossary.domain ?? ""}
          onChange={(event) =>
            setOptions(item.id, "glossary", { domain: event.target.value })
          }
        />
      </label>
    </Section>
  );
}
