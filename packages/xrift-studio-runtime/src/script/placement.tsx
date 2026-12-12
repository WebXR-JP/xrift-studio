/**
 * Which placement of an Item this runtime belongs to.
 *
 * One Item can be set out many times in one world. Every placement is the same
 * upload, so they share its modules and every id the author gave an Entity or a
 * Component. XRift keys a grab, a seat, a screen and the room's state by those
 * ids, and Studio's own interaction bus is one module-level map, so two
 * placements used to be one thing: picking one up reported the hold to both,
 * ran both graphs twice, and moved whichever one registered last.
 *
 * XRift already tells them apart. Each placement is given an id that is the
 * same for everyone in the room and different from every other placement.
 * `XriftPlacement` reads it once, at the root of what an Item renders, and
 * everything here is built on that one id: the ids an Item hands the platform
 * carry it, and a report from an official Component is heard only by the
 * placement it came from.
 *
 * A world is not placed, and neither is an Item in Studio's Play. There the
 * placement is `null` and nothing here changes anything.
 *
 * Nothing here imports the SDK. The interaction runtime asks which placement it
 * is in, and the compiler's tests run that runtime under Node, where the SDK
 * cannot be loaded; `placement-host.tsx` is the one module that reaches for it.
 */

import { createContext, useContext, type ComponentType } from "react";

const XriftPlacementContext = createContext<string | null>(null);

/** Hands a placement's id to everything under it. `XriftPlacement` mounts it. */
export const XriftPlacementProvider = XriftPlacementContext.Provider;

/** The id XRift gave this placement, or `null` where nothing was placed. */
export function useXriftPlacementId(): string | null {
  return useContext(XriftPlacementContext);
}

/** An id the Item hands the platform, made this placement's own. */
export function xriftPlacedId(placementId: string | null, id: string): string {
  return placementId === null ? id : `${placementId}:${id}`;
}

let reportingPlacementId: string | null = null;

/** The placement whose official Component is reporting right now, if it said so. */
export function xriftReportingPlacementId(): string | null {
  return reportingPlacementId;
}

/**
 * Runs an official Component's callback as this placement's own.
 *
 * The callback an official Component is given is a plain closure: the platform
 * calls it with what happened and nothing about where. Whoever listens asks
 * `xriftReportingPlacementId()` while the callback runs, which is how one press
 * stays with the placement that was pressed.
 */
export function reportAsXriftPlacement<Result>(
  placementId: string | null,
  report: () => Result,
): Result {
  const previous = reportingPlacementId;
  reportingPlacementId = placementId;
  try {
    return report();
  } finally {
    reportingPlacementId = previous;
  }
}

/**
 * An official Component as one placement of an Item renders it.
 *
 * `idField` is the prop XRift keys the Component by. It is given the
 * placement's id in front, and every `on…` callback reports as that placement.
 * Outside a placement the Component is rendered exactly as it was written.
 */
export function withXriftPlacement<Props extends object>(
  Component: ComponentType<Props>,
  idField: keyof Props & string,
) {
  return function XriftPlaced(props: Props) {
    const placementId = useXriftPlacementId();
    if (placementId === null) return <Component {...props} />;
    const placed = { ...props } as Props & Record<string, unknown>;
    const fields: Record<string, unknown> = placed;
    const id = fields[idField];
    if (typeof id === "string") fields[idField] = xriftPlacedId(placementId, id);
    for (const [name, value] of Object.entries(fields)) {
      if (typeof value !== "function" || !/^on[A-Z]/.test(name)) continue;
      const callback = value as (...values: unknown[]) => unknown;
      fields[name] = (...values: unknown[]) =>
        reportAsXriftPlacement(placementId, () => callback(...values));
    }
    return <Component {...placed} />;
  };
}
