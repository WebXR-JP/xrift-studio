/**
 * Publishes XRift's instance state so a graph can share what an action changed.
 *
 * `useInstanceStateContext` is the platform's own synchronisation: the values
 * travel over xrift-frontend's socket, and `states` holds what the instance
 * currently agrees on. This component does nothing but make that reachable from
 * the Three.js scene, the way the Scene and player bridges are - so Studio's
 * Play and a published world go through one path.
 *
 * In Studio there is one viewer and the package's default implementation is a
 * local Map, so a shared action behaves like a local one. That is honest rather
 * than fake: the same send and the same receive run, and the room is simply a
 * room of one.
 *
 * The room's state is one map for the world and everything placed in it. An
 * Item placed twice runs the same graph over the same Entity ids, so each
 * placement keeps its values under its own id: a lamp switched on in one is
 * not switched on in the other. A graph never sees that id. It sends and hears
 * the same names it always has.
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useInstanceStateContext } from "@xrift/world-components";
import {
  registerXriftInstanceStateRuntimeBridge,
  unregisterXriftInstanceStateRuntimeBridge,
  type XriftInstanceStateRuntimeBridge,
  type XriftSharedActionPayload,
} from "./instance-state-runtime.js";
import { useXriftPlacementId, xriftPlacedId } from "./placement.js";
import { useXriftRuntimeScope } from "./scene-runtime.js";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

/** Only the ids this runtime owns, so an unrelated world state is left alone. */
const SHARED_ACTION_PREFIX = "xrift-action:";

function isSharedActionPayload(
  value: unknown,
): value is XriftSharedActionPayload {
  return typeof value === "object" && value !== null && "value" in value;
}

/**
 * The name a graph knows a value by, from the key the room keeps it under.
 *
 * `null` for a key that is not this placement's shared action: the world's own
 * state, another Item's, or another placement of this one.
 */
function sharedActionStateId(
  placementId: string | null,
  roomKey: string,
): string | null {
  const own = xriftPlacedId(placementId, "");
  if (!roomKey.startsWith(own)) return null;
  const stateId = roomKey.slice(own.length);
  return stateId.startsWith(SHARED_ACTION_PREFIX) ? stateId : null;
}

export function XriftInstanceStateRuntime({
  enabled = true,
}: {
  enabled?: boolean;
}) {
  // The same object a graph starts its search from, so the two always meet.
  const scene = useXriftRuntimeScope();
  const placementId = useXriftPlacementId();
  const { states, sendState } = useInstanceStateContext();
  const statesRef = useRef(states);
  const sendStateRef = useRef(sendState);
  const placementIdRef = useRef(placementId);
  statesRef.current = states;
  sendStateRef.current = sendState;
  placementIdRef.current = placementId;
  const listeners = useRef(
    new Set<(stateId: string, payload: XriftSharedActionPayload) => void>(),
  );
  /** What each id was last seen as, so a re-render is not replayed as a change. */
  const seen = useRef(new Map<string, string>());

  const bridge = useMemo<XriftInstanceStateRuntimeBridge>(
    () => ({
      send(stateId, payload) {
        sendStateRef.current(xriftPlacedId(placementIdRef.current, stateId), payload);
      },
      entries() {
        const collected: Array<readonly [string, XriftSharedActionPayload]> = [];
        const currentPlacementId = placementIdRef.current;
        for (const [roomKey, payload] of statesRef.current) {
          const stateId = sharedActionStateId(currentPlacementId, roomKey);
          if (stateId === null) continue;
          if (!isSharedActionPayload(payload)) continue;
          collected.push([stateId, payload]);
        }
        return collected;
      },
      subscribe(listener) {
        listeners.current.add(listener);
        return () => {
          listeners.current.delete(listener);
        };
      },
    }),
    [],
  );

  useIsomorphicLayoutEffect(() => {
    if (!enabled) return;
    registerXriftInstanceStateRuntimeBridge(scene, bridge);
    return () => {
      unregisterXriftInstanceStateRuntimeBridge(scene, bridge);
    };
  }, [bridge, enabled, scene]);

  // The platform hands the map back on every change, so what changed is found
  // by comparing rather than by being told. Serialising is what makes a value
  // that arrived unchanged - a re-render, a reconnect - stop being an event.
  useEffect(() => {
    if (!enabled) return;
    for (const [roomKey, payload] of states) {
      const stateId = sharedActionStateId(placementId, roomKey);
      if (stateId === null) continue;
      if (!isSharedActionPayload(payload)) continue;
      const encoded = JSON.stringify(payload);
      if (seen.current.get(stateId) === encoded) continue;
      seen.current.set(stateId, encoded);
      for (const listener of [...listeners.current]) listener(stateId, payload);
    }
  }, [enabled, placementId, states]);

  return null;
}
