import {
  createMeshColliderComponent, createRigidBodyComponent,
  type SceneDocument, type SceneEntity, type ColliderComponent,
  type RigidBodyComponent, type MeshComponent,
} from "./scene-document";
import { createDocumentId } from "./document-id";
type SceneEntityModelNode = NonNullable<SceneEntity["modelNode"]>;

export type MeshCollisionAction = "add" | "remove" | "exclusive";

/**
 * Both shared Model nodes and independently rendered imported nodes have a source mesh.
 *
 * A drawn Mesh Renderer is the source. One that is switched off is the source
 * only while the Entity's Mesh Collider reads its shape from it.
 */
export function colliderModelNode(entity: SceneEntity): SceneEntityModelNode | undefined {
  if (entity.modelNode) return entity.modelNode;
  const mesh = entity.components.find((c): c is MeshComponent => c.type === "mesh" && c.enabled) ??
    (meshColliderUsesHiddenMesh(entity)
      ? entity.components.find((c): c is MeshComponent => c.type === "mesh")
      : undefined);
  if (mesh?.geometry?.kind !== "asset" || mesh.geometry.sourceNodeIndex === undefined) return;
  return {
    modelEntityId: entity.id, modelAssetId: mesh.geometry.assetId,
    sourceNodeIndex: mesh.geometry.sourceNodeIndex, nodeType: "mesh",
    sourceMaterialIndices: [], restPosition: [0, 0, 0], restRotation: [0, 0, 0], restScale: [1, 1, 1],
  };
}

export function hasCollisionMesh(entity: SceneEntity): boolean {
  return entity.components.some((c) => c.type === "mesh" && c.enabled) ||
    entity.modelNode?.nodeType === "mesh" || entity.modelNode?.nodeType === "skinned-mesh";
}

/**
 * Whether this Entity's Mesh Collider takes its shape from Mesh Renderers that
 * are not drawn.
 *
 * Switching a Mesh Renderer off stops the drawing. The shape stays with the
 * Entity for the Mesh Collider beside it, which is how an invisible wall is
 * made from a mesh. Nothing else reads a Mesh Renderer that is off: not a
 * parent's Mesh Collider, and not a Rigid Body's Auto Collider.
 *
 * A drawn Mesh Renderer on the same Entity is the shape by itself, as it was
 * before this rule existed, so an old one left switched off beside it does not
 * come back as collision.
 */
export function meshColliderUsesHiddenMesh(entity: SceneEntity): boolean {
  if (entity.modelNode) return false;
  let hidden = false;
  let collider = false;
  for (const component of entity.components) {
    if (component.type === "mesh") {
      if (component.enabled) return false;
      hidden = true;
    } else if (component.type === "collider" && component.shape === "mesh" && component.enabled) {
      collider = true;
    }
  }
  return hidden && collider;
}

/**
 * The Mesh Renderers that are assembled without being drawn, so the Entity's
 * Mesh Collider can read their shape.
 *
 * Empty when the Mesh Collider carries its own baked collision Model: that one
 * is registered from the Model file and needs nothing mounted.
 */
export function collisionOnlyMeshComponents(entity: SceneEntity): MeshComponent[] {
  if (!meshColliderUsesHiddenMesh(entity)) return [];
  const collider = entity.components.find(
    (c): c is Extract<ColliderComponent, { shape: "mesh" }> =>
      c.type === "collider" && c.shape === "mesh" && c.enabled,
  );
  if (collider?.collisionModelAssetId && colliderModelNode(entity)) return [];
  return entity.components.filter((c): c is MeshComponent => c.type === "mesh");
}

export function collisionAncestors(scene: SceneDocument, entityId: string): SceneEntity[] {
  const result: SceneEntity[] = [];
  const seen = new Set<string>();
  let entity: SceneEntity | undefined = scene.entities[entityId];
  while (entity && !seen.has(entity.id)) {
    seen.add(entity.id); result.push(entity);
    entity = entity.parentId ? scene.entities[entity.parentId] : undefined;
  }
  return result;
}

export function collisionSources(scene: SceneDocument) {
  return Object.values(scene.entities).flatMap((entity) => {
    const active = collisionAncestors(scene, entity.id).every((e) => e.enabled);
    return entity.components.flatMap((component) => {
      if (!component.enabled || (component.type !== "collider" &&
        !(component.type === "rigid-body" && component.autoColliders !== "none"))) return [];
      return [{ entityId: entity.id, entityName: entity.name, componentId: component.id,
        active, isTrigger: component.isTrigger, label: component.type === "collider"
          ? `${component.shape === "mesh" ? "Mesh" : "Box"} Collider${component.isTrigger ? "（Trigger）" : ""}`
          : `Auto Collider: ${component.autoColliders}${component.isTrigger ? "（Trigger）" : ""}` }];
    });
  });
}

/** One history transaction; untouched entities keep their identity. Never deletes authored settings. */
export function setMeshCollision(scene: SceneDocument, entityId: string, action: MeshCollisionAction): SceneDocument {
  const selected = scene.entities[entityId];
  // The selected Entity's own Mesh Renderer may be switched off: its shape
  // still serves the Mesh Collider this adds. Other Entities below are judged
  // by what they draw, so a hidden mesh never gains collision it did not have.
  if (!selected || !(hasCollisionMesh(selected) || selected.components.some((c) => c.type === "mesh"))) {
    throw new Error("Mesh RendererのあるEntityを選んでください。");
  }
  if (!collisionAncestors(scene, entityId).every((e) => e.enabled)) {
    throw new Error("このEntityと親を有効にしてからColliderを設定してください。");
  }
  const preferredBody = selected.components.find((c) => c.type === "rigid-body" && c.enabled) ?? selected.components.find((c) => c.type === "rigid-body");
  const preferredMesh = selected.components.find((c) => c.type === "collider" && c.shape === "mesh" && c.enabled) ?? selected.components.find((c) => c.type === "collider" && c.shape === "mesh");
  const allEntities = Object.values(scene.entities);
  // The visible shared Model lives at its root; its proxy nodes are NOT separate
  // visible meshes. Changing that whole Model must also clear node-level shapes.
  const sharedModelNodes = allEntities.filter((e) => e.modelNode?.modelEntityId === selected.id);
  const selectedScope = new Set([selected.id, ...sharedModelNodes.map((e) => e.id)]);
  const sharedRoots = new Set(allEntities.flatMap((e) => e.modelNode ? [e.modelNode.modelEntityId] : []));
  const entities = { ...scene.entities };
  const edit = (id: string, fn: (components: SceneEntity["components"]) => SceneEntity["components"]) => {
    const entity = entities[id];
    const components = fn(entity.components);
    if (components.some((c, i) => c !== entity.components[i]) || components.length !== entity.components.length) {
      entities[id] = { ...entity, components };
    }
  };
  if (action === "exclusive") {
    for (const entity of Object.values(entities)) edit(entity.id, (cs) => cs.map((c) =>
      c.type === "collider" && c.enabled ? { ...c, enabled: false } :
      c.type === "rigid-body" && c.autoColliders !== "none" ? { ...c, autoColliders: "none" } : c));
  } else {
    // Replace inherited mesh generation with explicit per-mesh settings before excluding one mesh.
    // Cuboid/Ball have different geometry; do not silently replace their shapes with hulls.
    const chain = collisionAncestors(scene, entityId);
    const sharedRootId = selected.modelNode?.modelEntityId;
    const sharedVisualBodyOwner = sharedRootId ? collisionAncestors(scene, sharedRootId).find((e) => e.components.some((c) => c.type === "rigid-body" && c.enabled)) : undefined;
    const bodyOwner = chain.find((e) => e.components.some((c) => c.type === "rigid-body" && c.enabled));
    const sources: Array<{ entity: SceneEntity; component: ColliderComponent | RigidBodyComponent }> = [];
    for (const entity of chain) {
      for (const c of entity.components) {
        if (!c.enabled) continue;
        if (c.type === "rigid-body" && (entity === bodyOwner || entity === sharedVisualBodyOwner) && c.autoColliders !== "none") {
          if (c.autoColliders === "ball" || c.autoColliders === "cuboid") {
            if (entity.id === entityId && entity.children.length === 0) {
              edit(entity.id, (cs) => cs.map((entry) => entry.id === c.id ? { ...c, autoColliders: "none" } : entry));
              continue;
            }
            throw new Error(`「${entity.name}」はAuto Collider（${c.autoColliders}）を使っています。Auto Colliderをなしにして、必要なMeshを一覧へ追加してください。`);
          }
          sources.push({ entity, component: c });
        }
        if (c.type === "collider" && c.shape === "mesh" &&
          (entity.id === sharedRootId || (!bodyOwner && (entity.id !== entityId || entity.children.length > 0)))) {
          if (!bodyOwner && c.bodyType && c.bodyType !== "fixed") throw new Error(`「${entity.name}」は可動（dynamic/kinematic）のColliderです。所有するRigid Bodyで範囲を分けてください。`);
          sources.push({ entity, component: c });
        }
      }
    }
    for (const source of sources) {
      const c = source.component;
      if (c.type === "collider" && !bodyOwner) {
        // Legacy Mesh Colliders sweep their entire subtree. Give the source an explicit
        // fixed body so newly materialized colliders cover only their own local meshes.
        const movingChild = Object.values(scene.entities).find((candidate) =>
          collisionAncestors(scene, candidate.id).some((e) => e.id === source.entity.id) &&
          candidate.components.some((entry) => entry.type === "collider" && entry.enabled && entry.bodyType && entry.bodyType !== "fixed") &&
          !candidate.components.some((entry) => entry.type === "rigid-body" && entry.enabled));
        if (movingChild) throw new Error(`「${movingChild.name}」の可動（dynamic/kinematic）のColliderを別のRigid Bodyに分けてから実行してください。`);
        edit(source.entity.id, (cs) => {
          const previous = cs.find((entry) => entry.type === "rigid-body");
          const body = createRigidBodyComponent(previous?.id ?? createDocumentId("component-rigid-body"), {
            bodyType: "fixed", friction: c.friction, restitution: c.restitution, isTrigger: c.isTrigger,
          });
          return previous ? cs.map((entry) => entry === previous ? body : entry) : [...cs, body];
        });
      }
      edit(source.entity.id, (cs) => cs.map((entry) => entry.id !== c.id ? entry :
        entry.type === "rigid-body" ? { ...entry, autoColliders: "none" } : { ...entry, enabled: false }));
      for (const candidate of allEntities) {
        if (!hasCollisionMesh(candidate)) continue;
        if (c.type === "collider" && bodyOwner && candidate.modelNode?.modelEntityId !== source.entity.id) continue;
        const ancestry = collisionAncestors(scene, candidate.id);
        const sourceIndex = ancestry.findIndex((e) => e.id === source.entity.id);
        if (sourceIndex < 0) continue;
        if (ancestry.slice(0, sourceIndex).some((e) => e.components.some((entry) => entry.type === "rigid-body" && entry.enabled))) continue;
        // Shared Models render at the root, but collision must live on their individual nodes.
        if (sharedRoots.has(candidate.id)) continue;
        if (selectedScope.has(candidate.id)) continue;
        if (entities[candidate.id].components.some((entry) => entry.type === "collider" && entry.shape === "mesh" && entry.enabled)) continue;
        edit(candidate.id, (cs) => [...cs, createMeshColliderComponent(createDocumentId("component-collider"), {
          meshMode: c.type === "rigid-body" ? c.autoColliders === "hull" ? "convex" : "trimesh" : c.shape === "mesh" ? c.meshMode : "trimesh",
          isTrigger: c.isTrigger, friction: c.friction, restitution: c.restitution,
        })]);
      }
    }
  }
  for (const id of selectedScope) {
    edit(id, (cs) => cs.map((c) =>
      c.type === "collider" && c.enabled ? { ...c, enabled: false } :
      c.type === "rigid-body" && c.autoColliders !== "none" ? { ...c, autoColliders: "none" } : c));
  }
  if (action !== "remove") {
    edit(entityId, (cs) => {
      const body = cs.find((c): c is RigidBodyComponent => c.type === "rigid-body" && c.id === preferredBody?.id) ?? cs.find((c) => c.type === "rigid-body");
      const collider = cs.find((c): c is Extract<ColliderComponent, { shape: "mesh" }> => c.type === "collider" && c.shape === "mesh" && c.id === preferredMesh?.id) ?? cs.find((c) => c.type === "collider" && c.shape === "mesh");
      return [
        ...cs.map((c) => c === body ? { ...body, enabled: true, bodyType: "fixed" as const, autoColliders: "none" as const, isTrigger: false } :
          c === collider ? { ...collider, enabled: true, meshMode: "trimesh" as const, isTrigger: false, bodyType: "fixed" as const } :
          c.type === "rigid-body" && c.enabled ? { ...c, enabled: false } : c),
        ...(!body ? [createRigidBodyComponent(createDocumentId("component-rigid-body"), { bodyType: "fixed" })] : []),
        ...(!collider ? [createMeshColliderComponent(createDocumentId("component-collider"), { meshMode: "trimesh" })] : []),
      ];
    });
  }
  return { ...scene, entities };
}
