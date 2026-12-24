"use client";

import * as React from "react";

import { motionEase, motionMs } from "@/components/motion/transitions";

/**
 * Where the drop zone stands, and how it gets from one place to the other.
 *
 * The zone has two places. While the buffer is empty it is the right-hand
 * column of the first screen; once a document is in, it is the strip above the
 * list. It is never replaced by another zone in the other place: the same node
 * is moved, so the person sees the thing they dropped a file on travel to where
 * the file now is, and whatever the zone holds - a refusal it is showing, the
 * file dialogue it opened - goes with it.
 *
 * The zone is drawn into a host element that belongs to the screen rather than
 * to either place, and the host is what is moved. React keeps rendering into the
 * same host, so nothing inside it is mounted a second time.
 *
 * The move is one movement on one clock, the one the first screen folds on. A
 * grid column has no value between two columns, so the zone leaves the layout
 * for the length of the move and flies as its real box: the old place keeps its
 * height until the movement around it is over, the strip opens or closes on the
 * same curve, and the box goes from the rectangle it left to the place it is
 * landing in, measured on every frame because that place is itself moving while
 * the first screen folds above it. Its width and height change as real
 * dimensions, so the words inside are never stretched.
 */
export type ZonePlace = "column" | "strip";

type Rect = {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
};

/** What the zone looked like before the place changed. */
type Departure = {
  readonly zone: Rect;
  /** The height of the place being left, held while the rest moves around it. */
  readonly sourceHeight: number;
};

type Props = {
  /** The element the zone is drawn into, moved between the two places. */
  readonly host: HTMLElement;
  /** The cell of the first screen, when the page has one. */
  readonly column: HTMLElement | null;
  readonly place: ZonePlace;
  /** Called once the zone has come to rest in the strip after a document arrived. */
  readonly onArrived: () => void;
};

type Flight = {
  readonly frame: number;
  /** Ends the flight where it is meant to end; `landed` is false when it was cut short. */
  readonly finish: (landed: boolean) => void;
};

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function zoneOf(host: HTMLElement): HTMLElement | null {
  return host.querySelector<HTMLElement>(".drop-zone");
}

/**
 * The transition that folds or unfolds the first screen around the column: the
 * nearest block above the column whose rows are on the move.
 */
function foldAround(column: HTMLElement | null): Animation | null {
  for (
    let element = column?.parentElement ?? null;
    element !== null;
    element = element.parentElement
  ) {
    const fold = element
      .getAnimations()
      .find(
        (animation) =>
          animation instanceof CSSTransition &&
          animation.transitionProperty === "grid-template-rows",
      );
    if (fold !== undefined) return fold;
  }
  return null;
}

const FLYING = [
  "position",
  "left",
  "top",
  "width",
  "height",
  "margin",
  "zIndex",
] as const;

export class ZoneDock extends React.Component<Props> {
  private readonly strip = React.createRef<HTMLDivElement>();
  private flight: Flight | null = null;

  override componentDidMount(): void {
    this.dock();
  }

  /*
   * Read before React changes anything on screen: after the update the zone is
   * already in its new shape, and the rectangle it is leaving is gone.
   */
  override getSnapshotBeforeUpdate(previous: Props): Departure | null {
    if (previous.place === this.props.place) return null;
    const zone = zoneOf(this.props.host);
    const source = this.props.host.parentElement;
    if (zone === null || source === null || !zone.isConnected) return null;
    const box = zone.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return null;
    return {
      zone: { left: box.left, top: box.top, width: box.width, height: box.height },
      sourceHeight: source.getBoundingClientRect().height,
    };
  }

  override componentDidUpdate(
    previous: Props,
    _state: unknown,
    departure: Departure | null,
  ): void {
    if (previous.place === this.props.place && previous.column === this.props.column) {
      return;
    }
    // A move that starts while the last one is still flying starts from where
    // the zone is now, which is what the snapshot above has just read.
    this.flight?.finish(false);
    const source = this.props.host.parentElement;
    const arriving = previous.place === "column" && this.props.place === "strip";
    if (departure === null || source === null || reducedMotion()) {
      this.dock();
      if (arriving) this.props.onArrived();
      return;
    }
    // The place being left keeps its height before anything is measured: an
    // emptied cell would shorten the first screen at once, and every place
    // below it would be measured where it is not going to be.
    source.style.height = `${departure.sourceHeight}px`;
    this.dock();
    this.fly(departure, source, arriving);
  }

  override componentWillUnmount(): void {
    this.flight?.finish(false);
  }

  /** The host in the place it belongs, with the gap the strip keeps above it. */
  private dock(): void {
    const { host, column, place } = this.props;
    const target = place === "column" && column !== null ? column : this.strip.current;
    if (target === null) return;
    if (host.parentElement !== target) target.appendChild(host);
    host.style.paddingTop = target === this.strip.current ? "1.5rem" : "";
  }

  private fly(departure: Departure, source: HTMLElement, arriving: boolean): void {
    const { host } = this.props;
    const zone = zoneOf(host);
    const strip = this.strip.current;
    if (zone === null || strip === null) {
      if (arriving) this.props.onArrived();
      return;
    }

    // Where the zone comes to rest, measured in its new place and new shape.
    const landing = zone.getBoundingClientRect();
    const anchor = host.getBoundingClientRect();
    const inner = { x: landing.left - anchor.left, y: landing.top - anchor.top };
    const hostHeight = anchor.height;
    const from = departure.zone;
    const offset = {
      x: from.left - landing.left,
      y: from.top - landing.top,
    };

    /*
     * The strip opens when the zone comes into it and closes when the zone
     * leaves it. The cell of the first screen does neither: the whole first
     * screen folds and unfolds around it, so it only keeps its height.
     */
    const stripOpens = host.parentElement === strip;
    const stripFull = stripOpens ? hostHeight : departure.sourceHeight;
    // The host holds its place in the flow while the zone is out of it.
    host.style.height = `${hostHeight}px`;
    strip.style.overflow = "hidden";
    strip.style.height = stripOpens ? "0px" : `${stripFull}px`;

    Object.assign(zone.style, {
      position: "fixed",
      left: "0px",
      top: "0px",
      width: `${from.width}px`,
      height: `${from.height}px`,
      margin: "0px",
      zIndex: "20",
    });
    // Containment can move the origin of a fixed element away from the corner
    // of the window, so the origin is measured rather than assumed.
    const origin = zone.getBoundingClientRect();

    /*
     * One clock for the whole change. The first screen folds or unfolds by a
     * transition of its own, which the browser starts when it next works out
     * the styles - not necessarily on the frame this code runs in. Timed on a
     * clock of its own, the zone would set off a frame or two ahead of the
     * place it is flying to and dip before it caught up. So the progress is
     * read off that transition while there is one, and only a screen without a
     * first screen around it keeps time by itself.
     */
    const fold = foldAround(this.props.column);
    const started = performance.now();
    const progressAt = (now: number): number => {
      if (fold !== null) {
        if (fold.playState === "finished" || fold.playState === "idle") return 1;
        const total = Number(fold.effect?.getComputedTiming().duration ?? 0);
        const time = Number(fold.currentTime ?? 0);
        return total > 0 ? Math.min(1, Math.max(0, time / total)) : 1;
      }
      return Math.min(1, (now - started) / motionMs.slow);
    };

    const place = (progress: number) => {
      const eased = motionEase.out(progress);
      const remaining = 1 - eased;
      const here = host.getBoundingClientRect();
      zone.style.left = `${here.left + inner.x + remaining * offset.x - origin.left}px`;
      zone.style.top = `${here.top + inner.y + remaining * offset.y - origin.top}px`;
      zone.style.width = `${from.width + eased * (landing.width - from.width)}px`;
      zone.style.height = `${from.height + eased * (landing.height - from.height)}px`;
      strip.style.height = `${(stripOpens ? eased : remaining) * stripFull}px`;
    };
    // Where it is now, before the first frame is drawn.
    place(0);

    const step = (now: number) => {
      const progress = progressAt(now);
      place(progress);
      if (progress < 1) {
        this.flight = { frame: requestAnimationFrame(step), finish };
      } else {
        finish(true);
      }
    };

    const finish = (landed: boolean) => {
      if (this.flight !== null) cancelAnimationFrame(this.flight.frame);
      this.flight = null;
      for (const property of FLYING) zone.style[property] = "";
      host.style.height = "";
      source.style.height = "";
      strip.style.height = "";
      strip.style.overflow = "";
      if (arriving && landed) this.props.onArrived();
    };

    this.flight = { frame: requestAnimationFrame(step), finish };
  }

  override render(): React.ReactNode {
    return <div ref={this.strip} data-testid="zone-strip" />;
  }
}
