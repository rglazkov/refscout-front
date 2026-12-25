"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { useDropzone } from "react-dropzone";
import {
  CheckIcon,
  ChevronDownIcon,
  FileTextIcon,
  GlobeIcon,
  RotateCcwIcon,
  SearchIcon,
  Trash2Icon,
  TypeIcon,
  UploadIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { listVenues } from "@/lib/api";
import { cn } from "@/lib/cn";
import { type BufferItem, type VenueProfile } from "@/lib/domain";
import { RefusalLine } from "@/features/intake/refusal-line";
import { useIntake, type RefusalNotice } from "@/features/intake/use-intake";
import { companionChoices, companionOf, useBufferStore } from "@/stores";

import { Filled, VenueLink } from "./attachment-field";
import { PasteInEditor } from "./paste-in-editor";

/** The query the list of known venues is kept under, for the whole session. */
export const venuesQueryKey = ["venues"] as const;

/**
 * Where the venue's requirements come from, on the card of the manuscript.
 *
 * Most people submit to a venue somebody has already read the rules of, so the
 * list of known profiles comes first and choosing one is choosing a name. Under
 * it stand the ways to bring requirements for a venue that is not on the list,
 * and they are equal to the list rather than a fallback from it: a document of
 * the buffer, the text pasted in, a page for authors fetched by its address,
 * and a file. The last four all end in a text of the buffer, which opens in the
 * editor, can be corrected and is removed like any other.
 *
 * A file can also be dropped anywhere on the field, as on every other slot of
 * the card.
 */
export function VenueField({ item }: { readonly item: BufferItem }) {
  const t = useTranslations("buffer.venue");
  const tAttach = useTranslations("buffer.attach");
  const intake = useIntake();
  const setVenue = useBufferStore((state) => state.setVenue);
  const detach = useBufferStore((state) => state.detach);
  const chooseCompanion = useBufferStore((state) => state.chooseCompanion);
  const items = useBufferStore((state) => state.items);
  const attached = companionOf(items, item, "venue");
  const venue = item.venue;

  const [open, setOpen] = React.useState(false);
  const [pasting, setPasting] = React.useState(false);
  const [linking, setLinking] = React.useState(false);
  const [notice, setNotice] = React.useState<RefusalNotice | null>(null);
  // A choice that would destroy requirements the person brought in themselves
  // waits for their word: that text may be the only copy there is.
  const [replacing, setReplacing] = React.useState<(() => void) | null>(null);

  // Only the texts brought in here are this card's own. A document of the
  // buffer named as the requirements is somebody's document and only unnamed.
  const ownText = attached !== undefined && attached.attachedTo !== undefined;
  const guarded = (action: () => void) => {
    if (ownText) setReplacing(() => action);
    else action();
  };

  const take = async (file: File) => {
    setNotice(null);
    const result = await intake.attachFile(item.id, "venue", file);
    if (!result.ok) {
      setNotice(result.notice);
      return;
    }
    setVenue(item.id, {
      kind: "file",
      source: result.item.name,
      docId: result.item.id,
      state: "ready",
    });
  };

  const {
    getRootProps,
    getInputProps,
    isDragActive,
    open: chooseFile,
  } = useDropzone({
    onDrop: (accepted: File[]) => {
      const file = accepted[0];
      if (file !== undefined) guarded(() => void take(file));
    },
    multiple: false,
    noClick: true,
    noKeyboard: true,
  });

  const pickProfile = (profile: VenueProfile) =>
    guarded(() => {
      detach(item.id, "venue");
      setVenue(item.id, {
        kind: "known",
        source: profile.name,
        venueId: profile.venueId,
        ...(profile.adds === undefined ? {} : { adds: profile.adds }),
      });
    });

  const pickDocument = (docId: string) =>
    guarded(() => chooseCompanion(item.id, "venue", docId));

  const clear = () => {
    if (ownText) {
      setReplacing(() => () => detach(item.id, "venue"));
      return;
    }
    detach(item.id, "venue");
    setVenue(item.id, undefined);
  };

  const failedLink =
    venue?.kind === "url" &&
    venue.docId === undefined &&
    venue.state !== undefined &&
    venue.state !== "ready";

  return (
    <div
      {...getRootProps()}
      data-testid="venue-field"
      data-drag-active={isDragActive}
      className={cn(
        "space-y-2 rounded-md transition-colors",
        isDragActive && "bg-primary-soft outline-[1.5px] outline-primary outline-dashed",
      )}
    >
      <input
        {...getInputProps()}
        accept=".pdf,.docx,.tex,.md,.markdown,.txt"
        data-testid="venue-file-input"
      />

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-2xs font-semibold tracking-[0.06em] text-muted-foreground uppercase">
          {t("label")}
        </span>
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={t("chooseFor", { current: venue?.source ?? t("notSet") })}
              data-testid="venue-trigger"
              data-set={venue === undefined ? undefined : ""}
              className={cn(
                // A venue that is set takes the accent and one that is not
                // stays on the plain control fill: the two differ by colour,
                // never by shape.
                "flex h-8 max-w-full min-w-[min(10rem,100%)] cursor-pointer items-center justify-between gap-2 rounded-md border px-3 text-sm whitespace-nowrap transition-colors outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=open]:border-ring",
                venue === undefined
                  ? "bg-control-card text-muted-foreground hover:bg-control-card-hover"
                  : "border-primary/35 bg-primary-soft font-semibold text-primary hover:bg-accent-bg",
              )}
            >
              <span className="truncate">{venue?.source ?? t("notSet")}</span>
              <ChevronDownIcon
                aria-hidden="true"
                className="size-4 shrink-0 opacity-60 transition-transform duration-[var(--motion-fast)] ease-[var(--ease-out)] in-aria-expanded:rotate-180"
              />
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className="w-[min(22rem,80vw)] p-1.5"
            data-testid="venue-popover"
          >
            {open ? (
              <VenueList
                item={item}
                choices={companionChoices(items, item)}
                onProfile={(profile) => {
                  setOpen(false);
                  pickProfile(profile);
                }}
                onDocument={(docId) => {
                  setOpen(false);
                  pickDocument(docId);
                }}
                onPaste={() => {
                  setOpen(false);
                  guarded(() => setPasting(true));
                }}
                onLink={() => {
                  setOpen(false);
                  guarded(() => setLinking(true));
                }}
                onFile={() => {
                  setOpen(false);
                  guarded(chooseFile);
                }}
              />
            ) : null}
          </PopoverContent>
        </Popover>
        {/* A text in the slot is removed from its own row below; a profile or
            an address that never loaded has no row, so it is cleared here. */}
        {venue === undefined || attached !== undefined ? null : (
          <Button
            type="button"
            variant="text"
            size="icon-sm"
            aria-label={t("clear")}
            data-testid="venue-clear"
            onClick={clear}
          >
            <Trash2Icon aria-hidden="true" />
          </Button>
        )}
      </div>

      {attached === undefined ? null : (
        <Filled item={item} slot="venue" attached={attached} />
      )}

      {/* An address that did not give requirements says which of the three it
          was, and offers every other way in beside it. */}
      {failedLink ? (
        <div
          role="status"
          className="space-y-1.5 rounded-md border border-critical-border bg-critical-soft px-2.5 py-2 text-xs"
          data-testid="venue-link-state"
          data-state={venue.state}
        >
          <p className="text-critical">
            {tAttach(`venue.state.${venue.state ?? "failed"}`)}
          </p>
          {venue.state === "loading" ? null : (
            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                variant="outlinedOnCard"
                size="xs"
                onClick={() => setLinking(true)}
              >
                <RotateCcwIcon aria-hidden="true" />
                {t("retry")}
              </Button>
              <Button
                type="button"
                variant="outlinedOnCard"
                size="xs"
                onClick={() => setOpen(true)}
              >
                <SearchIcon aria-hidden="true" />
                {t("fromList")}
              </Button>
              <Button
                type="button"
                variant="outlinedOnCard"
                size="xs"
                onClick={() => setPasting(true)}
              >
                <TypeIcon aria-hidden="true" />
                {t("paste")}
              </Button>
              <Button
                type="button"
                variant="outlinedOnCard"
                size="xs"
                onClick={chooseFile}
              >
                <UploadIcon aria-hidden="true" />
                {t("file")}
              </Button>
            </div>
          )}
        </div>
      ) : null}

      {notice === null ? null : (
        <p role="alert" className="text-xs text-critical">
          <RefusalLine notice={notice} />
        </p>
      )}

      <PasteInEditor
        open={pasting}
        title={tAttach("venue.pasteTitle")}
        confirmLabel={tAttach("attach")}
        onClose={() => setPasting(false)}
        onDone={async (text) => {
          setNotice(null);
          const name = tAttach("venue.pastedName");
          const result = await intake.attachText(item.id, "venue", text, name);
          if (!result.ok) {
            setNotice(result.notice);
            return;
          }
          setVenue(item.id, {
            kind: "text",
            source: name,
            docId: result.item.id,
            state: "ready",
          });
        }}
      />

      <VenueLink item={item} open={linking} onClose={() => setLinking(false)} />

      <ConfirmDialog
        open={replacing !== null}
        onOpenChange={(next) => {
          if (!next) setReplacing(null);
        }}
        title={tAttach("removeTitle")}
        body={tAttach("removeBody", { name: attached?.name ?? "" })}
        confirmLabel={tAttach("removeYes")}
        cancelLabel={tAttach("keep")}
        onConfirm={() => {
          const action = replacing;
          setReplacing(null);
          action?.();
        }}
      />
    </div>
  );
}

type Row =
  | { readonly kind: "profile"; readonly id: string; readonly profile: VenueProfile }
  | { readonly kind: "document"; readonly id: string; readonly doc: BufferItem }
  | { readonly kind: "paste" | "link" | "file"; readonly id: string };

/**
 * The open list. The search field keeps the focus and the arrow keys walk the
 * same rows the pointer does, so the row lit under the cursor and the row the
 * keyboard is on are one row, and Enter takes it.
 */
function VenueList({
  item,
  choices,
  onProfile,
  onDocument,
  onPaste,
  onLink,
  onFile,
}: {
  readonly item: BufferItem;
  readonly choices: readonly BufferItem[];
  readonly onProfile: (profile: VenueProfile) => void;
  readonly onDocument: (docId: string) => void;
  readonly onPaste: () => void;
  readonly onLink: () => void;
  readonly onFile: () => void;
}) {
  const t = useTranslations("buffer.venue");
  const listId = React.useId();
  const [query, setQuery] = React.useState("");
  const [active, setActive] = React.useState(0);
  const venues = useQuery({
    queryKey: venuesQueryKey,
    queryFn: ({ signal }) => listVenues({ signal }),
    staleTime: Infinity,
    gcTime: Infinity,
  });

  const needle = query.trim().toLocaleLowerCase();
  const profiles = (venues.data ?? []).filter((profile) =>
    profile.name.toLocaleLowerCase().includes(needle),
  );
  const rows: Row[] = [
    ...profiles.map((profile) => ({
      kind: "profile" as const,
      id: `${listId}-p-${profile.venueId}`,
      profile,
    })),
    ...choices.map((doc) => ({
      kind: "document" as const,
      id: `${listId}-d-${doc.id}`,
      doc,
    })),
    { kind: "paste", id: `${listId}-paste` },
    { kind: "link", id: `${listId}-link` },
    { kind: "file", id: `${listId}-file` },
  ];
  const at = Math.min(active, rows.length - 1);

  const take = (row: Row) => {
    if (row.kind === "profile") onProfile(row.profile);
    else if (row.kind === "document") onDocument(row.doc.id);
    else if (row.kind === "paste") onPaste();
    else if (row.kind === "link") onLink();
    else onFile();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((at + 1) % rows.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((at - 1 + rows.length) % rows.length);
    } else if (event.key === "Home") {
      event.preventDefault();
      setActive(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActive(rows.length - 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const row = rows[at];
      if (row !== undefined) take(row);
    }
  };

  const rowProps = (row: Row, index: number) => ({
    id: row.id,
    role: "option" as const,
    "aria-selected": index === at,
    "data-active": index === at ? "" : undefined,
    onPointerMove: () => setActive(index),
    // The field keeps the focus: a press on a row must not take it away
    // before the click lands.
    onMouseDown: (event: React.MouseEvent) => event.preventDefault(),
    onClick: () => take(row),
    className:
      "flex w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm transition-colors data-[active]:bg-accent-bg [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground",
  });

  const sectionLabel =
    "px-2 pt-2 pb-1 text-2xs font-semibold tracking-[0.06em] text-muted-foreground uppercase";

  return (
    <div>
      <label className="mx-0.5 mb-1.5 flex h-8 items-center gap-2 rounded-md border bg-control-ground px-2.5 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
        <SearchIcon aria-hidden="true" className="size-4 text-muted-foreground" />
        <input
          type="search"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={rows[at]?.id}
          aria-label={t("find")}
          placeholder={t("find")}
          data-testid="venue-search"
          onKeyDown={onKeyDown}
          className="h-full w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
        />
      </label>

      <div
        id={listId}
        role="listbox"
        aria-label={t("known")}
        className="max-h-72 overflow-y-auto"
      >
        {venues.isPending ? (
          <p
            className="px-2 py-1.5 text-xs text-muted-foreground"
            data-testid="venue-list-loading"
          >
            {t("loading")}
          </p>
        ) : venues.isError ? (
          <div
            className="flex items-center gap-2 px-2 py-1.5 text-xs text-critical"
            data-testid="venue-list-error"
          >
            <span className="flex-1">{t("listFailed")}</span>
            <Button
              type="button"
              variant="outlined"
              size="xs"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => void venues.refetch()}
            >
              <RotateCcwIcon aria-hidden="true" />
              {t("retry")}
            </Button>
          </div>
        ) : profiles.length === 0 ? (
          <p className="px-2 py-1.5 text-xs text-muted-foreground">{t("noMatch")}</p>
        ) : null}

        {rows.map((row, index) => {
          if (row.kind !== "profile") return null;
          const chosen =
            item.venue?.kind === "known" && item.venue.venueId === row.profile.venueId;
          return (
            <button
              key={row.id}
              type="button"
              tabIndex={-1}
              data-testid="venue-profile"
              data-venue-id={row.profile.venueId}
              {...rowProps(row, index)}
            >
              <span className="flex-1 truncate">{row.profile.name}</span>
              <span className="font-mono text-xs text-muted-foreground">
                {[
                  row.profile.pageLimit === undefined
                    ? undefined
                    : t("profilePages", { pages: row.profile.pageLimit }),
                  row.profile.checkedAt,
                ]
                  .filter((fact) => fact !== undefined)
                  .join(" · ")}
              </span>
              {chosen ? <CheckIcon aria-hidden="true" className="text-primary!" /> : null}
            </button>
          );
        })}

        {choices.length === 0 ? null : (
          <div role="group" aria-label={t("fromBuffer")} className="mt-1 border-t">
            <p className={sectionLabel} aria-hidden="true">
              {t("fromBuffer")}
            </p>
            {rows.map((row, index) =>
              row.kind === "document" ? (
                <button
                  key={row.id}
                  type="button"
                  tabIndex={-1}
                  data-testid="venue-document"
                  {...rowProps(row, index)}
                >
                  <FileTextIcon aria-hidden="true" />
                  <span className="truncate font-mono">{row.doc.name}</span>
                </button>
              ) : null,
            )}
          </div>
        )}

        <div role="group" aria-label={t("ownWays")} className="mt-1 border-t pt-1">
          {rows.map((row, index) => {
            if (row.kind === "paste" || row.kind === "link" || row.kind === "file") {
              const Icon =
                row.kind === "paste"
                  ? TypeIcon
                  : row.kind === "link"
                    ? GlobeIcon
                    : UploadIcon;
              return (
                <button
                  key={row.id}
                  type="button"
                  tabIndex={-1}
                  data-testid={`venue-way-${row.kind}`}
                  {...rowProps(row, index)}
                >
                  <Icon aria-hidden="true" />
                  {t(row.kind)}
                </button>
              );
            }
            return null;
          })}
        </div>
      </div>
    </div>
  );
}
