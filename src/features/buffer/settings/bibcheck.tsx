"use client";

import { useTranslations } from "next-intl";

import { Checkbox } from "@/components/ui/checkbox";
import { type BufferItem } from "@/lib/domain";
import { useBufferStore } from "@/stores";

import { AttachmentField } from "../attachment-field";
import { Choice, Section } from "./section";

/** BibCheck's settings, and the bibliography it reads beside the manuscript. */
export function BibcheckSettings({ item }: { readonly item: BufferItem }) {
  const t = useTranslations("buffer.settings");
  const setOptions = useBufferStore((state) => state.setOptions);
  const options = item.options.bibcheck;
  const set = (patch: Partial<typeof options>) => setOptions(item.id, "bibcheck", patch);

  return (
    <Section module="bibcheck">
      {/* The bibliography is not a document of the buffer: it is what BibCheck
          on this manuscript reads, and it is brought in here. */}
      <AttachmentField item={item} slot="bibcheck" />
      <label
        htmlFor={`verify-live-${item.id}`}
        className="flex items-center gap-2 text-sm"
      >
        <Checkbox
          id={`verify-live-${item.id}`}
          checked={options.verifyLive}
          onCheckedChange={(checked) => set({ verifyLive: checked === true })}
        />
        {t("verifyLive")}
      </label>
      <label
        htmlFor={`show-orphans-${item.id}`}
        className="flex items-center gap-2 text-sm"
      >
        <Checkbox
          id={`show-orphans-${item.id}`}
          checked={options.showOrphans}
          onCheckedChange={(checked) => set({ showOrphans: checked === true })}
        />
        {t("showOrphans")}
      </label>
      <label
        htmlFor={`count-commented-${item.id}`}
        className="flex items-center gap-2 text-sm"
      >
        <Checkbox
          id={`count-commented-${item.id}`}
          checked={options.countCommented}
          onCheckedChange={(checked) => set({ countCommented: checked === true })}
        />
        {t("countCommented")}
      </label>
      <label
        htmlFor={`unify-keys-${item.id}`}
        className="flex items-center gap-2 text-sm"
      >
        <Checkbox
          id={`unify-keys-${item.id}`}
          checked={options.unifyKeys}
          onCheckedChange={(checked) => set({ unifyKeys: checked === true })}
        />
        {t("unifyKeys")}
      </label>
      <Choice
        id={`key-format-${item.id}`}
        label={t("keyFormat")}
        value={options.keyFormat}
        onValueChange={(value) => set({ keyFormat: value as typeof options.keyFormat })}
        options={(
          ["author-year", "author-year-title", "author-title-year", "numeric"] as const
        ).map((value) => ({ value, label: t(`keyFormats.${value}`) }))}
      />
      <Choice
        id={`sort-by-${item.id}`}
        label={t("sortBy")}
        value={options.sortBy}
        onValueChange={(value) => set({ sortBy: value as typeof options.sortBy })}
        options={(
          ["author", "year", "title", "key", "cited-order", "original"] as const
        ).map((value) => ({ value, label: t(`sortOrders.${value}`) }))}
      />
    </Section>
  );
}
