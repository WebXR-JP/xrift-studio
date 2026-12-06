import {
  ASSET_MANIFEST_SCHEMA_VERSION,
  normalizeMaterialProperties,
  updateMaterialAsset,
  type AssetManifest,
  type InteractivityAsset,
  type MaterialAsset,
  type ModelAsset,
  type TextureAsset,
} from "./asset-manifest";
import {
  analyzeAssetDeletion,
  assetReferenceKey,
  assetReferenceKindLabel,
  collectAssetReferences,
  deleteAssetIfUnreferenced,
  detachAssetReferences,
} from "./asset-operations";
import {
  configureInteractivityTriggerAction,
  createDefaultKhrInteractivityExtension,
  readInteractivityTriggerActionAsset,
  setInteractivityTriggerActionAsset,
  XRIFT_INTERACTION_OPERATIONS,
  XRIFT_INTERACTION_SCENE_ENTITY_ID,
} from "./interactivity-graph";
import { appendInteractivityOperation } from "./interactivity-recipes";
import { PREFAB_DOCUMENT_SCHEMA_VERSION, type PrefabDocument } from "./prefab-document";
import {
  SCENE_DOCUMENT_SCHEMA_VERSION,
  createTransformComponent,
  type InteractionTriggerComponent,
  type MeshComponent,
  type SceneDocument,
  type ScriptComponent,
  type TextComponent,
  type XRiftComponent,
} from "./scene-document";

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const MATERIAL_ID = "material-asset";
const TEXTURE_ID = "texture-asset";
const MODEL_ID = "model-asset";

function fixtureAssets(): AssetManifest {
  const texture: TextureAsset = {
    id: TEXTURE_ID,
    name: "Texture",
    kind: "texture",
    status: "ready",
    source: { kind: "project", relativePath: "assets/texture.png" },
  } as TextureAsset;
  const material: MaterialAsset = {
    id: MATERIAL_ID,
    name: "Material",
    kind: "material",
    status: "ready",
    source: { kind: "document" },
    properties: normalizeMaterialProperties({
      pbrMetallicRoughness: { baseColorTexture: { textureAssetId: TEXTURE_ID } },
    }),
  } as MaterialAsset;
  const model: ModelAsset = {
    id: MODEL_ID,
    name: "Model",
    kind: "model",
    status: "ready",
    source: { kind: "project", relativePath: "assets/model.glb" },
    importSettings: {
      scale: 1,
      generateColliders: false,
      optimizeMeshes: false,
      importAnimations: false,
    },
    materialSlots: [
      { slot: "slot-0", name: "Body", defaultMaterialAssetId: MATERIAL_ID },
    ],
  } as ModelAsset;
  return {
    schemaVersion: ASSET_MANIFEST_SCHEMA_VERSION,
    assets: {
      [texture.id]: texture,
      [material.id]: material,
      [model.id]: model,
    },
  };
}

function fixtureScene(): SceneDocument {
  const mesh: MeshComponent = {
    id: "mesh-component",
    type: "mesh",
    enabled: true,
    geometryAssetId: MODEL_ID,
    geometry: { kind: "asset", assetId: MODEL_ID },
    materialBindings: [{ slot: "slot-0", materialAssetId: MATERIAL_ID }],
    castShadow: true,
    receiveShadow: true,
  };
  const text: TextComponent = {
    id: "text-component",
    type: "text",
    enabled: true,
    text: "Sign",
    color: "#ffffff",
    fontSize: 0.2,
    anchorX: "center",
    anchorY: "middle",
    outlineWidth: 0,
    outlineColor: "#000000",
    background: {
      mode: "texture",
      color: "#0f172a",
      opacity: 0.85,
      textureAssetId: TEXTURE_ID,
      paddingX: 0.08,
      paddingY: 0.06,
      fit: "text",
      width: 1,
      height: 0.4,
      offset: 0.005,
      doubleSided: false,
    },
  };
  const xrift: XRiftComponent = {
    id: "xrift-component",
    type: "xrift-component",
    enabled: true,
    schemaId: "xrift/Picture",
    schemaVersion: "1.0.0",
    properties: {},
    assetReferences: [TEXTURE_ID],
    entityReferences: [],
  };
  return {
    schemaVersion: SCENE_DOCUMENT_SCHEMA_VERSION,
    sceneId: "detach-fixture-scene",
    name: "detach fixture",
    rootEntityIds: ["mesh-entity", "sign-entity"],
    entities: {
      "mesh-entity": {
        id: "mesh-entity",
        name: "Mesh Entity",
        parentId: null,
        children: [],
        enabled: true,
        components: [createTransformComponent("mesh-transform"), mesh],
      },
      "sign-entity": {
        id: "sign-entity",
        name: "Sign Entity",
        parentId: null,
        children: [],
        enabled: true,
        components: [createTransformComponent("sign-transform"), text, xrift],
      },
    },
  } as SceneDocument;
}

function fixturePrefabs(): Record<string, PrefabDocument> {
  const mesh: MeshComponent = {
    id: "prefab-mesh-component",
    type: "mesh",
    enabled: true,
    geometryAssetId: "builtin-primitive/box",
    materialBindings: [{ slot: "default", materialAssetId: MATERIAL_ID }],
    castShadow: true,
    receiveShadow: true,
  };
  return {
    "prefab-1": {
      schemaVersion: PREFAB_DOCUMENT_SCHEMA_VERSION,
      prefabId: "prefab-1",
      name: "Prefab",
      source: { sceneId: "detach-fixture-scene", rootEntityIds: [] },
      rootEntityIds: ["prefab-entity"],
      entities: {
        "prefab-entity": {
          id: "prefab-entity",
          name: "Prefab Entity",
          parentId: null,
          children: [],
          enabled: true,
          components: [createTransformComponent("prefab-transform"), mesh],
        },
      },
    } as PrefabDocument,
  };
}

function fixtureDocuments() {
  return {
    assets: fixtureAssets(),
    scene: fixtureScene(),
    prefabs: fixturePrefabs(),
  };
}

function meshOf(scene: SceneDocument, entityId: string): MeshComponent | undefined {
  return scene.entities[entityId]?.components.find(
    (component): component is MeshComponent => component.type === "mesh",
  );
}

/**
 * The delete dialog offers to unlink dependencies, so every row it lists has to
 * be one the detach can actually clear. These assertions keep the analysis and
 * the detach on the same traversal: after unlinking, the analysis must report
 * nothing left and the Asset must delete.
 */
export function runAssetReferenceDetachFixtureAssertions(): void {
  assertSavedMToonTextureProtection();
  assertScriptDeletionProtection();
  assertInteractionTriggerGraphProtection();
  assertNodeGraphImageProtection();
  const documents = fixtureDocuments();

  // The Material is referenced from a Scene Mesh, a Prefab Mesh and a Model's
  // default slot, so deleting it is blocked with one row per use.
  const materialAnalysis = analyzeAssetDeletion(documents, MATERIAL_ID);
  assert(
    !materialAnalysis.canDelete && materialAnalysis.reason === "referenced",
    "A referenced Material was reported as deletable",
  );
  const materialKinds = materialAnalysis.references.map((reference) => reference.kind).sort();
  assert(
    JSON.stringify(materialKinds) ===
      JSON.stringify(["model-material", "prefab-material", "scene-material"]),
    `Material references were not reported per owner: ${materialKinds.join(", ")}`,
  );
  assert(
    materialAnalysis.references.every(
      (reference) => reference.detachEffect === "clear-slot",
    ),
    "Unlinking a Material slot was reported as removing the Component",
  );

  // Unlinking one row leaves the others in place, so the dialog's per-row
  // button cannot quietly clear more than the row the author pressed.
  const single = detachAssetReferences(
    documents,
    MATERIAL_ID,
    materialAnalysis.references.find(
      (reference) => reference.kind === "scene-material",
    ),
  );
  assert(single.changed, "Unlinking one Material reference changed nothing");
  assert(
    meshOf(single.scene, "mesh-entity")?.materialBindings.length === 0,
    "The Scene Mesh kept its binding to the unlinked Material",
  );
  assert(
    collectAssetReferences(
      { assets: single.assets, scene: single.scene, prefabs: single.prefabs },
      MATERIAL_ID,
    ).length === 2,
    "Unlinking one row cleared references the author did not select",
  );
  assert(
    meshOf(documents.scene, "mesh-entity")?.materialBindings.length === 1,
    "Detaching mutated the documents it was given",
  );

  // Unlinking everything is what turns a blocked delete into a delete.
  const detached = detachAssetReferences(documents, MATERIAL_ID);
  assert(
    detached.detached.length === materialAnalysis.references.length,
    "Unlinking every reference skipped a row the dialog listed",
  );
  const afterDetach = {
    assets: detached.assets,
    scene: detached.scene,
    prefabs: detached.prefabs,
  };
  assert(
    collectAssetReferences(afterDetach, MATERIAL_ID).length === 0,
    "A reference survived unlinking, so the delete stays blocked",
  );
  assert(
    detached.prefabs["prefab-1"].entities["prefab-entity"].components.length === 2,
    "Unlinking a Prefab Material slot removed the Component",
  );
  const deleted = deleteAssetIfUnreferenced(afterDetach, MATERIAL_ID);
  assert(deleted.changed, "The Asset stayed after every reference was unlinked");
  assert(
    deleted.assets.assets[MATERIAL_ID] === undefined,
    "The deleted Material is still in the manifest",
  );

  // Geometry, unlike a Material slot, cannot be emptied: the Mesh goes and the
  // Entity stays, which is what the row promises before it is pressed.
  const modelAnalysis = analyzeAssetDeletion(documents, MODEL_ID);
  assert(
    modelAnalysis.references.length === 1 &&
      modelAnalysis.references[0].detachEffect === "remove-component",
    "Unlinking a Model's Geometry was offered as emptying a slot",
  );
  const modelDetached = detachAssetReferences(documents, MODEL_ID);
  assert(
    meshOf(modelDetached.scene, "mesh-entity") === undefined,
    "The Mesh survived losing the Geometry Asset it draws",
  );
  assert(
    modelDetached.scene.entities["mesh-entity"] !== undefined,
    "Unlinking a Geometry reference deleted the Entity",
  );

  // A Texture is reached through a Material's texture slot, a Text background
  // and an XRift Component's asset list. All three are slots.
  const textureAnalysis = analyzeAssetDeletion(documents, TEXTURE_ID);
  const textureKinds = textureAnalysis.references.map((reference) => reference.kind).sort();
  assert(
    JSON.stringify(textureKinds) ===
      JSON.stringify(["material-texture", "scene-text", "scene-xrift"]),
    `Texture references were not reported per owner: ${textureKinds.join(", ")}`,
  );
  const textureDetached = detachAssetReferences(documents, TEXTURE_ID);
  const detachedMaterial = textureDetached.assets.assets[MATERIAL_ID];
  assert(
    detachedMaterial?.kind === "material" &&
      detachedMaterial.properties.pbrMetallicRoughness.baseColorTexture === undefined,
    "The Material kept a texture slot pointing at the unlinked Texture",
  );
  assert(
    collectAssetReferences(
      {
        assets: textureDetached.assets,
        scene: textureDetached.scene,
        prefabs: textureDetached.prefabs,
      },
      TEXTURE_ID,
    ).length === 0,
    "A Texture reference survived unlinking",
  );

  // Row identity has to survive a re-analysis, or the dialog's buttons would
  // target rows that moved after the previous unlink.
  const reanalyzed = analyzeAssetDeletion(documents, TEXTURE_ID);
  assert(
    JSON.stringify(reanalyzed.references.map(assetReferenceKey)) ===
      JSON.stringify(textureAnalysis.references.map(assetReferenceKey)),
    "Re-analyzing the same documents produced different reference rows",
  );
}

function assertSavedMToonTextureProtection(): void {
  const documents = fixtureDocuments();
  documents.scene = { ...documents.scene, entities: {}, rootEntityIds: [] };
  documents.prefabs = {};
  const material = documents.assets.assets[MATERIAL_ID] as MaterialAsset;
  // The image lives only in inactive MToon settings, with no active PBR slot.
  documents.assets.assets[MATERIAL_ID] = {
    ...material,
    properties: normalizeMaterialProperties({ color: "#336699" }),
  };
  documents.assets = updateMaterialAsset(documents.assets, MATERIAL_ID, {
    shadingModel: "mtoon-0.x",
    extensions: { VRMC_materials_mtoon: {
      specVersion: "1.0",
      outlineWidthMultiplyTexture: { textureAssetId: TEXTURE_ID, texCoord: 1 },
      uvAnimationMaskTexture: { textureAssetId: TEXTURE_ID, texCoord: 0 },
    } },
  });
  documents.assets = updateMaterialAsset(documents.assets, MATERIAL_ID, { shadingModel: "standard" });
  const before = JSON.stringify(documents);
  const references = collectAssetReferences(documents, TEXTURE_ID).filter(reference => reference.kind === "material-texture");
  assert(references.length === 2 && references.every(reference => reference.detail.startsWith("保存したMToon / ")),
    "Inactive MToon image slots were not included in Texture references");
  assert(!deleteAssetIfUnreferenced(documents, TEXTURE_ID).changed,
    "A Texture used only by inactive MToon was deleted");
  const one = detachAssetReferences(documents, TEXTURE_ID, references[0]);
  const oneMaterial = one.assets.assets[MATERIAL_ID] as MaterialAsset;
  assert(Object.values(oneMaterial.savedMToonSettings ?? {}).filter(value =>
    value && typeof value === "object" && "textureAssetId" in value).length === 1,
    "Unlinking one inactive MToon slot removed another slot");
  const all = detachAssetReferences(documents, TEXTURE_ID);
  const restored = updateMaterialAsset(all.assets, MATERIAL_ID, { shadingModel: "mtoon-0.x" });
  const toon = (restored.assets[MATERIAL_ID] as MaterialAsset).properties.extensions.VRMC_materials_mtoon;
  assert(toon !== undefined && toon.outlineWidthMultiplyTexture === undefined && toon.uvAnimationMaskTexture === undefined,
    "Switching back restored unlinked MToon Texture references");
  assert(JSON.stringify(documents) === before, "Inactive MToon reference operations mutated source documents");
}

function assertScriptDeletionProtection(): void {
  const documents = fixtureDocuments();
  const scriptId = "script-source-asset";
  documents.assets.assets[scriptId] = {
    id: scriptId,
    name: "Reusable behavior",
    kind: "script",
    source: { kind: "project", relativePath: "scripts/behavior.ts" },
    status: "ready",
    language: "ts",
    contractVersion: "1.0.0",
  };
  const script = (id: string): ScriptComponent => ({
    id,
    type: "script",
    enabled: false,
    scriptAssetId: scriptId,
    contractVersion: "1.0.0",
    properties: { speed: 2 },
    assetReferences: [MODEL_ID, TEXTURE_ID],
    entityReferences: [],
    runIn: "play",
  });
  documents.scene.entities["mesh-entity"].enabled = false;
  documents.scene.entities["mesh-entity"].components.push(script("script-first"), script("script-second"));
  documents.prefabs["prefab-1"].entities["prefab-entity"].components.push(script("prefab-script"));
  const before = JSON.stringify(documents);

  const analysis = analyzeAssetDeletion(documents, scriptId);
  assert(!analysis.canDelete && analysis.references.length === 3,
    "Script deletion must detect every Component, including disabled and Prefab uses");
  assert(analysis.references.every((reference) => reference.detachEffect === "remove-component"),
    "Removing a Script source must explain that its Component is removed");
  const blocked = deleteAssetIfUnreferenced(documents, scriptId);
  assert(!blocked.changed && blocked.assets === documents.assets,
    "A referenced Script source was removed from the manifest");

  const one = detachAssetReferences(documents, scriptId,
    analysis.references.find((reference) => reference.kind === "scene-script"));
  assert(one.detached.length === 1 && collectAssetReferences(one, scriptId).length === 2,
    "Detaching one Script row must preserve the other Component and Prefab");
  const sceneDetached = detachAssetReferences(one, scriptId,
    collectAssetReferences(one, scriptId).find((reference) => reference.kind === "scene-script"));
  assert(!deleteAssetIfUnreferenced(sceneDetached, scriptId).changed,
    "A Script referenced only by a Prefab must remain protected");
  const detached = detachAssetReferences(sceneDetached, scriptId);
  assert(deleteAssetIfUnreferenced(detached, scriptId).changed,
    "A Script source must be deletable after all Components are explicitly detached");
  assert(detached.scene.entities["mesh-entity"].components.length === 2 &&
    detached.prefabs["prefab-1"].entities["prefab-entity"].components.length === 2,
    "Detaching Script sources must preserve Entities and their other Components");

  const dependencyReferences = collectAssetReferences(documents, MODEL_ID).filter(
    (reference) => reference.kind === "scene-script-asset" || reference.kind === "prefab-script-asset");
  assert(dependencyReferences.length === 3 && dependencyReferences.every((reference) => reference.detachEffect === "clear-slot"),
    "Script Asset dependencies must be protected in the Scene and Prefabs");
  let dependenciesDetached = { ...documents };
  for (const reference of dependencyReferences) {
    dependenciesDetached = detachAssetReferences(dependenciesDetached, MODEL_ID, reference);
  }
  const remainingScript = dependenciesDetached.scene.entities["mesh-entity"].components.find(
    (component): component is ScriptComponent => component.id === "script-first" && component.type === "script");
  assert(remainingScript?.scriptAssetId === scriptId && remainingScript.properties.speed === 2 &&
    JSON.stringify(remainingScript.assetReferences) === JSON.stringify([TEXTURE_ID]),
    "Detaching a Script Asset dependency must preserve the source, properties and other references");
  assert(JSON.stringify(documents) === before, "Script reference operations mutated their source documents");
}

/**
 * Deleting a Node Graph used to skip Interaction Triggers entirely. The graph
 * was removed, its triggers kept pointing at nothing, and the next publish
 * stopped on a problem the author never saw coming.
 */
function assertInteractionTriggerGraphProtection(): void {
  const documents = fixtureDocuments();
  const graphId = "trigger-graph-asset";
  const graph: InteractivityAsset = {
    id: graphId,
    name: "Door Animation",
    kind: "interactivity",
    status: "ready",
    source: { kind: "document" },
    extensionName: "KHR_interactivity",
    specStatus: "release-candidate-2026-07-16",
    extension: { graphs: [] },
  } as InteractivityAsset;
  documents.assets.assets[graphId] = graph;
  const trigger = (id: string, enabled: boolean): InteractionTriggerComponent => ({
    id,
    type: "interaction-trigger",
    enabled,
    interactivityAssetId: graphId,
    entityReferences: [],
    assetReferences: [],
  });
  documents.scene.entities["mesh-entity"].components.push(
    trigger("trigger-first", true),
    trigger("trigger-second", false),
  );
  documents.prefabs["prefab-1"].entities["prefab-entity"].components.push(
    trigger("prefab-trigger", true),
  );
  const before = JSON.stringify(documents);

  const analysis = analyzeAssetDeletion(documents, graphId);
  assert(!analysis.canDelete && analysis.references.length === 3,
    "Node Graph deletion must detect every Interaction Trigger, including disabled and Prefab uses");
  assert(
    JSON.stringify(analysis.references.map((reference) => reference.kind).sort()) ===
      JSON.stringify(["prefab-interaction-trigger", "scene-interaction-trigger", "scene-interaction-trigger"]),
    "Interaction Trigger references must say whether they live in the Scene or a Prefab",
  );
  assert(analysis.references.every((reference) => reference.detachEffect === "remove-component"),
    "Unlinking a Node Graph must explain that its Interaction Trigger is removed");
  assert(analysis.references.every((reference) => assetReferenceKindLabel(reference.kind).includes("Interaction Trigger")),
    "The delete dialog must name the Interaction Trigger that uses the Node Graph");
  const blocked = deleteAssetIfUnreferenced(documents, graphId);
  assert(!blocked.changed && blocked.assets === documents.assets,
    "A Node Graph used by an Interaction Trigger was removed from the manifest");

  const one = detachAssetReferences(documents, graphId,
    analysis.references.find((reference) => reference.kind === "scene-interaction-trigger"));
  assert(one.detached.length === 1 && collectAssetReferences(one, graphId).length === 2,
    "Detaching one Interaction Trigger row must keep the other trigger and the Prefab's");

  const detached = detachAssetReferences(documents, graphId);
  assert(deleteAssetIfUnreferenced(detached, graphId).changed,
    "A Node Graph must be deletable once every Interaction Trigger is detached");
  const sceneComponents = detached.scene.entities["mesh-entity"].components;
  const prefabComponents = detached.prefabs["prefab-1"].entities["prefab-entity"].components;
  assert(
    !sceneComponents.some((component) => component.type === "interaction-trigger") &&
      !prefabComponents.some((component) => component.type === "interaction-trigger") &&
      sceneComponents.some((component) => component.type === "mesh") &&
      prefabComponents.some((component) => component.type === "mesh"),
    "Detaching a Node Graph must remove its triggers and keep the Entities' other Components",
  );
  assert(JSON.stringify(documents) === before,
    "Interaction Trigger reference operations mutated their source documents");
}

/**
 * A Node Graph that switches the sky to an image keeps that image. Deleting it
 * used to leave the action pointing at nothing, and the published button did
 * nothing. Unlinking puts the authored sky back, and the triggers' derived
 * lists, in the Scene and in a Prefab, stop naming the image.
 */
function assertNodeGraphImageProtection(): void {
  const documents = fixtureDocuments();
  const graphId = "sky-switch-graph";
  const extension = createDefaultKhrInteractivityExtension();
  const graph = extension.graphs[0]!;
  const swap = appendInteractivityOperation(
    graph,
    XRIFT_INTERACTION_OPERATIONS.setProperty,
    { x: 0, y: 0 },
  );
  assert(
    configureInteractivityTriggerAction(graph, swap, {
      entityId: XRIFT_INTERACTION_SCENE_ENTITY_ID,
      componentId: "",
      targetKind: "scene",
      property: "skyboxImage",
    }) && setInteractivityTriggerActionAsset(graph, swap, TEXTURE_ID),
    "the fixture could not point a sky action at the Texture",
  );
  documents.assets.assets[graphId] = {
    id: graphId,
    name: "Sky Switch",
    kind: "interactivity",
    status: "ready",
    source: { kind: "document" },
    extensionName: "KHR_interactivity",
    specStatus: "release-candidate-2026-07-16",
    extension,
  } as InteractivityAsset;
  const trigger = (id: string): InteractionTriggerComponent => ({
    id,
    type: "interaction-trigger",
    enabled: true,
    interactivityAssetId: graphId,
    entityReferences: [],
    assetReferences: [TEXTURE_ID],
  });
  documents.scene.entities["mesh-entity"].components.push(trigger("sky-trigger"));
  documents.prefabs["prefab-1"].entities["prefab-entity"].components.push(
    trigger("prefab-sky-trigger"),
  );
  const before = JSON.stringify(documents);

  const analysis = analyzeAssetDeletion(documents, TEXTURE_ID);
  const graphRows = analysis.references.filter(
    (reference) => reference.kind === "interactivity-asset",
  );
  assert(
    !analysis.canDelete &&
      graphRows.length === 1 &&
      graphRows[0]!.ownerId === graphId &&
      graphRows[0]!.ownerName === "Sky Switch" &&
      graphRows[0]!.detail === "Skybox Texture" &&
      graphRows[0]!.detachEffect === "clear-slot",
    `deleting an image a Node Graph switches to must list the graph once: ${JSON.stringify(graphRows)}`,
  );
  assert(assetReferenceKindLabel("interactivity-asset").includes("Node Graph"),
    "the delete dialog must say a Node Graph uses the image");
  // The trigger's list is derived from the graph, so it is not a second row.
  assert(
    !analysis.references.some((reference) => reference.ownerId === "mesh-entity" && reference.kind === "scene-interaction-trigger"),
    "a trigger's derived Asset list must not show up as its own reference",
  );

  const detached = detachAssetReferences(documents, TEXTURE_ID, graphRows[0]);
  const detachedGraph = detached.assets.assets[graphId];
  assert(
    detachedGraph?.kind === "interactivity" &&
      readInteractivityTriggerActionAsset(detachedGraph.extension.graphs[0]!, swap) === "",
    "unlinking must leave the sky action putting the authored image back",
  );
  const sceneTrigger = detached.scene.entities["mesh-entity"].components.find(
    (component) => component.id === "sky-trigger",
  );
  const prefabTrigger = detached.prefabs["prefab-1"].entities["prefab-entity"].components.find(
    (component) => component.id === "prefab-sky-trigger",
  );
  assert(
    sceneTrigger?.type === "interaction-trigger" &&
      sceneTrigger.assetReferences.length === 0 &&
      prefabTrigger?.type === "interaction-trigger" &&
      prefabTrigger.assetReferences.length === 0,
    "unlinking must update the triggers' Asset lists in the Scene and in Prefabs",
  );
  assert(
    !collectAssetReferences(detached, TEXTURE_ID).some(
      (reference) => reference.kind === "interactivity-asset",
    ),
    "the graph must no longer hold the image after unlinking",
  );
  assert(JSON.stringify(documents) === before,
    "Node Graph image operations mutated their source documents");
}
