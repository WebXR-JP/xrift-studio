import type { CompilerDiagnostic, VisualCompilerDocuments } from "./compiler/types";
import { resolvePrefabInstances } from "./compiler/prefab-resolver";
import { getEditorComponentLabel } from "./editor-session";
import type { PrefabDocument } from "./prefab-document";
import type { SceneDocument, SceneEntity } from "./scene-document";
import {
  MISSING_PLACE_NAME,
  type PublishProblem,
  type PublishProblemPlace,
} from "./publish-problems";

/** Deep enough for any real Hierarchy; stops a parent cycle from looping. */
const MAX_HIERARCHY_DEPTH = 64;

/**
 * Turns compiler diagnostics into problems an author can find.
 *
 * An Entity ID is looked up where the compiler could have taken it from, in
 * this order: the Scene, the Scene with its Prefabs expanded, then the Prefab
 * the diagnostic names. A Prefab problem usually points at the placed instance
 * in the Scene, but a problem inside the Prefab itself points at one of the
 * Prefab's own Entities. Entities of a placed Prefab only exist after
 * expansion, under generated IDs, so the Scene is expanded the same way the
 * compiler expanded it before giving up on a name.
 *
 * The Entity is shown with its Hierarchy path, because two Entities called
 * "Seat" are common and the path is what tells them apart. A diagnostic that
 * names only a Component, as the material checks do, is placed on the Entity
 * that holds the Component.
 *
 * Returned in the order given, one problem per diagnostic, so a caller can
 * pair them up; sort with `sortPublishProblems` to list blocking ones first.
 */
export function describeCompilerDiagnostics(
  diagnostics: readonly CompilerDiagnostic[],
  documents: VisualCompilerDocuments,
): PublishProblem[] {
  const expandedScenes = new Map<string, SceneDocument>();
  const expandedScene = (scene: SceneDocument): SceneDocument => {
    let expanded = expandedScenes.get(scene.sceneId);
    if (!expanded) {
      try {
        expanded = resolvePrefabInstances(
          scene,
          documents.assets,
          documents.prefabs ?? {},
        ).scene;
      } catch {
        // Naming a problem must never become a second failure. The Entity is
        // then reported by ID, which is still enough to find it.
        expanded = scene;
      }
      expandedScenes.set(scene.sceneId, expanded);
    }
    return expanded;
  };

  return diagnostics.map((diagnostic) => {
      const places: PublishProblemPlace[] = [];
      const prefab = diagnostic.prefabId
        ? documents.prefabs?.[diagnostic.prefabId]
        : undefined;
      const prefabPlace: PublishProblemPlace | null = diagnostic.prefabId
        ? {
            label: "プレハブ",
            name: prefab?.name || MISSING_PLACE_NAME,
            id: diagnostic.prefabId,
          }
        : null;
      const scene =
        documents.scenes[diagnostic.sceneId ?? documents.project.entrySceneId];

      const entityId =
        diagnostic.entityId ??
        (diagnostic.componentId
          ? findComponentOwnerId(diagnostic.componentId, scene, prefab, expandedScene)
          : undefined);
      const found = entityId
        ? findEntity(entityId, scene, prefab, expandedScene)
        : null;
      // An Entity of the Prefab itself is read inside that Prefab, so the
      // Prefab comes first. A placed instance is an ordinary Scene Entity, and
      // the Prefab it places is only related information.
      if (prefabPlace && found?.inPrefab) places.push(prefabPlace);
      if (entityId) {
        places.push({
          label: "Entity",
          name: found
            ? hierarchyPath(found.entity, found.entities)
            : MISSING_PLACE_NAME,
          id: entityId,
        });
      } else if (diagnostic.sceneId && !diagnostic.prefabId) {
        places.push({
          label: "シーン",
          name: scene?.name || MISSING_PLACE_NAME,
          id: diagnostic.sceneId,
        });
      }
      const entity = found?.entity;

      if (diagnostic.componentId) {
        const component = entity?.components.find(
          (candidate) => candidate.id === diagnostic.componentId,
        );
        places.push({
          label: "Component",
          name: component ? getEditorComponentLabel(component) : MISSING_PLACE_NAME,
          id: diagnostic.componentId,
        });
      }

      if (diagnostic.assetId) {
        const asset = documents.assets.assets[diagnostic.assetId];
        places.push({
          label: "Asset",
          name: asset?.name || MISSING_PLACE_NAME,
          id: diagnostic.assetId,
        });
      }
      if (prefabPlace && !found?.inPrefab) places.push(prefabPlace);

      return {
        severity: diagnostic.severity,
        code: diagnostic.code,
        message: diagnostic.message,
        places,
        ...(diagnostic.fieldPath ? { fieldPath: diagnostic.fieldPath } : {}),
      };
    });
}

function findEntity(
  entityId: string,
  scene: SceneDocument | undefined,
  prefab: PrefabDocument | undefined,
  expandedScene: (scene: SceneDocument) => SceneDocument,
): {
  entity: SceneEntity;
  entities: Readonly<Record<string, SceneEntity>>;
  inPrefab: boolean;
} | null {
  if (scene) {
    const authored = scene.entities[entityId];
    if (authored) return { entity: authored, entities: scene.entities, inPrefab: false };
    const expanded = expandedScene(scene).entities;
    const placed = expanded[entityId];
    if (placed) return { entity: placed, entities: expanded, inPrefab: false };
  }
  const own = prefab?.entities[entityId];
  return own && prefab
    ? { entity: own, entities: prefab.entities, inPrefab: true }
    : null;
}

/** The Entity holding a Component, looked up in the same order as Entities. */
function findComponentOwnerId(
  componentId: string,
  scene: SceneDocument | undefined,
  prefab: PrefabDocument | undefined,
  expandedScene: (scene: SceneDocument) => SceneDocument,
): string | undefined {
  const owner = (entities: Readonly<Record<string, SceneEntity>>) =>
    Object.values(entities).find((entity) =>
      entity.components.some((component) => component.id === componentId),
    )?.id;
  return (
    (scene ? owner(scene.entities) ?? owner(expandedScene(scene).entities) : undefined) ??
    (prefab ? owner(prefab.entities) : undefined)
  );
}

/** `Parent / Child / Entity`, as the Hierarchy nests it. */
function hierarchyPath(
  entity: SceneEntity,
  entities: Readonly<Record<string, SceneEntity>>,
): string {
  const names = [entity.name];
  const visited = new Set([entity.id]);
  let parentId = entity.parentId;
  while (parentId && names.length < MAX_HIERARCHY_DEPTH) {
    const parent = entities[parentId];
    if (!parent || visited.has(parent.id)) break;
    visited.add(parent.id);
    names.unshift(parent.name);
    parentId = parent.parentId;
  }
  return names.join(" / ");
}
