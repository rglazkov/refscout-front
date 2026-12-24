"use client";

import * as React from "react";
import { ChevronDownIcon, DownloadIcon, LoaderIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/cn";
import {
  citationStyles,
  readStyledTarget,
  styledExtensions,
  styledTarget,
  type CitationStyle,
} from "@/lib/domain";

/**
 * Taking the text away as a file, and choosing what kind of file.
 *
 * One component for both places a document is handed back - the editor and the
 * changed pane of a comparison - because "you get back the format you brought"
 * is one rule, and a rule written twice is a rule that is about to differ. It
 * lives beside the editor because that is the place a document is downloaded
 * from, and because its words belong to the working screen: a control in
 * `components/` is a control on every address, and the pages of the site would
 * be served the names of six file formats they cannot draw. The
 * list of formats is worked out from the document and arrives here already
 * decided; nothing about what may be offered is known in this file.
 *
 * A list of one is not a choice, so it is not drawn as one: the button then
 * names the format and a press on it saves the file. The menu appears only
 * where there is something to choose between, which for most documents in the
 * product means it does not appear at all.
 */
export function DownloadMenu({
  formats,
  onDownload,
  label,
  brought = true,
  inactive = false,
  testId = "download-document",
  variant = "outlined",
  className,
}: {
  /**
   * Every extension this may be saved as, the one the rule chose standing
   * first. That order is the whole of what this component knows about them.
   */
  readonly formats: readonly string[];
  /** Saves the file. It resolves when the file has been handed to the browser. */
  readonly onDownload: (extension: string) => Promise<void>;
  /**
   * What the button says, where "Download" is not what is being done. The
   * search results are exported rather than downloaded and the button counts
   * them, so that screen names its own action.
   */
  readonly label?: string;
  /**
   * Whether the first format is the one the text arrived in. It is for a
   * document and not for a list of search results: those were never a file, so
   * naming a row "as it came in" would be answering a question nobody asked.
   */
  readonly brought?: boolean;
  /**
   * Nothing to save yet. The button stays where it is and says so - it is not
   * taken away and it is not `disabled`, because a control that vanishes moves
   * the row it stood in and a disabled one cannot be reached to be asked why.
   */
  readonly inactive?: boolean;
  readonly testId?: string;
  readonly variant?: React.ComponentProps<typeof Button>["variant"];
  readonly className?: string;
}) {
  const t = useTranslations("download");
  const [open, setOpen] = React.useState(false);
  /**
   * Which format is being written, or nothing. It is the extension rather than
   * a flag because the row that was pressed is the row that has to say it is
   * working - a spinner on the whole menu says the menu is busy, which is not
   * the thing the person asked about.
   */
  const [saving, setSaving] = React.useState<string | null>(null);
  const [failed, setFailed] = React.useState(false);

  /*
   * The button is never disabled - no button in this product is. While a file
   * is being written the row says so, and a second press during that time is
   * ignored rather than queued: two presses mean one file, and the person meant
   * the first.
   */
  const save = (extension: string): void => {
    if (saving !== null) return;
    setSaving(extension);
    setFailed(false);
    void onDownload(extension).then(
      () => {
        setSaving(null);
        setOpen(false);
      },
      () => {
        setSaving(null);
        setFailed(true);
        setOpen(false);
      },
    );
  };

  const first = formats[0] ?? "txt";
  // A list set in a citation style is a row of its own in a section of its
  // own: five styles each saved two ways would otherwise be ten rows looking
  // like ten formats, when they are five choices of how the list reads.
  const plain = formats.filter((format) => readStyledTarget(format) === null);
  const styles = citationStyles.filter((style) =>
    styledExtensions.some((extension) =>
      formats.includes(styledTarget(style, extension)),
    ),
  );

  if (inactive || formats.length < 2) {
    return (
      <Download
        variant={variant}
        className={className}
        testId={testId}
        busy={saving !== null}
        aria-disabled={inactive}
        onClick={() => {
          if (!inactive) save(first);
        }}
      >
        {label ?? t("action", { extension: first })}
      </Download>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Download
          variant={variant}
          className={className}
          testId={testId}
          busy={saving !== null}
          aria-expanded={open}
        >
          {label ?? t("open")}
          <ChevronDownIcon
            className={cn(
              // The caret turns to point at the panel it opened, on the same
              // short token every other small state change uses.
              "transition-transform duration-[var(--motion-fast)] ease-[var(--ease-out)]",
              open && "rotate-180",
            )}
            aria-hidden="true"
          />
        </Download>
      </PopoverTrigger>
      {/* A set width rather than the width of the longest line: the sentences
          under the list would otherwise stretch the panel past the edge of a
          phone, taking the style buttons with it. It never outgrows the room
          beside the button, and scrolls when a short screen cannot hold it. */}
      <PopoverContent
        align="end"
        className="max-h-(--radix-popover-content-available-height) w-80 max-w-(--radix-popover-content-available-width) overflow-y-auto p-1.5"
      >
        <ul aria-label={t("menuLabel")}>
          {plain.map((extension, index) => (
            <li key={extension}>
              <button
                type="button"
                data-testid={`download-as-${extension}`}
                className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground focus-visible:outline-none"
                onClick={() => save(extension)}
              >
                {saving === extension ? (
                  <LoaderIcon className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <DownloadIcon
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                )}
                {/* An extension is an identifier, so it is set in the mono
                    face - the same rule that puts a count of characters there
                    and leaves the sentence beside it in the sans. */}
                <span className="font-mono">.{extension}</span>
                <span className="ms-auto ps-3 text-xs text-muted-foreground">
                  {index === 0 && brought ? t("native") : t(`formats.${extension}`)}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {/* What a conversion costs, said at the moment somebody is choosing it
            rather than standing over their manuscript for the rest of the
            session. It is said only where the file that comes out is not the
            person's document at all - a bibliography written out in another
            format's fields - and a list holds at most one of these. */}
        {styles.length === 0 ? null : (
          <StyleRows styles={styles} formats={formats} saving={saving} onSave={save} />
        )}
        {formats.filter(hasNote).map((extension) => (
          <p
            key={extension}
            className="border-t px-2 pt-2 pb-1 text-xs text-muted-foreground"
          >
            {t(`notes.${extension}`)}
          </p>
        ))}
        {/* Said where it was asked for, and it stays until the next attempt.
            The text itself is untouched and is still in front of the person -
            what did not work is the making of a file out of it. */}
        {failed ? (
          <p role="alert" className="border-t px-2 pt-2 pb-1 text-xs text-destructive">
            {t("failed")}
          </p>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

/** The formats whose menu row carries a sentence under the list. */
const NOTED = new Set(["ris"]);

function hasNote(extension: string): boolean {
  return NOTED.has(extension);
}

/**
 * The bibliography set in a citation style: one row per style, the style's
 * name and the edition its file follows, and the two files the list can be
 * saved as. The sentence under the rows says what a set list is - text, which
 * a reference manager will not read back - at the moment somebody is choosing
 * one.
 */
function StyleRows({
  styles,
  formats,
  saving,
  onSave,
}: {
  readonly styles: readonly CitationStyle[];
  readonly formats: readonly string[];
  readonly saving: string | null;
  readonly onSave: (target: string) => void;
}) {
  const t = useTranslations("download.styles");
  const headingId = React.useId();

  return (
    <section aria-labelledby={headingId} className="mt-1.5 border-t pt-1.5">
      <h3 id={headingId} className="px-2 pt-1 pb-1.5 text-xs font-semibold">
        {t("title")}
      </h3>
      <ul>
        {styles.map((style) => (
          <li key={style} className="flex items-center gap-2 px-2 py-1">
            <span className="text-sm font-medium">{t(`names.${style}`)}</span>
            <span className="text-xs text-muted-foreground">
              {t(`editions.${style}`)}
            </span>
            <span className="ms-auto flex gap-1 ps-3">
              {styledExtensions
                .map((extension) => ({
                  extension,
                  target: styledTarget(style, extension),
                }))
                .filter(({ target }) => formats.includes(target))
                .map(({ extension, target }) => (
                  <Button
                    key={target}
                    type="button"
                    size="xs"
                    variant="outlinedOnPopover"
                    data-testid={`download-as-${target}`}
                    aria-label={t("save", { style: t(`names.${style}`), extension })}
                    aria-busy={saving === target}
                    onClick={() => onSave(target)}
                  >
                    {saving === target ? (
                      <LoaderIcon className="animate-spin" aria-hidden="true" />
                    ) : null}
                    {/* An extension is an identifier, so it is mono. */}
                    <span className="font-mono">.{extension}</span>
                  </Button>
                ))}
            </span>
          </li>
        ))}
      </ul>
      <p className="border-t px-2 pt-2 pb-1 text-xs text-muted-foreground">{t("note")}</p>
    </section>
  );
}

/**
 * The button itself, shared by the two shapes above so that the one with a menu
 * and the one without are the same control with the same weight in the row of
 * buttons it stands in.
 */
function Download({
  busy,
  testId,
  variant,
  className,
  children,
  ...props
}: React.ComponentProps<typeof Button> & {
  readonly busy: boolean;
  readonly testId: string;
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant={variant}
      className={className}
      data-testid={testId}
      aria-busy={busy}
      {...props}
    >
      {busy ? (
        <LoaderIcon className="animate-spin" aria-hidden="true" />
      ) : (
        <DownloadIcon aria-hidden="true" />
      )}
      {children}
    </Button>
  );
}
