"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";

import { richTags } from "@/lib/i18n";

import { ManuscriptIcon } from "./manuscript-icon";

/**
 * A file over the window: the drop zone stretches over the whole page, so the
 * file can be let go anywhere rather than aimed at one rectangle.
 *
 * Only a drag that carries files opens it - selected text or a link dragged
 * across the page does not - and only while nothing modal is open, because a
 * dialogue is the one thing on the page the person is working in at that
 * moment. It grows out of the zone's own rectangle and takes the window in one
 * movement, and folds back into the same rectangle when the drag leaves the
 * window or Esc is pressed.
 *
 * It repeats what "Choose files" does and nothing more, so it is hidden from
 * the accessibility tree; nothing inside it takes the pointer, so the drop
 * always lands on the layer itself and never on a child that would swallow it.
 */
const FULL_CLIP = "inset(0px 0px 0px 0px round 0px)";

function carriesFiles(event: DragEvent): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes("Files");
}

/** A dialogue owns the page while it is open, and a drop belongs to it. */
function dialogueOpen(): boolean {
  return document.querySelector('[role="dialog"], [role="alertdialog"]') !== null;
}

/** A rectangle on the page as a clip of the whole window, with its own corners. */
function clipOf(element: HTMLElement | null): string {
  if (element === null) return FULL_CLIP;
  const box = element.getBoundingClientRect();
  const radius = getComputedStyle(element).borderTopLeftRadius;
  const top = Math.max(0, box.top);
  const right = Math.max(0, window.innerWidth - box.right);
  const bottom = Math.max(0, window.innerHeight - box.bottom);
  const left = Math.max(0, box.left);
  return `inset(${top}px ${right}px ${bottom}px ${left}px round ${radius})`;
}

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** A motion token, read where it is defined, so the layer moves on the same clock as the rest. */
function token(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value === "" ? fallback : value;
}

/**
 * A time token in milliseconds, whatever unit it is written in. The stylesheet
 * says `260ms`, but the build's minifier rewrites it as `.26s`, and an engine
 * may serialise it either way - so the unit is read with the number, or a
 * quarter-second movement becomes a quarter of a millisecond.
 */
export function durationMs(value: string, fallback: number): number {
  const match = /^(-?\d*\.?\d+)(ms|s)$/.exec(value.trim());
  if (match === null) return fallback;
  const amount = Number.parseFloat(match[1] ?? "");
  if (!Number.isFinite(amount)) return fallback;
  return match[2] === "s" ? amount * 1000 : amount;
}

function milliseconds(name: string, fallback: number): number {
  return durationMs(token(name, `${fallback}ms`), fallback);
}

export function DropOverlay({
  zone,
  onFiles,
}: {
  /** What holds the zone the layer grows out of and folds back into. */
  readonly zone: React.RefObject<HTMLElement | null>;
  readonly onFiles: (files: readonly File[]) => void;
}) {
  const t = useTranslations("workspace.dropzone");
  const [open, setOpen] = React.useState(false);
  const layer = React.useRef<HTMLDivElement>(null);
  /*
   * Every element the pointer crosses during a drag fires its own enter and
   * leave, and they arrive out of order: entering a child fires before leaving
   * its parent. Counting them is what tells "left the window" apart from
   * "moved onto something inside it", and without the count the layer would
   * flicker on every edge it crossed.
   */
  const depth = React.useRef(0);
  const folding = React.useRef<Animation | null>(null);

  /** The zone itself, the first child of what the drop zone hands over. */
  const zoneElement = () =>
    zone.current?.querySelector<HTMLElement>(".drop-zone") ?? null;

  const fold = () => {
    depth.current = 0;
    const element = layer.current;
    if (element === null || folding.current !== null) return;
    if (reducedMotion() || typeof element.animate !== "function") {
      setOpen(false);
      return;
    }
    const run = element.animate(
      [{ clipPath: FULL_CLIP }, { clipPath: clipOf(zoneElement()) }],
      {
        duration: milliseconds("--motion-exit", 140),
        easing: token("--ease-in", "ease-in"),
        fill: "forwards",
      },
    );
    folding.current = run;
    run.onfinish = () => {
      folding.current = null;
      setOpen(false);
      run.cancel();
    };
  };

  const unfold = () => {
    // A drag that comes back while the layer is still folding takes it back
    // where it was rather than starting a second movement over the first.
    if (folding.current !== null) {
      folding.current.cancel();
      folding.current = null;
    }
    setOpen(true);
  };

  // The growth from the zone, run once the layer is in the page to be moved.
  React.useLayoutEffect(() => {
    const element = layer.current;
    if (!open || element === null) return;
    if (reducedMotion() || typeof element.animate !== "function") return;
    const from = clipOf(zone.current?.querySelector<HTMLElement>(".drop-zone") ?? null);
    element.animate([{ clipPath: from }, { clipPath: FULL_CLIP }], {
      duration: milliseconds("--motion-morph", 260),
      easing: token("--ease-morph", "ease-out"),
    });
  }, [open, zone]);

  /*
   * What the window's drag events do, read afresh at each event: the listeners
   * are put on the window once, and these always act on the layer as it is now.
   */
  const enter = React.useEffectEvent((event: DragEvent) => {
    if (!carriesFiles(event)) return;
    if (depth.current === 0 && dialogueOpen()) return;
    depth.current += 1;
    unfold();
  });
  const leave = React.useEffectEvent(() => {
    if (depth.current === 0) return;
    depth.current -= 1;
    if (depth.current <= 0) fold();
  });
  // A drag that ends anywhere - dropped elsewhere, or called off - ends here too.
  const end = React.useEffectEvent(() => {
    if (depth.current > 0) fold();
  });
  const escape = React.useEffectEvent((event: KeyboardEvent) => {
    if (event.key === "Escape" && depth.current > 0) fold();
  });

  React.useEffect(() => {
    const onEnter = (event: DragEvent) => enter(event);
    const onLeave = () => leave();
    const onEnd = () => end();
    const onKey = (event: KeyboardEvent) => escape(event);
    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("drop", onEnd);
    window.addEventListener("dragend", onEnd);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("drop", onEnd);
      window.removeEventListener("dragend", onEnd);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  if (!open) return null;

  return createPortal(
    <div
      ref={layer}
      aria-hidden="true"
      data-testid="drop-overlay"
      className="drop-overlay"
      onDragOver={(event) => {
        // Without this the browser keeps its own answer to a drop, which for a
        // file is to open it in place of the page.
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
      }}
      onDrop={(event) => {
        event.preventDefault();
        const files = Array.from(event.dataTransfer.files);
        fold();
        if (files.length > 0) onFiles(files);
      }}
    >
      <div className="drop-overlay-frame">
        <ManuscriptIcon className="size-28 nav:size-[10.5rem]" />
        <p className="font-serif text-3xl leading-none font-semibold tracking-display nav:text-4xl [&_em]:font-medium [&_em]:text-primary">
          {t.rich("overlayTitle", richTags)}
        </p>
        <p className="font-mono text-xs text-muted-foreground">{t("formats")}</p>
      </div>
    </div>,
    document.body,
  );
}
