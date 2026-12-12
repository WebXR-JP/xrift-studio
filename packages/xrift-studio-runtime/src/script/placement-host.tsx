/**
 * Reads which placement of an Item this is, for everything under it.
 *
 * The id comes from the SDK's `useItem()`. It is read here, once, at the root
 * of what an Item renders, so the interaction runtime underneath can ask for it
 * without importing the SDK. The player and the room's state are split the same
 * way: their hosts are the only modules that reach for the platform.
 */

import type { ReactNode } from "react";
import { useItem } from "@xrift/world-components";
import { XriftPlacementProvider } from "./placement.js";

function usePlacedItemId(): string | null {
  // `useItem` throws outside an `ItemProvider` and the SDK exports no other way
  // to ask. The context is read before it throws, so the hooks this component
  // calls are the same on every render either way.
  try {
    return useItem().id ?? null;
  } catch {
    return null;
  }
}

/**
 * The root of what one placement of an Item renders.
 *
 * In a world, and in Studio's Play, nothing was placed: the id is `null` and
 * everything underneath behaves as it always has.
 */
export function XriftPlacement({ children }: { children?: ReactNode }) {
  return (
    <XriftPlacementProvider value={usePlacedItemId()}>
      {children}
    </XriftPlacementProvider>
  );
}
