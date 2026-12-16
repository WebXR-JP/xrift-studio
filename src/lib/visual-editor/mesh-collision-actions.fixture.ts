import { colliderModelNode, collisionOnlyMeshComponents, collisionSources, meshColliderUsesHiddenMesh, setMeshCollision } from "./mesh-collision-actions";
import { inspectColliderConfiguration } from "./collider-diagnostics";
import { createPrototypeProject } from "./prototype-project";
import { getBuiltinPrimitiveCreation } from "./creation-catalog";
import { createBuiltinPrimitiveMeshComponent, createBoxColliderComponent, createMeshColliderComponent, createRigidBodyComponent, createTransformComponent, type SceneDocument, type SceneEntity } from "./scene-document";

export function runMeshCollisionActionsFixtureAssertions() {
  let assertions = 0;
  const assert = (condition: unknown, message: string) => { assertions++; if (!condition) throw new Error(`Mesh collision actions: ${message}`); };
  const base = createPrototypeProject("world", "当たり判定確認").scene;
  const cube = getBuiltinPrimitiveCreation("builtin-primitive/box")!;
  const entity = (id: string, parentId: string | null = null): SceneEntity => ({ id, name: id, parentId, children: [], enabled: true, components: [createTransformComponent(`${id}:transform`), createBuiltinPrimitiveMeshComponent(`${id}:mesh`, cube, [])] });
  const sceneOf = (...items: SceneEntity[]): SceneDocument => ({ ...base, entities: Object.fromEntries(items.map((e) => [e.id, e])), rootEntityIds: items.filter((e) => !e.parentId).map((e) => e.id) });
  const activeMeshes = (scene: SceneDocument, id: string) => scene.entities[id]!.components.filter((c) => c.type === "collider" && c.shape === "mesh" && c.enabled);
  const activeBodies = (scene: SceneDocument, id: string) => scene.entities[id]!.components.filter((c) => c.type === "rigid-body" && c.enabled);
  const rejectWithoutMutation = (scene: SceneDocument, id: string, action: "add" | "remove") => {
    const before = JSON.stringify(scene); let thrown = false;
    try { setMeshCollision(scene, id, action); } catch { thrown = true; }
    assert(thrown, `reject unsupported ${id}:${action}`);
    assert(JSON.stringify(scene) === before, "rejection leaves history untouched");
  };
  const floor = entity("floor"), other = entity("other");
  const initial = sceneOf(floor, other), initialJson = JSON.stringify(initial);
  let scene = setMeshCollision(initial, floor.id, "add");
  assert(activeMeshes(scene, "floor").length === 1, "add creates one mesh collider");
  assert(activeBodies(scene, "floor").length === 1, "add creates one body");
  assert(scene.entities.other === other, "unrelated Entity keeps identity");
  assert(JSON.stringify(initial) === initialJson, "add is immutable for Undo");
  const colliderId = activeMeshes(scene, "floor")[0]!.id;
  for (let i = 0; i < 4; i++) {
    scene = setMeshCollision(scene, "floor", "add");
    assert(activeMeshes(scene, "floor").length === 1 && activeMeshes(scene, "floor")[0]!.id === colliderId, "repeated add is idempotent");
    assert(activeBodies(scene, "floor").length === 1, "repeated add keeps one body");
  }
  scene = setMeshCollision(scene, "floor", "remove");
  assert(activeMeshes(scene, "floor").length === 0, "remove disables actual source");
  assert(scene.entities.floor!.components.some((c) => c.id === colliderId), "remove preserves settings");
  scene = setMeshCollision(scene, "floor", "add");
  assert(activeMeshes(scene, "floor")[0]!.id === colliderId, "re-add reuses component");

  const trigger = entity("trigger");
  trigger.components.push({ ...createRigidBodyComponent("body-old", { bodyType: "dynamic", isTrigger: true }), enabled: false });
  trigger.components.push({ ...createMeshColliderComponent("mesh-old", { meshMode: "convex", isTrigger: true, friction: 0.8 }), enabled: false });
  scene = setMeshCollision(sceneOf(trigger), trigger.id, "add");
  const restored = activeMeshes(scene, trigger.id)[0]!;
  const body = activeBodies(scene, trigger.id)[0]!;
  assert(restored.type === "collider" && restored.shape === "mesh" && restored.meshMode === "trimesh" && !restored.isTrigger && restored.id === "mesh-old" && restored.friction === 0.8, "restore disabled collider as solid trimesh, preserve surface");
  assert(body.type === "rigid-body" && body.bodyType === "fixed" && body.autoColliders === "none" && !body.isTrigger && body.id === "body-old", "restore disabled body as fixed solid, no auto duplication");
  const duplicate = entity("duplicate");
  duplicate.components.push({ ...createRigidBodyComponent("inactive"), enabled: false }, createRigidBodyComponent("active"), createRigidBodyComponent("extra"));
  scene = setMeshCollision(sceneOf(duplicate), duplicate.id, "add");
  assert(activeBodies(scene, duplicate.id).length === 1 && activeBodies(scene, duplicate.id)[0]!.id === "active", "reuse active body instead of waking a disabled duplicate");

  for (const autoColliders of ["ball", "cuboid"] as const) {
    const leaf = entity(`leaf-${autoColliders}`);
    leaf.components.push(createRigidBodyComponent("auto", { autoColliders }));
    for (const action of ["remove", "add"] as const) {
      scene = setMeshCollision(sceneOf(leaf), leaf.id, action);
      assert(!collisionSources(scene).some((r) => r.label.startsWith("自動生成")), `local ${autoColliders} removed for ${action}`);
      assert(activeMeshes(scene, leaf.id).length === (action === "add" ? 1 : 0), `local ${autoColliders} action takes effect`);
    }
  }
  const parent = entity("parent"); parent.components = [createTransformComponent("parent:t"), createRigidBodyComponent("parent:b", { autoColliders: "trimesh", friction: 0.7 })];
  const a = entity("a", parent.id), b = entity("b", parent.id); parent.children = [a.id, b.id];
  b.components.push(createBoxColliderComponent("b:box"));
  scene = setMeshCollision(sceneOf(parent, a, b), a.id, "remove");
  assert(activeMeshes(scene, a.id).length === 0, "selected child excluded from parent auto");
  assert(activeMeshes(scene, b.id).length === 1, "sibling mesh retained even with an explicit box");
  assert(activeMeshes(scene, b.id)[0]!.type === "collider" && (activeMeshes(scene, b.id)[0] as { friction: number }).friction === 0.7, "inherited surface preserved");
  assert(!collisionSources(scene).some((r) => r.entityId === parent.id && r.label.startsWith("自動生成")), "ancestor auto sweep disabled");
  const independent = entity("independent", parent.id); independent.components.push(createRigidBodyComponent("independent:b", { autoColliders: "hull", bodyType: "dynamic" }));
  parent.children.push(independent.id);
  scene = setMeshCollision(sceneOf(parent, a, b, independent), a.id, "remove");
  assert(scene.entities.independent === independent, "separate body is not materialized or changed");
  const primitiveParent = { ...parent, components: [createRigidBodyComponent("parent:b", { autoColliders: "cuboid" })] };
  rejectWithoutMutation(sceneOf(primitiveParent, a, b, independent), a.id, "remove");
  rejectWithoutMutation(sceneOf({ ...parent, enabled: false }, a, b, independent), a.id, "add");

  const shared = entity("shared"); shared.components.push(createMeshColliderComponent("shared:c"));
  const proxy = (id: string, index: number): SceneEntity => ({ ...entity(id, shared.id), components: [createTransformComponent(`${id}:t`)], modelNode: { modelEntityId: shared.id, modelAssetId: "shared:model", sourceNodeIndex: index, nodeType: "mesh", sourceMaterialIndices: [], restPosition: [0,0,0], restRotation: [0,0,0], restScale: [1,1,1] } });
  const p1 = proxy("node1", 0), p2 = proxy("node2", 1); shared.children = [p1.id, p2.id];
  const sharedScene = sceneOf(shared, p1, p2, other);
  scene = setMeshCollision(sharedScene, p1.id, "remove");
  assert(activeMeshes(scene, shared.id).length === 0 && activeMeshes(scene, p1.id).length === 0, "shared root and selected node stop colliding");
  assert(activeMeshes(scene, p2.id).length === 1, "shared sibling retains collision via node geometry");
  assert(activeBodies(scene, shared.id).length === 1, "legacy source becomes explicit owner");
  scene = setMeshCollision(scene, p1.id, "add");
  assert(activeMeshes(scene, p1.id).length === 1 && activeMeshes(scene, p2.id).length === 1, "re-add only selected shared node");
  scene = setMeshCollision(scene, shared.id, "remove");
  assert([shared.id,p1.id,p2.id].every((id) => activeMeshes(scene, id).length === 0), "remove WHOLE shared Model clears proxy colliders too");
  scene = setMeshCollision(setMeshCollision(sharedScene, p1.id, "add"), shared.id, "add");
  assert(activeMeshes(scene, shared.id).length === 1 && activeMeshes(scene, p1.id).length === 0 && activeMeshes(scene, p2.id).length === 0, "whole Model add avoids duplicate proxy coverage");
  const sharedAuto = { ...shared, components: shared.components.filter((c) => c.type !== "collider").concat(createRigidBodyComponent("shared:b", { autoColliders: "trimesh" })) };
  const p1Own = { ...p1, components: [...p1.components, createRigidBodyComponent("p1:b"), createMeshColliderComponent("p1:c")] };
  scene = setMeshCollision(sceneOf(sharedAuto, p1Own, p2), p1.id, "remove");
  assert(!collisionSources(scene).some((r) => r.entityId === shared.id && r.label.startsWith("自動生成")), "shared visible root auto disabled even when proxy has its own body");
  assert(activeMeshes(scene, p2.id).length === 1, "sibling survives shared auto split with independent proxy body");

  const triggerOther = { ...other, components: [...other.components, createMeshColliderComponent("other:c", { isTrigger: true }), createRigidBodyComponent("other:b", { autoColliders: "cuboid" })] };
  scene = setMeshCollision(sceneOf(sharedAuto, p1Own, p2, triggerOther), p1.id, "exclusive");
  assert(collisionSources(scene).length === 1 && collisionSources(scene)[0]!.entityId === p1.id && !collisionSources(scene)[0]!.isTrigger, "exclusive leaves precisely selected solid mesh source");
  assert(scene.entities.other!.components.length === triggerOther.components.length, "exclusive disables, never deletes");
  const imported = entity("imported");
  imported.components = [
    { ...createBuiltinPrimitiveMeshComponent("disabled-source", cube, []), enabled: false, geometry: { kind: "asset", assetId: "wrong", sourceNodeIndex: 1 } },
    { ...createBuiltinPrimitiveMeshComponent("enabled-source", cube, []), geometry: { kind: "asset", assetId: "right", sourceNodeIndex: 3 } },
  ];
  assert(colliderModelNode(imported)?.modelAssetId === "right" && colliderModelNode(imported)?.sourceNodeIndex === 3, "baked collider picks enabled source, not a disabled old Mesh Renderer");

  // An invisible wall made from a mesh: the Mesh Renderer is switched off and
  // the Mesh Collider on the same Entity keeps its shape.
  const hiddenMesh = (id: string) => ({ ...createBuiltinPrimitiveMeshComponent(id, cube, []), enabled: false });
  const withoutMesh = (id: string, parentId: string | null = null): SceneEntity => ({ ...entity(id, parentId), components: [createTransformComponent(`${id}:transform`)] });
  const meshIssues = (target: SceneDocument) => inspectColliderConfiguration(target).diagnostics.filter((d) => d.code === "mesh-collider-without-mesh");
  const wall = withoutMesh("wall");
  wall.components.push(hiddenMesh("wall:mesh"), createMeshColliderComponent("wall:c"));
  assert(meshColliderUsesHiddenMesh(wall), "a Mesh Renderer that is off still shapes the Mesh Collider beside it");
  assert(collisionOnlyMeshComponents(wall).map((c) => c.id).join() === "wall:mesh", "the hidden Mesh Renderer is the one assembled for collision");
  assert(meshIssues(sceneOf(wall)).length === 0, "an invisible wall is not reported as a Mesh Collider without a mesh");
  const wallWithoutCollider = { ...wall, components: wall.components.filter((c) => c.type !== "collider") };
  assert(!meshColliderUsesHiddenMesh(wallWithoutCollider) && collisionOnlyMeshComponents(wallWithoutCollider).length === 0, "without a Mesh Collider a hidden Mesh Renderer is left out entirely");
  const wallColliderOff = { ...wall, components: wall.components.map((c) => c.type === "collider" ? { ...c, enabled: false } : c) };
  assert(!meshColliderUsesHiddenMesh(wallColliderOff), "a Mesh Collider that is off reads nothing");
  const wallBox = { ...wallWithoutCollider, components: [...wallWithoutCollider.components, createBoxColliderComponent("wall:box")] };
  assert(!meshColliderUsesHiddenMesh(wallBox), "a Box Collider does not read a hidden Mesh Renderer");
  const wallDrawn = { ...wall, components: [...wall.components, createBuiltinPrimitiveMeshComponent("wall:drawn", cube, [])] };
  assert(!meshColliderUsesHiddenMesh(wallDrawn) && collisionOnlyMeshComponents(wallDrawn).length === 0, "a drawn Mesh Renderer on the same Entity is the shape by itself");
  assert(!meshColliderUsesHiddenMesh({ ...wall, modelNode: p1.modelNode }), "a shared Model node never carries a hidden shape");
  const emptyCollider = withoutMesh("empty-collider");
  emptyCollider.components.push(createMeshColliderComponent("empty-collider:c"));
  assert(meshIssues(sceneOf(emptyCollider)).map((d) => d.entityId).join() === emptyCollider.id, "a Mesh Collider with no Mesh Renderer at all is still reported");
  // The hidden shape belongs to its own Entity: a Mesh Collider above it has nothing to read.
  const sweeper = withoutMesh("sweeper"), sweptChild = withoutMesh("swept-child", sweeper.id);
  sweeper.components.push(createMeshColliderComponent("sweeper:c")); sweeper.children = [sweptChild.id];
  sweptChild.components.push(hiddenMesh("swept-child:mesh"));
  assert(meshIssues(sceneOf(sweeper, sweptChild)).map((d) => d.entityId).join() === sweeper.id, "a parent Mesh Collider does not read a child's hidden Mesh Renderer");

  const hiddenNode = withoutMesh("hidden-node");
  hiddenNode.components.push({ ...hiddenMesh("hidden-node:mesh"), geometry: { kind: "asset", assetId: "wall-model", sourceNodeIndex: 2 } });
  assert(colliderModelNode(hiddenNode) === undefined, "a hidden imported node names no collision source by itself");
  const hiddenNodeCollider = { ...hiddenNode, components: [...hiddenNode.components, createMeshColliderComponent("hidden-node:c")] };
  assert(colliderModelNode(hiddenNodeCollider)?.modelAssetId === "wall-model" && colliderModelNode(hiddenNodeCollider)?.sourceNodeIndex === 2, "its Mesh Collider reads the hidden imported node");
  assert(collisionOnlyMeshComponents(hiddenNodeCollider).length === 1, "an unbaked Mesh Collider assembles the hidden node mesh");
  const hiddenNodeBaked = { ...hiddenNode, components: [...hiddenNode.components, { ...createMeshColliderComponent("hidden-node:c"), collisionModelAssetId: "baked-collision" }] };
  assert(meshColliderUsesHiddenMesh(hiddenNodeBaked) && collisionOnlyMeshComponents(hiddenNodeBaked).length === 0, "a baked collision Model is registered from its file and mounts nothing");

  const hiddenFloor = withoutMesh("hidden-floor");
  hiddenFloor.components.push(hiddenMesh("hidden-floor:mesh"));
  scene = setMeshCollision(sceneOf(hiddenFloor, other), hiddenFloor.id, "add");
  assert(activeMeshes(scene, hiddenFloor.id).length === 1 && meshColliderUsesHiddenMesh(scene.entities[hiddenFloor.id]!), "add works on an Entity whose Mesh Renderer is off");
  assert(scene.entities[hiddenFloor.id]!.components.some((c) => c.type === "mesh" && !c.enabled), "add does not switch the drawing back on");
  assert(meshIssues(scene).length === 0, "the added collider reads the hidden shape");
  rejectWithoutMutation(sceneOf(withoutMesh("bare")), "bare", "add");
  // Splitting a parent's sweep gives a collider to each drawn mesh, never to a hidden one.
  const splitParent = withoutMesh("split-parent");
  splitParent.components.push(createRigidBodyComponent("split-parent:b", { autoColliders: "trimesh" }));
  const drawnChild = entity("drawn-child", splitParent.id), otherDrawnChild = entity("other-drawn-child", splitParent.id), hiddenChild = withoutMesh("hidden-child", splitParent.id);
  hiddenChild.components.push(hiddenMesh("hidden-child:mesh"));
  splitParent.children = [drawnChild.id, otherDrawnChild.id, hiddenChild.id];
  scene = setMeshCollision(sceneOf(splitParent, drawnChild, otherDrawnChild, hiddenChild), drawnChild.id, "remove");
  assert(activeMeshes(scene, otherDrawnChild.id).length === 1, "the split keeps the drawn sibling's collision");
  assert(scene.entities[hiddenChild.id] === hiddenChild, "a hidden mesh never gains collision it did not have");
  return { assertions };
}
