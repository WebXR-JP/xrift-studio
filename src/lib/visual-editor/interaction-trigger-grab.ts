import {
  resolveXriftGrabSources,
  type XriftGrabSourceEntity,
  type XriftGrabSources,
} from "../../../packages/xrift-studio-runtime/src/script/interaction-trigger";
import type { AssetManifest } from "./asset-manifest";
import { XRIFT_COMPONENT_SCHEMA_IDS } from "./component-registry";
import type { SceneDocument, SceneEntity } from "./scene-document";

/**
 * Which official `Grabbable` a Node Graph's grab events come from, read from a
 * Scene.
 *
 * Studio's Play, the Inspector and the compiler all ask the same question —
 * "when a player picks this Entity up, which Component reports it?" — and the
 * answer is decided in one place in the shared runtime
 * (`resolveXriftGrabSources`). This module only reduces a `SceneDocument` to the
 * shape that function takes, so the Editor cannot answer differently from the
 * world it publishes.
 */

type GrabScene = Pick<SceneDocument, "entities">;

/**
 * True when a player can pick this Entity up through its own `Grabbable`.
 *
 * A Component that is switched off, or whose `enabled` prop is false, is not a
 * way to hold the Entity. The official Component reports no grab in either
 * case, so a graph waiting for one would never run.
 */
export function hasEnabledGrabbable(
  entity: Pick<SceneEntity, "components"> | null | undefined,
): boolean {
  return (
    entity?.components.some(
      (component) =>
        component.type === "xrift-component" &&
        component.schemaId === XRIFT_COMPONENT_SCHEMA_IDS.grabbable &&
        component.enabled &&
        component.properties.enabled !== false,
    ) ?? false
  );
}

/** True when a player can press this Entity through its own `Interactable`. */
export function hasEnabledInteractable(
  entity: Pick<SceneEntity, "components"> | null | undefined,
): boolean {
  return (
    entity?.components.some(
      (component) =>
        component.type === "xrift-component" &&
        component.schemaId === XRIFT_COMPONENT_SCHEMA_IDS.interactable &&
        component.enabled,
    ) ?? false
  );
}

/**
 * The Entity whose `Grabbable` holds `entityId`: itself, or the nearest one
 * above it. `null` when nothing at or above it can be picked up.
 *
 * It walks up because Studio's own item is a `Grabbable` parent with the
 * visible Entity underneath, and the graph that recolours the item sits on the
 * visible Entity.
 */
export function findGrabSourceEntityId(
  scene: GrabScene,
  entityId: string,
): string | null {
  const seen = new Set<string>();
  let current: SceneEntity | undefined = scene.entities[entityId];
  while (current && !seen.has(current.id)) {
    if (hasEnabledGrabbable(current)) return current.id;
    seen.add(current.id);
    current = current.parentId ? scene.entities[current.parentId] : undefined;
  }
  return null;
}

function toGrabSourceEntity(
  entity: SceneEntity,
  assets: AssetManifest,
): XriftGrabSourceEntity {
  return {
    id: entity.id,
    parentId: entity.parentId,
    grabbable: hasEnabledGrabbable(entity),
    graphs: entity.components.flatMap((component) => {
      if (component.type !== "interaction-trigger" || !component.enabled) {
        return [];
      }
      const asset = assets.assets[component.interactivityAssetId];
      return asset?.kind === "interactivity" ? [asset.extension] : [];
    }),
  };
}

/**
 * Pairs every Interaction Trigger in the Scene with the `Grabbable` its grab
 * events come from, and tells each `Grabbable` which callbacks a graph needs.
 */
export function resolveSceneGrabSources(
  scene: GrabScene,
  assets: AssetManifest,
): XriftGrabSources {
  return resolveXriftGrabSources(
    Object.values(scene.entities).map((entity) =>
      toGrabSourceEntity(entity, assets),
    ),
  );
}

const NO_GRAB_SOURCES: XriftGrabSources = {
  sourceByEntity: new Map(),
  usageBySource: new Map(),
};

/** A stable empty answer, for surfaces that only need one while playing. */
export function emptySceneGrabSources(): XriftGrabSources {
  return NO_GRAB_SOURCES;
}

/**
 * True when two answers pair the same Entities and ask for the same callbacks.
 *
 * The pairing is recomputed whenever the Scene changes, and almost every change
 * leaves it as it was. A caller that hands it to every Entity keeps the previous
 * object while this holds, so moving one Entity does not re-render the Scene.
 */
export function sameSceneGrabSources(
  left: XriftGrabSources,
  right: XriftGrabSources,
): boolean {
  if (left === right) return true;
  if (
    left.sourceByEntity.size !== right.sourceByEntity.size ||
    left.usageBySource.size !== right.usageBySource.size
  ) {
    return false;
  }
  for (const [entityId, source] of left.sourceByEntity) {
    if (right.sourceByEntity.get(entityId) !== source) return false;
  }
  for (const [entityId, usage] of left.usageBySource) {
    const other = right.usageBySource.get(entityId);
    if (!other || other.hold !== usage.hold || other.use !== usage.use) {
      return false;
    }
  }
  return true;
}
