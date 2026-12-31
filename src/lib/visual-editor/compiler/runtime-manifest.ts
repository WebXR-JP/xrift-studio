import {
  getGeometryAsset,
  getGeometryMaterialSlots,
  getTextureSourceFormat,
  isEnvironmentTextureAsset,
  type AssetManifest,
  type SceneAsset,
} from "../asset-manifest";
import type { ClassicR3fMaterialShader } from "../custom-shader-contract";
import type { MeshComponent, SceneDocument, SceneEntity } from "../scene-document";
import { resolveSceneSettings } from "../scene-settings";
import type {
  XriftRuntimeAsset,
  XriftRuntimeComponent,
  XriftRuntimeEntity,
  XriftRuntimeDecoderPaths,
  XriftRuntimeGeometry,
  XriftRuntimeManifest,
} from "../../../../packages/xrift-studio-runtime/src/schema";
import {
  XRIFT_STUDIO_RUNTIME_FORMAT,
  XRIFT_STUDIO_RUNTIME_SCHEMA_VERSION,
} from "../../../../packages/xrift-studio-runtime/src/schema";
import type {
  AssetCopyPlanEntry,
  CompilerDiagnostic,
  VisualCompilerDocuments,
} from "./types";
import { OPEN_BRUSH_BRUSH_BASE_URL } from "../open-brush";
import { extensionOfPath } from "../asset-format-registry";
import { collectModelInstancingEntities } from "../model-instancing";
import { meshColliderUsesHiddenMesh } from "../mesh-collision-actions";
import { isPublishedAsKtx2 } from "../texture-conversion";
import { resolveRenderedTextFontId } from "../../../../packages/xrift-studio-runtime/src/text-font-catalog";
import { isXriftExtrudeProfile } from "../../../../packages/xrift-studio-runtime/src/extrude-profile";
import { normalizeXriftCylinderGeometryOptions } from "../../../../packages/xrift-studio-runtime/src/cylinder-geometry";
import {
  publishedSceneClassicShader,
  publishedSkyClassicShader,
} from "./classic-shader-publish";
import { createScriptAssetRuntimeDescriptor } from "../scripting/asset-runtime";

/**
 * Reported by the classic pass for an enabled trigger whose graph is gone.
 *
 * It is a warning, not a reason to stop the publish: the trigger is left out
 * and the rest of the world ships, which is also what Play shows, since a
 * trigger without its graph runs nothing there either.
 */
export const INTERACTION_TRIGGER_GRAPH_MISSING_CODE = "interaction-trigger-asset-missing";

/**
 * Reported by the classic pass for a Seat or other official wrapper with
 * nothing a player can point at. That pass leaves the wrapper out, and the
 * runtime manifest leaves out the same one, so both publish paths ship the
 * same world.
 */
export const XRIFT_WRAPPER_CHILDREN_REQUIRED_CODE = "xrift-wrapper-children-required";

/** Both passes say the same thing: the Inspector shows such a graph as unset. */
export const INTERACTION_TRIGGER_GRAPH_MISSING_MESSAGE =
  "Interaction TriggerのNode Graphが見つからないため、公開ワールドではこのTriggerは動きません。Inspectorの「Node Graph」で選び直すか、このInteraction Triggerを削除してください";

export function compileRuntimeManifest(
  documents: VisualCompilerDocuments,
  entryScene: SceneDocument | null,
  assetCopyPlan: readonly AssetCopyPlanEntry[],
  compilerVersion: string,
  diagnostics: CompilerDiagnostic[],
  decoders?: XriftRuntimeDecoderPaths,
  textFontDirectoryUrl?: string,
  /**
   * The descriptor the generated world publishes each Custom Shader Material
   * with, by Material Asset id, so the two outputs carry the same values.
   */
  publishedClassicShaders: ReadonlyMap<string, ClassicR3fMaterialShader> = new Map(),
): XriftRuntimeManifest {
  const runtimeAssets = compileRuntimeAssets(
    documents.assets,
    assetCopyPlan,
    entryScene,
    publishedClassicShaders,
  );
  const scenes = entryScene
    ? {
        [entryScene.sceneId]: compileRuntimeScene(
          entryScene,
          documents.assets,
          diagnostics,
          new Set(Object.keys(runtimeAssets)),
        ),
      }
    : {};
  return {
    format: XRIFT_STUDIO_RUNTIME_FORMAT,
    schemaVersion: XRIFT_STUDIO_RUNTIME_SCHEMA_VERSION,
    generator: "xrift-studio",
    compilerVersion,
    projectId: documents.project.projectId,
    projectKind: documents.project.projectKind,
    entryScene: documents.project.entrySceneId,
    scenes,
    assets: runtimeAssets,
    ...(decoders && Object.keys(decoders).length > 0 ? { decoders } : {}),
    ...(textFontDirectoryUrl ? { textFontDirectoryUrl } : {}),
  };
}

function compileRuntimeScene(
  scene: SceneDocument,
  assets: AssetManifest,
  diagnostics: CompilerDiagnostic[],
  compiledAssetIds: ReadonlySet<string>,
) {
  const settings = resolveSceneSettings(scene.settings);
  const skyId = settings.skybox.materialAssetId;
  const skyAsset = skyId ? assets.assets[skyId] : undefined;
  const shader = skyAsset?.kind === "material" ? skyAsset.shader : undefined;
  return {
    id: scene.sceneId,
    name: scene.name,
    rootEntityIds: [...scene.rootEntityIds],
    modelInstancingEntityIds: collectModelInstancingEntities(scene, assets),
    entities: Object.fromEntries(
      Object.entries(scene.entities)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([entityId, entity]) => [
          entityId,
          compileRuntimeEntity(
            entity,
            assets,
            diagnostics,
            scene.sceneId,
            scene.entities,
            compiledAssetIds,
          ),
        ]),
    ),
    settings: JSON.parse(JSON.stringify(settings)) as Record<string, unknown>,
    ...(settings.skybox.enabled && shader?.kind === "classic-r3f"
      ? { skyShader: JSON.parse(JSON.stringify(publishedSkyClassicShader(shader, settings.skybox))) }
      : {}),
  };
}

function compileRuntimeEntity(
  entity: SceneEntity,
  assets: AssetManifest,
  diagnostics: CompilerDiagnostic[],
  sceneId: string,
  allEntities: Record<string, SceneEntity>,
  compiledAssetIds: ReadonlySet<string>,
): XriftRuntimeEntity {
  const transform = entity.components.find((component) => component.type === "transform");
  const components: XriftRuntimeComponent[] = [];
  // The runtime does not read a baked collision Model, so a Mesh Renderer that
  // is switched off is kept for the Mesh Collider whenever no other is drawn.
  const collisionOnly = meshColliderUsesHiddenMesh(entity);
  for (const component of entity.components) {
    if (component.type === "transform" || component.type === "prefab-instance") continue;
    if (component.type === "mesh") {
      const geometry = resolveRuntimeGeometry(component, assets);
      if (!geometry) {
        diagnostics.push({
          severity: "blocking",
          code: "runtime-mesh-geometry-missing",
          message: "Runtime JSONへ変換できるメッシュ形状がありません",
          sceneId,
          entityId: entity.id,
          componentId: component.id,
          fieldPath: "geometry",
        });
        continue;
      }
      const geometryAsset = getGeometryAsset(assets, component.geometry?.kind === "asset" ? component.geometry.assetId : component.geometryAssetId);
      const materialBindings: MeshComponent["materialBindings"] = [
        ...(geometryAsset ? getGeometryMaterialSlots(geometryAsset) : [])
          .filter((slot) => slot.defaultMaterialAssetId && !component.materialBindings.some((binding) => binding.slot === slot.slot && binding.sourceNodeIndex === undefined))
          .map((slot) => ({ slot: slot.slot, materialAssetId: slot.defaultMaterialAssetId! })),
        ...component.materialBindings,
      ];
      components.push({
        id: component.id,
        type: "mesh",
        enabled: component.enabled,
        geometry,
        materialBindings: materialBindings.map((binding) => ({
          slot: binding.slot,
          materialAssetId: binding.materialAssetId,
          ...(binding.sourceNodeIndex === undefined
            ? {}
            : { sourceNodeIndex: binding.sourceNodeIndex }),
        })),
        castShadow: component.castShadow,
        receiveShadow: component.receiveShadow,
        ...(component.maxDistance === undefined
          ? {}
          : { maxDistance: component.maxDistance }),
        ...(collisionOnly ? { collisionOnly: true } : {}),
        modelPose: component.modelPose
          ? JSON.parse(JSON.stringify(component.modelPose))
          : undefined,
      });
      continue;
    }
    if (component.type === "interaction-trigger") {
      const asset = assets.assets[component.interactivityAssetId];
      if (asset?.kind !== "interactivity") {
        // The classic pass runs first and has already reported an enabled
        // trigger's missing graph. The author has one thing to fix, so the
        // publish dialog must count it once.
        const reported = diagnostics.some(
          (diagnostic) =>
            diagnostic.code === INTERACTION_TRIGGER_GRAPH_MISSING_CODE &&
            diagnostic.entityId === entity.id &&
            diagnostic.componentId === component.id,
        );
        if (!reported) {
          diagnostics.push({
            severity: "warning",
            code: "runtime-interaction-trigger-graph-missing",
            message: INTERACTION_TRIGGER_GRAPH_MISSING_MESSAGE,
            sceneId,
            entityId: entity.id,
            componentId: component.id,
            ...(component.interactivityAssetId
              ? { assetId: component.interactivityAssetId }
              : {}),
            fieldPath: "interactivityAssetId",
          });
        }
        continue;
      }
      components.push({
        id: component.id,
        type: "interaction-trigger",
        enabled: component.enabled,
        // Inlined rather than referenced: see the schema. The clone keeps the
        // manifest free of any object the authoring document still holds.
        graph: JSON.parse(JSON.stringify(asset.extension)),
        entityReferences: [...component.entityReferences],
        assetReferences: [...component.assetReferences],
      });
      continue;
    }
    if (component.type === "script") {
      // Which Script Asset runs here and with which values; never the code.
      // The browser upload ships each script as a module the world's entry
      // imports statically, and the shell hands those to the runtime by id.
      const assetTextureDefaults = Object.fromEntries(
        [...new Set(component.assetReferences)].sort().flatMap((assetId) => {
          const defaults = createScriptAssetRuntimeDescriptor(
            assets,
            assetId,
            assetId,
          )?.textureDefaults;
          return defaults ? [[assetId, { ...defaults }]] : [];
        }),
      );
      components.push({
        id: component.id,
        type: "script",
        enabled: component.enabled,
        scriptAssetId: component.scriptAssetId,
        properties: JSON.parse(JSON.stringify(component.properties)),
        assetReferences: [...component.assetReferences],
        entityReferences: [...component.entityReferences],
        ...(Object.keys(assetTextureDefaults).length > 0
          ? { assetTextureDefaults }
          : {}),
      });
      continue;
    }
    if (component.type === "animation") {
      // v1 removed the Animation Component: what plays a clip is an
      // `animation/start` node. Opening a project converts any that are left,
      // so one reaching here is a document that skipped that and is dropped
      // rather than published as a Component nothing reads.
      continue;
    }
    if (component.type === "xrift-component") {
      // The classic pass runs first on the same expanded Scene and has
      // already left out, and warned about, a wrapper with nothing to hold.
      const leftOut = diagnostics.some(
        (diagnostic) =>
          diagnostic.code === XRIFT_WRAPPER_CHILDREN_REQUIRED_CODE &&
          diagnostic.entityId === entity.id &&
          diagnostic.componentId === component.id,
      );
      if (leftOut) continue;
      appendRuntimeAdapterDiagnostic(
        diagnostics,
        component.type,
        sceneId,
        entity.id,
        component.id,
        runtimeXriftComponentSupport(component.schemaId),
      );
      components.push({
        id: component.id,
        type: component.type,
        enabled: component.enabled,
        schemaId: component.schemaId,
        schemaVersion: component.schemaVersion,
        properties: JSON.parse(JSON.stringify(component.properties)),
        assetReferences: [...component.assetReferences],
        entityReferences: [...component.entityReferences],
      });
      continue;
    }
    if (component.type === "particle-emitter") {
      // The R3F runtime uses the same bounded particle simulation as the
      // generated Script runtime. Keep the authored component in the manifest
      // so the adapter can resolve its Particle Asset at load time.
    } else if (component.type === "audio-source") {
      // Audio sources are mounted by the R3F adapter using the shared
      // AudioSource runtime (including positional audio and autoplay state).
    } else if (
      component.type === "collider" ||
      component.type === "rigid-body" ||
      component.type === "spawn-point"
    ) {
      const runtimePhysicsSupport =
        component.type === "rigid-body"
          ? runtimeRigidBodySupport(entity, component, allEntities)
          : component.type === "collider" &&
              component.bodyType !== undefined &&
              component.bodyType !== "fixed"
            ? runtimeLegacyDynamicColliderSupport(entity, component, allEntities)
            : "supported";
      appendRuntimeAdapterDiagnostic(
        diagnostics,
        component.type,
        sceneId,
        entity.id,
        component.id,
        runtimePhysicsSupport,
      );
    }
    const runtimeComponent = JSON.parse(
      JSON.stringify(component),
    ) as XriftRuntimeComponent;
    if (runtimeComponent.type === "text") {
      // A font the world cannot carry is dropped rather than left as an id the
      // runtime would look up and miss; the Text then renders with the catalog
      // face, which is what the compiler warns about.
      if (
        runtimeComponent.fontAssetId &&
        !compiledAssetIds.has(runtimeComponent.fontAssetId)
      ) {
        delete runtimeComponent.fontAssetId;
      }
      // The face is resolved here so the manifest names the file the world
      // actually carries, rather than leaving "auto" for the runtime to
      // interpret.
      runtimeComponent.fontId = resolveRenderedTextFontId(
        runtimeComponent.fontId,
      );
    }
    components.push(runtimeComponent);
  }
  return {
    id: entity.id,
    name: entity.name,
    parentId: entity.parentId,
    children: [...entity.children],
    enabled: entity.enabled,
    transform:
      transform?.type === "transform"
        ? {
            position: [...transform.position],
            rotation: [...transform.rotation],
            scale: [...transform.scale],
          }
        : { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    components,
    // A shared-Model node owns no geometry: the runtime resolves its Mesh
    // Collider (and nothing else, today) through the Model root's loaded
    // object by source node index.
    ...(entity.modelNode
      ? {
          modelNode: {
            modelAssetId: entity.modelNode.modelAssetId,
            modelEntityId: entity.modelNode.modelEntityId,
            sourceNodeIndex: entity.modelNode.sourceNodeIndex,
          },
        }
      : {}),
  };
}

function runtimeXriftComponentSupport(
  schemaId: string,
): "supported" | "missing" {
  switch (schemaId) {
    case "xrift.spawn-point":
    case "xrift.skybox":
    case "xrift.mirror":
    case "xrift.billboard-y":
    case "xrift.interactable":
    case "xrift.grabbable":
    case "xrift.seat":
    case "xrift.text-input":
    case "xrift.video-screen":
    case "xrift.video-player":
    case "xrift.live-video-player":
    case "xrift.video-180-sphere":
    case "xrift.screen-share-display":
    case "xrift.tag-board":
    case "xrift.entry-log-board":
    case "xrift.portal":
    case "xrift.item":
      return "supported";
    default:
      return "missing";
  }
}

function appendRuntimeAdapterDiagnostic(
  diagnostics: CompilerDiagnostic[],
  componentType: string,
  sceneId: string,
  entityId: string,
  componentId: string,
  support: "missing" | "metadata-only" | "supported",
): void {
  if (support === "supported") return;
  diagnostics.push({
    severity: "warning",
    code:
      support === "missing"
        ? "runtime-component-adapter-missing"
        : "runtime-component-metadata-only",
    message:
      support === "missing"
        ? `xrift-studio-runtimeは${componentType}の実行機能にまだ対応していません`
        : `xrift-studio-runtimeは${componentType}の設定データを残しますが、実行時の動作にはまだ対応していません`,
    sceneId,
    entityId,
    componentId,
  });
}

function runtimeRigidBodySupport(
  entity: SceneEntity,
  component: Extract<SceneEntity["components"][number], { type: "rigid-body" }>,
  allEntities: Record<string, SceneEntity>,
): "supported" | "metadata-only" {
  if (entity.parentId !== null) return "metadata-only";
  const descendantPhysics = Object.values(allEntities).some(
    (candidate) =>
      candidate.id !== entity.id &&
      isDescendantEntity(candidate.id, entity.id, allEntities) &&
      candidate.components.some(
        (child) =>
          child.enabled &&
          child.type === "rigid-body",
      ),
  );
  if (descendantPhysics) return "metadata-only";
  const hasMeshInBody = hasEnabledMeshInSubtree(entity.id, allEntities);
  const colliders = entity.components.filter(
    (candidate): candidate is Extract<
      SceneEntity["components"][number],
      { type: "collider" }
    > => candidate.enabled && candidate.type === "collider",
  );
  // A Mesh Collider also has a shape when it reads the Entity's own Mesh
  // Renderers that are switched off. Auto Collider below does not: it sweeps
  // what is drawn.
  if (
    colliders.some((candidate) => candidate.shape === "mesh") &&
    !hasMeshInBody &&
    !meshColliderUsesHiddenMesh(entity)
  ) {
    return "metadata-only";
  }
  const hasDescendantCollider = Object.values(allEntities).some(
    (candidate) =>
      candidate.id !== entity.id &&
      isDescendantEntity(candidate.id, entity.id, allEntities) &&
      candidate.components.some(
        (child) => child.enabled && child.type === "collider",
      ),
  );
  if (colliders.length > 0 || hasDescendantCollider) return "supported";
  return component.autoColliders !== "none" && hasMeshInBody
    ? "supported"
    : "metadata-only";
}

function isDescendantEntity(
  entityId: string,
  ancestorId: string,
  allEntities: Record<string, SceneEntity>,
): boolean {
  let current: SceneEntity | undefined = allEntities[entityId];
  while (current) {
    if (current.id === ancestorId) return true;
    current = current.parentId === null ? undefined : allEntities[current.parentId];
  }
  return false;
}

function runtimeLegacyDynamicColliderSupport(
  entity: SceneEntity,
  component: Extract<SceneEntity["components"][number], { type: "collider" }>,
  allEntities: Record<string, SceneEntity>,
): "supported" | "metadata-only" {
  if (entity.parentId !== null) return "metadata-only";
  if (component.shape === "box") return "supported";
  return hasEnabledMeshInSubtree(entity.id, allEntities) ||
    meshColliderUsesHiddenMesh(entity)
    ? "supported"
    : "metadata-only";
}

function hasEnabledMeshInSubtree(
  rootEntityId: string,
  allEntities: Record<string, SceneEntity>,
): boolean {
  return Object.values(allEntities).some((candidate) => {
    if (
      !candidate.enabled ||
      !candidate.components.some(
        (component) => component.enabled && component.type === "mesh",
      )
    ) {
      return false;
    }
    let current: SceneEntity | undefined = candidate;
    while (current) {
      if (current.id === rootEntityId) return true;
      current = current.parentId === null ? undefined : allEntities[current.parentId];
    }
    return false;
  });
}

function resolveRuntimeGeometry(
  component: Extract<SceneEntity["components"][number], { type: "mesh" }>,
  assets: AssetManifest,
): XriftRuntimeGeometry | null {
  if (component.geometry?.kind === "terrain") {
    return {
      kind: "terrain",
      width: component.geometry.terrain.width,
      depth: component.geometry.terrain.depth,
      resolution: component.geometry.terrain.resolution,
      heights: [...component.geometry.terrain.heights],
      ...(component.geometry.terrain.holes
        ? { holes: [...component.geometry.terrain.holes] }
        : {}),
    };
  }
  if (component.geometry?.kind === "extrude") {
    if (!isXriftExtrudeProfile(component.geometry.extrude)) return null;
    return {
      kind: "extrude",
      points: component.geometry.extrude.points.map(
        (point): [number, number] => [point[0], point[1]],
      ),
      depth: component.geometry.extrude.depth,
    };
  }
  if (component.geometry?.kind === "builtin-primitive") {
    const cylinder =
      component.geometry.primitive === "cylinder"
        ? normalizeXriftCylinderGeometryOptions(component.cylinder)
        : undefined;
    return {
      kind: "primitive",
      primitive: component.geometry.primitive,
      ...(cylinder ? { cylinder } : {}),
    };
  }
  const assetId =
    component.geometry?.kind === "asset"
      ? component.geometry.assetId
      : component.geometryAssetId;
  const geometry = getGeometryAsset(assets, assetId);
  if (geometry?.kind === "model") {
    return {
      kind: "model",
      assetId: geometry.id,
      ...(component.geometry?.kind === "asset" &&
      component.geometry.sourceNodeIndex !== undefined
        ? { sourceNodeIndex: component.geometry.sourceNodeIndex }
        : {}),
    };
  }
  if (geometry?.kind === "primitive") {
    const cylinder =
      geometry.primitive === "cylinder"
        ? normalizeXriftCylinderGeometryOptions(component.cylinder)
        : undefined;
    return {
      kind: "primitive",
      primitive: geometry.primitive,
      ...(cylinder ? { cylinder } : {}),
    };
  }
  return null;
}

function compileRuntimeAssets(
  assets: AssetManifest,
  assetCopyPlan: readonly AssetCopyPlanEntry[],
  entryScene: SceneDocument | null,
  publishedClassicShaders: ReadonlyMap<string, ClassicR3fMaterialShader>,
): Record<string, XriftRuntimeAsset> {
  const runtimeUrlByAssetId = new Map(
    assetCopyPlan.map((entry) => [
      entry.assetId,
      // Relative to the manifest, which sits at the world root alongside the
      // Assets: a published world serves nothing below that root.
      `./${entry.targetRelativePath.replace(/^public\//, "")}`,
    ]),
  );
  const entries: Array<[string, XriftRuntimeAsset]> = [];
  for (const asset of Object.values(assets.assets).sort((left, right) =>
    left.id.localeCompare(right.id),
  )) {
    const compiled = compileRuntimeAsset(
      asset,
      runtimeUrlByAssetId.get(asset.id),
      entryScene,
      publishedClassicShaders,
    );
    if (compiled) entries.push([asset.id, compiled]);
  }
  return Object.fromEntries(entries);
}

/**
 * The shader a Material is published with.
 *
 * The Runtime JSON loader builds a Custom Shader Material from this data alone:
 * it does not read the Scene's wind or lights. So the uniforms the Scene drives
 * are written here with the Scene's values, by the function the generated
 * world uses, and a world published either way draws the same.
 */
function compileRuntimeMaterialShader(
  asset: Extract<SceneAsset, { kind: "material" }>,
  entryScene: SceneDocument | null,
  publishedClassicShaders: ReadonlyMap<string, ClassicR3fMaterialShader>,
): Extract<XriftRuntimeAsset, { kind: "material" }>["shader"] {
  const shader = asset.shader;
  // The clone keeps the manifest free of any object the authoring document
  // still holds.
  if (shader?.kind !== "classic-r3f") return JSON.parse(JSON.stringify(shader));
  // The Scene owns its sky descriptor independently of any mesh using this id.
  const published = publishedClassicShaders.get(asset.id) ??
    (entryScene ? publishedSceneClassicShader(shader, entryScene) : shader);
  return JSON.parse(JSON.stringify(published));
}

function compileRuntimeAsset(
  asset: SceneAsset,
  url: string | undefined,
  entryScene: SceneDocument | null,
  publishedClassicShaders: ReadonlyMap<string, ClassicR3fMaterialShader>,
): XriftRuntimeAsset | null {
  if (asset.kind === "model" && url) {
    const openBrush = asset.importMetadata?.openBrush;
    const sourceExtension = asset.source.kind === "project" ? extensionOfPath(asset.source.relativePath) : undefined;
    const sourceFormat = asset.importMetadata?.sourceFormat ??
      (sourceExtension === "glb" || sourceExtension === "gltf" || sourceExtension === "obj" || sourceExtension === "vrm" ? sourceExtension : undefined);
    return {
      id: asset.id,
      kind: "model",
      name: asset.name,
      url,
      sourceFormat,
      scale: asset.importSettings.scale,
      ...(openBrush
        ? {
            openBrush: {
              renderer: openBrush.renderer,
              rendererVersion: openBrush.rendererVersion,
              extensionNames: [...openBrush.extensionNames],
              brushBaseUrl: OPEN_BRUSH_BRUSH_BASE_URL,
            },
          }
        : {}),
      materialSlots: asset.materialSlots.map((slot) => ({
        slot: slot.slot,
        name: slot.name,
        sourceMaterialIndex: slot.sourceMaterialIndex,
      })),
    };
  }
  if (isEnvironmentTextureAsset(asset) && url) {
    const sourceFormat = getTextureSourceFormat(asset);
    return {
      id: asset.id,
      kind: "skybox",
      name: asset.name,
      url,
      sourceFormat:
        sourceFormat === "hdr" || sourceFormat === "exr"
          ? sourceFormat
          : "image",
      projection: asset.projection ?? "equirectangular",
      flipY: asset.importSettings.flipY,
    };
  }
  if (asset.kind === "texture" && url) {
    return {
      id: asset.id,
      kind: "texture",
      name: asset.name,
      url,
      sourceFormat:
        isPublishedAsKtx2(asset) ? "ktx2" : "image",
      colorSpace: asset.importSettings.colorSpace,
      flipY: asset.importSettings.flipY,
      sampler: {
        wrapS: asset.importSettings.sampler.wrapS,
        wrapT: asset.importSettings.sampler.wrapT,
      },
    };
  }
  if (asset.kind === "skybox" && url) {
    return {
      id: asset.id,
      kind: "skybox",
      name: asset.name,
      url,
      sourceFormat: asset.sourceFormat,
      projection: asset.projection,
      flipY: false,
    };
  }
  if (asset.kind === "audio" && url) {
    return { id: asset.id, kind: "audio", name: asset.name, url };
  }
  if (asset.kind === "font" && url) {
    return { id: asset.id, kind: "font", name: asset.name, url };
  }
  if (asset.kind === "material") {
    return {
      id: asset.id,
      kind: "material",
      name: asset.name,
      properties: JSON.parse(JSON.stringify(asset.properties)),
      ...(asset.shader
        ? {
            shader: compileRuntimeMaterialShader(
              asset,
              entryScene,
              publishedClassicShaders,
            ),
          }
        : {}),
    };
  }
  if (asset.kind === "particle") {
    return {
      id: asset.id,
      kind: "particle",
      name: asset.name,
      properties: JSON.parse(JSON.stringify(asset.properties)),
    };
  }
  if (asset.kind === "interactivity") {
    return {
      id: asset.id,
      kind: "interactivity",
      name: asset.name,
      extensionName: asset.extensionName,
      specStatus: asset.specStatus,
      extension: JSON.parse(JSON.stringify(asset.extension)) as Record<string, unknown>,
    };
  }
  return null;
}
