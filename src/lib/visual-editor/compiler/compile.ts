import meshColliderStatusSource from "../../../../packages/xrift-studio-runtime/src/mesh-collider-status.ts?raw";
import meshColliderGeometrySource from "../../../../packages/xrift-studio-runtime/src/mesh-collider-geometry.ts?raw";
import meshCollidersSource from "../../../../packages/xrift-studio-runtime/src/mesh-colliders.tsx?raw";
import primitiveGeometrySource from "../../../../packages/xrift-studio-runtime/src/primitive-geometry.tsx?raw";
import cylinderGeometrySource from "../../../../packages/xrift-studio-runtime/src/cylinder-geometry.ts?raw";
import {
  normalizeXriftCylinderGeometryOptions,
  validateXriftCylinderGeometryOptions,
  type XriftCylinderGeometryOptions,
} from "../../../../packages/xrift-studio-runtime/src/cylinder-geometry";
import stableModelCloneSource from "../../../../packages/xrift-studio-runtime/src/stable-model-clone.tsx?raw";
import gltfInstanceAttributesSource from "../../../../packages/xrift-studio-runtime/src/gltf-instance-attributes.ts?raw";
import extrudeGeometrySource from "../../../../packages/xrift-studio-runtime/src/extrude-geometry.ts?raw";
import extrudeProfileSource from "../../../../packages/xrift-studio-runtime/src/extrude-profile.ts?raw";
import { validateXriftExtrudeProfile } from "../../../../packages/xrift-studio-runtime/src/extrude-profile";
import positionalAudioCleanupSource from "../../../../packages/xrift-studio-runtime/src/positional-audio-cleanup.ts?raw";
import { opacityShaderChunk } from "../material-surface";
import { createRigidBodyComponent } from "../scene-document";
import { collectModelInstancingEntities } from "../model-instancing";
import modelInstancingSource from "../../../../packages/xrift-studio-runtime/src/model-instancing.ts?raw";
import modelInstancingHostSource from "../../../../packages/xrift-studio-runtime/src/script/model-instancing.tsx?raw";
import { collectPublishedAssetIds, planModelDownload } from "./download-plan";
import publishedAssetBaseSource from "./published-asset-base.ts?raw";
import { colliderModelNode, collisionOnlyMeshComponents } from "../mesh-collision-actions";
import {
  getGeometryAsset,
  getAudioAsset,
  getGeometryMaterialSlots,
  getMaterialAsset,
  getTextureAsset,
  getTextureSourceFormat,
  isEnvironmentTextureAsset,
  materialAlphaRenderProps,
  normalizeMaterialProperties,
  type AssetManifest,
  type MaterialAsset,
  type MaterialProperties,
  type MaterialSlotDefinition,
  type MaterialTextureInfo,
  type ModelAsset,
  type ParticleAsset,
  type PrimitiveGeometry,
  type SceneAsset,
} from "../asset-manifest";
import { isPublishedAsKtx2 } from "../texture-conversion";
import {
  lightmappedEntityIds,
  resolveSceneLightmap,
  suppressedBakedLightComponentIds,
} from "../light-bake/light-bake-scene";
import { isMeshLightBakeTarget } from "../scene-document";
import { getBuiltinPrimitiveCreation } from "../creation-catalog";
import { PHYSICAL_MATERIAL_EXTENSION_NAMES } from "../material-extension-registry";
import {
  collectInteractivityRuntimeDiagnostics,
  collectXriftInteractionActions,
  collectXriftInteractionPrograms,
  getKhrInteractivityOnStartAnimationCues,
  planInteractivityAnimationCues,
  hasXriftInteractionRuntimeWork,
  hasXriftSelfStartingEntry,
  isXriftGrabEventKind,
  XRIFT_INTERACTION_SELF_ENTITY_ID,
  type XriftGrabSources,
} from "../interactivity-graph";
import {
  validateSerializedXriftComponents,
  validateXriftComponents,
  XRIFT_COMPONENT_SCHEMA_IDS,
} from "../component-registry";
import { resolveSceneGrabSources } from "../interaction-trigger-grab";
import type { PrototypeVisualProject } from "../prototype-project";
import { normalizeParticleProperties } from "../particle-system";
import {
  classicShaderTextureAssetIds,
  validateClassicR3fMaterialShader,
  type ClassicR3fMaterialShader,
} from "../custom-shader-contract";
import {
  resolveSkyShaderMaterial,
  skyShaderTextureUniformNames,
} from "../sky-shader";
import { resolveSceneLighting } from "../lighting-contract";
import { resolveSceneWind } from "../wind-contract";
import {
  TERRAIN_GRASS_MAX_INSTANCES,
  getTerrainGrassType,
  resolveTerrainGrassAppearance,
  terrainGrassClump,
} from "../terrain-grass";
import {
  TERRAIN_GRASS_FRAGMENT_SHADER,
  TERRAIN_GRASS_VERTEX_SHADER,
  terrainGrassRuntimeSource,
} from "../terrain-grass-runtime";
import { resolveClassicShaderTimeUniforms } from "../../../../packages/xrift-studio-runtime/src/classic-shader-contract";
import {
  classicShaderTextureFormat,
  findClassicShaderTextureIssues,
} from "../custom-shader-textures";
import {
  CLASSIC_SHADER_DATA_TEXTURE_IMPORT_PATH,
  CLASSIC_SHADER_MATERIAL_IMPORT_PATH,
  createClassicShaderDataTextureOverlayFile,
  createClassicShaderOverlayFiles,
} from "./classic-shader-emit";
import { xriftShaderSourceKey } from "../../../../packages/xrift-studio-runtime/src/shader-compile-errors";
import { XRIFT_SCENE_SKYBOX_USER_DATA_KEY } from "../../../../packages/xrift-studio-runtime/src/scene-constants";
import type { VisualProjectKind } from "../project-document";
import {
  type BoxColliderComponent,
  type AudioSourceComponent,
  type ColliderComponent,
  type LightComponent,
  type MeshColliderComponent,
  type MeshComponent,
  type ParticleEmitterComponent,
  type RegisteredSceneComponent,
  type RigidBodyComponent,
  type SceneDocument,
  type SceneEntity,
  type TextComponent,
  type ImageComponent,
  type TransformComponent,
  type Vec3,
  type XRiftComponent,
} from "../scene-document";
import type { TerrainGeometry } from "../terrain";
import type { ExtrudeGeometryData } from "../scene-document";
import {
  resolveSceneSettings,
  type ScenePostprocessingSettings,
  type SceneSettings,
} from "../scene-settings";
import {
  assetManifestCodec,
  isCompilationStale,
  prefabDocumentCodec,
  sceneDocumentCodec,
  stableSerializeJson,
  visualProjectDocumentCodec,
  type CompilationProvenance,
  type SourceDocumentHash,
} from "../serialization";
import { sha256Utf8 } from "./hash";
import { collectWorldItemIds, MAX_WORLD_ITEM_IDS } from "../world-items";
import { generatePublicationViteConfig } from "./publication-vite-config";
import { collectRequiredScriptAssetIds } from "../scripting/script-schedule";
import { createScriptAssetRuntimeDescriptorMap } from "../scripting/asset-runtime";
import {
  createImageQuadOverlayFiles,
  createLightmapOverlayFiles,
  createInteractableOverlayFiles,
  createInteractionTriggerOverlayFiles,
  createPlacementHostOverlayFiles,
  createPlacementOverlayFile,
  createRuntimeBridgeOverlayFiles,
  createScriptAudioSourceOverlayFile,
  createScriptLightOverlayFile,
  createScriptParticleOverlayFile,
  createShaderCompileWatchOverlayFiles,
  createTextPanelOverlayFiles,
  IMAGE_QUAD_RUNTIME_OVERLAY_PATH,
  planScriptEmission,
  renderScriptComponent,
  SCRIPT_AUDIO_SOURCE_OVERLAY_PATH,
  SCRIPT_LIGHT_OVERLAY_PATH,
  SCRIPT_PARTICLE_OVERLAY_PATH,
  TEXT_PANEL_RUNTIME_OVERLAY_PATH,
  TEXT_PANEL_RUNTIME_PACKAGE,
  type EmittedScriptModule,
} from "./script-emit";
import {
  isOpenBrushModelMetadata,
  OPEN_BRUSH_BRUSH_BASE_URL,
  OPEN_BRUSH_PUBLISH_PERMISSION,
  OPEN_BRUSH_RUNTIME_PACKAGE,
} from "../open-brush";
import { createOpenBrushRuntimeOverlayFile, createOpenBrushPresetOverlayFiles } from "./open-brush-emit";
import { createMToonOverlayFiles } from "./mtoon-emit";
import { COMPILER_MTOON_PACKAGE_SPEC, COMPILER_UIKIT_PACKAGE_SPECS } from "./runtime-packages";
import {
  createScenePostprocessingBridgeOverlayFiles,
  createScenePostprocessingOverlayFile,
} from "./scene-postprocessing-emit";
import {
  publishPermissionsJson,
  resolvePublishPermissions,
  type ResolvedPublishPermissions,
} from "./publish-permissions";
import {
  getPrefabAssetDocumentReference,
  isPrefabAsset,
  resolvePrefabInstances,
} from "./prefab-resolver";
import {
  collectStaticMergeExclusions,
  modelStaticMergeRuntimeSource,
} from "../model-static-merge";
import {
  VISUAL_COMPILER_VERSION,
  type AssetCopyPlanEntry,
  type CompilerBundledAssetCopy,
  type CompilerDiagnostic,
  type CompilerOverlayFile,
  type VisualCompileResult,
  type VisualCompilerDocuments,
  type VisualCompilerOptions,
} from "./types";
import { compileXriftComponent } from "./xrift-component-registry";
import {
  compileRuntimeManifest,
  INTERACTION_TRIGGER_GRAPH_MISSING_CODE,
  INTERACTION_TRIGGER_GRAPH_MISSING_MESSAGE,
  XRIFT_WRAPPER_CHILDREN_REQUIRED_CODE,
} from "./runtime-manifest";
import {
  publishedSceneClassicShader,
  publishedSkyClassicShader,
} from "./classic-shader-publish";
import type { XriftRuntimeDecoderPaths } from "../../../../packages/xrift-studio-runtime/src/schema";
import {
  VENDOR_BUNDLES,
  publishedVendorFileName,
  type VendorBundleId,
} from "../vendor-assets";
import {
  AUTOMATIC_TEXT_FONT_ID,
  getTextFontDefinition,
  resolveRenderedTextFontId,
  resolveTextFontWeight,
  textFontFileName,
} from "../../../../packages/xrift-studio-runtime/src/text-font-catalog";

export const XRIFT_STUDIO_RUNTIME_PACKAGE = "xrift-studio-runtime@0.1.0" as const;

type CompileContext = {
  projectKind: VisualProjectKind;
  scene: SceneDocument;
  assets: AssetManifest;
  diagnostics: CompilerDiagnostic[];
  diagnosticKeys: Set<string>;
  imports: Set<string>;
  extraImports: Set<string>;
  reactValueImports: Set<string>;
  reactTypeImports: Set<string>;
  fiberImports: Set<string>;
  dreiImports: Set<string>;
  rapierImports: Set<string>;
  threeValueImports: Set<string>;
  threeTypeImports: Set<string>;
  supportDeclarations: Map<string, string>;
  /** Names the entry imports from the shared Custom Shader Material module. */
  classicShaderImports: Set<string>;
  /**
   * The descriptor each Custom Shader Material worn by a mesh is published
   * with, by Material Asset id. A Material is emitted once, for the first
   * Entity that wears it, and this is that descriptor.
   */
  publishedClassicShaders: Map<string, ClassicR3fMaterialShader>;
  runtimeOverlayFiles: Map<string, CompilerOverlayFile>;
  /** Per compilation: expanded nodes share the same material IDs and resolvers. */
  materialComponentNames: Map<string, string>;
  materialInjectionNames: Map<string, string>;
  assetRuntimeUrls: ReadonlyMap<string, string>;
  referencedAssetIds: Set<string>;
  visitedEntityIds: Set<string>;
  activeEntityIds: Set<string>;
  usesDoubleSide: boolean;
  /** Emitted Script modules keyed by Script Asset id. */
  scriptModules: ReadonlyMap<string, EmittedScriptModule>;
  /** Running scheduling order, matching Play's Entity-then-Component walk. */
  scriptOrder: { next: number };
  usesScriptRuntime: boolean;
  /**
   * Entities an Interaction Trigger writes to.
   *
   * Collected before the walk because a disabled Entity is normally dropped
   * from the output; one a trigger can re-show has to be emitted, hidden, so
   * the published world can do what Play does.
   */
  interactionTriggerTargetEntityIds: ReadonlySet<string>;
  /**
   * Which `Grabbable` each trigger's grab events come from, and which callbacks
   * each `Grabbable` has to report.
   *
   * Resolved for the whole Scene before the walk: the `Grabbable` is usually on
   * a parent, which is rendered before the Entity holding the graph is reached.
   */
  grabSources: XriftGrabSources;
  /** 焼いた陰影を貼るEntity。Meshに印を付け、公開物でも同じMeshへ貼る。 */
  lightmappedEntityIds: ReadonlySet<string>;
  /** ライトマップへ直接光まで焼いてあり、公開物でも描画から消すLight。 */
  bakedLightComponentIds: ReadonlySet<string>;
};

type RenderedXriftWrapper = {
  jsx: string;
  componentId: string;
  importName: string;
  childrenRequired: boolean;
  /**
   * Adds the imports and declarations the wrapper's JSX uses. It runs only
   * once the wrapper is emitted: an unused import fails the published world's
   * `tsc`, and a wrapper with nothing to hold is left out.
   */
  register: () => void;
};

export function compileVisualProject(
  documents: VisualCompilerDocuments,
  options: VisualCompilerOptions = {},
): VisualCompileResult {
  const generatedAt = options.generatedAt ?? new Date().toISOString();
  const outputMode = options.outputMode ?? "classic-jsx";
  const sourceDocuments = computeSourceDocumentHashes(documents);
  const provenance: CompilationProvenance = {
    sourceDocuments,
    compilerVersion: VISUAL_COMPILER_VERSION,
    targetKind: documents.project.projectKind,
    generatedAt,
  };
  const diagnostics: CompilerDiagnostic[] = [];
  validateCompilerDocuments(documents, diagnostics);
  const entryScene = documents.scenes[documents.project.entrySceneId];
  const resolvedEntryScene = entryScene
    ? resolvePrefabInstances(
        entryScene,
        documents.assets,
        documents.prefabs ?? {},
      )
    : null;
  const publishedAssetIds = collectPublishedAssetIds(resolvedEntryScene?.scene ?? null, documents.assets);
  const publishedAssets = {
    ...documents.assets,
    assets: Object.fromEntries(Object.entries(documents.assets.assets).filter(([id]) => publishedAssetIds.has(id))),
  };
  const assetCopyPlan = createAssetCopyPlan(publishedAssets, diagnostics, outputMode);
  for (const entry of assetCopyPlan) {
    const asset = documents.assets.assets[entry.assetId];
    if (asset.kind === "model") planModelDownload(asset, resolvedEntryScene?.scene ?? null, documents.assets);
  }
  if (resolvedEntryScene) {
    diagnostics.push(...resolvedEntryScene.diagnostics);
    appendXriftComponentDiagnostics(
      resolvedEntryScene.scene,
      documents.project.projectKind,
      diagnostics,
      resolvedEntryScene.scene.sceneId,
    );
  }
  // Scripts are planned before code generation so the entry file can import
  // each emitted module statically. Published output never evaluates source
  // dynamically; see VISUAL_EDITOR_ARCHITECTURE.md 4.8.
  const scriptAssetIds = resolvedEntryScene
    ? collectRequiredScriptAssetIds(resolvedEntryScene.scene)
    : [];
  const scriptPlan = planScriptEmission(
    scriptAssetIds,
    documents.assets,
    (asset) => documents.scriptSources?.[asset.id] ?? null,
    diagnostics,
  );
  // In Runtime JSON output, runtime.json names which Entity runs which Script;
  // the code itself ships as modules the world's entry imports statically. A
  // Script that wraps its Entity's children, such as Vehicle, is nested by the
  // runtime around the Entity's content and children, as this JSX nests it.
  if (
    outputMode === "classic-runtime" &&
    resolvedEntryScene &&
    lightmappedEntityIds(resolvedEntryScene.scene, documents.assets).size > 0
  ) {
    // Runtime JSONを読む側は、まだライトマップを貼れない。焼いた陰影なしで
    // 公開すると、作者がエディターで見ていたものと違うワールドになる。
    // 違うものを黙って出さず、ここで止める。
    diagnostics.push({
      severity: "blocking",
      code: "lightmap-unsupported-runtime-output",
      message:
        "ブラウザ版からの公開は、焼いた陰影（ライトマップ）にまだ対応していません。デスクトップ版から公開するか、ライトベイクでライトマップを外してから公開してください。",
      sceneId: resolvedEntryScene.scene.sceneId,
      fieldPath: "settings.lightBake.lightmapAssetId",
    });
  }
  // Interaction Triggers used to be blocked here: the manifest could carry the
  // graph, but nothing on the runtime side read it, so a published world's
  // buttons would have gone quiet. `XriftRuntimeInteractionTriggers` now runs
  // them through the same component Studio's Play uses, so Runtime JSON and
  // Classic JSX answer a press the same way. Scripts differ from a graph:
  // a graph is data the interpreter walks, while a Script is code, so the
  // manifest only names it and the browser upload ships the code as modules
  // the world's entry imports statically (see web-script-modules.ts).

  // Decided once, from the Assets that actually reach staging: the same fact
  // decides which decoder files are copied and which paths the Runtime JSON
  // manifest publishes, so the two can never disagree.
  const requiredVendorBundles = resolveRequiredVendorBundles(
    documents.assets,
    assetCopyPlan,
  );
  // One flag decides everything Text pulls into the staged world: its overlay
  // files, its runtime package and its font copies. Reading the Scene once is
  // how they stay in agreement.
  const usesTextPanel = resolvedEntryScene
    ? sceneUsesTextPanelRuntime(resolvedEntryScene.scene)
    : false;
  const textFontCopyPlan =
    usesTextPanel && resolvedEntryScene
      ? createPublishedTextFontCopyPlan(resolvedEntryScene.scene)
      : [];
  const usesImageQuad = resolvedEntryScene
    ? sceneUsesImageQuadRuntime(resolvedEntryScene.scene)
    : false;
  let runtimeManifestFile: CompilerOverlayFile | undefined;
  const componentRuntimeFiles = new Map<string, CompilerOverlayFile>();
  let generated: string;
  if (outputMode === "classic-runtime") {
    // Keep the JSX pass as a diagnostic oracle while runtime adapters reach
    // feature parity. Runtime export emits a thin, target-neutral adapter.
    // The pass also says which descriptor each Custom Shader Material is
    // published with, and the manifest carries exactly those.
    const publishedClassicShaders = new Map<string, ClassicR3fMaterialShader>();
    if (resolvedEntryScene) {
      generateComponentSource(
        documents.project.projectKind,
        resolvedEntryScene.scene,
        documents.assets,
        assetCopyPlan,
        diagnostics,
        scriptPlan.modules,
        undefined,
        publishedClassicShaders,
      );
    }
    const runtimeManifest = compileRuntimeManifest(
      { ...documents, assets: publishedAssets },
      resolvedEntryScene?.scene ?? null,
      assetCopyPlan,
      VISUAL_COMPILER_VERSION,
      diagnostics,
      publishedRuntimeDecoderPaths(requiredVendorBundles),
      // Named only when the world actually carries a font file, and relative to
      // the manifest, exactly like the decoder directories.
      textFontCopyPlan.length > 0 ? PUBLISHED_RUNTIME_ASSET_BASE : undefined,
      publishedClassicShaders,
    );
    generated = generateRuntimeAdapterSource(documents.project.projectKind);
    runtimeManifestFile = compilerFile(
      PUBLISHED_RUNTIME_MANIFEST_PATH,
      stableSerializeJson(runtimeManifest),
      "metadata",
    );
  } else {
    generated = resolvedEntryScene
      ? generateComponentSource(
          documents.project.projectKind,
          resolvedEntryScene.scene,
          documents.assets,
          assetCopyPlan,
          diagnostics,
          scriptPlan.modules,
          componentRuntimeFiles,
        )
      : emptySource(documents.project.projectKind);
  }
  const usesOpenBrushModels = projectUsesOpenBrushModels(publishedAssets);
  const usesMToonMaterials = Object.values(publishedAssets.assets).some(
    (asset) => asset.kind === "material" &&
      asset.properties.extensions.VRMC_materials_mtoon !== undefined,
  );
  const usesVrmModels = Object.values(publishedAssets.assets).some(
    (asset) => asset.kind === "model" && (
      asset.importMetadata?.sourceFormat === "vrm" ||
      (asset.source.kind === "project" && fileExtension(asset.source.relativePath) === "vrm")
    ),
  );
  // Every emitted feature that trips a platform security rule declares its own
  // requirement; nothing here knows what those rules are.
  const publishPermissions = resolvePublishPermissions([
    ...(usesOpenBrushModels ? [OPEN_BRUSH_PUBLISH_PERMISSION] : []),
  ]);
  const worldItems = collectWorldItemIds(resolvedEntryScene?.scene ?? null);
  if (worldItems.length > MAX_WORLD_ITEM_IDS) {
    diagnostics.push({ severity: "blocking", code: "world-item-limit-exceeded", message: `ワールドに登録できるItem IDは${MAX_WORLD_ITEM_IDS}種類までです。`, sceneId: resolvedEntryScene?.scene.sceneId, fieldPath: "world.items" });
  }
  const xriftJson = generateXriftJson(
    documents.project.projectKind,
    documents.project.metadata.title,
    documents.project.metadata.description,
    // Physics and camera are per-world, so they come from the entry Scene's
    // settings — the same ones Play uses — keeping the published world's
    // gravity and clipping identical to what the author tested.
    resolvedEntryScene
      ? resolveSceneSettings(resolvedEntryScene.scene.settings)
      : undefined,
    publishPermissions,
    worldItems,
  );
  const sourcePath =
    documents.project.projectKind === "world" ? "src/World.tsx" : "src/Item.tsx";
  const overlayFiles: CompilerOverlayFile[] = [
    compilerFile(sourcePath, generated),
    compilerFile("xrift.json", xriftJson, "metadata"),
    compilerFile("vite.config.ts", generatePublicationViteConfig(documents.project.projectKind)),
  ];
  if (runtimeManifestFile) overlayFiles.push(runtimeManifestFile);
  overlayFiles.push(...scriptPlan.overlayFiles);
  overlayFiles.push(...componentRuntimeFiles.values());
  if (
    outputMode === "classic-jsx" &&
    resolvedEntryScene &&
    sceneUsesParticleRuntime(resolvedEntryScene.scene) &&
    !overlayFiles.some(
      (file) => file.relativePath === SCRIPT_PARTICLE_OVERLAY_PATH,
    )
  ) {
    overlayFiles.push(createScriptParticleOverlayFile());
  }
  if (
    outputMode === "classic-jsx" &&
    resolvedEntryScene &&
    sceneUsesAudioSourceRuntime(resolvedEntryScene.scene) &&
    !overlayFiles.some(
      (file) => file.relativePath === SCRIPT_AUDIO_SOURCE_OVERLAY_PATH,
    )
  ) {
    overlayFiles.push(createScriptAudioSourceOverlayFile());
  }
  if (
    outputMode === "classic-jsx" &&
    resolvedEntryScene &&
    sceneUsesLightRuntime(resolvedEntryScene.scene) &&
    !overlayFiles.some(
      (file) => file.relativePath === SCRIPT_LIGHT_OVERLAY_PATH,
    )
  ) {
    overlayFiles.push(createScriptLightOverlayFile());
  }
  if (
    outputMode === "classic-jsx" &&
    usesTextPanel &&
    !overlayFiles.some(
      (file) => file.relativePath === TEXT_PANEL_RUNTIME_OVERLAY_PATH,
    )
  ) {
    overlayFiles.push(...createTextPanelOverlayFiles());
  }
  if (
    outputMode === "classic-jsx" &&
    usesImageQuad &&
    !overlayFiles.some(
      (file) => file.relativePath === IMAGE_QUAD_RUNTIME_OVERLAY_PATH,
    )
  ) {
    overlayFiles.push(...createImageQuadOverlayFiles());
  }
  if (outputMode === "classic-jsx" && generated.includes('from "./xrift-studio/lightmap-runtime"')) {
    overlayFiles.push(...createLightmapOverlayFiles());
  }
  if (
    outputMode === "classic-jsx" &&
    generated.includes(`from ${JSON.stringify(CLASSIC_SHADER_MATERIAL_IMPORT_PATH)}`)
  ) {
    overlayFiles.push(...createClassicShaderOverlayFiles());
  }
  if (
    outputMode === "classic-jsx" &&
    generated.includes(`from ${JSON.stringify(CLASSIC_SHADER_DATA_TEXTURE_IMPORT_PATH)}`)
  ) {
    overlayFiles.push(createClassicShaderDataTextureOverlayFile());
  }
  if (outputMode === "classic-jsx" && generated.includes('from "./xrift-studio/shader-compile-watch"')) {
    overlayFiles.push(...createShaderCompileWatchOverlayFiles());
  }
  if (outputMode === "classic-jsx" && generated.includes('from "./xrift-studio/interactable"')) {
    overlayFiles.push(...createInteractableOverlayFiles().filter(file => !overlayFiles.some(existing => existing.relativePath === file.relativePath)));
  }
  if (outputMode === "classic-jsx" && generated.includes('from "./xrift-studio/placement"')) {
    const placement = createPlacementOverlayFile();
    if (!overlayFiles.some(existing => existing.relativePath === placement.relativePath)) overlayFiles.push(placement);
  }
  if (outputMode === "classic-jsx" && generated.includes('from "./xrift-studio/placement-host"')) {
    overlayFiles.push(...createPlacementHostOverlayFiles().filter(file => !overlayFiles.some(existing => existing.relativePath === file.relativePath)));
  }
  if (
    outputMode === "classic-jsx" &&
    resolvedEntryScene &&
    sceneUsesInteractionTriggerRuntime(resolvedEntryScene.scene, documents.assets)
  ) {
    for (const file of createInteractionTriggerOverlayFiles()) {
      if (
        !overlayFiles.some(
          (candidate) => candidate.relativePath === file.relativePath,
        )
      ) {
        overlayFiles.push(file);
      }
    }
    // The trigger runtime writes through the Audio Source, Light and Particle
    // bridges, so their modules ship with it even when the Scene has none yet.
    if (
      !overlayFiles.some(
        (file) => file.relativePath === SCRIPT_AUDIO_SOURCE_OVERLAY_PATH,
      )
    ) {
      overlayFiles.push(createScriptAudioSourceOverlayFile());
    }
    if (
      !overlayFiles.some(
        (file) => file.relativePath === SCRIPT_LIGHT_OVERLAY_PATH,
      )
    ) {
      overlayFiles.push(createScriptLightOverlayFile());
    }
    if (
      !overlayFiles.some(
        (file) => file.relativePath === SCRIPT_PARTICLE_OVERLAY_PATH,
      )
    ) {
      overlayFiles.push(createScriptParticleOverlayFile());
    }
    // The Text and Image bridges too: the trigger runtime imports both, so a
    // world with a graph and no Text or Image would otherwise fail to build.
    for (const file of createRuntimeBridgeOverlayFiles()) {
      if (
        !overlayFiles.some(
          (candidate) => candidate.relativePath === file.relativePath,
        )
      ) {
        overlayFiles.push(file);
      }
    }
  }
  // Emitted for both output modes: the brush loader is self-contained, so a
  // published world never depends on which runtime shape it was built with.
  if (usesOpenBrushModels) {
    overlayFiles.push(createOpenBrushRuntimeOverlayFile());
    if (Object.values(publishedAssets.assets).some((asset) => asset.kind === "material" && asset.shader?.kind === "openbrush")) {
      overlayFiles.push(...createOpenBrushPresetOverlayFiles());
    }
  }
  if (outputMode === "classic-jsx" && (usesMToonMaterials || usesVrmModels)) {
    overlayFiles.push(...createMToonOverlayFiles());
  }
  // The compositor module ships whenever the Scene composites at all.
  // The compositor ships when the Scene asks for it, and also when a graph can
  // turn it on for one viewer — a「画質を上げる」button in a Scene whose post
  // effects are off would otherwise publish and then do nothing.
  if (
    resolvedEntryScene &&
    (resolveSceneSettings(resolvedEntryScene.scene.settings).postprocessing
      .enabled ||
      sceneRunsBehavior(resolvedEntryScene.scene, documents.assets))
  ) {
    for (const file of [
      createScenePostprocessingOverlayFile(),
      // The compositor imports the Scene bridge, so they ship even when no
      // graph does.
      ...createScenePostprocessingBridgeOverlayFiles(),
    ]) {
      if (
        !overlayFiles.some(
          (candidate) => candidate.relativePath === file.relativePath,
        )
      ) {
        overlayFiles.push(file);
      }
    }
  }
  if (resolvedEntryScene) {
    diagnoseUnbundledTextFonts(resolvedEntryScene.scene, diagnostics);
  }
  diagnoseUnsupportedAssets(documents.assets, diagnostics);
  diagnoseInteractivityRuntimeSupport(documents.assets, diagnostics);
  const uniqueDiagnostics = deduplicateDiagnostics(diagnostics);
  const provenanceFile = compilerFile(
    ".xrift-studio/compiler-provenance.json",
    stableSerializeJson(provenance),
    "metadata",
  );
  const canStage = !uniqueDiagnostics.some(
    (diagnostic) => diagnostic.severity === "blocking",
  );
  const stagingDirectoryName = compilerStagingDirectoryName(
    documents.project.projectId,
    documents.project.projectKind,
  );
  const requiredPublicationFiles = [
    {
      purpose: "thumbnail" as const,
      sourceRelativePath: "public/thumbnail.png" as const,
      targetRelativePath: "public/thumbnail.png" as const,
    },
  ];
  const runtimePackageSpecs: string[] =
    outputMode === "classic-runtime" ? [XRIFT_STUDIO_RUNTIME_PACKAGE] : [];
  if (scriptAssetIds.some(id => /["']@(?:react-three|pmndrs)\/uikit["']/u.test(documents.scriptSources?.[id] ?? ""))) {
    runtimePackageSpecs.push(...COMPILER_UIKIT_PACKAGE_SPECS);
  }
  if (usesOpenBrushModels) runtimePackageSpecs.push(OPEN_BRUSH_RUNTIME_PACKAGE);
  if (usesMToonMaterials || usesVrmModels) runtimePackageSpecs.push(COMPILER_MTOON_PACKAGE_SPEC);
  if (outputMode === "classic-jsx" && usesTextPanel) {
    // classic-runtime gets troika transitively through xrift-studio-runtime;
    // the emitted-source mode imports it directly and must ask for it.
    runtimePackageSpecs.push(TEXT_PANEL_RUNTIME_PACKAGE);
  }
  const bundledAssetCopyPlan: CompilerBundledAssetCopy[] = [
    ...createPublishedVendorAssetCopyPlan(requiredVendorBundles),
    // Not gated on the output mode: both emitted source and the runtime package
    // read the font from the world's own files, so both need them copied.
    ...textFontCopyPlan,
  ];

  return {
    targetKind: documents.project.projectKind,
    canStage,
    diagnostics: uniqueDiagnostics,
    overlayFiles,
    assetCopyPlan,
    provenance,
    provenanceFile,
    ...(runtimeManifestFile ? { runtimeManifestFile } : {}),
    ...(publishPermissions ? { publishPermissions } : {}),
    scriptModules: [...scriptPlan.modules.values()].map((module) => ({
      assetId: module.assetId,
      relativePath: module.relativePath,
    })),
    stagingPlan: {
      owner: "xrift-studio-compiler",
      templateKind: documents.project.projectKind,
      stagingDirectoryName,
      overlayFiles: [...overlayFiles, provenanceFile],
      assetCopyPlan,
      bundledAssetCopyPlan,
      runtimePackageSpecs,
      requiredPublicationFiles,
    },
  };
}

/**
 * Copies the font files the Scene's Text actually uses into the world.
 *
 * A published world may not download its font: the platform rejects a bundle
 * that reaches the network without a declared permission, and that declaration
 * cannot be narrowed to a host. Shipping the file the world uses makes the read
 * same-origin, so no permission is needed and the world keeps working when the
 * upstream CDN does not.
 */
function createPublishedTextFontCopyPlan(
  scene: SceneDocument,
): CompilerBundledAssetCopy[] {
  const fileNames = new Set<string>();
  for (const entity of Object.values(scene.entities)) {
    for (const component of entity.components) {
      if (component.type !== "text") continue;
      // Every Text renders with a bundled face, the automatic one included, so
      // each Text names a file the world has to carry.
      const font = getTextFontDefinition(
        resolveRenderedTextFontId(component.fontId),
      );
      if (!font) continue;
      fileNames.add(
        textFontFileName(font, resolveTextFontWeight(font, component.fontWeight)),
      );
    }
  }
  return [...fileNames].sort().map((sourceFileName) => ({
    source: "text-fonts" as const,
    sourceFileName,
    // The world root: a published world serves nothing below it, and the file
    // name already carries the family, subset and weight.
    targetRelativePath: `public/${sourceFileName}`,
  }));
}

/**
 * 公開したワールドが自前で配る decoder ファイルを決める。
 *
 * 判定は staging へコピーする Asset の事実だけを見る。生成コードに特定の
 * helper 名が現れるかで決めていた時期があり、Runtime JSON 出力の生成物は
 * 薄いアダプターでその名前を含まないため、KTX2 Texture を持つワールドが
 * transcoder 無しで公開されていた。出力モードで結論が変わる判定にしない。
 */
function resolveRequiredVendorBundles(
  assets: AssetManifest,
  assetCopyPlan: readonly AssetCopyPlanEntry[],
): VendorBundleId[] {
  const required = new Set<VendorBundleId>();
  for (const entry of assetCopyPlan) {
    const asset = assets.assets[entry.assetId];
    if (!asset) continue;
    if (asset.kind === "texture" && isPublishedAsKtx2(asset)) {
      required.add("three-basis");
    }
    if (asset.kind === "model" && modelRequiresDracoDecoder(asset)) {
      required.add("three-draco");
    }
  }
  return [...required].sort();
}

/** True when the published GLB can only be read with a Draco decoder. */
function modelRequiresDracoDecoder(asset: ModelAsset): boolean {
  const metadata = asset.importMetadata;
  if (!metadata) return false;
  return (
    metadata.extensionsUsed.includes(DRACO_MESH_COMPRESSION_EXTENSION) ||
    metadata.extensionsRequired.includes(DRACO_MESH_COMPRESSION_EXTENSION)
  );
}

const DRACO_MESH_COMPRESSION_EXTENSION = "KHR_draco_mesh_compression" as const;

/**
 * 公開物はすべてワールド直下に置く。
 *
 * 公開したワールドが配れるのはワールド直下のファイルだけで、`public/` の
 * サブディレクトリは公開物に含まれない。manifest も Asset も decoder も font も
 * 直下に置き、名前で名前空間を分ける。
 */
const PUBLISHED_RUNTIME_MANIFEST_FILE = "xrift-runtime.json" as const;
const PUBLISHED_RUNTIME_MANIFEST_PATH =
  `public/${PUBLISHED_RUNTIME_MANIFEST_FILE}` as const;
const PUBLISHED_RUNTIME_ASSET_PREFIX = "xrift-runtime-asset-" as const;

/** manifest から見たワールド直下。manifest 自身が直下にあるので同じ場所。 */
const PUBLISHED_RUNTIME_ASSET_BASE = "./" as const;

/**
 * Runtime JSON へ書く decoder の場所。必要のない bundle は書かない。
 */
function publishedRuntimeDecoderPaths(
  bundleIds: readonly VendorBundleId[],
): XriftRuntimeDecoderPaths {
  return {
    ...(bundleIds.includes("three-basis")
      ? { ktx2TranscoderPath: PUBLISHED_RUNTIME_ASSET_BASE }
      : {}),
    ...(bundleIds.includes("three-draco")
      ? { dracoDecoderPath: PUBLISHED_RUNTIME_ASSET_BASE }
      : {}),
  };
}

function createPublishedVendorAssetCopyPlan(
  bundleIds: readonly VendorBundleId[],
): CompilerBundledAssetCopy[] {
  return bundleIds.flatMap((bundleId) =>
    VENDOR_BUNDLES[bundleId].files.map((sourceFileName) => ({
      source: bundleId,
      sourceFileName,
      targetRelativePath: `public/${publishedVendorFileName(bundleId, sourceFileName)}`,
    })),
  );
}

/**
 * OpenBrush brushes render through `three-icosa`, which ships Parcel-bundled
 * identifiers (`$hash$var$name`) that always trip the platform's
 * `no-obfuscation` security rule. The same fact decides both the staged runtime
 * package and the published permission, so it is derived once here instead of
 * being re-scanned at each use.
 */
function projectUsesOpenBrushModels(assets: AssetManifest): boolean {
  return Object.values(assets.assets).some(
    (asset) =>
      (asset.kind === "model" && isOpenBrushModelMetadata(asset.importMetadata?.openBrush)) ||
      (asset.kind === "material" && asset.shader?.kind === "openbrush"),
  );
}

function sceneUsesParticleRuntime(scene: SceneDocument): boolean {
  return Object.values(scene.entities).some((entity) =>
    entity.components.some(
      (component) => component.enabled && component.type === "particle-emitter",
    ),
  );
}

function sceneUsesAudioSourceRuntime(scene: SceneDocument): boolean {
  return Object.values(scene.entities).some((entity) =>
    entity.components.some((component) => component.type === "audio-source"),
  );
}

/**
 * True when a Scene has a trigger the published world has to run.
 *
 * Checked against the graph, not just the Component: a trigger whose graph has
 * no interact entry point emits nothing, so shipping the runtime for it would
 * add a module the world never uses.
 */
function sceneUsesInteractionTriggerRuntime(
  scene: SceneDocument,
  assets: AssetManifest,
): boolean {
  return Object.values(scene.entities).some((entity) =>
    entity.components.some((component) => {
      if (component.type !== "interaction-trigger" || !component.enabled) {
        return false;
      }
      const asset = assets.assets[component.interactivityAssetId];
      return (
        asset?.kind === "interactivity" &&
        hasXriftInteractionRuntimeWork(asset.extension)
      );
    }),
  );
}

/**
 * Whether any graph in the Scene moves the player.
 *
 * The player bridge is emitted only where something can use it, the same way
 * the Scene bridge is: a world with no teleport carries neither the overlay
 * nor the component.
 */
function sceneMovesPlayer(scene: SceneDocument, assets: AssetManifest): boolean {
  return Object.values(scene.entities).some((entity) =>
    entity.components.some((component) => {
      if (component.type !== "interaction-trigger" || !component.enabled) {
        return false;
      }
      const asset = assets.assets[component.interactivityAssetId];
      if (asset?.kind !== "interactivity") return false;
      return collectXriftInteractionActions(asset.extension).some(
        (action) => action.target === "player",
      );
    }),
  );
}

/** Whether any graph in the Scene shares what an action changed. */
function sceneSharesActions(scene: SceneDocument, assets: AssetManifest): boolean {
  return Object.values(scene.entities).some((entity) =>
    entity.components.some((component) => {
      if (component.type !== "interaction-trigger" || !component.enabled) {
        return false;
      }
      const asset = assets.assets[component.interactivityAssetId];
      if (asset?.kind !== "interactivity") return false;
      return collectXriftInteractionActions(asset.extension).some(
        (action) => action.shared === true,
      );
    }),
  );
}

function sceneUsesLightRuntime(scene: SceneDocument): boolean {
  return Object.values(scene.entities).some((entity) =>
    entity.components.some((component) => component.type === "light"),
  );
}

function sceneUsesTextPanelRuntime(scene: SceneDocument): boolean {
  return Object.values(scene.entities).some((entity) =>
    entity.components.some((component) => component.type === "text"),
  );
}

function sceneUsesImageQuadRuntime(scene: SceneDocument): boolean {
  return Object.values(scene.entities).some((entity) =>
    entity.components.some((component) => component.type === "image"),
  );
}

/**
 * Convenience boundary for the editor's initial single-scene project shape.
 * The compiler itself still consumes the multi-scene document set so adding
 * scene switching later does not change the staging contract.
 */
export function compilePrototypeVisualProject(
  prototype: PrototypeVisualProject,
  options: VisualCompilerOptions = {},
): VisualCompileResult {
  return compileVisualProject(
    {
      project: prototype.project,
      scenes: { [prototype.scene.sceneId]: prototype.scene },
      assets: prototype.assets,
      prefabs: prototype.prefabs,
    },
    options,
  );
}

export function computeSourceDocumentHashes(
  documents: VisualCompilerDocuments,
): SourceDocumentHash[] {
  const sources: Array<[string, string]> = [
    ["xrift-studio.project.json", serializeCompilerProjectSource(documents.project)],
    [documents.project.assetManifestPath, assetManifestCodec.serialize(documents.assets)],
  ];
  for (const [sceneId, relativePath] of Object.entries(
    documents.project.scenePaths,
  ).sort((left, right) => left[1].localeCompare(right[1]))) {
    const scene = documents.scenes[sceneId];
    if (scene) sources.push([relativePath, sceneDocumentCodec.serialize(scene)]);
  }
  const occupiedPaths = new Set(sources.map(([path]) => path));
  for (const [prefabId, prefab] of Object.entries(documents.prefabs ?? {}).sort(
    ([left], [right]) => left.localeCompare(right),
  )) {
    const declaredPaths = Object.values(documents.assets.assets)
      .flatMap((asset) => {
        const reference = getPrefabAssetDocumentReference(asset);
        return reference?.prefabId === prefabId ? [reference.prefabPath] : [];
      })
      .sort();
    const declaredPath = declaredPaths.find((path) => !occupiedPaths.has(path));
    const relativePath =
      declaredPath ??
      `.xrift-studio/unmapped-prefabs/${sha256Utf8(prefabId).slice(0, 24)}.prefab.json`;
    occupiedPaths.add(relativePath);
    sources.push([relativePath, prefabDocumentCodec.serialize(prefab)]);
  }
  return sources
    .sort((left, right) => left[0].localeCompare(right[0]))
    .map(([path, content]) => ({ path, sha256: sha256Utf8(content) }));
}

/**
 * Publication history and audit timestamps do not affect generated XRift
 * output. Keeping them out of provenance prevents a successful upload or a
 * save-only timestamp update from making an otherwise fresh compilation stale.
 */
function serializeCompilerProjectSource(
  project: VisualCompilerDocuments["project"],
): string {
  return stableSerializeJson({
    ...project,
    metadata: {
      ...project.metadata,
      createdAt: undefined,
      updatedAt: undefined,
    },
    lastPublication: undefined,
  });
}

export function isVisualCompilationStale(
  provenance: CompilationProvenance,
  documents: VisualCompilerDocuments,
): boolean {
  return isCompilationStale(provenance, {
    sourceDocuments: computeSourceDocumentHashes(documents),
    compilerVersion: VISUAL_COMPILER_VERSION,
    targetKind: documents.project.projectKind,
  });
}

function validateCompilerDocuments(
  documents: VisualCompilerDocuments,
  diagnostics: CompilerDiagnostic[],
): void {
  const projectJson = visualProjectDocumentCodec.serialize(documents.project);
  const projectResult = visualProjectDocumentCodec.parse(projectJson);
  if (!projectResult.ok) {
    projectResult.issues.forEach((issue) =>
      diagnostics.push({
        severity: "blocking",
        code: `project-${issue.code}`,
        message: issue.message,
        fieldPath: issue.path,
      }),
    );
  }
  if (!documents.scenes[documents.project.entrySceneId]) {
    diagnostics.push({
      severity: "blocking",
      code: "entry-scene-missing",
      message: "entrySceneIdに対応するシーンデータがありません",
      fieldPath: "entrySceneId",
    });
  }
  for (const sceneId of Object.keys(documents.project.scenePaths).sort()) {
    const scene = documents.scenes[sceneId];
    if (!scene) {
      diagnostics.push({
        severity: "blocking",
        code: "scene-document-missing",
        message: `シーンデータがありません: ${sceneId}`,
        sceneId,
      });
    } else if (scene.sceneId !== sceneId) {
      diagnostics.push({
        severity: "blocking",
        code: "scene-id-mismatch",
        message: `シーンデータのIDがscenePathsと一致しません: ${sceneId}`,
        sceneId,
        fieldPath: "sceneId",
      });
    } else if (sceneId !== documents.project.entrySceneId) {
      diagnostics.push({
        severity: "warning",
        code: "non-entry-scene-not-compiled",
        message: "現在のコンパイラーは最初のシーンだけをXRift向けに出力します",
        sceneId,
      });
    }
    if (scene) {
      validatePhysicsComponentMultiplicity(scene, diagnostics);
      validateXriftComponents(scene, documents.project.projectKind).forEach(
        (componentIssue) => {
          const compileBlockingWarning = [
            "unknown-xrift-component-schema",
            "unsupported-xrift-component-schema-version",
            "xrift-component-project-kind",
          ].includes(componentIssue.code);
          diagnostics.push({
            severity:
              componentIssue.severity === "error" || compileBlockingWarning
                ? "blocking"
                : "warning",
            code: componentIssue.code,
            message: componentIssue.message,
            sceneId,
            entityId: componentIssue.entityId,
            componentId: componentIssue.componentId,
            fieldPath: componentIssue.path,
          });
        },
      );
    }
  }
  for (const [prefabId, prefab] of Object.entries(documents.prefabs ?? {}).sort(
    ([left], [right]) => left.localeCompare(right),
  )) {
    const prefabJson = prefabDocumentCodec.serialize(prefab);
    const prefabResult = prefabDocumentCodec.parse(prefabJson);
    if (!prefabResult.ok) {
      prefabResult.issues.forEach((issue) =>
        diagnostics.push({
          severity: "blocking",
          code: `prefab-${issue.code}`,
          message: `プレハブ「${prefabId}」: ${issue.message}`,
          prefabId,
          fieldPath: `prefabs.${prefabId}${issue.path.slice(1)}`,
        }),
      );
    }
    if (prefab.prefabId !== prefabId) {
      diagnostics.push({
        severity: "blocking",
        code: "prefab-id-mismatch",
        message: `プレハブのIDが登録キーと一致しません: ${prefabId}`,
        prefabId,
        fieldPath: `prefabs.${prefabId}.prefabId`,
      });
    }
    appendXriftComponentDiagnostics(
      prefab,
      documents.project.projectKind,
      diagnostics,
      undefined,
      prefabId,
    );
  }
  const assetJson = assetManifestCodec.serialize(documents.assets);
  const assetResult = assetManifestCodec.parse(assetJson);
  if (!assetResult.ok) {
    assetResult.issues.forEach((issue) =>
      diagnostics.push({
        severity: "blocking",
        code: `asset-${issue.code}`,
        message: issue.message,
        fieldPath: issue.path,
      }),
    );
  }
}

function validatePhysicsComponentMultiplicity(
  scene: SceneDocument,
  diagnostics: CompilerDiagnostic[],
): void {
  for (const entity of Object.values(scene.entities)) {
    const rigidBodies = entity.components.filter(
      (component): component is RigidBodyComponent =>
        component.type === "rigid-body" && component.enabled,
    );
    for (const duplicate of rigidBodies.slice(1)) {
      diagnostics.push({
        severity: "blocking",
        code: "multiple-rigid-bodies",
        message: "同じEntityに有効なRigid Bodyを複数設定できません。1つにまとめてください",
        sceneId: scene.sceneId,
        entityId: entity.id,
        componentId: duplicate.id,
      });
    }

    const meshColliders = entity.components.filter(
      (component): component is MeshColliderComponent =>
        component.type === "collider" &&
        component.shape === "mesh" &&
        component.enabled,
    );
    for (const duplicate of meshColliders.slice(1)) {
      diagnostics.push({
        severity: "blocking",
        code: "multiple-mesh-colliders-unsupported",
        message: "同じEntityに有効なMesh Colliderを複数設定できません。必要な判定は子Entityへ分けてください",
        sceneId: scene.sceneId,
        entityId: entity.id,
        componentId: duplicate.id,
      });
    }
  }
}

function appendXriftComponentDiagnostics(
  document: unknown,
  projectKind: VisualProjectKind,
  diagnostics: CompilerDiagnostic[],
  sceneId?: string,
  prefabId?: string,
): void {
  validateSerializedXriftComponents(document, projectKind).forEach(
    (componentIssue) => {
      const compileBlockingWarning = [
        "unknown-xrift-component-schema",
        "unsupported-xrift-component-schema-version",
        "xrift-component-project-kind",
      ].includes(componentIssue.code);
      diagnostics.push({
        severity:
          componentIssue.severity === "error" || compileBlockingWarning
            ? "blocking"
            : "warning",
        code: componentIssue.code,
        message: componentIssue.message,
        sceneId,
        prefabId,
        entityId: componentIssue.entityId,
        componentId: componentIssue.componentId,
        fieldPath: componentIssue.path,
      });
    },
  );
}

/**
 * Emits one Script Component mount.
 *
 * Order is a running counter over the same Entity-then-Component walk Play
 * uses, so relative update order matches between the editor and the world.
 */
function renderScript(
  entity: SceneEntity,
  component: Extract<RegisteredSceneComponent, { type: "script" }>,
  context: CompileContext,
): string | null {
  const order = context.scriptOrder.next;
  context.scriptOrder.next += 1;
  const module = context.scriptModules.get(component.scriptAssetId);
  if (!module) {
    addDiagnostic(
      context,
      componentDiagnostic(
        entity,
        component.id,
        "script-module-missing",
        "スクリプトを出力できなかったためスクリプトを配置しません",
        component.scriptAssetId,
      ),
    );
    return null;
  }
  for (const assetId of component.assetReferences) {
    context.referencedAssetIds.add(assetId);
  }
  context.usesScriptRuntime = true;
  context.extraImports.add(
    `import { XriftScriptHost, XriftScriptRoot } from "./xrift-studio/script-host";`,
  );
  registerCompiledAssetBase(context);
  context.reactTypeImports.add("PropsWithChildren");
  context.supportDeclarations.set(
    "script-runtime:published-root",
    `const XriftPublishedScriptRoot: FC<PropsWithChildren> = ({ children }) => {
  const baseUrl = useCompiledAssetBaseUrl();
  return <XriftScriptRoot assetBaseUrl={baseUrl}>{children}</XriftScriptRoot>;
};`,
  );
  const renderImport = module.renderImportName
    ? `, { Render as ${module.renderImportName} }`
    : "";
  context.extraImports.add(
    `import ${module.importName}${renderImport} from "${module.importSpecifier}";`,
  );
  const assetRuntimeDescriptors = Object.fromEntries(
    createScriptAssetRuntimeDescriptorMap(
      context.assets,
      component.assetReferences,
      (assetId) => context.assetRuntimeUrls.get(assetId),
    ),
  );
  return renderScriptComponent(
    component,
    module,
    entity.id,
    entity.name,
    order,
    assetRuntimeDescriptors,
  );
}

type ResolvedInteractionTrigger = {
  component: Extract<RegisteredSceneComponent, { type: "interaction-trigger" }>;
  extension: unknown;
  actionCount: number;
  /** How many `xrift/onInteract` entry points the graph has. */
  interactPrograms: number;
  /** How many entry points wait for the Entity to be held, released or used. */
  grabPrograms: number;
};

function collectInteractionTriggerTargetEntityIds(
  scene: SceneDocument,
  assets: AssetManifest,
): ReadonlySet<string> {
  const targets = new Set<string>();
  for (const entity of Object.values(scene.entities)) {
    for (const component of entity.components as RegisteredSceneComponent[]) {
      if (component.type !== "interaction-trigger" || !component.enabled) continue;
      const asset = assets.assets[component.interactivityAssetId];
      if (asset?.kind !== "interactivity") continue;
      for (const program of collectXriftInteractionPrograms(asset.extension)) {
        for (const action of program.actions) {
          // The owner is already in the Scene by definition, and it is not
          // known here anyway — the same graph can sit on several Entities.
          if (action.entityId === XRIFT_INTERACTION_SELF_ENTITY_ID) continue;
          targets.add(action.entityId);
        }
      }
    }
  }
  return targets;
}

/**
 * Resolves this Entity's triggers before its Components are rendered.
 *
 * The Interactable that starts a trigger is a different Component, and it may
 * be rendered first, so whether `onInteract` needs wiring has to be known
 * before the walk reaches either of them.
 */
function resolveInteractionTriggers(
  entity: SceneEntity,
  context: CompileContext,
): ResolvedInteractionTrigger[] {
  const resolved: ResolvedInteractionTrigger[] = [];
  for (const component of entity.components as RegisteredSceneComponent[]) {
    if (component.type !== "interaction-trigger" || !component.enabled) continue;
    const asset = context.assets.assets[component.interactivityAssetId];
    if (asset?.kind !== "interactivity") {
      // The trigger is left out and the rest of the world publishes. Play runs
      // nothing for a trigger without its graph either, so the author is told
      // rather than stopped.
      addDiagnostic(context, {
        ...componentDiagnostic(
          entity,
          component.id,
          INTERACTION_TRIGGER_GRAPH_MISSING_CODE,
          INTERACTION_TRIGGER_GRAPH_MISSING_MESSAGE,
          component.interactivityAssetId || undefined,
        ),
        severity: "warning",
      });
      continue;
    }
    const programs = collectXriftInteractionPrograms(asset.extension);
    const actionCount = programs.reduce(
      (total, program) => total + program.actions.length,
      0,
    );
    // A graph that starts itself needs the runtime even with no interact entry:
    // a timeline on `event/onStart` is the whole point of one. Only a graph
    // with neither kind of entry point is inert, and that is worth saying.
    if (programs.length === 0 && !hasXriftSelfStartingEntry(asset.extension)) {
      addDiagnostic(context, {
        severity: "warning",
        code: "interaction-trigger-without-event",
        message:
          "Node Graphに開始のノードがないため、公開先では何も起きません",
        sceneId: context.scene.sceneId,
        entityId: entity.id,
        componentId: component.id,
        assetId: asset.id,
      });
      continue;
    }
    // An Item cannot change the picture of the world it is placed in: it
    // carries no Scene bridge, so a Scene action in its graph finds nothing to
    // write to. The Item's own Play still has a Scene to show it against, where
    // the same action works, so this is the one place the author is told. The
    // rest of the graph runs, so the Item publishes.
    if (
      context.projectKind === "item" &&
      collectXriftInteractionActions(asset.extension).some(
        (action) => action.target === "scene",
      )
    ) {
      addDiagnostic(context, {
        severity: "warning",
        code: "interaction-trigger-scene-action-in-item",
        message:
          "アイテムは置いた先のワールドの見え方を変えられないため、Node Graphの「シーン」を対象にしたアクションは公開先では動きません",
        sceneId: context.scene.sceneId,
        entityId: entity.id,
        componentId: component.id,
        assetId: asset.id,
      });
    }
    resolved.push({
      component,
      extension: asset.extension,
      actionCount,
      interactPrograms: programs.filter(
        (program) => program.event === "interact",
      ).length,
      grabPrograms: programs.filter((program) =>
        isXriftGrabEventKind(program.event),
      ).length,
    });
  }
  if (
    // Only a graph someone is meant to press needs an Interactable. Warning
    // about one on a graph that starts itself would be noise on every timeline.
    resolved.some((candidate) => candidate.interactPrograms > 0) &&
    !entity.components.some(
      (candidate) =>
        candidate.type === "xrift-component" &&
        candidate.schemaId === XRIFT_COMPONENT_SCHEMA_IDS.interactable &&
        candidate.enabled,
    )
  ) {
    addDiagnostic(context, {
      severity: "warning",
      code: "interaction-trigger-without-interactable",
      message:
        "EntityにInteractableがないため、公開先でこのTriggerを押せません",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: resolved.find((candidate) => candidate.interactPrograms > 0)
        ?.component.id,
    });
  }
  if (
    // The same reasoning for a graph that waits to be picked up: the official
    // `Grabbable` is what reports a grab, and it may sit on a parent, which is
    // how Studio's own item is built.
    resolved.some((candidate) => candidate.grabPrograms > 0) &&
    !context.grabSources.sourceByEntity.has(entity.id)
  ) {
    addDiagnostic(context, {
      severity: "warning",
      code: "interaction-trigger-without-grabbable",
      message:
        "このEntityにも親にもGrabbableがないため、公開先では掴んだときの動きが始まりません",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: resolved.find((candidate) => candidate.grabPrograms > 0)
        ?.component.id,
    });
  }
  return resolved;
}

function interactionGraphIdentifier(assetId: string): string {
  return `XriftInteractionGraph_${assetId.replace(/[^A-Za-z0-9_]/g, "_")}`;
}

function renderInteractionTrigger(
  resolved: ResolvedInteractionTrigger,
  entity: SceneEntity,
  order: number,
  context: CompileContext,
): string {
  context.extraImports.add(
    'import { XriftInteractionTriggerRuntime } from "./xrift-studio/interaction-trigger-runtime";',
  );
  const identifier = interactionGraphIdentifier(
    resolved.component.interactivityAssetId,
  );
  // One declaration per graph Asset, so two Entities sharing a graph publish
  // one copy of its canonical JSON.
  context.supportDeclarations.set(
    `interaction-trigger:${resolved.component.interactivityAssetId}`,
    `const ${identifier} = ${JSON.stringify(resolved.extension)};`,
  );
  // Written only when the `Grabbable` is on another Entity. The runtime listens
  // to its own Entity by default, which is the common case of a graph on the
  // Entity that is itself picked up.
  const grabEntityId = context.grabSources.sourceByEntity.get(entity.id);
  const grabSource =
    grabEntityId && grabEntityId !== entity.id
      ? ` grabEntityId=${JSON.stringify(grabEntityId)}`
      : "";
  return `<XriftInteractionTriggerRuntime entityId=${JSON.stringify(
    entity.id,
  )}${grabSource} componentId=${JSON.stringify(
    resolved.component.id,
  )} order={${order}} graph={${identifier}} />`;
}

/** The key an official Component rendered as one placement of an Item is declared under. */
const PLACED_COMPONENT_DECLARATION_PREFIX = "xrift-placed:";

function generateComponentSource(
  projectKind: VisualProjectKind,
  scene: SceneDocument,
  assets: AssetManifest,
  assetCopyPlan: readonly AssetCopyPlanEntry[],
  diagnostics: CompilerDiagnostic[],
  scriptModules: ReadonlyMap<string, EmittedScriptModule> = new Map(),
  runtimeOverlayFiles: Map<string, CompilerOverlayFile> = new Map(),
  publishedClassicShaders: Map<string, ClassicR3fMaterialShader> = new Map(),
): string {
  const context: CompileContext = {
    projectKind,
    scene,
    assets,
    diagnostics,
    diagnosticKeys: new Set(),
    imports: new Set(),
    extraImports: new Set(),
    reactValueImports: new Set(),
    reactTypeImports: new Set(["FC"]),
    fiberImports: new Set(),
    dreiImports: new Set(),
    rapierImports: new Set(),
    threeValueImports: new Set(),
    threeTypeImports: new Set(),
    supportDeclarations: new Map(),
    classicShaderImports: new Set(),
    publishedClassicShaders,
    runtimeOverlayFiles,
    materialComponentNames: new Map(),
    materialInjectionNames: new Map(),
    assetRuntimeUrls: new Map(
      assetCopyPlan
        .filter((entry) => entry.supportedByCompiler)
        .map((entry) => [entry.assetId, publicAssetPath(entry.targetRelativePath)]),
    ),
    referencedAssetIds: new Set(),
    visitedEntityIds: new Set(),
    activeEntityIds: new Set(),
    usesDoubleSide: false,
    scriptModules,
    scriptOrder: { next: 0 },
    usesScriptRuntime: false,
    interactionTriggerTargetEntityIds: collectInteractionTriggerTargetEntityIds(
      scene,
      assets,
    ),
    grabSources: resolveSceneGrabSources(scene, assets),
    lightmappedEntityIds: lightmappedEntityIds(scene, assets),
    bakedLightComponentIds: suppressedBakedLightComponentIds(scene, assets),
  };
  const sceneSettings = resolveSceneSettings(scene.settings);
  const sceneEnvironment = renderSceneEnvironment(sceneSettings, context);
  const roots = scene.rootEntityIds.flatMap((entityId) => {
    const rendered = renderEntity(entityId, context, 0);
    return rendered ? [rendered] : [];
  });
  const instancingEntities = collectModelInstancingEntities(scene, assets);
  if (instancingEntities.length > 0) {
    for (const name of ["useEffect", "useRef"]) context.reactValueImports.add(name);
    context.fiberImports.add("useFrame");
    for (const name of ["InstancedMesh", "Material", "Matrix4", "Mesh"]) context.threeValueImports.add(name);
    for (const name of ["Group", "Object3D"]) context.threeTypeImports.add(name);
    context.supportDeclarations.set("model-instancing", [modelInstancingSource, modelInstancingHostSource]
      .map((source) => source.replace(/^import .*;\r?$/gm, "").replace(/^export /gm, "")).join("\n"));
    context.supportDeclarations.set("model-instancing-entities", `const modelInstancingEntities = ${JSON.stringify(instancingEntities)};`);
    roots.push("<XriftModelInstancing entityIds={modelInstancingEntities} />");
  }
  const lightmapJsx = renderSceneLightmap(context, assetCopyPlan);
  if (lightmapJsx) roots.push(lightmapJsx);
  const shaderErrorLogJsx = renderCustomShaderErrorLog(context);
  if (shaderErrorLogJsx) roots.push(shaderErrorLogJsx);
  // Rendering deliberately stops below disabled Entities. Their descendants
  // remain structurally reachable and must not be diagnosed as orphaned.
  // Do not promote them to roots: that would resurrect intentionally hidden work.
  const reachableEntityIds = new Set<string>();
  const pendingEntityIds = [...scene.rootEntityIds];
  while (pendingEntityIds.length > 0) {
    const entityId = pendingEntityIds.pop()!;
    if (reachableEntityIds.has(entityId)) continue;
    const entity = scene.entities[entityId];
    if (!entity) continue;
    reachableEntityIds.add(entityId);
    pendingEntityIds.push(...entity.children);
  }
  for (const entityId of Object.keys(scene.entities).sort()) {
    if (!reachableEntityIds.has(entityId)) {
      addDiagnostic(context, {
        severity: "warning",
        code: "orphan-entity-not-compiled",
        message: "rootEntityIdsから到達できないEntityは変換されません",
        sceneId: scene.sceneId,
        entityId,
      });
    }
  }
  diagnoseReferencedUnsupportedAssets(context);

  // An Item's graphs and Scripts start from the Item's own root. They are
  // mounted in place, so the renderer would hand them the scene of the world
  // the Item was placed in: that world's Entities, its bridges, and every
  // event sent under the same name, shared with each other Item there. The
  // Item published from the browser starts from its own root as well.
  const usesItemRuntimeScope =
    projectKind === "item" && sceneRunsBehavior(scene, assets);
  if (usesItemRuntimeScope) {
    context.extraImports.add(
      'import { XriftRuntimeScopeRoot } from "./xrift-studio/scene-runtime";',
    );
  }
  // An Item set out twice in one world is this component twice, with the same
  // Entity and Component ids in both. Whatever XRift or the room keys by an id
  // asks the Item's root which placement it is: an official Component rendered
  // as a placement, a graph listening for its own presses and grabs, and the
  // room's state. An Item with none of them is not wrapped.
  const tellsPlacementsApart =
    projectKind === "item" &&
    ([...context.supportDeclarations.keys()].some((key) =>
      key.startsWith(PLACED_COMPONENT_DECLARATION_PREFIX),
    ) ||
      sceneUsesInteractionTriggerRuntime(scene, assets) ||
      sceneSharesActions(scene, assets));
  if (tellsPlacementsApart) {
    context.extraImports.add(
      'import { XriftPlacement } from "./xrift-studio/placement-host";',
    );
  }

  const worldImports = [...context.imports].sort();
  if (worldImports.includes("Item")) {
    context.extraImports.add('import { installPositionalAudioCleanup } from "./xrift-studio/positional-audio-cleanup";');
    context.supportDeclarations.set("positional-audio-cleanup", "installPositionalAudioCleanup();");
    context.runtimeOverlayFiles.set("src/xrift-studio/positional-audio-cleanup.ts", compilerFile("src/xrift-studio/positional-audio-cleanup.ts", positionalAudioCleanupSource, "source"));
  }
  if (context.classicShaderImports.size > 0) {
    // One import for everything the entry takes from the shared module: two
    // declarations naming the same type would not compile.
    context.extraImports.add(
      `import { ${[...context.classicShaderImports].sort().join(", ")} } from ${JSON.stringify(CLASSIC_SHADER_MATERIAL_IMPORT_PATH)};`,
    );
  }
  const threeValueImports = new Set(context.threeValueImports);
  if (context.usesDoubleSide) threeValueImports.add("DoubleSide");
  // A value import already binds the name in type space too, so emitting the
  // same identifier again in the `import type` line is a TS2300 duplicate that
  // fails the published project's tsc run. Value imports win; only names that
  // are never needed as values stay type-only.
  const reactTypeImports = [...context.reactTypeImports]
    .filter((name) => !context.reactValueImports.has(name))
    .sort();
  const threeTypeImports = [...context.threeTypeImports]
    .filter((name) => !threeValueImports.has(name))
    .sort();
  const imports = [
    ...[...context.extraImports].sort(),
    ...(reactTypeImports.length > 0
      ? [`import type { ${reactTypeImports.join(", ")} } from "react";`]
      : []),
    ...(context.reactValueImports.size > 0
      ? [`import { ${[...context.reactValueImports].sort().join(", ")} } from "react";`]
      : []),
    ...(context.fiberImports.size > 0
      ? [`import { ${[...context.fiberImports].sort().join(", ")} } from "@react-three/fiber";`]
      : []),
    ...(worldImports.length > 0
      ? [`import { ${worldImports.join(", ")} } from "@xrift/world-components";`]
      : []),
    ...(context.dreiImports.size > 0
      ? [`import { ${[...context.dreiImports].sort().join(", ")} } from "@react-three/drei";`]
      : []),
    ...(context.rapierImports.size > 0
      ? [`import { ${[...context.rapierImports].sort().join(", ")} } from "@react-three/rapier";`]
      : []),
    ...(threeTypeImports.length > 0
      ? [`import type { ${threeTypeImports.join(", ")} } from "three";`]
      : []),
    ...(threeValueImports.size > 0
      ? [`import { ${[...threeValueImports].sort().join(", ")} } from "three";`]
      : []),
  ];
  const declarations = [...context.supportDeclarations.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([, declaration]) => declaration)
    .join("\n\n");
  if (declarations) imports.push("", declarations);
  const renderedScene = [...sceneEnvironment, ...roots];
  const sceneBody = renderedScene.length > 0
    ? renderedScene
        .map((entry) => indent(entry, context.usesScriptRuntime ? 4 : 3))
        .join("\n")
    : context.usesScriptRuntime
      ? "        {null}"
      : "      {null}";
  const scriptBody = context.usesScriptRuntime
    ? `      <XriftPublishedScriptRoot>\n${sceneBody}\n      </XriftPublishedScriptRoot>`
    : sceneBody;
  if (projectKind === "world") {
    // A world's graphs and Scripts start from the scene it is mounted in, which
    // is where its Scene bridge is. The mark says where this world starts
    // there, so a Script's `ctx.find` stays out of whatever else shares it.
    const scriptScopeProperty = context.usesScriptRuntime
      ? " userData={{ xriftScriptScope: true }}"
      : "";
    return `${imports.join("\n")}\n\nexport interface WorldProps {\n  position?: [number, number, number];\n  scale?: number;\n}\n\nexport const World: FC<WorldProps> = ({ position = [0, 0, 0], scale = 1 }) => (\n  <group position={position} scale={scale}${scriptScopeProperty}>\n${scriptBody}\n  </group>\n);\n`;
  }
  const scopedBody = usesItemRuntimeScope
    ? `    <XriftRuntimeScopeRoot>\n${scriptBody}\n    </XriftRuntimeScopeRoot>`
    : scriptBody;
  const body = tellsPlacementsApart
    ? `    <XriftPlacement>\n${scopedBody}\n    </XriftPlacement>`
    : scopedBody;
  return `${imports.join("\n")}\n\nexport interface ItemProps {\n  position?: [number, number, number];\n  scale?: number;\n}\n\nexport const Item: FC<ItemProps> = ({ position = [0, 0, 0], scale = 1 }) => (\n  <group position={position} scale={scale}>\n${body}\n  </group>\n);\n\nexport default Item;\n`;
}

const PROJECTED_SKYBOX_VERTEX_SHADER = `
varying vec3 vDirection;
uniform vec3 uCenter;
void main() {
  vec3 worldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
  vec3 worldCenter = (modelMatrix * vec4(uCenter, 1.0)).xyz;
  vDirection = worldPosition - worldCenter;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const PROJECTED_SKYBOX_FRAGMENT_SHADER = `
uniform sampler2D uTexture;
uniform bool uHasTexture;
uniform vec3 uTopColor;
uniform vec3 uBottomColor;
uniform float uOffset;
uniform float uExponent;
uniform float uExposure;
uniform float uRotation;
varying vec3 vDirection;
void main() {
  vec3 direction = normalize(vDirection);
  vec3 color;
  if (uHasTexture) {
    vec2 uv = vec2(
      atan(direction.z, direction.x) * 0.15915494309189535 + 0.5,
      asin(clamp(direction.y, -1.0, 1.0)) * 0.3183098861837907 + 0.5
    );
    uv.x = fract(uv.x + uRotation * 0.15915494309189535);
    color = texture2D(uTexture, uv).rgb;
  } else {
    float t = clamp(direction.y * 0.5 + 0.5 + uOffset, 0.0, 1.0);
    t = pow(t, max(uExponent, 0.01));
    color = mix(uBottomColor, uTopColor, t);
  }
  gl_FragColor = vec4(color * uExposure, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * The sky mesh factory shared by the gradient/image sky and the Sky Shader, so
 * both slots place the sky with the same projection, tripod center and scale.
 */
function skyGeometryFactorySource(
  settings: SceneSettings,
  context: CompileContext,
): string {
  const skybox = settings.skybox;
  context.threeValueImports.add(
    skybox.projection === "box" ? "BoxGeometry" : "SphereGeometry",
  );
  return skybox.projection === "box"
    ? `const next = new BoxGeometry(1, 1, 1);
    next.translate(0, 0.5, 0);
    return next;`
    : skybox.projection === "dome"
      ? `const next = new SphereGeometry(0.5, 50, 50);
    const position = next.attributes.position;
    const radius = 0.5;
    const bottomLimit = 0.1;
    const curvatureRadiusSquared = 0.95 * 0.95;
    for (let index = 0; index < position.count; index += 1) {
      const x = position.getX(index) / radius;
      let y = position.getY(index) / radius;
      const z = position.getZ(index) / radius;
      if (y < 0) {
        y *= 0.3;
        if (x * x + z * z < curvatureRadiusSquared) y = -bottomLimit;
      }
      position.setY(index, (y + bottomLimit) * radius);
    }
    position.needsUpdate = true;
    next.computeVertexNormals();
    next.computeBoundingBox();
    next.computeBoundingSphere();
    return next;`
      : "return new SphereGeometry(1, 32, 20);";
}

/** The `<mesh>` attributes that place the sky for the current projection. */
function skyMeshPlacementProps(
  settings: SceneSettings,
  refAttribute: string,
): string {
  const skybox = settings.skybox;
  // Marks the mesh as the authored sky, so a behavior graph turning the
  // background off for one viewer can find it. `scene.background` alone is not
  // enough: a gradient, Box, Dome or Sky Shader sky is a mesh.
  const marker = `userData={{ ${XRIFT_SCENE_SKYBOX_USER_DATA_KEY}: true }}`;
  if (skybox.projection === "infinite") {
    return `${refAttribute}
      ${marker}
      scale={100}`;
  }
  const meshRotation = skybox.meshRotationDegrees
    .map((value) => formatNumber((value * Math.PI) / 180))
    .join(", ");
  return `${marker}
      position={[${skybox.meshPosition.map(formatNumber).join(", ")}]}
      rotation={[${meshRotation}]}
      scale={[${skybox.meshScale.map(formatNumber).join(", ")}]}`;
}

/**
 * Emits the Sky Shader slot: the scene's Custom Shader Material drawn on the
 * sky mesh instead of the gradient. The Material is built by the function the
 * editor's sky uses, and Scene Settings drives the framing uniforms the shader
 * declares.
 */
const INFINITE_SKY_SCRATCH_DECLS = `  const cameraWorldPosition = useMemo(() => new Vector3(), []);
  const localSkyPosition = useMemo(() => new Vector3(), []);
  const parentSkyScale = useMemo(() => new Vector3(), []);
`;

const INFINITE_SKY_FOLLOW_BODY = `    if (meshRef.current) {
      camera.getWorldPosition(cameraWorldPosition);
      if (meshRef.current.parent) {
        meshRef.current.parent.updateWorldMatrix(true, false);
        meshRef.current.position.copy(meshRef.current.parent.worldToLocal(localSkyPosition.copy(cameraWorldPosition)));
        meshRef.current.parent.getWorldScale(parentSkyScale);
      } else {
        meshRef.current.position.copy(cameraWorldPosition);
        parentSkyScale.set(1, 1, 1);
      }
      let worldRadius = 100;
      if (camera instanceof PerspectiveCamera && Number.isFinite(camera.far) && camera.far > 0) {
        const nearFloor = Number.isFinite(camera.near) && camera.near > 0 ? camera.near * 2 : 0.2;
        worldRadius = Math.min(100, Math.min(camera.far * 0.9, Math.max(nearFloor, camera.far * 0.5)));
      }
      const maxAxis = Math.max(Math.abs(parentSkyScale.x), Math.abs(parentSkyScale.y), Math.abs(parentSkyScale.z));
      const divisor = Number.isFinite(maxAxis) && maxAxis > 0.0001 ? maxAxis : 1;
      meshRef.current.scale.setScalar(worldRadius / divisor);
    }`;

function registerSkyShaderSupport(
  settings: SceneSettings,
  skyShaderAssetId: string,
  shader: ClassicR3fMaterialShader,
  context: CompileContext,
): void {
  const skybox = settings.skybox;
  context.reactValueImports.add("useEffect");
  context.reactValueImports.add("useMemo");
  const geometryFactory = skyGeometryFactorySource(settings, context);
  // A texture uniform stays unbound here, as it does on the editor's sky: the
  // sky mesh is outside the Mesh Renderer path that loads Texture Assets, and
  // the diagnostic tells the author which uniform lost its Texture.
  const published = publishedSkyClassicShader(shader, skybox);
  // Keep the Sky Shader descriptor for runtime-manifest.json so mesh fallback
  // logic never replaces sky uniforms (such as uSunColor) with scene lighting.
  if (!context.publishedClassicShaders.has(skyShaderAssetId)) {
    context.publishedClassicShaders.set(skyShaderAssetId, published);
  }
  const animated = resolveClassicShaderTimeUniforms(shader).length > 0;
  const followsCamera = skybox.projection === "infinite";
  if (followsCamera || animated) context.fiberImports.add("useFrame");
  if (followsCamera) {
    context.reactValueImports.add("useRef");
    context.threeTypeImports.add("Mesh");
    context.threeValueImports.add("PerspectiveCamera");
    context.threeValueImports.add("Vector3");
  }
  for (const name of [
    "configureClassicShaderSkyMaterial",
    "createClassicShaderMaterial",
    "type XriftClassicShader",
    ...(animated ? ["advanceMaterialTimeUniforms"] : []),
  ]) {
    context.classicShaderImports.add(name);
  }
  // Only the values the callback actually reads are destructured, so the
  // generated World stays clean under a strict unused-locals setting.
  const frameArguments = [
    ...(followsCamera ? ["camera"] : []),
    ...(animated ? ["clock"] : []),
  ];
  const frameBody = [
    ...(followsCamera ? [INFINITE_SKY_FOLLOW_BODY] : []),
    ...(animated
      ? ["    advanceMaterialTimeUniforms(material, clock.getElapsedTime());"]
      : []),
  ];
  const frameCode =
    frameBody.length > 0
      ? `  useFrame(({ ${frameArguments.join(", ")} }) => {
${frameBody.join("\n")}
  });
`
      : "";

  context.supportDeclarations.set(
    "scene-environment:sky-shader-descriptor",
    `const XRIFT_STUDIO_SKY_SHADER: XriftClassicShader = ${JSON.stringify(published)};`,
  );
  context.supportDeclarations.set(
    "scene-environment:sky-shader",
    `const XRiftStudioSkyShader: FC = () => {
${followsCamera ? `  const meshRef = useRef<Mesh>(null);\n${INFINITE_SKY_SCRATCH_DECLS}` : ""}  const geometry = useMemo(() => {
    ${geometryFactory}
  }, []);
  const material = useMemo(
    () => configureClassicShaderSkyMaterial(createClassicShaderMaterial(XRIFT_STUDIO_SKY_SHADER)),
    [],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
${frameCode}  return (
    <mesh
      geometry={geometry}
      material={material}
      ${skyMeshPlacementProps(settings, followsCamera ? "ref={meshRef}" : "")}
      frustumCulled={false}
      renderOrder={-1}
    />
  );
};`,
  );
}

function registerProjectedSkyboxSupport(
  settings: SceneSettings,
  context: CompileContext,
): void {
  const skybox = settings.skybox;
  context.reactValueImports.add("useEffect");
  context.reactValueImports.add("useMemo");
  if (skybox.projection === "infinite") {
    context.reactValueImports.add("useRef");
    context.fiberImports.add("useFrame");
    context.threeTypeImports.add("Mesh");
    context.threeValueImports.add("PerspectiveCamera");
  }
  if (skybox.iblEnabled) context.fiberImports.add("useThree");
  ["BackSide", "Color", "Vector3"].forEach((name) =>
    context.threeValueImports.add(name),
  );
  context.threeTypeImports.add("Texture");
  const geometryFactory =
    skybox.projection === "box"
      ? `const next = new BoxGeometry(1, 1, 1);
    next.translate(0, 0.5, 0);
    return next;`
      : skybox.projection === "dome"
        ? `const next = new SphereGeometry(0.5, 50, 50);
    const position = next.attributes.position;
    const radius = 0.5;
    const bottomLimit = 0.1;
    const curvatureRadiusSquared = 0.95 * 0.95;
    for (let index = 0; index < position.count; index += 1) {
      const x = position.getX(index) / radius;
      let y = position.getY(index) / radius;
      const z = position.getZ(index) / radius;
      if (y < 0) {
        y *= 0.3;
        if (x * x + z * z < curvatureRadiusSquared) y = -bottomLimit;
      }
      position.setY(index, (y + bottomLimit) * radius);
    }
    position.needsUpdate = true;
    next.computeVertexNormals();
    next.computeBoundingBox();
    next.computeBoundingSphere();
    return next;`
        : "return new SphereGeometry(1, 32, 20);";
  context.threeValueImports.add(
    skybox.projection === "box" ? "BoxGeometry" : "SphereGeometry",
  );
  const meshRotation = skybox.meshRotationDegrees
    .map((value) => formatNumber((value * Math.PI) / 180))
    .join(", ");
  const center = (skybox.projection === "infinite" ? [0, 0, 0] : skybox.center)
    .map(formatNumber)
    .join(", ");
  const position = skybox.meshPosition.map(formatNumber).join(", ");
  const scale = skybox.meshScale.map(formatNumber).join(", ");
  context.supportDeclarations.set(
    "scene-environment:projected-skybox",
    `const XRiftStudioProjectedSkybox: FC<{ texture: Texture | null }> = ({ texture }) => {
${skybox.iblEnabled ? "  const scene = useThree((state) => state.scene);" : ""}
${skybox.projection === "infinite" ? `  const meshRef = useRef<Mesh>(null);\n${INFINITE_SKY_SCRATCH_DECLS}` : ""}  const geometry = useMemo(() => {
    ${geometryFactory}
  }, []);
  const uniforms = useMemo(() => ({
    uTexture: { value: texture },
    uHasTexture: { value: Boolean(texture) },
    uTopColor: { value: new Color(${JSON.stringify(skybox.topColor)}) },
    uBottomColor: { value: new Color(${JSON.stringify(skybox.bottomColor)}) },
    uOffset: { value: ${formatNumber(skybox.offset)} },
    uExponent: { value: ${formatNumber(skybox.exponent)} },
    uExposure: { value: ${formatNumber(skybox.exposure)} },
    uRotation: { value: ${formatNumber((skybox.rotationDegrees * Math.PI) / 180)} },
    uCenter: { value: new Vector3(${center}) },
  }), [texture]);
  useEffect(() => () => geometry.dispose(), [geometry]);
${skybox.projection === "infinite" ? `  useFrame(({ camera }) => {
${INFINITE_SKY_FOLLOW_BODY}
  });
` : ""}
${skybox.iblEnabled ? `
  useEffect(() => {
    if (!texture) return;
    const previousEnvironment = scene.environment;
    const previousEnvironmentIntensity = scene.environmentIntensity;
    const previousEnvironmentRotation = scene.environmentRotation.clone();
    scene.environment = texture;
    scene.environmentIntensity = ${formatNumber(skybox.exposure)};
    scene.environmentRotation.set(0, ${formatNumber((skybox.rotationDegrees * Math.PI) / 180)}, 0);
    return () => {
      scene.environment = previousEnvironment;
      scene.environmentIntensity = previousEnvironmentIntensity;
      scene.environmentRotation.copy(previousEnvironmentRotation);
    };
  }, [scene, texture]);
` : ""}
  return (
    <mesh
      ${skybox.projection === "infinite" ? "ref={meshRef}" : ""}
      geometry={geometry}
      userData={{ ${XRIFT_SCENE_SKYBOX_USER_DATA_KEY}: true }}
      ${skybox.projection === "infinite" ? "scale={100}" : `position={[${position}]}
      rotation={[${meshRotation}]}
      scale={[${scale}]}`}
      frustumCulled={false}
      renderOrder={-1}
    >
      <shaderMaterial
        side={BackSide}
        depthTest={false}
        depthWrite={false}
        vertexShader={${JSON.stringify(PROJECTED_SKYBOX_VERTEX_SHADER)}}
        fragmentShader={${JSON.stringify(PROJECTED_SKYBOX_FRAGMENT_SHADER)}}
        uniforms={uniforms}
      />
    </mesh>
  );
};`,
  );
}

/**
 * Ships the compositor into the published world as an overlay module.
 *
 * The generated world used to carry its own copy of the whole pipeline as a
 * string template — a second implementation of tone mapping, SSAO, Bloom and
 * now colour grading, maintained by hand beside the editor's. Emitting the
 * real module is the same thing light, audio and particle runtimes already do,
 * and it is what keeps a published world graded the way the editor showed it.
 */
function registerScenePostprocessingSupport(context: CompileContext): void {
  context.extraImports.add(
    'import { ScenePostprocessing } from "./xrift-studio/scene-postprocessing";',
  );
}

/** Colour handling without the compositor, for scenes with post effects off. */
/**
 * The staging directory a project compiles into. It depends only on the
 * project's identity, so recovery paths can find a previous attempt's staging
 * without recompiling the project first.
 */
export function compilerStagingDirectoryName(
  projectId: string,
  projectKind: VisualProjectKind,
): string {
  return [
    "xrift-studio",
    projectKind,
    safeFileSegment(projectId).slice(0, 72),
    sha256Utf8(projectId).slice(0, 12),
  ].join("-");
}

function registerSceneToneMappingSupport(
  settings: ScenePostprocessingSettings,
  context: CompileContext,
): void {
  context.reactValueImports.add("useEffect");
  context.fiberImports.add("useThree");
  // Only the constant this scene actually uses: an unused import would fail a
  // generated World built under noUnusedLocals.
  const toneMapping =
    settings.hdr.toneMapping === "none"
      ? "NoToneMapping"
      : "ACESFilmicToneMapping";
  context.threeValueImports.add(toneMapping);
  context.threeValueImports.add("SRGBColorSpace");
  context.supportDeclarations.set(
    "scene-environment:tone-mapping",
    `const XRiftStudioToneMapping: FC = () => {
  const gl = useThree((state) => state.gl);
  useEffect(() => {
    const previousToneMapping = gl.toneMapping;
    const previousExposure = gl.toneMappingExposure;
    const previousOutputColorSpace = gl.outputColorSpace;
    gl.outputColorSpace = SRGBColorSpace;
    gl.toneMapping = ${toneMapping};
    gl.toneMappingExposure = ${formatNumber(settings.exposure)};
    return () => {
      gl.toneMapping = previousToneMapping;
      gl.toneMappingExposure = previousExposure;
      gl.outputColorSpace = previousOutputColorSpace;
    };
  }, [gl]);
  return null;
};`,
  );
}

function registerVegetationWindSupport(
  settings: SceneSettings["vegetation"],
  context: CompileContext,
): void {
  const vegetationTargets = Object.values(context.scene.entities).flatMap(
    (entity) =>
      entity.components
        .filter((component) => component.type === "vegetation-wind")
        .map((component) => ({
          entityId: entity.id,
          enabled: component.enabled,
        })),
  );
  if (vegetationTargets.length === 0) return;
  context.reactValueImports.add("useLayoutEffect");
  context.reactValueImports.add("useState");
  context.fiberImports.add("useFrame");
  // A world looks for its plants in the scene it is mounted in. An Item looks
  // under its own root: the scene is the world it was placed in, and another
  // placement of the same Item names its Entities the same way, so searching
  // the scene found every placement's plants and swayed each of them once for
  // every placement there.
  const ownRoot = context.projectKind === "item";
  if (ownRoot) context.reactValueImports.add("useRef");
  else context.fiberImports.add("useThree");
  const searchRoot = ownRoot
    ? "  const anchor = useRef<any>(null);"
    : "  const { scene } = useThree();";
  const searchStart = ownRoot
    ? "\n    const scene = anchor.current?.parent;\n    if (!scene) return;"
    : "";
  context.supportDeclarations.set(
    "scene-environment:vegetation",
    `const XRiftStudioWind: FC<{ settings: ${JSON.stringify(settings)}; targets: ReadonlyArray<{ entityId: string; enabled: boolean }> }> = ({ settings, targets: windTargets }) => {
${searchRoot}
  const [targets, setTargets] = useState<Array<{ object: any; position: any; rotation: any; phase: number; componentEnabled: boolean }>>([]);
  useLayoutEffect(() => {${searchStart}
    const targetSettings = new Map(windTargets.map((target) => [target.entityId, target]));
    const seen = new Set<any>();
    const found: Array<{ object: any; position: any; rotation: any; phase: number; componentEnabled: boolean }> = [];
    scene.traverse((root: any) => {
      const component = targetSettings.get(root.userData?.xriftEntityId);
      if (!component) return;
      root.traverse((object: any) => {
        if (!object.isMesh || seen.has(object)) return;
        seen.add(object);
        found.push({ object, position: object.position.clone(), rotation: object.rotation.clone(), phase: found.length * 0.73, componentEnabled: component.enabled });
      });
    });
    setTargets(found);
  }, [${ownRoot ? "" : "scene, "}windTargets]);
  useFrame(({ clock }) => {
    if (!settings.enabled || targets.length === 0) return;
    const elapsed = clock.getElapsedTime();
    for (const target of targets) {
      if (!target.componentEnabled) continue;
      const wave = Math.sin(elapsed * settings.windSpeed + target.phase) * 0.7 +
        Math.sin(elapsed * settings.windSpeed * 0.37 + target.phase * 1.7) * settings.gustStrength;
      target.object.position.copy(target.position);
      target.object.position.x += wave * settings.windStrength * 0.03;
      target.object.position.y += Math.cos(elapsed * settings.windSpeed * 0.63 + target.phase) * settings.windStrength * 0.01;
      target.object.rotation.copy(target.rotation);
      target.object.rotation.z += wave * settings.windStrength * 0.35;
      target.object.rotation.x += wave * settings.windStrength * 0.16;
    }
  });
  return ${ownRoot ? "<group ref={anchor} />" : "null"};
};`,
  );
}

/**
 * True when anything in the Scene can write the viewer's own picture.
 *
 * A behavior graph does it through `xrift/setProperty` on the Scene target; a
 * Script does it through `ctx.viewer`. Neither is visible from the Scene
 * settings, and a Script's calls are not visible from its source either
 * without running it, so the presence of behavior is the honest test. Both the
 * bridge and the compositor are cheap to mount and idle until used.
 */
function sceneRunsBehavior(scene: SceneDocument, assets: AssetManifest): boolean {
  if (sceneUsesInteractionTriggerRuntime(scene, assets)) return true;
  return Object.values(scene.entities).some((entity) =>
    entity.components.some(
      (component) => component.type === "script" && component.enabled,
    ),
  );
}

/**
 * The Scene bridge, plus the sky images its graphs can switch to.
 *
 * The Asset ids come from the triggers' derived `assetReferences`, so a world
 * publishes exactly the images its graphs can reach — no more, and never one
 * fewer than the graph names. The URLs are resolved through the same
 * `useCompiledAssetUrl` every other Asset uses, so a world served from a
 * subdirectory finds them.
 */
function registerSceneGraphRuntime(context: CompileContext): string {
  const entries: string[] = [];
  const seen = new Set<string>();
  for (const entity of Object.values(context.scene.entities)) {
    for (const component of entity.components) {
      if (component.type !== "interaction-trigger" || !component.enabled) {
        continue;
      }
      for (const assetId of component.assetReferences ?? []) {
        if (seen.has(assetId)) continue;
        seen.add(assetId);
        const asset = context.assets.assets[assetId];
        const runtimeUrl = context.assetRuntimeUrls.get(assetId);
        if (
          !asset ||
          !runtimeUrl ||
          (asset.kind !== "texture" && asset.kind !== "skybox")
        ) {
          addDiagnostic(context, {
            severity: "warning",
            code: "interaction-trigger-asset-unavailable",
            message: `Node Graphが素材「${assetId}」を指していますが、公開ワールドへ出力できないため差し替えは起きません`,
            sceneId: context.scene.sceneId,
            entityId: entity.id,
            componentId: component.id,
          });
          continue;
        }
        context.referencedAssetIds.add(assetId);
        const urlConstant = registerAssetUrl(asset, runtimeUrl, context);
        const sourceFormat =
          asset.kind === "skybox"
            ? asset.sourceFormat
            : getTextureSourceFormat(asset);
        // The Scene's own `flipY` belongs to the authored sky, not to a
        // swapped-in one, so only the Asset's own import setting applies here.
        const flipY = asset.kind === "texture" && asset.importSettings.flipY;
        entries.push(
          `    ${JSON.stringify(assetId)}: { url: useCompiledAssetUrl(${urlConstant}), sourceFormat: ${JSON.stringify(sourceFormat ?? null)} ?? undefined, flipY: ${flipY ? "true" : "false"}, name: ${JSON.stringify(asset.name)} },`,
        );
      }
    }
  }
  if (entries.length === 0) return "<XriftSceneRuntime />";
  context.reactTypeImports.add("FC");
  context.supportDeclarations.set(
    "scene-environment:graph-assets",
    `const XRiftStudioSceneGraphRuntime: FC = () => {
  const assets = {
${entries.join("\n")}
  };
  return <XriftSceneRuntime assets={assets} />;
};`,
  );
  return "<XRiftStudioSceneGraphRuntime />";
}

function renderSceneEnvironment(
  settings: SceneSettings,
  context: CompileContext,
): string[] {
  const content: string[] = [];
  // An Item is placed in somebody else's world, next to that world's own
  // content. The Scene settings it was authored under stay behind: the shadow
  // map, the ambient light, tone mapping with the compositor, the sky with its
  // lighting, and fog all belong to the world. Emitting them rewrote that world
  // for everyone in it the moment the Item appeared. What an Item's own graph
  // or Script asks for while it runs is the Item's behavior and stays below.
  const ownsWorldSettings = context.projectKind === "world";
  if (ownsWorldSettings && sceneUsesLightRuntime(context.scene)) {
    context.extraImports.add('import { XriftShadowMapSettings } from "./xrift-studio/light-runtime";');
    content.push(`<XriftShadowMapSettings type=${JSON.stringify(settings.shadowMapType)} />`);
  }
  // Only when the Scene asks for it: a flat fill lifts every surface with no
  // direction, which is what made an unlit floor read as its own colour.
  if (ownsWorldSettings && settings.ambient.enabled) {
    content.push(
      `<ambientLight color={${JSON.stringify(settings.ambient.color)}} intensity={${formatNumber(settings.ambient.intensity)}} />`,
    );
  }

  // A graph or a Script that offers「画質を上げる」needs the compositor present
  // even when the Scene has post effects off — that is the whole point of the
  // button — so behavior decides this as much as the Scene settings do. It
  // builds its passes on the first frame something turns them on, so a world
  // that mounts it and never uses it pays nothing for the buffers.
  const behaviorNeedsSceneRuntime = sceneRunsBehavior(
    context.scene,
    context.assets,
  );
  // Neither branch is an Item's: the world's compositor draws the frame, and
  // the world's tone mapping grades it.
  if (ownsWorldSettings && (settings.postprocessing.enabled || behaviorNeedsSceneRuntime)) {
    registerScenePostprocessingSupport(context);
    content.push(
      `<ScenePostprocessing settings={${JSON.stringify(settings.postprocessing)}} />`,
    );
  } else if (ownsWorldSettings) {
    // The compositor is off, but its colour handling is not: dropping ACES and
    // the exposure would shift every material in the scene. Only the passes go
    // away, so a world that never asked for bloom or AO stops paying for an HDR
    // target and an SSAO buffer it never reads.
    registerSceneToneMappingSupport(settings.postprocessing, context);
    content.push("<XRiftStudioToneMapping />");
  }
  // Scene-wide behavior writes. Emitted only where something can send them, so
  // a world with no behavior never carries the overlay or the extra frame work.
  //
  // Never for an Item. The bridge sits on the scene the Item was placed in, so
  // an Item that mounted one replaced the world's own: the world's graphs then
  // wrote to the Item's bridge, and its fog, sky and camera went with the Item
  // when the Item was taken away. A Scene action in an Item's graph, and
  // `ctx.viewer` in its Script, find no bridge and change nothing, which is
  // what the Item published from the browser does.
  if (ownsWorldSettings && behaviorNeedsSceneRuntime) {
    context.extraImports.add(
      'import { XriftSceneRuntime } from "./xrift-studio/scene-runtime";',
    );
    content.push(registerSceneGraphRuntime(context));
  }
  // The player bridge, for graphs that move whoever pressed the button. Play
  // mounts the same component against the same `useTeleport()`, so a teleport
  // that works in the editor works after upload. The player and the room's
  // shared state are not the world's settings, so an Item keeps both; they
  // hang from the Item's own root, where its graphs look for them.
  if (sceneMovesPlayer(context.scene, context.assets)) {
    context.extraImports.add(
      'import { XriftPlayerRuntime } from "./xrift-studio/player-runtime-host";',
    );
    content.push("<XriftPlayerRuntime />");
  }
  // XRift's instance state, for the actions an author marked as the room's
  // rather than the presser's. Emitted only where a graph shares something, so
  // a world with no shared action carries neither the overlay nor a
  // subscription.
  if (sceneSharesActions(context.scene, context.assets)) {
    context.extraImports.add(
      'import { XriftInstanceStateRuntime } from "./xrift-studio/instance-state-runtime-host";',
    );
    content.push("<XriftInstanceStateRuntime />");
  }
  registerVegetationWindSupport(settings.vegetation, context);
  const hasVegetationWind = Object.values(context.scene.entities).some((entity) =>
    entity.components.some((component) => component.type === "vegetation-wind"),
  );
  if (hasVegetationWind) {
    const vegetationTargets = Object.values(context.scene.entities).flatMap(
      (entity) =>
        entity.components
          .filter((component) => component.type === "vegetation-wind")
          .map((component) => ({
            entityId: entity.id,
            enabled: component.enabled,
          })),
    );
    content.push(
      `<XRiftStudioWind settings={${JSON.stringify(settings.vegetation)} } targets={${JSON.stringify(vegetationTargets)} } />`,
    );
  }

  // The sky, image-based lighting and fog are all that is left, and none of
  // them is an Item's.
  if (!ownsWorldSettings) return content;

  const skyShader = resolveSkyShaderMaterial(
    context.assets,
    settings.skybox.materialAssetId,
  );
  if (settings.skybox.materialAssetId && skyShader.status === "unavailable") {
    addDiagnostic(context, {
      severity: "warning",
      code: "sky-shader-unavailable",
      message: `${skyShader.reason}。空をグラデーションに戻しました`,
      sceneId: context.scene.sceneId,
      assetId: skyShader.assetId,
      fieldPath: "settings.skybox.materialAssetId",
    });
  }
  if (settings.skybox.enabled && skyShader.status === "ready") {
    context.referencedAssetIds.add(skyShader.asset.id);
    const textureUniforms = skyShaderTextureUniformNames(skyShader.shader);
    if (textureUniforms.length > 0) {
      addDiagnostic(context, {
        severity: "warning",
        code: "sky-shader-texture-unsupported",
        message: `Skybox Shader「${skyShader.asset.name}」のテクスチャuniform（${textureUniforms.join("、")}）は空スロットでは解決できません。手続き的なuniformだけを使ってください`,
        sceneId: context.scene.sceneId,
        assetId: skyShader.asset.id,
        fieldPath: "settings.skybox.materialAssetId",
      });
    }
    registerSkyShaderSupport(settings, skyShader.asset.id, skyShader.shader, context);
    content.push("<XRiftStudioSkyShader />");
  }
  // A Sky Shader replaces the visible background but not image-based lighting,
  // so the image path still runs when IBL is on.
  const skyboxBackgroundEnabled =
    settings.skybox.enabled && skyShader.status !== "ready";
  let hasActiveIbl = false;
  if (skyboxBackgroundEnabled || settings.skybox.iblEnabled) {
    const projectedSkybox =
      skyboxBackgroundEnabled && settings.skybox.projection !== "infinite";
    if (projectedSkybox) registerProjectedSkyboxSupport(settings, context);
    const imageAssetId = settings.skybox.imageAssetId;
    const imageAsset = imageAssetId ? context.assets.assets[imageAssetId] : undefined;
    const imageUrl = imageAssetId ? context.assetRuntimeUrls.get(imageAssetId) : undefined;
    if (
      imageAssetId &&
      (imageAsset?.kind === "texture" || imageAsset?.kind === "skybox") &&
      imageUrl
    ) {
      hasActiveIbl = settings.skybox.iblEnabled;
      context.referencedAssetIds.add(imageAssetId);
      const imageAssetPath = registerAssetUrl(imageAsset, imageUrl, context);
      if (!projectedSkybox) context.reactValueImports.add("useEffect");
      if (projectedSkybox) context.reactValueImports.add("useMemo");
      context.fiberImports.add("useLoader");
      if (!projectedSkybox) context.fiberImports.add("useThree");
      context.threeValueImports.add("EquirectangularReflectionMapping");
      const textureSourceFormat =
        imageAsset.kind === "texture"
          ? getTextureSourceFormat(imageAsset)
          : undefined;
      const hdrSkybox =
        (imageAsset.kind === "skybox" && imageAsset.sourceFormat === "hdr") ||
        textureSourceFormat === "hdr";
      const exrSkybox =
        (imageAsset.kind === "skybox" && imageAsset.sourceFormat === "exr") ||
        textureSourceFormat === "exr";
      const resolvedFlipY =
        imageAsset.kind === "texture"
          ? imageAsset.importSettings.flipY !== settings.skybox.flipY
          : settings.skybox.flipY;
      const loaderName = hdrSkybox
        ? "HDRLoader"
        : exrSkybox
          ? "EXRLoader"
          : "TextureLoader";
      const imageBackgroundSnapshot = skyboxBackgroundEnabled
        ? `    const previousBackground = scene.background;
    const previousBackgroundIntensity = scene.backgroundIntensity;
    const previousBackgroundRotation = scene.backgroundRotation.clone();`
        : "";
      const imageIblSnapshot = settings.skybox.iblEnabled
        ? `    const previousEnvironment = scene.environment;
    const previousEnvironmentIntensity = scene.environmentIntensity;
    const previousEnvironmentRotation = scene.environmentRotation.clone();`
        : "";
      const imageBackgroundApply = skyboxBackgroundEnabled
        ? `    scene.background = texture;
    scene.backgroundIntensity = exposure;
    scene.backgroundRotation.set(0, rotation, 0);`
        : "";
      const imageIblApply = settings.skybox.iblEnabled
        ? `    scene.environment = texture;
    scene.environmentIntensity = exposure;
    scene.environmentRotation.set(0, rotation, 0);`
        : "";
      const imageBackgroundRestore = skyboxBackgroundEnabled
        ? `      scene.background = previousBackground;
      scene.backgroundIntensity = previousBackgroundIntensity;
      scene.backgroundRotation.copy(previousBackgroundRotation);`
        : "";
      const imageIblRestore = settings.skybox.iblEnabled
        ? `      scene.environment = previousEnvironment;
      scene.environmentIntensity = previousEnvironmentIntensity;
      scene.environmentRotation.copy(previousEnvironmentRotation);`
        : "";
      if (hdrSkybox) {
        context.extraImports.add(
          'import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";',
        );
      } else if (exrSkybox) {
        context.extraImports.add(
          'import { EXRLoader } from "three/examples/jsm/loaders/EXRLoader.js";',
        );
      } else {
        context.threeValueImports.add("SRGBColorSpace");
        context.threeValueImports.add("TextureLoader");
      }
      context.supportDeclarations.set(
        "scene-environment:image-skybox",
        projectedSkybox
          ? `const XRiftStudioImageSkybox: FC<{ assetPath: string; flipY: boolean }> = ({ assetPath, flipY }) => {
  const src = useCompiledAssetUrl(assetPath);
  const texture = useLoader(${loaderName}, src);
  const configuredTexture = useMemo(() => {
    const next = texture.clone();
    ${hdrSkybox ? "" : exrSkybox ? "" : "next.colorSpace = SRGBColorSpace;"}
    next.flipY = flipY;
    next.mapping = EquirectangularReflectionMapping;
    next.needsUpdate = true;
    return next;
  }, [flipY, texture]);
  useEffect(() => () => configuredTexture.dispose(), [configuredTexture]);
  return <XRiftStudioProjectedSkybox texture={configuredTexture} />;
};`
          : `const XRiftStudioImageSkybox: FC<{ assetPath: string; rotation: number; flipY: boolean; exposure: number }> = ({ assetPath, rotation, flipY, exposure }) => {
  const scene = useThree((state) => state.scene);
  const src = useCompiledAssetUrl(assetPath);
  const sourceTexture = useLoader(${loaderName}, src);
  useEffect(() => {
${imageBackgroundSnapshot}
${imageIblSnapshot}
    const texture = sourceTexture.clone();
    ${hdrSkybox ? "" : exrSkybox ? "" : "texture.colorSpace = SRGBColorSpace;"}
    texture.flipY = flipY;
    texture.mapping = EquirectangularReflectionMapping;
    texture.needsUpdate = true;
${imageBackgroundApply}
${imageIblApply}
    return () => {
${imageBackgroundRestore}
${imageIblRestore}
      texture.dispose();
    };
  }, [exposure, flipY, rotation, scene, sourceTexture]);
  return null;
};`,
      );
      content.push(
        projectedSkybox
          ? `<XRiftStudioImageSkybox assetPath={${imageAssetPath}} flipY={${resolvedFlipY}} />`
          : `<XRiftStudioImageSkybox assetPath={${imageAssetPath}} rotation={${formatNumber((settings.skybox.rotationDegrees * Math.PI) / 180)}} flipY={${resolvedFlipY}} exposure={${formatNumber(settings.skybox.exposure)}} />`,
      );
    } else {
      if (imageAssetId) {
        addDiagnostic(context, {
          severity: "warning",
          code: "skybox-image-unavailable",
          message: skyboxBackgroundEnabled
            ? "Skybox Textureを背景やIBLに使えません。背景はグラデーションで書き出します"
            : "Skybox Textureを生成ワールドのIBLに使用できません",
          sceneId: context.scene.sceneId,
          assetId: imageAssetId,
          fieldPath: "settings.skybox.imageAssetId",
        });
      }
      if (skyboxBackgroundEnabled) {
        registerProjectedSkyboxSupport(settings, context);
        content.push(`<XRiftStudioProjectedSkybox texture={null} />`);
      }
    }
  }
  if (!hasActiveIbl) {
    context.reactValueImports.add("useEffect");
    context.fiberImports.add("useThree");
    context.supportDeclarations.set(
      "scene-environment:clear-ibl",
      `const XRiftStudioClearEnvironment: FC = () => {
  const scene = useThree((state) => state.scene);
  useEffect(() => {
    const previousEnvironment = scene.environment;
    scene.environment = null;
    return () => {
      scene.environment = previousEnvironment;
    };
  }, [scene]);
  return null;
};`,
    );
    content.push("<XRiftStudioClearEnvironment />");
  }

  context.reactValueImports.add("useEffect");
  context.fiberImports.add("useThree");
  if (settings.fog.enabled) context.threeValueImports.add("Fog");
  context.supportDeclarations.set(
    "scene-environment:fog",
    `const XRiftStudioSceneFog: FC = () => {
  const scene = useThree((state) => state.scene);
  useEffect(() => {
    const previousFog = scene.fog;
    scene.fog = ${settings.fog.enabled ? `new Fog(${JSON.stringify(settings.fog.color)}, ${formatNumber(settings.fog.near)}, ${formatNumber(settings.fog.far)})` : "null"};
    return () => {
      scene.fog = previousFog;
    };
  }, [scene]);
  return null;
};`,
  );
  // Push after XriftSceneRuntime so unmount restores runtime overrides before
  // putting the host scene's original fog back.
  content.push("<XRiftStudioSceneFog />");

  context.threeValueImports.add("PerspectiveCamera");
  context.supportDeclarations.set(
    "scene-environment:camera-fov",
    `const XRiftStudioSceneCamera: FC = () => {
  const camera = useThree((state) => state.camera);
  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    const previousFov = camera.fov;
    camera.fov = ${formatNumber(settings.camera.fov)};
    camera.updateProjectionMatrix();
    return () => {
      camera.fov = previousFov;
      camera.updateProjectionMatrix();
    };
  }, [camera]);
  return null;
};`,
  );
  content.push("<XRiftStudioSceneCamera />");

  return content;
}

function renderEntity(
  entityId: string,
  context: CompileContext,
  depth: number,
  inheritedRigidBody?: RigidBodyComponent,
): string | null {
  const entity = context.scene.entities[entityId];
  if (!entity) {
    addDiagnostic(context, {
      severity: "blocking",
      code: "entity-reference-missing",
      message: `参照先のEntityが見つかりません: ${entityId}`,
      sceneId: context.scene.sceneId,
      entityId,
    });
    return null;
  }
  if (context.activeEntityIds.has(entityId)) {
    addDiagnostic(context, {
      severity: "blocking",
      code: "entity-cycle",
      message: "Entityの親子関係に循環があります",
      sceneId: context.scene.sceneId,
      entityId,
    });
    return null;
  }
  if (context.visitedEntityIds.has(entityId)) {
    addDiagnostic(context, {
      severity: "blocking",
      code: "entity-multiple-parents",
      message: "同じEntityが複数箇所から参照されています",
      sceneId: context.scene.sceneId,
      entityId,
    });
    return null;
  }
  context.visitedEntityIds.add(entityId);
  if (!entity.enabled && !context.interactionTriggerTargetEntityIds.has(entityId)) {
    return null;
  }
  context.activeEntityIds.add(entityId);

  const transforms = entity.components.filter(
    (component): component is TransformComponent => component.type === "transform",
  );
  const colliders = entity.components.filter(
    (component): component is ColliderComponent =>
      component.type === "collider" && component.enabled,
  );
  if (transforms.length > 1) {
    addDiagnostic(context, entityDiagnostic(entity, "multiple-transforms", "複数の位置・回転・大きさのうち先頭だけを使用します", "warning"));
  }
  const transform = transforms[0];
  const rigidBodies = entity.components.filter(
    (component): component is RigidBodyComponent =>
      component.type === "rigid-body" && component.enabled,
  );
  const ownRigidBody = rigidBodies[0];
  const rigidBodyOwner = ownRigidBody ?? inheritedRigidBody;
  const localContent: string[] = [];
  const wrappers: RenderedXriftWrapper[] = [];
  const scriptWrappers: string[] = [];
  const interactionTriggers = resolveInteractionTriggers(entity, context);
  const interactionBindings: Record<string, string> = {
    ...(interactionTriggers.length > 0
      ? {
          onInteract: `() => emitXriftInteraction(${JSON.stringify(entity.id)})`,
        }
      : {}),
    // The graph may sit on a child, so what this Entity's `Grabbable` reports
    // comes from the Scene-wide pairing rather than from its own triggers.
    ...renderGrabEventBindings(
      entity.id,
      context.grabSources.usageBySource.get(entity.id),
    ),
  };
  // Mesh Renderers that are switched off while this Entity's Mesh Collider
  // reads their shape. They are emitted by the same code as a drawn one, inside
  // a group that is not drawn, so the world collides with exactly the shape the
  // editor and Play showed.
  const collisionOnlyMeshIds = new Set(
    collisionOnlyMeshComponents(entity).map((mesh) => mesh.id),
  );
  for (const component of entity.components as RegisteredSceneComponent[]) {
    if (component.type === "mesh" && collisionOnlyMeshIds.has(component.id)) {
      const rendered = renderMesh(entity, component, context);
      if (rendered) {
        localContent.push(
          `<group visible={false} userData={{ xriftCollisionOnlyMesh: true }}>\n${indent(rendered, 1)}\n</group>`,
        );
      }
      continue;
    }
    if (
      (!component.enabled &&
        component.type !== "audio-source" &&
        component.type !== "light") ||
      component.type === "transform"
    ) {
      continue;
    }
    if (component.type === "collider" || component.type === "rigid-body") {
      // Collider components are combined into one RigidBody after all visual
      // content is rendered, avoiding nested or duplicate physics bodies.
      continue;
    }
    if (component.type === "mesh") {
      const rendered = renderMesh(entity, component, context);
      if (rendered) {
        // ベイクの対象には、エディターと同じ印を付ける。公開物でライトマップを
        // 貼る処理は、この印の配下にあるMeshを、エディターと同じ順に数える。
        localContent.push(
          context.lightmappedEntityIds.has(entity.id) && isMeshLightBakeTarget(component)
            ? `<group userData={{ xriftLightmapScope: true }}>\n${indent(rendered, 1)}\n</group>`
            : rendered,
        );
      }
    } else if (component.type === "animation") {
      // v1 removed the Animation Component and opening a project converts it
      // into a graph, so nothing here should still carry one. Skipped rather
      // than reported, because a document that reached the compiler with one
      // has already been told on open.
      continue;
    } else if (component.type === "vegetation-wind") {
      // Wind is emitted once at scene level so it can update every explicitly
      // targeted Entity after the complete scene hierarchy has mounted.
      continue;
    } else if (component.type === "light") {
      localContent.push(renderLight(component, context));
    } else if (component.type === "text") {
      localContent.push(renderText(entity, component, context));
    } else if (component.type === "image") {
      localContent.push(renderImage(entity, component, context));
    } else if (component.type === "audio-source") {
      const rendered = renderAudioSource(entity, component, context);
      if (rendered) localContent.push(rendered);
    } else if (component.type === "spawn-point") {
      const rendered = renderSpawnPoint(entity, component.id, component.target, transform, context);
      if (rendered) localContent.push(rendered);
    } else if (component.type === "particle-emitter") {
      const rendered = renderParticleEmitter(entity, component, context);
      if (rendered) localContent.push(rendered);
    } else if (component.type === "prefab-instance") {
      context.referencedAssetIds.add(component.prefabAssetId);
      addDiagnostic(
        context,
        componentDiagnostic(
          entity,
          component.id,
          "prefab-instance-unresolved",
          "プレハブの配置を展開できませんでした",
          component.prefabAssetId,
        ),
      );
    } else if (component.type === "script") {
      const rendered = renderScript(entity, component, context);
      if (rendered) {
        if (context.scriptModules.get(component.scriptAssetId)?.wrapsChildren) scriptWrappers.push(rendered);
        else localContent.push(rendered);
      }
    } else if (component.type === "interaction-trigger") {
      const resolved = interactionTriggers.find(
        (candidate) => candidate.component.id === component.id,
      );
      if (resolved) {
        localContent.push(
          renderInteractionTrigger(
            resolved,
            entity,
            interactionTriggers.indexOf(resolved),
            context,
          ),
        );
      }
    } else if (component.type === "xrift-component") {
      renderRegisteredXriftComponent(
        entity,
        component,
        context,
        localContent,
        wrappers,
        interactionBindings,
      );
    } else {
      const unknownComponent = component as unknown as { id: string; type: string };
      addDiagnostic(context, componentDiagnostic(entity, unknownComponent.id, "component-unsupported", `未対応のComponent種別です: ${unknownComponent.type}`));
    }
  }
  // What a wrapper such as Seat can hold: the Entity's own content and its
  // children. The colliders a Rigid Body adds beside them are not something a
  // player can point at, so they do not count.
  let holdsContent = localContent.length > 0 || scriptWrappers.length > 0;
  if (rigidBodyOwner) {
    const ownedContent = renderOwnedColliderContent(
      entity,
      colliders,
      localContent.join("\n"),
      rigidBodyOwner.bodyType,
      rigidBodyOwner.autoColliders,
      context,
    );
    localContent.length = 0;
    if (ownedContent) localContent.push(ownedContent);
  }
  for (const childId of entity.children) {
    const child = context.scene.entities[childId];
    if (child && child.parentId !== entity.id) {
      addDiagnostic(context, {
        severity: "warning",
        code: "entity-parent-mismatch",
        message: "childrenとparentIdが一致していません",
        sceneId: context.scene.sceneId,
        entityId: childId,
      });
    }
    const rendered = renderEntity(
      childId,
      context,
      depth + 1,
      rigidBodyOwner,
    );
    if (rendered) {
      localContent.push(rendered);
      holdsContent = true;
    }
  }

  let children = localContent.join("\n");
  for (const wrapper of scriptWrappers.reverse()) {
    children = wrapper.replace(/\/>$/, `>\n${indent(children, 1)}\n</XriftScriptHost>`);
  }
  for (const wrapper of wrappers.slice().reverse()) {
    if (wrapper.childrenRequired && (!holdsContent || !children.trim())) {
      // A Seat or Interactable with nothing inside has nothing a player can
      // point at, in Play and in the published world alike. Leaving it out
      // lets the rest of the world publish; the warning says what to add.
      addDiagnostic(context, {
        severity: "warning",
        code: XRIFT_WRAPPER_CHILDREN_REQUIRED_CODE,
        // The Entity's own Mesh Renderer counts as well as its children, so
        // the author is told both ways to give the wrapper something to hold.
        message: `${wrapper.importName}の対象になる見た目がないため、公開ワールドではこの${wrapper.importName}を使えません。このEntityにMesh Rendererを追加するか、見た目のあるEntityを子にしてください`,
        sceneId: context.scene.sceneId,
        entityId: entity.id,
        componentId: wrapper.componentId,
      });
      continue;
    }
    wrapper.register();
    children = wrapper.jsx.replace(
      "{children}",
      `\n${indent(children, 1)}\n`,
    );
  }
  children = ownRigidBody
    ? renderOwnedRigidBody(entity, ownRigidBody, children, context)
    : inheritedRigidBody
      ? children
      : renderColliderBody(entity, colliders, children, context);
  context.activeEntityIds.delete(entityId);
  const position = vectorProp(transform?.position ?? [0, 0, 0]);
  const rotation = vectorProp(transform?.rotation ?? [0, 0, 0]);
  const scale = vectorProp(transform?.scale ?? [1, 1, 1]);
  const name = JSON.stringify(entity.name);
  const userData = `{ xriftEntityId: ${JSON.stringify(entity.id)} }`;
  // Only a trigger target reaches here while disabled, and it starts hidden
  // exactly as the Editor viewport shows it.
  const visible = entity.enabled ? "" : " visible={false}";
  if (!children) {
    return `<group name=${name} position={${position}} rotation={${rotation}} scale={${scale}}${visible} userData={${userData}} />`;
  }
  return `<group name=${name} position={${position}} rotation={${rotation}} scale={${scale}}${visible} userData={${userData}}>\n${indent(children, 1)}\n</group>`;
}

function renderOwnedRigidBody(
  entity: SceneEntity,
  component: RigidBodyComponent,
  children: string,
  context: CompileContext,
): string {
  context.rapierImports.add("RigidBody");
  const props = [
    `type=${JSON.stringify(component.bodyType)}`,
    "colliders={false}",
    "userData={{ xriftRigidBodyBoundary: true }}",
    `sensor={${component.isTrigger}}`,
    `friction={${formatNumber(component.friction)}}`,
    `restitution={${formatNumber(component.restitution)}}`,
    `gravityScale={${formatNumber(component.gravityScale)}}`,
    `linearDamping={${formatNumber(component.linearDamping)}}`,
    `angularDamping={${formatNumber(component.angularDamping)}}`,
    `canSleep={${component.canSleep}}`,
    `ccd={${component.ccd}}`,
    `lockTranslations={${component.lockTranslations}}`,
    `lockRotations={${component.lockRotations}}`,
  ];
  if (!children.trim()) {
    addDiagnostic(context, {
      ...componentDiagnostic(
        entity,
        component.id,
        "rigid-body-shape-missing",
        "Rigid Bodyの範囲に描画メッシュまたはColliderがありません",
      ),
      sceneId: context.scene.sceneId,
    });
  }
  return `<RigidBody ${props.join(" ")}>\n${indent(children, 1)}\n</RigidBody>`;
}

/** One implementation for editor Play and exported JSX, including late model loads. */
function includeReactiveMeshColliders(context: CompileContext): void {
  context.fiberImports.add("createPortal");
  for (const name of ["Component", "createContext", "useCallback", "useContext", "useEffect", "useLayoutEffect", "useMemo", "useRef", "useState"]) context.reactValueImports.add(name);
  context.reactTypeImports.add("ReactNode");
  for (const name of ["BufferGeometry", "InstancedMesh", "Matrix4", "Mesh", "Object3D", "Group"]) context.threeTypeImports.add(name);
  for (const name of ["BallCollider", "ConvexHullCollider", "CuboidCollider", "TrimeshCollider", "useRapier", "type RapierCollider"]) context.rapierImports.add(name);
  context.supportDeclarations.set("mesh-colliders", [meshColliderStatusSource, meshColliderGeometrySource, meshCollidersSource]
    .map((source) => source.replace(/^import.*$/gm, "").replace(/^export /gm, "")).join("\n"));
}

function renderOwnedColliderContent(
  entity: SceneEntity,
  colliders: readonly ColliderComponent[],
  children: string,
  bodyType: RigidBodyComponent["bodyType"],
  autoColliders: RigidBodyComponent["autoColliders"],
  context: CompileContext,
): string {
  const boxes = colliders.filter(
    (collider): collider is BoxColliderComponent =>
      collider.shape === "box" &&
      isColliderSurfaceValid(collider) &&
      isFiniteVector(collider.center) &&
      isPositiveVector(collider.halfExtents),
  );
  const meshColliders = colliders.filter(
    (collider): collider is MeshColliderComponent =>
      collider.shape === "mesh" && isColliderSurfaceValid(collider),
  );
  const meshCollider = meshColliders[0];
  for (const collider of colliders) {
    const accepted =
      boxes.some((candidate) => candidate.id === collider.id) ||
      meshColliders.some((candidate) => candidate.id === collider.id);
    if (!accepted) {
      addDiagnostic(context, {
        ...componentDiagnostic(
          entity,
          collider.id,
          "owned-collider-invalid-or-duplicate",
          "親のRigid Bodyへ含められないCollider設定です",
        ),
        sceneId: context.scene.sceneId,
      });
    }
  }

  const bakedOnly = meshCollider?.collisionModelAssetId && colliderModelNode(entity);
  let renderedChildren = bakedOnly ? "" : children;
  if (meshCollider && (!entityHasColliderMesh(entity) || bakedOnly)) {
    const nodeColliderGeometry = renderModelNodeColliderGeometry(
      entity,
      meshCollider,
      context,
    );
    if (nodeColliderGeometry) {
      renderedChildren = [renderedChildren, nodeColliderGeometry]
        .filter(Boolean)
        .join("\n");
    } else if (!renderedChildren) {
      addDiagnostic(context, {
        severity: "warning",
        code: "mesh-collider-without-local-mesh",
        message: "Mesh ColliderのEntityにMesh Rendererがありません",
        sceneId: context.scene.sceneId,
        entityId: entity.id,
        componentId: meshCollider.id,
      });
    }
  }
  // An empty MeshCollider is not just useless, it does not compile: its
  // children are what it wraps, and React's typing requires them. Whatever
  // left this Entity without geometry has already been reported.
  if (meshCollider && renderedChildren) {
    includeReactiveMeshColliders(context);
    const type =
      meshCollider.meshMode === "convex" || bodyType !== "fixed"
        ? "hull"
        : "trimesh";
    if (bodyType !== "fixed" && meshCollider.meshMode === "trimesh") {
      addDiagnostic(context, {
        severity: "warning",
        code: "dynamic-trimesh-collider-converted-to-hull",
        message:
          "Dynamic/KinematicのTrimesh ColliderはRapier互換のConvex Hullとして出力します",
        sceneId: context.scene.sceneId,
        entityId: entity.id,
        componentId: meshCollider.id,
      });
    }
    renderedChildren = `<XRiftStudioMeshColliders type=${JSON.stringify(type)} sensor={${meshCollider.isTrigger}} friction={${formatNumber(meshCollider.friction)}} restitution={${formatNumber(meshCollider.restitution)}}>\n${indent(renderedChildren, 1)}\n</XRiftStudioMeshColliders>`;
  }
  if (!meshCollider && autoColliders !== "none" && renderedChildren) {
    includeReactiveMeshColliders(context);
    const autoColliderType =
      autoColliders === "trimesh" && bodyType !== "fixed"
        ? "hull"
        : autoColliders;
    if (autoColliderType !== autoColliders) {
      addDiagnostic(context, {
        severity: "warning",
        code: "dynamic-auto-trimesh-converted-to-hull",
        message:
          "Dynamic/KinematicのAuto TrimeshはRapier互換のConvex Hullとして出力します",
        sceneId: context.scene.sceneId,
        entityId: entity.id,
      });
    }
    renderedChildren = `<XRiftStudioMeshColliders type=${JSON.stringify(autoColliderType)}>\n${indent(renderedChildren, 1)}\n</XRiftStudioMeshColliders>`;
  }
  if (boxes.length > 0) context.rapierImports.add("CuboidCollider");
  return [
    ...(bakedOnly ? [children] : []),
    renderedChildren,
    ...boxes.map(
      (collider) =>
        `<CuboidCollider args={${vectorProp(collider.halfExtents)}} position={${vectorProp(collider.center)}} sensor={${collider.isTrigger}} friction={${formatNumber(collider.friction)}} restitution={${formatNumber(collider.restitution)}} />`,
    ),
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Whether the Entity carries a mesh its Mesh Collider reads: one that is
 * drawn, or one that is switched off while the collider keeps its shape.
 */
function entityHasColliderMesh(entity: SceneEntity): boolean {
  return (
    entity.components.some(
      (component) => component.type === "mesh" && component.enabled,
    ) || collisionOnlyMeshComponents(entity).length > 0
  );
}

/**
 * The collision geometry of a shared-source Model node, for its own RigidBody.
 *
 * An expanded node draws through the Model root, so its Entity is an empty
 * group and Rapier — which builds a Mesh Collider by sweeping the meshes under
 * the body — finds nothing to collide with. What is emitted here is that one
 * node, cloned out of the same glTF the Model root loads, with the nested
 * glTF nodes dropped (each is its own Entity's business) and its Transform
 * cleared, since the Entity chain already places it.
 *
 * The clone stays *visible* and its materials are the thing switched off:
 * Rapier skips invisible objects, so hiding the object would hide the
 * collision with it.
 */
function renderModelNodeColliderGeometry(
  entity: SceneEntity,
  collider: MeshColliderComponent,
  context: CompileContext,
): string | null {
  const modelNode = colliderModelNode(entity);
  if (!modelNode) return null;
  // Collider用の軽量Modelで差し替えてあるなら、そちらのModelを使う。軽量化したModelは
  // Nodeが1つだけなので、選ぶのは常に先頭。描画Meshには触らない。
  const collision = collider.collisionModelAssetId
    ? context.assets.assets[collider.collisionModelAssetId]
    : undefined;
  const collisionModel = collision?.kind === "model" ? collision : undefined;
  const sourceNodeIndex = collisionModel ? 0 : modelNode.sourceNodeIndex;
  const model = collisionModel ?? context.assets.assets[modelNode.modelAssetId];
  if (model?.kind !== "model") return null;
  context.referencedAssetIds.add(model.id);
  const runtimeUrl = context.assetRuntimeUrls.get(model.id);
  if (!runtimeUrl) {
    addDiagnostic(context, {
      severity: "warning",
      code: "model-node-collider-source-unsupported",
      message:
        "Mesh Colliderの3Dモデルノードが参照するモデルファイルを公開データへ含められません",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: collider.id,
      assetId: model.id,
    });
    return null;
  }

  const urlConstant = registerAssetUrl(model, runtimeUrl, context);
  const componentName = generatedIdentifier(
    "CompiledModelNodeCollider",
    `${model.id}:${sourceNodeIndex}`,
  );
  context.fiberImports.add("useLoader");
  context.extraImports.add(
    'import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";',
  );
  context.reactValueImports.add("useMemo");
  context.threeTypeImports.add("Material");
  context.extraImports.add(
    'import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";',
  );
  const usesDraco = modelRequiresDracoDecoder(model);
  if (usesDraco) {
    registerCompiledDracoRuntime(context);
    context.extraImports.add(
      'import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";',
    );
  }
  const source = `const ${componentName}: FC = () => {
${usesDraco ? "  const dracoDecoderPath = useCompiledDracoDecoderPath();\n" : ""}  const modelUrl = useCompiledAssetUrl(${urlConstant});
  const { scene, parser } = useLoader(GLTFLoader, modelUrl, ${registerCompiledGltfLoaderSetup(context, usesDraco)});
  const colliderNode = useMemo(() => {
    const cloned = cloneSkeleton(scene);
    const originals: typeof scene.children = [];
    const copies: typeof scene.children = [];
    scene.traverse((object) => originals.push(object));
    cloned.traverse((object) => copies.push(object));
    originals.forEach((original, index) => {
      const nodeIndex = parser.associations.get(original)?.nodes;
      if (typeof nodeIndex === "number" && copies[index]) {
        copies[index].userData.xriftSourceNodeIndex = nodeIndex;
      }
    });
    const selected = copies.find(
      (object) => object.userData.xriftSourceNodeIndex === ${sourceNodeIndex},
    );
    if (!selected) return null;
    for (const child of [...selected.children]) {
      if (typeof child.userData.xriftSourceNodeIndex === "number") selected.remove(child);
    }
    selected.removeFromParent();
    selected.position.set(0, 0, 0);
    selected.quaternion.identity();
    selected.scale.set(1, 1, 1);
    const hide = (material: Material): Material => {
      const copy = material.clone();
      copy.visible = false;
      return copy;
    };
    selected.traverse((object) => {
      const mesh = object as typeof object & {
        isMesh?: boolean;
        material?: Material | Material[];
      };
      if (!mesh.isMesh || !mesh.material) return;
      mesh.material = Array.isArray(mesh.material)
        ? mesh.material.map(hide)
        : hide(mesh.material);
    });
    return selected;
  }, [scene, parser]);
  if (!colliderNode) return null;
  return <primitive object={colliderNode} />;
};`;
  context.supportDeclarations.set(`model-node-collider:${componentName}`, source);
  return `<${componentName} />`;
}

function renderColliderBody(
  entity: SceneEntity,
  colliders: readonly ColliderComponent[],
  children: string,
  context: CompileContext,
): string {
  if (colliders.length === 0) return children;
  const bakedCollider = colliders.find((c) => c.shape === "mesh" && c.collisionModelAssetId);
  if (bakedCollider && colliderModelNode(entity)) {
    const body = createRigidBodyComponent(bakedCollider.id + "-body", bakedCollider);
    return renderOwnedRigidBody(entity, body, renderOwnedColliderContent(entity, colliders, children, body.bodyType, "none", context), context);
  }

  const boxes: BoxColliderComponent[] = [];
  const meshes: MeshColliderComponent[] = [];
  for (const collider of colliders) {
    if (!isColliderSurfaceValid(collider)) {
      addDiagnostic(context, {
        ...componentDiagnostic(
          entity,
          collider.id,
          "collider-surface-invalid",
          "Colliderのfrictionは0以上、restitutionは0から1で指定してください",
        ),
        sceneId: context.scene.sceneId,
        fieldPath: "friction/restitution",
      });
      continue;
    }
    if (collider.shape === "box") {
      if (
        !isFiniteVector(collider.center) ||
        !isPositiveVector(collider.halfExtents)
      ) {
        addDiagnostic(context, {
          ...componentDiagnostic(
            entity,
            collider.id,
            "box-collider-bounds-invalid",
            "Box ColliderのCenterとHalf Extentsが不正です",
          ),
          sceneId: context.scene.sceneId,
          fieldPath: "center/halfExtents",
        });
        continue;
      }
      boxes.push(collider);
    } else {
      meshes.push(collider);
    }
  }

  const meshCollider = meshes[0];
  let nodeColliderGeometry: string | null = null;
  if (meshCollider && !entityHasColliderMesh(entity)) {
    nodeColliderGeometry = renderModelNodeColliderGeometry(
      entity,
      meshCollider,
      context,
    );
    if (!nodeColliderGeometry) {
      addDiagnostic(context, {
        severity: "warning",
        code: "mesh-collider-without-local-mesh",
        message: "Mesh ColliderのEntityにMesh Rendererがありません",
        sceneId: context.scene.sceneId,
        entityId: entity.id,
        componentId: meshCollider.id,
      });
    }
  }
  if (boxes.length === 0 && !meshCollider) return children;

  context.rapierImports.add("RigidBody");
  if (boxes.length > 0) context.rapierImports.add("CuboidCollider");
  const primaryCollider = meshCollider ?? boxes[0]!;
  const bodyType = primaryCollider.bodyType ?? "fixed";
  if (
    meshCollider &&
    bodyType !== "fixed" &&
    meshCollider.meshMode === "trimesh"
  ) {
    addDiagnostic(context, {
      severity: "warning",
      code: "dynamic-trimesh-collider-converted-to-hull",
      message:
        "Dynamic/KinematicのTrimesh ColliderはRapier互換のConvex Hullとして出力します",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: meshCollider.id,
    });
  }
  const rigidBodySettings = [
    `type=${JSON.stringify(bodyType)}`,
    `gravityScale={${formatNumber(primaryCollider.gravityScale ?? 1)}}`,
    `linearDamping={${formatNumber(primaryCollider.linearDamping ?? 0)}}`,
    `angularDamping={${formatNumber(primaryCollider.angularDamping ?? 0)}}`,
    `canSleep={${primaryCollider.canSleep ?? true}}`,
    `ccd={${primaryCollider.ccd ?? false}}`,
    `lockTranslations={${primaryCollider.lockTranslations ?? false}}`,
    `lockRotations={${primaryCollider.lockRotations ?? false}}`,
  ];
  const rigidBodyProps = [
    ...rigidBodySettings, "colliders={false}", "userData={{ xriftRigidBodyBoundary: true }}",
    `sensor={${primaryCollider.isTrigger}}`,
    `friction={${formatNumber(primaryCollider.friction)}}`,
    `restitution={${formatNumber(primaryCollider.restitution)}}`,
  ];
  let visualContent = [nodeColliderGeometry, children].filter(Boolean).join("\n");
  if (meshCollider && visualContent) {
    includeReactiveMeshColliders(context);
    const type = meshCollider.meshMode === "convex" || bodyType !== "fixed" ? "hull" : "trimesh";
    visualContent = `<XRiftStudioMeshColliders type=${JSON.stringify(type)} sensor={${meshCollider.isTrigger}} friction={${formatNumber(meshCollider.friction)}} restitution={${formatNumber(meshCollider.restitution)}}>\n${indent(visualContent, 1)}\n</XRiftStudioMeshColliders>`;
  }
  const content = [
    visualContent,
    ...boxes.map((collider) =>
      `<CuboidCollider args={${vectorProp(collider.halfExtents)}} position={${vectorProp(collider.center)}} sensor={${collider.isTrigger}} friction={${formatNumber(collider.friction)}} restitution={${formatNumber(collider.restitution)}} />`),
  ].filter(Boolean).join("\n");
  return `<RigidBody ${rigidBodyProps.join(" ")}>\n${indent(content, 1)}\n</RigidBody>`;
}

function isColliderSurfaceValid(collider: ColliderComponent): boolean {
  return (
    Number.isFinite(collider.friction) &&
    collider.friction >= 0 &&
    Number.isFinite(collider.restitution) &&
    collider.restitution >= 0 &&
    collider.restitution <= 1
  );
}

function isFiniteVector(value: Vec3): boolean {
  return value.every((entry) => Number.isFinite(entry));
}

function isPositiveVector(value: Vec3): boolean {
  return isFiniteVector(value) && value.every((entry) => entry > 0);
}

function renderMesh(
  entity: SceneEntity,
  mesh: MeshComponent,
  context: CompileContext,
): string | null {
  const geometry = resolveMeshGeometry(mesh, context);
  if (!geometry) return null;
  if (geometry.kind === "model") {
    return renderModelMesh(entity, mesh, geometry.asset, context);
  }
  const material = resolveMeshMaterial(mesh, context);
  const materialJsx = material
    ? renderMaterial(entity, mesh, material, context)
    : '<meshStandardMaterial color="#ff00ff" />';
  const terrainConstant =
    geometry.kind === "terrain"
      ? registerTerrainDataConstant(geometry.terrain, context)
      : null;
  const extrudeConstant =
    geometry.kind === "extrude"
      ? registerExtrudeDataConstant(geometry.extrude, context)
      : null;
  const geometryJsxContent = terrainConstant
    ? renderTerrainGeometry(terrainConstant, context)
    : extrudeConstant
      ? renderExtrudeGeometry(extrudeConstant, context)
      : geometry.kind === "primitive"
        ? geometryJsx(geometry.primitive, context, geometry.cylinder)
        : "";
  const grassJsx =
    geometry.kind === "terrain" && terrainConstant
      ? renderTerrainGrassLayers(entity, geometry.terrain, terrainConstant, context)
      : "";
  return renderMeshRenderOrder(
    renderMeshMaxDistance(
      `<mesh castShadow={${mesh.castShadow}} receiveShadow={${mesh.receiveShadow}}>\n  ${geometryJsxContent}\n  ${materialJsx}\n</mesh>${grassJsx}`,
      mesh.maxDistance,
      context,
    ),
    mesh.renderOrder,
    context,
  );
}

function renderMeshMaxDistance(
  content: string,
  maxDistance: number | undefined,
  context: CompileContext,
): string {
  if (maxDistance === undefined) return content;
  context.reactTypeImports.add("ReactNode");
  context.reactValueImports.add("useRef");
  context.fiberImports.add("useFrame");
  context.threeTypeImports.add("Group");
  context.threeValueImports.add("Vector3");
  context.supportDeclarations.set(
    "render:max-distance",
    `type XriftMeshMaxDistanceProps = { maxDistance: number; children: ReactNode };

const XriftMeshMaxDistance: FC<XriftMeshMaxDistanceProps> = ({ maxDistance, children }) => {
  const ref = useRef<Group>(null);
  const worldPosition = useRef(new Vector3());
  const cameraWorldPosition = useRef(new Vector3());
  useFrame(({ camera }) => {
    const target = ref.current;
    if (!target) return;
    target.getWorldPosition(worldPosition.current);
    camera.getWorldPosition(cameraWorldPosition.current);
    target.visible = cameraWorldPosition.current.distanceTo(worldPosition.current) <= maxDistance;
  });
  return <group ref={ref}>{children}</group>;
};`,
  );
  return `<XriftMeshMaxDistance maxDistance={${formatNumber(maxDistance)}}>${content}</XriftMeshMaxDistance>`;
}

/**
 * Wraps a Mesh in the explicit draw order the author gave it.
 *
 * three reads `renderOrder` per object, so it has to reach the children rather
 * than sit on the wrapper alone — the editor traverses for the same reason, and
 * the two have to agree or a transparent surface sorts one way while authoring
 * and another once published.
 */
function renderMeshRenderOrder(
  content: string,
  renderOrder: number | undefined,
  context: CompileContext,
): string {
  if (renderOrder === undefined || renderOrder === 0) return content;
  context.reactTypeImports.add("ReactNode");
  context.reactValueImports.add("useEffect");
  context.reactValueImports.add("useRef");
  context.threeTypeImports.add("Group");
  context.supportDeclarations.set(
    "render:render-order",
    `type XriftMeshRenderOrderProps = { renderOrder: number; children: ReactNode };

const XriftMeshRenderOrder: FC<XriftMeshRenderOrderProps> = ({ renderOrder, children }) => {
  const ref = useRef<Group>(null);
  useEffect(() => {
    const target = ref.current;
    if (!target) return;
    target.renderOrder = renderOrder;
    target.traverse((object) => {
      object.renderOrder = renderOrder;
    });
  }, [children, renderOrder]);
  return <group ref={ref}>{children}</group>;
};`,
  );
  return `<XriftMeshRenderOrder renderOrder={${formatNumber(renderOrder)}}>${content}</XriftMeshRenderOrder>`;
}

type ResolvedMeshGeometry =
  | { kind: "primitive"; primitive: PrimitiveGeometry; cylinder?: XriftCylinderGeometryOptions }
  | { kind: "terrain"; terrain: TerrainGeometry }
  | { kind: "extrude"; extrude: ExtrudeGeometryData }
  | { kind: "model"; asset: ModelAsset };

function resolveCylinderOptionsForCompile(
  primitive: PrimitiveGeometry,
  mesh: MeshComponent,
  context: CompileContext,
): XriftCylinderGeometryOptions | undefined {
  if (primitive !== "cylinder" || mesh.cylinder === undefined) return undefined;
  const error = validateXriftCylinderGeometryOptions(mesh.cylinder);
  if (error) {
    addDiagnostic(context, {
      severity: "blocking",
      code: "cylinder-geometry-invalid",
      message: error,
      sceneId: context.scene.sceneId,
      componentId: mesh.id,
      fieldPath: "cylinder",
    });
    return undefined;
  }
  return normalizeXriftCylinderGeometryOptions(mesh.cylinder);
}

function resolveMeshGeometry(
  mesh: MeshComponent,
  context: CompileContext,
): ResolvedMeshGeometry | undefined {
  if (mesh.geometry?.kind === "terrain") {
    return { kind: "terrain", terrain: mesh.geometry.terrain };
  }
  if (mesh.geometry?.kind === "extrude") {
    const error = validateXriftExtrudeProfile(mesh.geometry.extrude);
    if (error) {
      addDiagnostic(context, { severity: "blocking", code: "extrude-profile-invalid", message: error, sceneId: context.scene.sceneId, componentId: mesh.id, fieldPath: "geometry.extrude" });
      return undefined;
    }
    return { kind: "extrude", extrude: mesh.geometry.extrude };
  }
  if (mesh.geometry?.kind === "builtin-primitive") {
    const cylinder = resolveCylinderOptionsForCompile(mesh.geometry.primitive, mesh, context);
    return { kind: "primitive", primitive: mesh.geometry.primitive, ...(cylinder ? { cylinder } : {}) };
  }
  const geometryAssetId =
    mesh.geometry?.kind === "asset" ? mesh.geometry.assetId : mesh.geometryAssetId;
  const catalog = getBuiltinPrimitiveCreation(geometryAssetId);
  if (catalog) {
    const cylinder = resolveCylinderOptionsForCompile(catalog.primitive, mesh, context);
    return { kind: "primitive", primitive: catalog.primitive, ...(cylinder ? { cylinder } : {}) };
  }
  const asset = getGeometryAsset(context.assets, geometryAssetId);
  context.referencedAssetIds.add(geometryAssetId);
  if (!asset) {
    addDiagnostic(context, {
      severity: "blocking",
      code: "geometry-asset-missing",
      message: "メッシュの形状データが見つかりません",
      sceneId: context.scene.sceneId,
      componentId: mesh.id,
      assetId: geometryAssetId,
      fieldPath: "geometryAssetId",
    });
    return undefined;
  }
  if (asset.kind === "model") {
    return { kind: "model", asset };
  }
  const cylinder = resolveCylinderOptionsForCompile(asset.primitive, mesh, context);
  return { kind: "primitive", primitive: asset.primitive, ...(cylinder ? { cylinder } : {}) };
}

/**
 * The terrain payload is shared between the surface mesh and the grass, and a
 * height field is sixteen thousand numbers: serializing it once per consumer
 * would double the world for every planted Terrain.
 */
function registerTerrainDataConstant(
  terrain: TerrainGeometry,
  context: CompileContext,
): string {
  const json = JSON.stringify(terrain);
  const name = generatedIdentifier(
    "XRIFT_TERRAIN_DATA",
    sha256Utf8(json).slice(0, 16),
  );
  registerTerrainDataTypes(context);
  context.supportDeclarations.set(
    `terrain-data:${name}`,
    `const ${name}: XriftTerrainGeometryData = ${json};`,
  );
  return name;
}

function registerExtrudeDataConstant(
  extrude: ExtrudeGeometryData,
  context: CompileContext,
): string {
  const json = JSON.stringify(extrude);
  const name = generatedIdentifier(
    "XRIFT_EXTRUDE_DATA",
    sha256Utf8(json).slice(0, 16),
  );
  context.supportDeclarations.set(
    "extrude:data-types",
    `type XriftExtrudeGeometryData = {
  points: [number, number][];
  depth: number;
};`,
  );
  context.supportDeclarations.set(
    `extrude-data:${name}`,
    `const ${name}: XriftExtrudeGeometryData = ${json};`,
  );
  return name;
}

function renderExtrudeGeometry(
  extrudeConstant: string,
  context: CompileContext,
): string {
  context.extraImports.add('import { XriftExtrudeGeometry } from "./xrift-studio/primitive-geometry";');
  includePrimitiveGeometry(context);
  return `<XriftExtrudeGeometry points={${extrudeConstant}.points} depth={${extrudeConstant}.depth} />`;
}

function registerTerrainDataTypes(context: CompileContext): void {
  context.supportDeclarations.set(
    "terrain:data-types",
    `type XriftTerrainGrassLayerData = {
  id: string;
  typeId: string;
  density: number;
  heightRange: readonly number[];
  slopeLimitDegrees: number;
  seed: number;
  appearance?: {
    baseColor?: string;
    tipColor?: string;
    colorVariation?: number;
    heightScale?: number;
    widthScale?: number;
    fill?: number;
  };
  mask?: readonly number[];
};

type XriftTerrainGeometryData = {
  width: number;
  depth: number;
  resolution: number;
  heights: readonly number[];
  holes?: readonly boolean[];
  grass?: readonly XriftTerrainGrassLayerData[];
};`,
  );
}

function renderTerrainGeometry(
  terrainConstant: string,
  context: CompileContext,
): string {
  context.reactValueImports.add("useEffect");
  context.reactValueImports.add("useMemo");
  context.threeValueImports.add("BufferGeometry");
  context.threeValueImports.add("Float32BufferAttribute");
  context.supportDeclarations.set(
    "terrain:geometry",
    `

function XriftTerrainGeometry({ terrain }: { terrain: XriftTerrainGeometryData }) {
  const geometry = useMemo(() => {
    const resolution = Math.max(2, Math.floor(terrain.resolution));
    const positions = new Float32Array(resolution * resolution * 3);
    const indices: number[] = [];
    const xStep = terrain.width / (resolution - 1);
    const zStep = terrain.depth / (resolution - 1);
    for (let z = 0; z < resolution; z += 1) {
      for (let x = 0; x < resolution; x += 1) {
        const vertex = z * resolution + x;
        const offset = vertex * 3;
        positions[offset] = x * xStep - terrain.width / 2;
        positions[offset + 1] = terrain.heights[vertex] ?? 0;
        positions[offset + 2] = z * zStep - terrain.depth / 2;
      }
    }
    for (let z = 0; z < resolution - 1; z += 1) {
      for (let x = 0; x < resolution - 1; x += 1) {
        const cell = z * (resolution - 1) + x;
        if (terrain.holes?.[cell]) continue;
        const topLeft = z * resolution + x;
        const topRight = topLeft + 1;
        const bottomLeft = topLeft + resolution;
        const bottomRight = bottomLeft + 1;
        indices.push(topLeft, bottomLeft, topRight, topRight, bottomLeft, bottomRight);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }, [terrain]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <primitive object={geometry} attach="geometry" />;
}`,
  );
  return `<XriftTerrainGeometry terrain={${terrainConstant}} />`;
}

/**
 * Emits a Terrain's grass into the world.
 *
 * Only the rules travel — the blades are regenerated at runtime by the same
 * placement algorithm the editor uses, embedded as source so the world owes
 * nothing to Studio. The wind is resolved at compile time through the shared
 * wind contract, so published grass moves with the same air as everything
 * else in the scene.
 */
function renderTerrainGrassLayers(
  entity: SceneEntity,
  terrain: TerrainGeometry,
  terrainConstant: string,
  context: CompileContext,
): string {
  const layers = terrain.grass ?? [];
  if (layers.length === 0) return "";
  const entityWind = entity.components.find(
    (component): component is Extract<typeof component, { type: "vegetation-wind" }> =>
      component.type === "vegetation-wind",
  );
  // Grass shades from the same key light the ground does, resolved once at
  // compile time through the lighting contract.
  const grassLighting = resolveSceneLighting(
    context.scene,
    resolveSceneSettings(context.scene.settings).ambient,
  );
  const wind = resolveSceneWind(
    resolveSceneSettings(context.scene.settings).vegetation,
    entityWind,
  );

  const jsx: string[] = [];
  for (let index = 0; index < layers.length; index += 1) {
    const layer = layers[index];
    const type = getTerrainGrassType(layer.typeId);
    if (!type) {
      addDiagnostic(context, {
        severity: "warning",
        code: "terrain-grass-type-unknown",
        message: `草の種類「${layer.typeId}」が不明のため、この層は出力しません`,
        sceneId: context.scene.sceneId,
        entityId: entity.id,
      });
      continue;
    }
    // The layer's own colour and size win over the type's, resolved by the same
    // function the viewport uses, so a field an author tuned in Studio cannot
    // arrive in the published world wearing the catalog's colours instead.
    const appearance = resolveTerrainGrassAppearance(type, layer.appearance);
    const clump = terrainGrassClump(layer.typeId);
    jsx.push(
      `<XRiftStudioTerrainGrass terrain={${terrainConstant}} layerIndex={${index}} type={${JSON.stringify(
        {
          height: appearance.height,
          width: appearance.width,
          cards: type.cards,
          segments: type.segments,
          curve: type.curve,
          cullDistance: type.cullDistance,
          sway: type.sway,
          translucency: type.translucency,
          colorVariation: appearance.colorVariation,
          fill: appearance.fill,
          baseColor: appearance.baseColor,
          tipColor: appearance.tipColor,
          clumpSize: clump.size,
          clumpRadius: clump.radius,
        },
      )}} wind={{ direction: [${formatNumber(wind.direction[0])}, ${formatNumber(
        wind.direction[1],
      )}], speed: ${formatNumber(wind.speed)}, turbulence: ${formatNumber(
        wind.turbulence,
      )} }} lighting={${JSON.stringify(grassLighting)}} />`,
    );
  }
  if (jsx.length === 0) return "";

  context.reactValueImports.add("useEffect");
  context.reactValueImports.add("useMemo");
  context.reactValueImports.add("useRef");
  context.fiberImports.add("useFrame");
  [
    "BufferGeometry",
    "Float32BufferAttribute",
    "Matrix4",
    "Vector3",
    "Vector2",
    "Color",
    "ShaderMaterial",
    "DoubleSide",
  ].forEach((name) => context.threeValueImports.add(name));
  context.threeTypeImports.add("InstancedMesh");
  context.supportDeclarations.set(
    "terrain:grass",
    `${terrainGrassRuntimeSource({ typed: true })}

const XRIFT_TERRAIN_GRASS_VERTEX_SHADER = ${JSON.stringify(TERRAIN_GRASS_VERTEX_SHADER)};
const XRIFT_TERRAIN_GRASS_FRAGMENT_SHADER = ${JSON.stringify(TERRAIN_GRASS_FRAGMENT_SHADER)};

type XRiftStudioTerrainGrassTypeProps = {
  height: number;
  width: number;
  cards: number;
  segments: number;
  curve: number;
  cullDistance: number;
  sway: number;
  translucency: number;
  colorVariation: number;
  fill: number;
  baseColor: string;
  tipColor: string;
  clumpSize: number;
  clumpRadius: number;
};

const XRiftStudioTerrainGrass: FC<{
  terrain: XriftTerrainGeometryData;
  layerIndex: number;
  type: XRiftStudioTerrainGrassTypeProps;
  wind: { direction: [number, number]; speed: number; turbulence: number };
  lighting: {
    sunDirection: [number, number, number];
    sunColor: [number, number, number];
    sunIntensity: number;
    ambientColor: [number, number, number];
    ambientIntensity: number;
  };
}> = ({ terrain, layerIndex, type, wind, lighting }) => {
  const layer = terrain.grass?.[layerIndex];
  const meshRef = useRef<InstancedMesh>(null);
  const placement = useMemo(
    () =>
      layer
        ? xriftTerrainGrassPlace(
            terrain,
            layer,
            ${TERRAIN_GRASS_MAX_INSTANCES},
            type.clumpSize,
            type.clumpRadius,
          )
        : null,
    [layer, terrain, type.clumpSize, type.clumpRadius],
  );
  const geometry = useMemo(() => {
    const buffers = xriftTerrainGrassBladeBuffers(type.cards, type.segments);
    const next = new BufferGeometry();
    next.setAttribute(
      "position",
      new Float32BufferAttribute(new Float32Array(buffers.positions), 3),
    );
    // The card's own facing. A flat strip has no surface to derive a normal
    // from, and the shader needs the facing to turn the blade toward the eye.
    next.setAttribute(
      "normal",
      new Float32BufferAttribute(new Float32Array(buffers.normals), 3),
    );
    next.setAttribute(
      "uv",
      new Float32BufferAttribute(new Float32Array(buffers.uvs), 2),
    );
    next.setIndex(buffers.indices);
    return next;
  }, [type.cards, type.segments]);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: {
          uBaseColor: { value: new Color(type.baseColor) },
          uTipColor: { value: new Color(type.tipColor) },
          uHeight: { value: type.height },
          uWidth: { value: type.width },
          uSway: { value: type.sway },
          uCurve: { value: type.curve },
          uCullDistance: { value: type.cullDistance },
          uTranslucency: { value: type.translucency },
          uColorVariation: { value: type.colorVariation },
          uFill: { value: type.fill },
          uWindDirection: { value: new Vector2(wind.direction[0], wind.direction[1]) },
          uWindSpeed: { value: wind.speed },
          uWindTurbulence: { value: wind.turbulence },
          uSunDirection: { value: new Vector3(...lighting.sunDirection) },
          uSunColor: { value: new Color(...lighting.sunColor) },
          uSunIntensity: { value: lighting.sunIntensity },
          uAmbientColor: { value: new Color(...lighting.ambientColor) },
          uAmbientIntensity: { value: lighting.ambientIntensity },
          uTime: { value: 0 },
        },
        vertexShader: XRIFT_TERRAIN_GRASS_VERTEX_SHADER,
        fragmentShader: XRIFT_TERRAIN_GRASS_FRAGMENT_SHADER,
        side: DoubleSide,
      }),
    // The inline prop objects change identity every render, so the deps are
    // the scalars themselves.
    [
      type.baseColor,
      type.tipColor,
      type.height,
      type.width,
      type.sway,
      type.curve,
      type.cullDistance,
      type.translucency,
      type.colorVariation,
      type.fill,
      wind.direction[0],
      wind.direction[1],
      wind.speed,
      wind.turbulence,
    ],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || !placement) return;
    const matrix = new Matrix4();
    const scale = new Vector3();
    for (let index = 0; index < placement.placed; index += 1) {
      const s = placement.scales[index] ?? 1;
      matrix.makeRotationY(placement.rotations[index] ?? 0);
      matrix.scale(scale.set(s, s, s));
      matrix.setPosition(
        placement.positions[index * 3] ?? 0,
        placement.positions[index * 3 + 1] ?? 0,
        placement.positions[index * 3 + 2] ?? 0,
      );
      mesh.setMatrixAt(index, matrix);
    }
    mesh.count = placement.placed;
    mesh.instanceMatrix.needsUpdate = true;
  }, [placement]);
  useFrame((state) => {
    const uniform = material.uniforms.uTime;
    if (uniform) uniform.value = state.clock.getElapsedTime();
  });
  if (!placement || placement.placed === 0) return null;
  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, placement.placed]}
      userData={{ xriftColliderExclude: true }}
      frustumCulled={false}
    />
  );
};`,
  );
  return jsx.join("");
}

type ModelMaterialOverride = {
  slot: MaterialSlotDefinition;
  material: MaterialAsset;
  sourceNodeIndex?: number;
};

function renderModelMesh(
  entity: SceneEntity,
  mesh: MeshComponent,
  model: ModelAsset,
  context: CompileContext,
): string | null {
  context.referencedAssetIds.add(model.id);
  const runtimeUrl = context.assetRuntimeUrls.get(model.id);
  if (!runtimeUrl) {
    addDiagnostic(context, {
      severity: "blocking",
      code: "model-source-unsupported",
      message: "3Dモデルはプロジェクト内のGLB / glTF / OBJ / VRMファイルである必要があります",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: mesh.id,
      assetId: model.id,
      fieldPath: "source.relativePath",
    });
    return null;
  }

  const overrides = resolveModelMaterialOverrides(entity, mesh, model, context);
  const urlConstant = registerAssetUrl(model, runtimeUrl, context);
  const componentName = generatedIdentifier("CompiledModel", mesh.id);
  context.dreiImports.add("Clone");
  context.extraImports.add('import { StableModelClone } from "./xrift-studio/stable-model-clone";');
  context.runtimeOverlayFiles.set(
    "src/xrift-studio/stable-model-clone.tsx",
    compilerFile("src/xrift-studio/stable-model-clone.tsx", stableModelCloneSource),
  );
  const sourceExtension =
    model.source.kind === "project"
      ? fileExtension(model.source.relativePath)
      : model.importMetadata?.sourceFormat;
  const isObj = sourceExtension === "obj";
  const isVrm = sourceExtension === "vrm" || model.importMetadata?.sourceFormat === "vrm";
  const isOpenBrush = isOpenBrushModelMetadata(
    model.importMetadata?.openBrush,
  );
  const modelClips = model.importMetadata?.animations ?? [];
  /*
   * The mixer, for the graph to play through.
   *
   * v1 removed the Animation Component: a clip is started by an
   * `animation/start` node, and a Model whose motion is split across dozens of
   * clips is the reason it had to move. So nothing is emitted for a Scene with
   * no graph in it, and everything is emitted for one that has a graph and a
   * Model with clips — the Component is no longer part of the question.
   */
  const animationBridgeable = Boolean(
    !isObj &&
      modelClips.length > 0 &&
      sceneUsesInteractionTriggerRuntime(context.scene, context.assets),
  );
  const animationLoaded = animationBridgeable;
  /*
   * The clips this Entity's own graphs start with the world, emitted rather
   * than left to the graph runtime to push.
   *
   * The runtime is a sibling of this Model and starts as soon as it mounts;
   * this Model suspends on its glTF, so its animation bridge does not exist
   * yet when `event/onStart` fires, and nothing retries. Reading the graph at
   * compile time and starting the clips here makes the published world play
   * what the Editor plays, and leaves the bridge for what only it can do —
   * pausing, seeking and switching while the world runs.
   */
  const graphAnimationCues = animationBridgeable
    ? (entity.components as RegisteredSceneComponent[]).flatMap((component) => {
        if (component.type !== "interaction-trigger" || !component.enabled) {
          return [];
        }
        const asset = context.assets.assets[component.interactivityAssetId];
        return asset?.kind === "interactivity"
          ? getKhrInteractivityOnStartAnimationCues(asset.extension)
          : [];
      })
    : [];
  if (isObj) {
    context.fiberImports.add("useLoader");
    context.extraImports.add(
      'import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";',
    );
  } else if (isOpenBrush) {
    context.fiberImports.add("useLoader");
    context.extraImports.add(
      'import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";',
    );
    // Stock three-icosa cannot build a compilable brush material on its own;
    // the shared loader emitted as an overlay is what the viewport uses too.
    context.extraImports.add(
      'import { createOpenBrushMaterialExtension } from "./xrift-studio/open-brush-runtime";',
    );
    // useLoader caches loader instances by constructor. Registering this plugin
    // on GLTFLoader itself also sends later ordinary models through three-icosa,
    // whose beforeRoot assumes a materials array that valid glTF may omit.
    context.supportDeclarations.set(
      "model-open-brush-loader",
      `class CompiledOpenBrushGLTFLoader extends GLTFLoader {
  constructor() {
    super();
    this.register((parser) => createOpenBrushMaterialExtension(parser, ${JSON.stringify(OPEN_BRUSH_BRUSH_BASE_URL)}));
  }
}`,
    );
  } else if (isVrm) {
    context.fiberImports.add("useLoader");
    context.extraImports.add('import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";');
    context.extraImports.add('import { VRMLoaderPlugin, VRMUtils, type MToonMaterial, type VRM } from "./xrift-studio/three-vrm-readable";');
    context.extraImports.add('import { attachMToonOutlines, removeNativeMToonOutlines } from "./xrift-studio/mtoon-runtime";');
    context.extraImports.add('import { bindVrmSpringBones, prepareVrmSpringBones, type VrmSpringBoneRuntime } from "./xrift-studio/vrm-spring-bone";');
    context.supportDeclarations.set("model-vrm-loader", `class CompiledVRMGLTFLoader extends GLTFLoader {
  constructor() {
    super();
    this.register((parser) => {
      const plugin = new VRMLoaderPlugin(parser);
      plugin.mtoonMaterialPlugin.v0CompatShade = Boolean(parser.json.extensions?.VRM);
      return plugin;
    });
  }
}
const nativeMToonFrames = new WeakMap<import("three").Material, { renderer: object; number: number }>();`);
    context.fiberImports.add("useFrame");
    context.reactValueImports.add("useRef");
    context.reactValueImports.add("useLayoutEffect");
    context.threeTypeImports.add("Group");
  } else {
    context.fiberImports.add("useLoader");
    context.extraImports.add(
      'import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";',
    );
  }
  if (animationLoaded) {
    context.dreiImports.add("useAnimations");
    context.reactValueImports.add("useEffect");
    context.reactValueImports.add("useRef");
    context.threeTypeImports.add("Group");
  }
  if (animationBridgeable) {
    context.fiberImports.add("useFrame");
    context.extraImports.add(
      'import { XRIFT_ANIMATION_RUNTIME_USER_DATA_KEY, createXriftAnimationRuntimeBridge } from "./xrift-studio/animation-runtime";',
    );
    context.extraImports.add(
      'import type { XriftAnimationRuntimeBridge } from "./xrift-studio/animation-runtime";',
    );
    context.extraImports.add(
      'import { createXriftAnimationMixerController } from "./xrift-studio/animation-mixer-runtime";',
    );
  }

  const materialComponents = overrides.map((override) => ({
    ...override,
    componentName: registerMaterialComponent(
      entity,
      mesh,
      override.material,
      context,
    ),
  }));
  const inject = renderModelMaterialInjection(
    materialComponents,
    getGeometryMaterialSlots(model).length === 1,
    context,
    !isObj,
  );
  const needsMaterialIndices = !isObj && overrides.length > 0;
  const sourceNodeIndex =
    mesh.geometry?.kind === "asset"
      ? mesh.geometry.sourceNodeIndex
      : undefined;
  const sourceNodeName =
    mesh.geometry?.kind === "asset"
      ? mesh.geometry.sourceNodeName
      : undefined;
  /*
   * 動かないMeshをMaterialごとにまとめる。
   *
   * 草414・葉315・海藻254のNodeが合わせて6,000三角形しか無いのに、1本ずつ
   * draw callを取る。Nodeを残したまま描画だけ束ねたいので、原本ではなく
   * 読み込んだSceneの側でまとめる。動くNodeとSkinは生成コードが実行時に外す。
   */
  const staticMerge =
    model.importSettings.mergeStaticMeshes === true &&
    sourceNodeIndex === undefined &&
    sourceNodeName === undefined &&
    !isObj
      ? {
          excludedNodeIndices: collectStaticMergeExclusions(
            context.scene,
            entity.id,
            mesh,
          ),
        }
      : undefined;
  const needsParser =
    needsMaterialIndices ||
    sourceNodeIndex !== undefined ||
    // 結合はNodeの目印と、animationが触るNodeを知るためにparserを使う。
    Boolean(staticMerge) ||
    Boolean(mesh.modelPose?.nodes && Object.keys(mesh.modelPose.nodes).length) ||
    mesh.materialBindings.some(
      (binding) => binding.sourceNodeIndex !== undefined,
    );
  const modelScale =
    sourceNodeIndex === undefined &&
    sourceNodeName === undefined &&
    Number.isFinite(model.importSettings.scale)
      ? model.importSettings.scale
      : 1;
  if (staticMerge) {
    context.threeValueImports.add("Matrix4");
    context.threeValueImports.add("Mesh");
    context.threeTypeImports.add("BufferGeometry");
    context.threeTypeImports.add("Material");
    context.threeTypeImports.add("Object3D");
    context.extraImports.add(
      'import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";',
    );
    context.supportDeclarations.set(
      "model-static-merge:runtime",
      modelStaticMergeRuntimeSource({ typed: true }),
    );
  }
  const poseSource = renderCompiledModelPose(mesh, context, staticMerge);
  const vrm0Rotation =
    !isVrm &&
    model.importMetadata?.sourceFormat === "vrm" &&
    model.importMetadata.vrmVersion === "0"
      ? ` rotation={[0, ${formatNumber(Math.PI)}, 0]}`
      : "";
  const usesDraco = !isObj && modelRequiresDracoDecoder(model);
  if (usesDraco) {
    registerCompiledDracoRuntime(context);
    context.extraImports.add(
      'import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";',
    );
  }
  const dracoBinding = usesDraco
    ? "  const dracoDecoderPath = useCompiledDracoDecoderPath();\n"
    : "";
  const gltfLoaderSetup = isObj
    ? ""
    : registerCompiledGltfLoaderSetup(context, usesDraco);
  const loaderSource =
    dracoBinding +
    (isObj
      ? "const scene = useLoader(OBJLoader, modelUrl);"
      : isOpenBrush
        ? `const { scene${needsParser ? ", parser" : ""}${animationLoaded ? ", animations" : ""} } = useLoader(CompiledOpenBrushGLTFLoader, modelUrl, ${gltfLoaderSetup});`
        : `const { scene${needsParser ? ", parser" : ""}${animationLoaded ? ", animations" : ""}${isVrm ? ", userData: vrmUserData" : ""} } = useLoader(${isVrm ? "CompiledVRMGLTFLoader" : "GLTFLoader"}, modelUrl, ${gltfLoaderSetup});`);
  const vrmSource = isVrm ? `  if (!scene.userData.xriftStudioVrmPrepared) {
    const vrm = vrmUserData.vrm as VRM | undefined;
    if (vrm) {
      VRMUtils.rotateVRM0(vrm);
      vrm.materials?.forEach((material) => (material as MToonMaterial).update?.(0));
    }
    removeNativeMToonOutlines(scene);
    prepareVrmSpringBones(scene, vrmUserData.vrmSpringBoneManager);
    scene.userData.xriftStudioVrmPrepared = true;
  }
  const vrmRoot = useRef<Group>(null);
  useLayoutEffect(() => {
    const root = vrmRoot.current;
    if (!root) return;
    const outlines = attachMToonOutlines(root);
    return () => outlines.dispose();
  }, [scene]);
  useFrame((state, delta) => {
    const renderer = state.gl;
    const frameNumber = renderer.info.render.frame;
    (vrmUserData.vrm as VRM | undefined)?.materials?.forEach((source) => {
      const material = source as MToonMaterial;
      const previous = nativeMToonFrames.get(material);
      if (!material.isMToonMaterial || material.isOutline || (previous?.renderer === renderer && previous.number === frameNumber)) return;
      nativeMToonFrames.set(material, { renderer, number: frameNumber });
      material.update(delta);
    });
  });
` : "";
  const animationBindings = (animationBridgeable ? ["mixer", "clips"] : []).join(", ");
  const graphCuePlans = planInteractivityAnimationCues(graphAnimationCues);
  if (graphCuePlans.length > 0) {
    context.threeValueImports.add("LoopRepeat");
    context.threeValueImports.add("LoopOnce");
  }
  const graphCueSource =
    graphCuePlans.length > 0
      ? `
  useEffect(() => {
    const started = ${JSON.stringify(graphCuePlans)}.flatMap((cue) => {
      const clip = clips[cue.index];
      if (!clip) return [];
      const action = mixer.clipAction(clip);
      action.reset();
      action.clampWhenFinished = !cue.loop;
      action.setLoop(cue.loop ? LoopRepeat : LoopOnce, cue.loop ? Infinity : 1);
      action.timeScale = cue.speed;
      if (cue.startTime > 0) action.time = cue.startTime;
      if (cue.delaySeconds > 0) action.startAt(mixer.time + cue.delaySeconds);
      action.play();
      return [action];
    });
    return () => {
      started.forEach((action) => action.stop());
    };
  }, [clips, mixer]);`
      : "";
  // The same bridge Studio Play attaches, so a graph that starts, pauses or
  // re-times a clip behaves identically in the published world. Nothing plays
  // on its own: what starts a clip is an `animation/start` node.
  const animationBridgeSource = animationBridgeable
    ? `
  const animationBridge = useRef<XriftAnimationRuntimeBridge | null>(null);
  useEffect(() => {
    const root = animationRoot.current;
    if (!root) return;
    const bridge = createXriftAnimationRuntimeBridge({
      componentId: "",
      clipNames: clips.map((clip) => clip.name),
      clipIndex: 0,
      autoplay: false,
      speed: 1,
      loop: false,
    });
    const controller = createXriftAnimationMixerController({
      mixer,
      clips,
      clipIndex: 0,
      loop: false,
      speed: 1,
    });
    const disconnect = bridge.connect(controller);
    root.userData[XRIFT_ANIMATION_RUNTIME_USER_DATA_KEY] = bridge;
    animationBridge.current = bridge;
    return () => {
      disconnect();
      controller.dispose();
      delete root.userData[XRIFT_ANIMATION_RUNTIME_USER_DATA_KEY];
      animationBridge.current = null;
    };
  }, [clips, mixer]);
  useFrame(() => {
    animationBridge.current?.sample();
  });`
    : "";
  const animationSource = animationLoaded
    ? `  const animationRoot = useRef<Group>(null);
  const { ${animationBindings} } = useAnimations(animations, animationRoot);${graphCueSource}${animationBridgeSource}`
    : "";
  // Studio Play binds the same spring bones to the clone it draws. Declared
  // after the clips so each frame's springs follow the animated parents.
  const vrmSpringBoneSource = isVrm
    ? `
  const vrmSpringBones = useRef<VrmSpringBoneRuntime | null>(null);
  useLayoutEffect(() => {
    const root = vrmRoot.current;
    if (!root) return;
    const springBones = bindVrmSpringBones(scene, root);
    vrmSpringBones.current = springBones;
    return () => {
      vrmSpringBones.current = null;
      springBones?.dispose();
    };
  }, [${poseSource.objectName === "scene" ? "scene" : `scene, ${poseSource.objectName}`}]);
  useFrame((_, delta) => {
    vrmSpringBones.current?.update(delta);
  });`
    : "";
  // Open Brush brushes read `uniform vec4 u_time` for their motion, and the
  // Materials come out of three-icosa already compiled, so no Material
  // component drives them. Walk the loaded strokes each frame instead, using
  // the same Unity-style `_Time` vector the brushes were authored against.
  const usesBrushTime = isOpenBrush || overrides.some(
    ({ material }) => material.shader?.kind === "openbrush",
  );
  if (usesBrushTime) {
    context.reactValueImports.add("useRef");
    context.fiberImports.add("useFrame");
    context.threeTypeImports.add("Group");
    context.threeTypeImports.add("Mesh");
    context.threeTypeImports.add("ShaderMaterial");
  }
  const brushTimeSource = usesBrushTime
    ? `  const brushTimeRoot = useRef<Group>(null);
  useFrame(({ clock }) => {
    const root = brushTimeRoot.current;
    if (!root) return;
    const elapsed = clock.getElapsedTime();
    root.traverse((object) => {
      const attached = (object as Mesh).material;
      if (!attached) return;
      for (const material of Array.isArray(attached) ? attached : [attached]) {
        const uniform = (material as ShaderMaterial).uniforms?.u_time;
        if (!uniform) continue;
        const value = uniform.value;
        if (value && typeof value === "object" && "set" in value) {
          value.set(elapsed / 20, elapsed, elapsed * 2, elapsed * 3);
        } else {
          uniform.value = [elapsed / 20, elapsed, elapsed * 2, elapsed * 3];
        }
      }
    });
  });
`
    : "";
  const clonedModel = `<group${animationLoaded ? " ref={animationRoot}" : ""} scale={${formatNumber(modelScale)}}${vrm0Rotation}>
      <StableModelClone
        object={${poseSource.objectName}}
        fallback={Clone}
        castShadow={${mesh.castShadow}}
        receiveShadow={${mesh.receiveShadow}}${inject}
      />
    </group>`;
  const vrmModel = isVrm ? `<group ref={vrmRoot}>${clonedModel}</group>` : clonedModel;
  const modelContent = usesBrushTime
    ? `<group ref={brushTimeRoot}>
      ${vrmModel}
    </group>`
    : vrmModel;
  const renderedModelContent = renderMeshRenderOrder(
    renderMeshMaxDistance(
      modelContent,
      mesh.maxDistance,
      context,
    ),
    mesh.renderOrder,
    context,
  );
  const source = `const ${componentName}: FC = () => {
  const modelUrl = useCompiledAssetUrl(${urlConstant});
  ${loaderSource}
${vrmSource}
${poseSource.declaration}
${brushTimeSource}${animationSource}${vrmSpringBoneSource}
  return (
    ${renderedModelContent}
  );
};`;
  context.supportDeclarations.set(`model:${componentName}`, source);
  return `<${componentName} />`;
}

function renderCompiledModelPose(
  mesh: MeshComponent,
  context: CompileContext,
  staticMerge?: { excludedNodeIndices: readonly number[] },
): { declaration: string; objectName: string } {
  const pose = mesh.modelPose;
  const sourceNodeIndex =
    mesh.geometry?.kind === "asset"
      ? mesh.geometry.sourceNodeIndex
      : undefined;
  const sourceNodeName =
    mesh.geometry?.kind === "asset"
      ? mesh.geometry.sourceNodeName
      : undefined;
  // 結合はNodeごとの除外を見るので、source node indexの目印が要る。
  const needsSourceNodeTags =
    sourceNodeIndex !== undefined ||
    Boolean(staticMerge) ||
    Boolean(pose?.nodes && Object.keys(pose.nodes).length) ||
    mesh.materialBindings.some(
      (binding) => binding.sourceNodeIndex !== undefined,
    );
  if (
    !needsSourceNodeTags &&
    sourceNodeName === undefined &&
    (!pose ||
      (Object.keys(pose.bones).length === 0 &&
        Object.keys(pose.morphTargets).length === 0))
  ) {
    return { declaration: "", objectName: "scene" };
  }
  context.reactValueImports.add("useMemo");
  context.extraImports.add(
    'import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";',
  );
  const boneRotations = JSON.stringify(pose?.bones ?? {});
  const morphTargets = JSON.stringify(pose?.morphTargets ?? {});
  const nodeTransforms = JSON.stringify(pose?.nodes ?? {});
  const collectSourceNodes = needsSourceNodeTags || sourceNodeName !== undefined;
  if (collectSourceNodes) context.threeTypeImports.add("Object3D");
  // Expanded Model nodes are separate Entities. Clone the selected subtree,
  // as Play does, instead of cloning the entire GLB once for every node.
  // A skinned subtree still needs the whole scene to remap its skeleton.
  const sourceRoot = sourceNodeIndex !== undefined || sourceNodeName !== undefined
    ? `    const sourceNodes: Object3D[] = [];
    scene.traverse((object) => sourceNodes.push(object));
    const sourceRoot = sourceNodes.find((object) =>
      ${sourceNodeIndex !== undefined
        ? `parser.associations.get(object)?.nodes === ${sourceNodeIndex}`
        : `object.name === ${JSON.stringify(sourceNodeName)}`},
    );
    let hasSkinnedMesh = false;
    sourceRoot?.traverse((object) => {
      if ((object as Object3D & { isSkinnedMesh?: boolean }).isSkinnedMesh) hasSkinnedMesh = true;
    });
    const cloneRoot: Object3D = sourceRoot && !hasSkinnedMesh ? sourceRoot : scene;
`
    : "    const cloneRoot = scene;\n";
  const tagSourceNodes = collectSourceNodes
    ? `    const originals: Object3D[] = [];
    const copies: Object3D[] = [];
    cloneRoot.traverse((object) => originals.push(object));
    cloned.traverse((object) => copies.push(object));
${needsSourceNodeTags ? `    originals.forEach((original, index) => {
      const nodeIndex = parser.associations.get(original)?.nodes;
      if (typeof nodeIndex === "number" && copies[index]) {
        copies[index].userData.xriftSourceNodeIndex = nodeIndex;
      }
    });
` : ""}`
    : "";
  const selectSourceNode = sourceNodeIndex !== undefined
    ? `    let selected = copies.find(
      (object) => object.userData.xriftSourceNodeIndex === ${sourceNodeIndex},
    );
    if (selected) {
      for (const child of [...selected.children]) {
        if (typeof child.userData.xriftSourceNodeIndex === "number") selected.remove(child);
      }
      selected.removeFromParent();
      selected.position.set(0, 0, 0);
      selected.quaternion.identity();
      selected.scale.set(1, 1, 1);
    } else {
      cloned.clear();
      selected = cloned;
    }
`
    : sourceNodeName
      ? `    let selected = copies.find(
      (object) => object.name === ${JSON.stringify(sourceNodeName)},
    );
    if (selected) {
      selected.removeFromParent();
      selected.position.set(0, 0, 0);
      selected.quaternion.identity();
      selected.scale.set(1, 1, 1);
    } else {
      cloned.clear();
      selected = cloned;
    }
`
      : "";
  return {
    objectName: "compiledScene",
    declaration: `  const compiledScene = useMemo(() => {
${sourceRoot}    const cloned = cloneSkeleton(cloneRoot);
${tagSourceNodes}${selectSourceNode}    const output = ${sourceNodeIndex === undefined && sourceNodeName === undefined ? "cloned" : "selected"};
    const boneRotations = ${boneRotations} as Record<string, [number, number, number]>;
    const morphTargetWeights = ${morphTargets} as Record<string, number>;
    const nodeTransforms = ${nodeTransforms} as Record<string, { position: [number, number, number]; rotation: [number, number, number]; scale: [number, number, number]; visible?: boolean }>;
    output.traverse((object) => {
      const sourceNodeIndex = object.userData.xriftSourceNodeIndex;
      const nodeTransform = typeof sourceNodeIndex === "number"
        ? nodeTransforms[String(sourceNodeIndex)]
        : undefined;
      if (nodeTransform) {
        object.position.set(
          object.position.x + nodeTransform.position[0],
          object.position.y + nodeTransform.position[1],
          object.position.z + nodeTransform.position[2],
        );
        object.rotation.set(
          object.rotation.x + nodeTransform.rotation[0],
          object.rotation.y + nodeTransform.rotation[1],
          object.rotation.z + nodeTransform.rotation[2],
        );
        object.scale.set(
          object.scale.x * nodeTransform.scale[0],
          object.scale.y * nodeTransform.scale[1],
          object.scale.z * nodeTransform.scale[2],
        );
        if (nodeTransform.visible === false) object.visible = false;
      }
      const boneObject = object as typeof object & { isBone?: boolean };
      const rotation = boneObject.isBone ? boneRotations[object.name] : undefined;
      if (rotation) {
        object.rotation.set(
          object.rotation.x + rotation[0],
          object.rotation.y + rotation[1],
          object.rotation.z + rotation[2],
        );
      }
      const meshObject = object as typeof object & {
        morphTargetDictionary?: Record<string, number>;
        morphTargetInfluences?: number[];
      };
      if (!meshObject.morphTargetDictionary || !meshObject.morphTargetInfluences) return;
      Object.entries(morphTargetWeights).forEach(([name, weight]) => {
        const index = meshObject.morphTargetDictionary?.[name];
        if (index !== undefined) meshObject.morphTargetInfluences![index] = weight;
      });
    });
    output.updateMatrixWorld(true);
${
  staticMerge
    ? `    xriftMergeStaticModelMeshes(output, parser.json, ${JSON.stringify(
        staticMerge.excludedNodeIndices,
      )});
`
    : ""
}    return output;
  }, [scene${needsSourceNodeTags ? ", parser" : ""}]);`,
  };
}

function resolveModelMaterialOverrides(
  entity: SceneEntity,
  mesh: MeshComponent,
  model: ModelAsset,
  context: CompileContext,
): ModelMaterialOverride[] {
  const slots = getGeometryMaterialSlots(model);
  const openBrushModel = isOpenBrushModelMetadata(
    model.importMetadata?.openBrush,
  );
  const slotById = new Map(slots.map((slot) => [slot.slot, slot]));
  const bindingBySlot = new Map<string, string>();
  for (const binding of mesh.materialBindings) {
    const bindingKey = `${binding.sourceNodeIndex ?? "global"}:${binding.slot}`;
    if (bindingBySlot.has(bindingKey)) {
      addDiagnostic(context, {
        severity: "blocking",
        code: "model-material-binding-duplicate",
        message: `3Dモデルのマテリアル枠「${binding.slot}」の割り当てが重複しています`,
        sceneId: context.scene.sceneId,
        entityId: entity.id,
        componentId: mesh.id,
        assetId: model.id,
        fieldPath: "materialBindings",
      });
      continue;
    }
    if (!slotById.has(binding.slot)) {
      addDiagnostic(context, {
        severity: "blocking",
        code: "model-material-slot-missing",
        message: `3Dモデルにマテリアル枠「${binding.slot}」がありません`,
        sceneId: context.scene.sceneId,
        entityId: entity.id,
        componentId: mesh.id,
        assetId: model.id,
        fieldPath: "materialBindings",
      });
      continue;
    }
    bindingBySlot.set(bindingKey, binding.materialAssetId);
  }

  const overrides: ModelMaterialOverride[] = [];
  const appendOverride = (
    slot: MaterialSlotDefinition,
    materialAssetId: string | undefined,
    sourceNodeIndex?: number,
  ) => {
    if (!materialAssetId) return;
    context.referencedAssetIds.add(materialAssetId);
    const material = getMaterialAsset(context.assets, materialAssetId);
    if (!material) {
      addDiagnostic(context, {
        severity: "blocking",
        code: "model-material-asset-missing",
        message: `マテリアルが見つかりません: ${materialAssetId}`,
        sceneId: context.scene.sceneId,
        entityId: entity.id,
        componentId: mesh.id,
        assetId: materialAssetId,
        fieldPath: `materialBindings.${slot.slot}`,
      });
      return;
    }
    if (openBrushModel && material.shader?.kind === "openbrush") {
      if (material.shader.sourceMaterialIndex !== slot.sourceMaterialIndex) {
        addDiagnostic(context, {
          severity: "blocking",
          code: "openbrush-material-preset-mismatch",
          message: `Open Brushマテリアル「${material.name}」は元のブラシ枠へ割り当ててください`,
          sceneId: context.scene.sceneId,
          entityId: entity.id,
          componentId: mesh.id,
          assetId: material.id,
          fieldPath: `materialBindings.${slot.slot}`,
        });
      }
      // Identity presets are already reconstructed by the three-icosa loader.
      // Only ordinary XRift Materials become JSX material injections.
      return;
    }
    overrides.push({
      slot,
      material,
      ...(sourceNodeIndex === undefined ? {} : { sourceNodeIndex }),
    });
  };
  for (const slot of slots) {
    const materialAssetId = openBrushModel
      ? bindingBySlot.get(`global:${slot.slot}`)
      : bindingBySlot.get(`global:${slot.slot}`) ?? slot.defaultMaterialAssetId;
    appendOverride(slot, materialAssetId);
  }
  for (const binding of mesh.materialBindings) {
    if (binding.sourceNodeIndex === undefined) continue;
    const slot = slotById.get(binding.slot);
    if (!slot) continue;
    appendOverride(slot, binding.materialAssetId, binding.sourceNodeIndex);
  }

  // glTF names are display labels, not identifiers. Preserve distinct slots
  // automatically for existing projects as well as newly imported models.
  const bySourceKey = new Map<string, string>();
  for (const override of overrides) {
    const sourceKey = `${override.sourceNodeIndex ?? "global"}:${modelMaterialKey(override.slot, model.importMetadata?.sourceFormat !== "obj")}`;
    const previous = bySourceKey.get(sourceKey);
    if (previous && previous !== override.material.id) {
      addDiagnostic(context, {
        severity: "blocking",
        code: "model-material-name-ambiguous",
        message: `同名のglTFマテリアル「${override.slot.name}」へ異なるマテリアルを割り当てられません`,
        sceneId: context.scene.sceneId,
        entityId: entity.id,
        componentId: mesh.id,
        assetId: model.id,
        fieldPath: "materialBindings",
      });
    } else {
      bySourceKey.set(sourceKey, override.material.id);
    }
  }
  return overrides;
}

function modelMaterialKey(
  slot: MaterialSlotDefinition,
  useSourceIndices: boolean,
): string {
  return useSourceIndices && slot.sourceMaterialIndex !== undefined
    ? `index:${slot.sourceMaterialIndex}`
    : `name:${slot.name}`;
}

function renderModelMaterialInjection(
  overrides: ReadonlyArray<
    ModelMaterialOverride & { componentName: string }
  >,
  allowWildcard: boolean,
  context: CompileContext,
  useSourceIndices: boolean,
): string {
  if (overrides.length === 0) return "";
  const globalByName = new Map<
    string,
    ModelMaterialOverride & { componentName: string }
  >();
  const nodeByKey = new Map<
    string,
    ModelMaterialOverride & { componentName: string }
  >();
  overrides.forEach((override) => {
    if (override.sourceNodeIndex === undefined) {
      globalByName.set(modelMaterialKey(override.slot, useSourceIndices), override);
    } else {
      nodeByKey.set(
        `${override.sourceNodeIndex}:${modelMaterialKey(override.slot, useSourceIndices)}`,
        override,
      );
    }
  });
  const wildcard =
    allowWildcard && nodeByKey.size === 0 && globalByName.size === 1
      ? [...globalByName.values()][0]
      : undefined;
  const hasOpenBrushAssignments = overrides.some((override) => override.material.shader?.kind === "openbrush");
  const brushSourceProp = (override: typeof overrides[number]) => {
    const shader = override.material.shader;
    if (shader?.kind !== "openbrush") return "";
    context.threeTypeImports.add("Material");
    if (!useSourceIndices) return " sourceMaterial={material as Material}";
    context.extraImports.add('import { findOpenBrushSourceMaterial } from "./xrift-studio/open-brush-preset-material";');
    return ` sourceMaterial={findOpenBrushSourceMaterial(sourceMaterialIndices, ${shader.sourceMaterialIndex}, material as Material)}`;
  };
  const nodeCases = [...nodeByKey.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(
      ([sourceKey, override]) =>
        `        case ${JSON.stringify(sourceKey)}:\n          return <${override.componentName} key={key} attach={attach} meshName={object.name}${brushSourceProp(override)} />;`,
    )
    .join("\n");
  const globalCases = [...globalByName.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(
      ([sourceName, override]) =>
        `        case ${JSON.stringify(sourceName)}:\n          return <${override.componentName} key={key} attach={attach} meshName={object.name}${brushSourceProp(override)} />;`,
    )
    .join("\n");
  const resolver = wildcard
    ? `      return <${wildcard.componentName} key={key} attach={attach} meshName={object.name}${brushSourceProp(wildcard)} />;`
    : `${nodeCases ? `      if (typeof sourceNodeIndex === "number") {\n        for (const materialKey of materialKeys) {\n          switch (\`\${sourceNodeIndex}:\${materialKey}\`) {\n${nodeCases}\n          }\n        }\n      }\n` : ""}      for (const materialKey of materialKeys) {\n        switch (materialKey) {\n${globalCases}\n        }\n      }\n      return null;`;
  const sourceNodeLookup = nodeCases
    ? `          let sourceNodeObject: typeof object | null = object;
          let sourceNodeIndex: number | undefined;
          while (sourceNodeObject) {
            const candidate = sourceNodeObject.userData?.xriftSourceNodeIndex;
            if (typeof candidate === "number") {
              sourceNodeIndex = candidate;
              break;
            }
            sourceNodeObject = sourceNodeObject.parent;
          }
`
    : "";
  const materialNameLookup = wildcard
    ? ""
    : `            const materialName =
              typeof material === "object" && material !== null && "name" in material
                ? String(material.name)
                : "";
${useSourceIndices ? `            const materialIndex = sourceMaterialIndices.get(material)?.materials;
` : ""}            const materialKeys = ${useSourceIndices ? 'typeof materialIndex === "number" ? [`index:${materialIndex}`, `name:${materialName}`] : ' : ""}[\`name:\${materialName}\`];
`;
  const source = `${useSourceIndices ? `(${wildcard && !hasOpenBrushAssignments ? "_sourceMaterialIndices" : "sourceMaterialIndices"}: ReadonlyMap<unknown, { materials?: number }>) => ` : ""}(object: Object3D) => {
${sourceNodeLookup}
          if (!("material" in object) || object.userData.xriftMToonOutline) return null;
          const renderOverride = (${wildcard && !hasOpenBrushAssignments ? "_material" : "material"}: unknown, attach: string, key: string) => {
${materialNameLookup}
${resolver}
          };
          const sourceMaterial = object.material;
          return Array.isArray(sourceMaterial)
            ? sourceMaterial.map((material, index) =>
                renderOverride(material, \`material-\${index}\`, \`material-\${index}\`),
              )
            : renderOverride(sourceMaterial, "material", "material");
        }`;
  // Expanded model nodes often share hundreds of material slots. Emitting
  // this resolver inside every Clone multiplies the TypeScript/Babel AST by
  // node count, even though the callback captures no per-node state.
  const injection = (name: string) => {
    if (!useSourceIndices) return `\n        inject={${name}}`;
    context.reactValueImports.add("useMemo");
    return `\n        inject={useMemo(() => ${name}(parser.associations), [parser])}`;
  };
  const cachedName = context.materialInjectionNames.get(source);
  if (cachedName) return injection(cachedName);
  const name = `injectModelMaterials_${sha256Utf8(source)}`;
  context.materialInjectionNames.set(source, name);
  context.threeTypeImports.add("Object3D");
  context.supportDeclarations.set(
    `model-material-injection:${name}`,
    `const ${name} = ${source};`,
  );
  return injection(name);
}

function resolveMeshMaterial(
  mesh: MeshComponent,
  context: CompileContext,
): MaterialAsset | undefined {
  const geometryAssetId =
    mesh.geometry?.kind === "asset" ? mesh.geometry.assetId : mesh.geometryAssetId;
  const geometry =
    mesh.geometry?.kind === "terrain" || mesh.geometry?.kind === "extrude"
      ? undefined
      : getGeometryAsset(context.assets, geometryAssetId);
  const slots = geometry ? getGeometryMaterialSlots(geometry) : [];
  const primary =
    mesh.materialBindings.find((binding) => binding.slot === "default") ??
    mesh.materialBindings[0];
  const materialAssetId =
    primary?.materialAssetId ?? slots[0]?.defaultMaterialAssetId;
  if (mesh.materialBindings.length > 1) {
    addDiagnostic(context, {
      severity: "warning",
      code: "primitive-extra-material-slots",
      message: "基本形状メッシュでは先頭のマテリアル枠だけを使用します",
      sceneId: context.scene.sceneId,
      componentId: mesh.id,
      fieldPath: "materialBindings",
    });
  }
  if (!materialAssetId) {
    addDiagnostic(context, {
      severity: "blocking",
      code: "material-binding-missing",
      message: "メッシュにマテリアルが設定されていません",
      sceneId: context.scene.sceneId,
      componentId: mesh.id,
      fieldPath: "materialBindings",
    });
    return undefined;
  }
  context.referencedAssetIds.add(materialAssetId);
  const material = getMaterialAsset(context.assets, materialAssetId);
  if (!material) {
    addDiagnostic(context, {
      severity: "blocking",
      code: "material-asset-missing",
      message: "マテリアルが見つかりません",
      sceneId: context.scene.sceneId,
      componentId: mesh.id,
      assetId: materialAssetId,
      fieldPath: "materialBindings",
    });
  }
  return material;
}

type MaterialShaderModel = "basic" | "standard" | "physical";

const SUPPORTED_COMPILED_MATERIAL_EXTENSIONS = new Set([
  "KHR_materials_anisotropy",
  "KHR_materials_clearcoat",
  "KHR_materials_dispersion",
  "KHR_materials_emissive_strength",
  "KHR_materials_ior",
  "KHR_materials_iridescence",
  "KHR_materials_sheen",
  "KHR_materials_specular",
  "KHR_materials_transmission",
  "KHR_materials_unlit",
  "KHR_materials_volume",
  "VRMC_materials_mtoon",
]);

function getMaterialShaderModel(
  properties: MaterialProperties,
): MaterialShaderModel {
  if (properties.extensions.KHR_materials_unlit !== undefined) return "basic";
  return PHYSICAL_MATERIAL_EXTENSION_NAMES.some(
    (key) => properties.extensions[key] !== undefined,
  )
    ? "physical"
    : "standard";
}

function materialElementName(model: MaterialShaderModel): string {
  switch (model) {
    case "basic":
      return "meshBasicMaterial";
    case "physical":
      return "meshPhysicalMaterial";
    default:
      return "meshStandardMaterial";
  }
}

function renderMaterial(
  entity: SceneEntity,
  mesh: MeshComponent,
  asset: MaterialAsset,
  context: CompileContext,
): string {
  const properties = normalizeMaterialProperties(
    asset.properties as unknown as Parameters<typeof normalizeMaterialProperties>[0],
  );
  if (asset.shader?.kind === "openbrush") {
    return `<${registerMaterialComponent(entity, mesh, asset, context)} />`;
  }
  if (asset.shader?.kind === "classic-r3f") {
    const shaderDiagnostics = validateClassicR3fMaterialShader(asset.shader);
    if (shaderDiagnostics.length > 0) {
      addDiagnostic(context, {
        severity: "blocking",
        code: "custom-shader-invalid",
        message: `カスタムシェーダー「${asset.name}」を検証できません: ${shaderDiagnostics.join("、")}`,
        sceneId: context.scene.sceneId,
        entityId: entity.id,
        componentId: mesh.id,
        assetId: asset.id,
        fieldPath: `material.${asset.id}.shader`,
      });
      return renderMaterial(entity, mesh, { ...asset, shader: undefined }, context);
    }
    const componentName = registerMaterialComponent(
      entity,
      mesh,
      asset,
      context,
    );
    return `<${componentName} />`;
  }
  if (properties.extensions.VRMC_materials_mtoon) {
    const geometry = resolveMeshGeometry(mesh, context);
    const doubleSided = geometry?.kind === "terrain" ||
      (geometry?.kind === "primitive" && geometry.primitive === "plane");
    return `<${registerMaterialComponent(entity, mesh, asset, context)}${doubleSided ? " doubleSided" : ""} />`;
  }
  if (properties.doubleSided) context.usesDoubleSide = true;
  diagnoseMaterialExtensions(entity, mesh, asset, properties, context);
  const materialKind = getMaterialShaderModel(properties);
  if (hasMaterialTextures(properties, materialKind)) {
    const componentName = registerMaterialComponent(
      entity,
      mesh,
      asset,
      context,
      false,
    );
    return `<${componentName} />`;
  }
  return `<${materialElementName(materialKind)} ${renderMaterialProps(properties, materialKind, context).join(" ")} />`;
}

function registerMaterialComponent(
  entity: SceneEntity,
  mesh: MeshComponent,
  asset: MaterialAsset,
  context: CompileContext,
  colorFactorsAreLinear = true,
): string {
  // Model previews apply glTF factors directly in linear space. Primitives
  // retain their authored display colour; keep both paths identical to the
  // viewport even when the same Material is used by both kinds of mesh.
  const materialKey = !asset.shader && !colorFactorsAreLinear
    ? `${asset.id}:display-color`
    : asset.id;
  let componentName = context.materialComponentNames.get(materialKey);
  if (!componentName) {
    componentName = generatedIdentifier("CompiledMaterial", materialKey);
    context.materialComponentNames.set(materialKey, componentName);
  }
  const declarationKey = `material:${componentName}`;
  if (context.supportDeclarations.has(declarationKey)) return componentName;
  if (asset.shader?.kind === "openbrush") {
    return registerOpenBrushMaterialComponent(entity, mesh, asset, componentName, declarationKey, context);
  }
  if (asset.shader?.kind === "classic-r3f") {
    return registerClassicR3fMaterialComponent(
      entity,
      mesh,
      asset,
      componentName,
      declarationKey,
      context,
    );
  }
  if (asset.properties.extensions.VRMC_materials_mtoon) {
    return registerMToonMaterialComponent(entity, mesh, asset, componentName, declarationKey, context);
  }

  const properties = normalizeMaterialProperties(
    asset.properties as unknown as Parameters<typeof normalizeMaterialProperties>[0],
  );
  if (properties.doubleSided) context.usesDoubleSide = true;
  diagnoseMaterialExtensions(entity, mesh, asset, properties, context);
  const materialKind = getMaterialShaderModel(properties);
  context.supportDeclarations.set(
    "material:00-props-type",
    "type CompiledMaterialProps = { attach?: string; meshName?: string; sourceMaterial?: import(\"three\").Material; doubleSided?: boolean };",
  );

  const textureLines: string[] = [];
  const textureProps: string[] = [];
  const pbr = properties.pbrMetallicRoughness;
  addCompiledTexture(
    "baseColorMap",
    "map",
    pbr.baseColorTexture,
    "srgb",
    entity,
    mesh,
    asset,
    context,
    textureLines,
    textureProps,
  );
  addCompiledTexture("opacityMap", "alphaMap", properties.opacityTexture, "linear",
    entity, mesh, asset, context, textureLines, textureProps);
  if (materialKind !== "basic") {
    const metallicRoughnessMap = addCompiledTexture(
      "metallicRoughnessMap",
      "metalnessMap",
      pbr.metallicRoughnessTexture,
      "linear",
      entity,
      mesh,
      asset,
      context,
      textureLines,
      textureProps,
    );
    if (metallicRoughnessMap) {
      textureProps.push("roughnessMap={metallicRoughnessMap}");
    }
    const normalMap = addCompiledTexture(
      "normalMap",
      "normalMap",
      properties.normalTexture,
      "linear",
      entity,
      mesh,
      asset,
      context,
      textureLines,
      textureProps,
    );
    if (normalMap && properties.normalTexture) {
      textureProps.push(
        `normalScale={[${formatNumber(properties.normalTexture.scale)}, ${formatNumber(properties.normalTexture.scale)}]}`,
      );
    }
    const occlusionMap = addCompiledTexture(
      "occlusionMap",
      "aoMap",
      properties.occlusionTexture,
      "linear",
      entity,
      mesh,
      asset,
      context,
      textureLines,
      textureProps,
    );
    if (occlusionMap && properties.occlusionTexture) {
      textureProps.push(
        `aoMapIntensity={${formatNumber(properties.occlusionTexture.strength)}}`,
      );
    }
    addCompiledTexture(
      "emissiveMap",
      "emissiveMap",
      properties.emissiveTexture,
      "srgb",
      entity,
      mesh,
      asset,
      context,
      textureLines,
      textureProps,
    );
  }
  if (materialKind === "physical") {
    addCompiledMaterialExtensionTextures(
      properties,
      entity,
      mesh,
      asset,
      context,
      textureLines,
      textureProps,
    );
  }

  const materialProps = [
    "attach={attach}",
    ...renderMaterialProps(properties, materialKind, context, colorFactorsAreLinear),
    ...textureProps,
  ];
  const source = `const ${componentName}: FC<CompiledMaterialProps> = ({ attach = "material" }) => {
${textureLines.length > 0 ? `${textureLines.map((line) => `  ${line}`).join("\n")}\n` : ""}  return <${materialElementName(materialKind)} ${materialProps.join(" ")} />;
};`;
  context.supportDeclarations.set(declarationKey, source);
  return componentName;
}

function registerMToonMaterialComponent(
  entity: SceneEntity,
  mesh: MeshComponent,
  asset: MaterialAsset,
  componentName: string,
  declarationKey: string,
  context: CompileContext,
): string {
  const properties = normalizeMaterialProperties(asset.properties);
  const mtoon = properties.extensions.VRMC_materials_mtoon!;
  context.extraImports.add(
    'import { XriftMToonMaterial, type MToonSurfaceProperties } from "./xrift-studio/mtoon-material";',
  );
  context.supportDeclarations.set(
    "material:00-props-type",
    "type CompiledMaterialProps = { attach?: string; meshName?: string; sourceMaterial?: import(\"three\").Material; doubleSided?: boolean };",
  );
  const textureLines: string[] = [];
  const textures: string[] = [];
  const addTexture = (name: string, info: MaterialTextureInfo | undefined, colorSpace: "srgb" | "linear") => {
    if (addCompiledTexture(name, name, info, colorSpace, entity, mesh, asset, context, textureLines, [])) {
      textures.push(name);
    }
  };
  addTexture("baseColorMap", properties.pbrMetallicRoughness.baseColorTexture, "srgb");
  addTexture("opacityMap", properties.opacityTexture, "linear");
  addTexture("normalMap", properties.normalTexture, "linear");
  addTexture("emissiveMap", properties.emissiveTexture, "srgb");
  addTexture("shadeMultiplyMap", mtoon.shadeMultiplyTexture, "srgb");
  addTexture("shadingShiftMap", mtoon.shadingShiftTexture, "linear");
  addTexture("matcapMap", mtoon.matcapTexture, "srgb");
  addTexture("rimMultiplyMap", mtoon.rimMultiplyTexture, "srgb");
  addTexture("outlineWidthMultiplyMap", mtoon.outlineWidthMultiplyTexture, "linear");
  addTexture("uvAnimationMaskMap", mtoon.uvAnimationMaskTexture, "linear");
  const propertiesName = generatedIdentifier("MTOON_PROPERTIES", asset.id);
  context.supportDeclarations.set(
    `material-settings:${propertiesName}`,
    `const ${propertiesName} = ${JSON.stringify(properties)} as MToonSurfaceProperties;`,
  );
  context.supportDeclarations.set(
    declarationKey,
    `const ${componentName}: FC<CompiledMaterialProps> = ({ attach = "material", doubleSided }) => {
${textureLines.map((line) => `  ${line}\n`).join("")}  return <XriftMToonMaterial attach={attach} doubleSided={doubleSided} properties={${propertiesName}} textures={{ ${textures.join(", ")} }} />;
};`,
  );
  return componentName;
}

function registerOpenBrushMaterialComponent(
  entity: SceneEntity,
  mesh: MeshComponent,
  asset: MaterialAsset,
  componentName: string,
  declarationKey: string,
  context: CompileContext,
): string {
  const shader = asset.shader;
  if (!shader || shader.kind !== "openbrush") return componentName;
  context.extraImports.add('import { XriftOpenBrushPresetMaterial, XriftOpenBrushModelMaterial, type OpenBrushPresetSettings } from "./xrift-studio/open-brush-preset-material";');
  context.supportDeclarations.set("material:00-props-type", "type CompiledMaterialProps = { attach?: string; meshName?: string; sourceMaterial?: import(\"three\").Material; doubleSided?: boolean };");
  const properties = normalizeMaterialProperties(asset.properties);
  const settingsName = generatedIdentifier("OPEN_BRUSH_SETTINGS", asset.id);
  context.supportDeclarations.set(`material-settings:${settingsName}`, `const ${settingsName}: OpenBrushPresetSettings = ${JSON.stringify({
    brushName: shader.brushName,
    brushBaseUrl: OPEN_BRUSH_BRUSH_BASE_URL,
    properties: {
      pbrMetallicRoughness: {
        baseColorFactor: properties.pbrMetallicRoughness.baseColorFactor,
        roughnessFactor: properties.pbrMetallicRoughness.roughnessFactor,
      },
      alphaMode: properties.alphaMode,
      alphaCutoff: properties.alphaCutoff,
    },
    sourceOverrides: shader.sourceOverrides,
    attributeBindings: shader.attributeBindings,
  })};`);
  const textureLines: string[] = [];
  const textureEntries: string[] = [];
  const textureVariables: string[] = [];
  for (const [uniformName, binding] of Object.entries(shader.textureBindings ?? {})) {
    const variableName = generatedIdentifier("brushTexture", `${asset.id}:${uniformName}`);
    if (addCompiledTexture(variableName, uniformName, { textureAssetId: binding.textureAssetId, texCoord: 0 }, "linear", entity, mesh, asset, context, textureLines, [])) {
      textureEntries.push(`${JSON.stringify(uniformName)}: ${variableName}`);
      textureVariables.push(variableName);
    }
  }
  if (textureEntries.length) context.reactValueImports.add("useMemo");
  const fallbackComponent = registerMaterialComponent(entity, mesh, { ...asset, shader: undefined }, context, false);
  context.supportDeclarations.set(declarationKey, `const ${componentName}: FC<CompiledMaterialProps> = ({ attach = "material", sourceMaterial }) => {
${textureLines.map((line) => `  ${line}\n`).join("")}${textureEntries.length ? `  const textures = useMemo(() => ({ ${textureEntries.join(", ")} }), [${textureVariables.join(", ")}]);\n` : ""}  return sourceMaterial
    ? <XriftOpenBrushModelMaterial settings={${settingsName}} attach={attach} sourceMaterial={sourceMaterial}${textureEntries.length ? " textures={textures}" : ""} />
    : <XriftOpenBrushPresetMaterial settings={${settingsName}} attach={attach}${textureEntries.length ? " textures={textures}" : ""} fallback={<${fallbackComponent} attach={attach} />} />;
};`);
  return componentName;
}

function registerClassicR3fMaterialComponent(
  entity: SceneEntity,
  mesh: MeshComponent,
  asset: MaterialAsset,
  componentName: string,
  declarationKey: string,
  context: CompileContext,
): string {
  const shader = asset.shader;
  if (!shader || shader.kind !== "classic-r3f") return componentName;
  context.supportDeclarations.set(
    "material:00-props-type",
    "type CompiledMaterialProps = { attach?: string; meshName?: string; sourceMaterial?: import(\"three\").Material; doubleSided?: boolean };",
  );
  context.classicShaderImports.add("XriftClassicShaderMaterial");
  context.classicShaderImports.add("type XriftClassicShader");

  // Wind and the key light are authored on the Scene, not on the Material, so
  // a shader that opts into those contracts gets the Scene's values rather
  // than whatever was saved in its own uniforms. The Runtime JSON manifest
  // carries the descriptor recorded here, so both outputs draw the same.
  const published = publishedSceneClassicShader(shader, context.scene, entity);
  context.publishedClassicShaders.set(asset.id, published);

  // A Texture Asset the world could not draw is reported here, with the same
  // wording the Inspector and the MCP tools use for it.
  const issues = findClassicShaderTextureIssues(published, context.assets);
  for (const issue of issues) {
    addDiagnostic(context, {
      severity: "blocking",
      code: "classic-shader-texture-unavailable",
      message: `カスタムシェーダー「${asset.name}」の${issue.message}`,
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: mesh.id,
      assetId: issue.assetId ?? asset.id,
      fieldPath: `material.${asset.id}.shader.uniforms.${issue.uniformName}`,
    });
  }

  // One load per Texture Asset, however many uniforms and Materials read it.
  // The shared builder takes a clone for each uniform's sampler state.
  const textureLines: string[] = [];
  const textureEntries: string[] = [];
  const textureDependencies: string[] = [];
  for (const textureAssetId of classicShaderTextureAssetIds(published)) {
    context.referencedAssetIds.add(textureAssetId);
    const texture = getTextureAsset(context.assets, textureAssetId);
    if (!texture) continue;
    const runtimeUrl = context.assetRuntimeUrls.get(texture.id);
    if (!runtimeUrl) {
      addDiagnostic(context, {
        severity: "blocking",
        code: "classic-shader-texture-unavailable",
        message: `カスタムシェーダー「${asset.name}」が使うテクスチャ「${texture.name}」を出力できません`,
        sceneId: context.scene.sceneId,
        entityId: entity.id,
        componentId: mesh.id,
        assetId: texture.id,
        fieldPath: `material.${asset.id}.shader.uniforms`,
      });
      continue;
    }
    const format = classicShaderTextureFormat(texture);
    if (format === "unsupported") continue;
    const variableName = generatedIdentifier(
      "classicTexture",
      `${asset.id}:${texture.id}`,
    );
    const urlConstant = registerAssetUrl(texture, runtimeUrl, context);
    textureLines.push(
      `const ${variableName}Url = useCompiledAssetUrl(${urlConstant});`,
    );
    if (format === "ktx2") {
      registerCompiledKtx2Runtime(context);
      textureLines.push(
        `const ${variableName} = useCompiledKtx2(${variableName}Url);`,
      );
    } else if (format === "float") {
      context.fiberImports.add("useLoader");
      context.extraImports.add(
        `import { XriftClassicShaderDataTextureLoader } from ${JSON.stringify(CLASSIC_SHADER_DATA_TEXTURE_IMPORT_PATH)};`,
      );
      textureLines.push(
        `const ${variableName} = useLoader(XriftClassicShaderDataTextureLoader, ${variableName}Url);`,
      );
    } else {
      // Not drei's useTexture: it uploads the loaded picture at once, and a
      // Custom Shader never samples that one. Its uniforms take clones, and a
      // strip or a cube face is only read for its pixels, so the upload would
      // keep a second copy on the GPU.
      context.fiberImports.add("useLoader");
      context.threeValueImports.add("TextureLoader");
      textureLines.push(
        `const ${variableName} = useLoader(TextureLoader, ${variableName}Url);`,
      );
    }
    textureEntries.push(`${JSON.stringify(texture.id)}: ${variableName}`);
    textureDependencies.push(variableName);
  }
  if (textureEntries.length > 0) context.reactValueImports.add("useMemo");

  const shaderConstant = generatedIdentifier("CLASSIC_SHADER", asset.id);
  context.supportDeclarations.set(
    `material-shader:${shaderConstant}`,
    `const ${shaderConstant}: XriftClassicShader = ${JSON.stringify(published)};`,
  );
  const source = `const ${componentName}: FC<CompiledMaterialProps> = ({ attach = "material", meshName = "" }) => {
${textureLines.map((line) => `  ${line}\n`).join("")}${
    textureEntries.length > 0
      ? `  const textures = useMemo(() => ({ ${textureEntries.join(", ")} }), [${textureDependencies.join(", ")}]);\n`
      : ""
  }  return <XriftClassicShaderMaterial attach={attach} meshName={meshName} shader={${shaderConstant}}${textureEntries.length > 0 ? " textures={textures}" : ""} />;
};`;
  context.supportDeclarations.set(declarationKey, source);
  return componentName;
}

function addCompiledMaterialExtensionTextures(
  properties: MaterialProperties,
  entity: SceneEntity,
  mesh: MeshComponent,
  asset: MaterialAsset,
  context: CompileContext,
  textureLines: string[],
  textureProps: string[],
): void {
  const extensions = properties.extensions;
  const add = (
    variableName: string,
    materialProp: string,
    textureInfo: MaterialTextureInfo | undefined,
    colorSpace: "srgb" | "linear",
  ) =>
    addCompiledTexture(
      variableName,
      materialProp,
      textureInfo,
      colorSpace,
      entity,
      mesh,
      asset,
      context,
      textureLines,
      textureProps,
    );

  const anisotropy = extensions.KHR_materials_anisotropy;
  add("anisotropyMap", "anisotropyMap", anisotropy?.anisotropyTexture, "linear");

  const clearcoat = extensions.KHR_materials_clearcoat;
  add("clearcoatMap", "clearcoatMap", clearcoat?.clearcoatTexture, "linear");
  add(
    "clearcoatRoughnessMap",
    "clearcoatRoughnessMap",
    clearcoat?.clearcoatRoughnessTexture,
    "linear",
  );
  const clearcoatNormalMap = add(
    "clearcoatNormalMap",
    "clearcoatNormalMap",
    clearcoat?.clearcoatNormalTexture,
    "linear",
  );
  if (clearcoatNormalMap && clearcoat?.clearcoatNormalTexture) {
    const scale = formatNumber(clearcoat.clearcoatNormalTexture.scale);
    textureProps.push(`clearcoatNormalScale={[${scale}, ${scale}]}`);
  }

  const iridescence = extensions.KHR_materials_iridescence;
  add(
    "iridescenceMap",
    "iridescenceMap",
    iridescence?.iridescenceTexture,
    "linear",
  );
  add(
    "iridescenceThicknessMap",
    "iridescenceThicknessMap",
    iridescence?.iridescenceThicknessTexture,
    "linear",
  );

  const sheen = extensions.KHR_materials_sheen;
  add("sheenColorMap", "sheenColorMap", sheen?.sheenColorTexture, "srgb");
  add(
    "sheenRoughnessMap",
    "sheenRoughnessMap",
    sheen?.sheenRoughnessTexture,
    "linear",
  );

  const specular = extensions.KHR_materials_specular;
  add(
    "specularIntensityMap",
    "specularIntensityMap",
    specular?.specularTexture,
    "linear",
  );
  add(
    "specularColorMap",
    "specularColorMap",
    specular?.specularColorTexture,
    "srgb",
  );

  const transmission = extensions.KHR_materials_transmission;
  add(
    "transmissionMap",
    "transmissionMap",
    transmission?.transmissionTexture,
    "linear",
  );

  const volume = extensions.KHR_materials_volume;
  add("thicknessMap", "thicknessMap", volume?.thicknessTexture, "linear");
}

function addCompiledTexture(
  variableName: string,
  materialProp: string,
  textureInfo: MaterialTextureInfo | undefined,
  colorSpace: "srgb" | "linear",
  entity: SceneEntity,
  mesh: MeshComponent,
  material: MaterialAsset,
  context: CompileContext,
  textureLines: string[],
  textureProps: string[],
): boolean {
  if (!textureInfo) return false;
  context.referencedAssetIds.add(textureInfo.textureAssetId);
  const texture = getTextureAsset(context.assets, textureInfo.textureAssetId);
  if (!texture) {
    addDiagnostic(context, {
      severity: "blocking",
      code: "material-texture-missing",
      message: `テクスチャが見つかりません: ${textureInfo.textureAssetId}`,
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: mesh.id,
      assetId: textureInfo.textureAssetId,
      fieldPath: `material.${material.id}.${materialProp}`,
    });
    return false;
  }
  const runtimeUrl = context.assetRuntimeUrls.get(texture.id);
  if (!runtimeUrl) {
    addDiagnostic(context, {
      severity: "blocking",
      code: "material-texture-source-unsupported",
      message: `${texture.name}を公開できません。プロジェクト内に保存された対応形式の画像を選び直してください`,
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: mesh.id,
      assetId: texture.id,
      fieldPath: `material.${material.id}.${materialProp}`,
    });
    return false;
  }

  const usesKtx2 = isPublishedAsKtx2(texture);
  registerCompiledTextureRuntime(context, usesKtx2);
  const urlConstant = registerAssetUrl(texture, runtimeUrl, context);
  const optionsConstant = generatedIdentifier(
    "TEXTURE_OPTIONS",
    `${material.id}:${variableName}`,
  );
  const settings = texture.importSettings;
  context.supportDeclarations.set(
    `texture-options:${optionsConstant}`,
    `const ${optionsConstant}: CompiledTextureOptions = ${JSON.stringify({
      channel: textureInfo.texCoord,
      colorSpace,
      flipY: settings.flipY,
      generateMipmaps: settings.generateMipmaps,
      magFilter: settings.sampler.magFilter,
      minFilter: settings.sampler.minFilter,
      wrapS: settings.sampler.wrapS,
      wrapT: settings.sampler.wrapT,
      ...(textureInfo.transform
        ? { uvTransform: textureInfo.transform }
        : {}),
    })};`,
  );
  textureLines.push(
    `const ${variableName}Url = useCompiledAssetUrl(${urlConstant});`,
    `const ${variableName} = useCompiledTexture(${usesKtx2 ? "useCompiledKtx2" : "useTexture"}(${variableName}Url), ${optionsConstant});`,
  );
  textureProps.push(`${materialProp}={${variableName}}`);
  return true;
}

function registerCompiledTextureRuntime(
  context: CompileContext,
  usesKtx2 = false,
): void {
  if (usesKtx2) registerCompiledKtx2Runtime(context);
  else context.dreiImports.add("useTexture");
  const key = "texture-runtime:use-compiled-texture";
  if (context.supportDeclarations.has(key)) return;
  context.reactValueImports.add("useEffect");
  context.reactValueImports.add("useMemo");
  context.threeTypeImports.add("Texture");
  [
    "ClampToEdgeWrapping",
    "LinearFilter",
    "LinearMipmapLinearFilter",
    "LinearMipmapNearestFilter",
    "MirroredRepeatWrapping",
    "NearestFilter",
    "NearestMipmapLinearFilter",
    "NearestMipmapNearestFilter",
    "NoColorSpace",
    "RepeatWrapping",
    "SRGBColorSpace",
  ].forEach((name) => context.threeValueImports.add(name));
  context.supportDeclarations.set(
    key,
    `type CompiledTextureOptions = {
  channel: number;
  colorSpace: "srgb" | "linear";
  flipY: boolean;
  generateMipmaps: boolean;
  magFilter: "nearest" | "linear";
  minFilter:
    | "nearest"
    | "linear"
    | "nearest-mipmap-nearest"
    | "linear-mipmap-nearest"
    | "nearest-mipmap-linear"
    | "linear-mipmap-linear";
  wrapS: "repeat" | "clamp-to-edge" | "mirrored-repeat";
  wrapT: "repeat" | "clamp-to-edge" | "mirrored-repeat";
  uvTransform?: {
    offset: [number, number];
    rotation: number;
    scale: [number, number];
  };
};

const COMPILED_TEXTURE_WRAP = {
  "clamp-to-edge": ClampToEdgeWrapping,
  "mirrored-repeat": MirroredRepeatWrapping,
  repeat: RepeatWrapping,
} as const;

const COMPILED_TEXTURE_MAG_FILTER = {
  linear: LinearFilter,
  nearest: NearestFilter,
} as const;

const COMPILED_TEXTURE_MIN_FILTER = {
  linear: LinearFilter,
  "linear-mipmap-linear": LinearMipmapLinearFilter,
  "linear-mipmap-nearest": LinearMipmapNearestFilter,
  nearest: NearestFilter,
  "nearest-mipmap-linear": NearestMipmapLinearFilter,
  "nearest-mipmap-nearest": NearestMipmapNearestFilter,
} as const;

function useCompiledTexture(source: Texture, options: CompiledTextureOptions): Texture {
  const texture = useMemo(() => {
    const clone = source.clone();
    clone.channel = options.channel;
    clone.colorSpace = options.colorSpace === "srgb" ? SRGBColorSpace : NoColorSpace;
    clone.flipY = options.flipY;
    // Compressed textures carry encoded mip levels; WebGL cannot generate them.
    clone.generateMipmaps = !("isCompressedTexture" in clone && clone.isCompressedTexture === true) && options.generateMipmaps;
    clone.magFilter = COMPILED_TEXTURE_MAG_FILTER[options.magFilter];
    clone.minFilter = COMPILED_TEXTURE_MIN_FILTER[options.minFilter];
    clone.wrapS = COMPILED_TEXTURE_WRAP[options.wrapS];
    clone.wrapT = COMPILED_TEXTURE_WRAP[options.wrapT];
    if (options.uvTransform) {
      clone.offset.set(...options.uvTransform.offset);
      clone.rotation = options.uvTransform.rotation;
      clone.repeat.set(...options.uvTransform.scale);
    }
    clone.needsUpdate = true;
    return clone;
  }, [source, options]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}`,
  );
}

function registerCompiledKtx2Runtime(context: CompileContext): void {
  const key = "texture-runtime:use-compiled-ktx2";
  if (context.supportDeclarations.has(key)) return;
  context.fiberImports.add("useLoader");
  context.fiberImports.add("useThree");
  context.extraImports.add('import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";');
  registerCompiledAssetBase(context);
  context.threeTypeImports.add("Texture");
  context.supportDeclarations.set(
    key,
    // Use the same Three loader as the viewport: drei's three-stdlib loader
    // can select a different GPU format and change decoded texture colours.
    // The transcoder files sit next to the world's own files: a published world
    // serves nothing below its root, so the directory handed to the loader is
    // the world's base URL itself.
    `function useCompiledKtx2(assetUrl: string): Texture {
  const baseUrl = useCompiledAssetBaseUrl();
  const gl = useThree((state) => state.gl);
  return useLoader(KTX2Loader, assetUrl, (loader) => {
    loader.setTranscoderPath(baseUrl).detectSupport(gl);
  });
}`,
  );
}

/**
 * Dracoで圧縮したGLBを、ワールド自身が配るデコーダーで読む。
 *
 * 既定のdrei / three.jsはデコーダーをCDNから取りに来る。公開したワールドは
 * 通信権限を持たないので、その経路ではModelごと読み込めない。KTX2と同じく
 * ワールド直下へコピーしたファイルを指す。
 */
/**
 * The loader set-up every emitted glTF `useLoader` call passes.
 *
 * Custom per-instance attributes of `EXT_mesh_gpu_instancing` are delivered by
 * the module the Editor's loader registers, so that module ships with the
 * world and is registered here. useLoader keeps one loader per class and one
 * result per URL, which is why the Model and its node Colliders pass the same
 * set-up. Draco is added only for a Model that needs its decoder.
 */
function registerCompiledGltfLoaderSetup(
  context: CompileContext,
  usesDraco: boolean,
): string {
  context.extraImports.add(
    'import { registerGltfInstanceAttributes } from "./xrift-studio/gltf-instance-attributes";',
  );
  context.runtimeOverlayFiles.set(
    "src/xrift-studio/gltf-instance-attributes.ts",
    compilerFile("src/xrift-studio/gltf-instance-attributes.ts", gltfInstanceAttributesSource),
  );
  return usesDraco
    ? "(loader) => registerGltfInstanceAttributes(loader).setDRACOLoader(new DRACOLoader().setDecoderPath(dracoDecoderPath))"
    : "registerGltfInstanceAttributes";
}

function registerCompiledDracoRuntime(context: CompileContext): void {
  const key = "model-runtime:use-compiled-draco-decoder-path";
  if (context.supportDeclarations.has(key)) return;
  registerCompiledAssetBase(context);
  context.supportDeclarations.set(
    key,
    // As with KTX2: the decoder files are world-root files, so the decoder
    // directory is the world's base URL.
    `function useCompiledDracoDecoderPath(): string {
  const baseUrl = useCompiledAssetBaseUrl();
  return baseUrl;
}`,
  );
}

function renderMaterialProps(
  properties: MaterialProperties,
  materialKind: MaterialShaderModel,
  context: CompileContext,
  colorFactorsAreLinear = false,
): string[] {
  const pbr = properties.pbrMetallicRoughness;
  const color = colorFactorsAreLinear
    ? `{${renderThreeColor(pbr.baseColorFactor.slice(0, 3) as [number, number, number], context)}}`
    : JSON.stringify(properties.color);
  const opacity = properties.alphaMode === "OPAQUE" ? 1 : pbr.baseColorFactor[3];
  // Resolved by the same function the editor viewport uses, so a published
  // Material blends, clips and sorts the way it did while being authored.
  const alpha = materialAlphaRenderProps(properties);
  const props = [
    `vertexColors={${properties.vertexColors}}`,
    `color=${color}`,
    `opacity={${formatNumber(opacity)}}`,
    `transparent={${alpha.transparent}}`,
  ];
  if (properties.opacityTexture && properties.opacityChannel !== "g") {
    props.push(
      `onBeforeCompile={(shader) => { shader.fragmentShader = shader.fragmentShader.replace("#include <alphamap_fragment>", ${JSON.stringify(opacityShaderChunk(properties.opacityChannel))}); }}`,
      `customProgramCacheKey={() => ${JSON.stringify(`xrift-opacity-${properties.opacityChannel}`)}}`,
    );
  }
  if (properties.vertexColors) {
    props.push(`onBeforeRender={function (this: { vertexColors: boolean; needsUpdate: boolean }, _renderer, _scene, _camera, geometry) { const enabled = geometry.hasAttribute("color"); if (this.vertexColors !== enabled) { this.vertexColors = enabled; this.needsUpdate = true; } }}`);
  }
  if (materialKind !== "basic") {
    props.push(
      `metalness={${formatNumber(pbr.metallicFactor)}}`,
      `roughness={${formatNumber(pbr.roughnessFactor)}}`,
      `emissive=${colorFactorsAreLinear
        ? `{${renderThreeColor(properties.emissiveFactor, context)}}`
        : JSON.stringify(colorToHex(properties.emissiveFactor))}`,
    );
    const emissiveStrength =
      properties.extensions.KHR_materials_emissive_strength;
    if (emissiveStrength) {
      props.push(
        `emissiveIntensity={${formatNumber(emissiveStrength.emissiveStrength)}}`,
      );
    }
  }
  if (materialKind === "physical") {
    appendPhysicalMaterialProps(properties, context, props);
  }
  if (alpha.alphaTest > 0) {
    props.push(`alphaTest={${formatNumber(alpha.alphaTest)}}`);
  }
  if (alpha.alphaToCoverage) props.push("alphaToCoverage");
  if (!alpha.depthWrite) props.push("depthWrite={false}");
  if (alpha.blending !== "NormalBlending") {
    context.threeValueImports.add(alpha.blending);
    props.push(`blending={${alpha.blending}}`);
  }
  if (properties.doubleSided) {
    props.push("side={DoubleSide}");
  }
  return props;
}

function appendPhysicalMaterialProps(
  properties: MaterialProperties,
  context: CompileContext,
  props: string[],
): void {
  const extensions = properties.extensions;
  const anisotropy = extensions.KHR_materials_anisotropy;
  if (anisotropy) {
    props.push(
      `anisotropy={${formatNumber(anisotropy.anisotropyStrength)}}`,
      `anisotropyRotation={${formatNumber(anisotropy.anisotropyRotation)}}`,
    );
  }

  const clearcoat = extensions.KHR_materials_clearcoat;
  if (clearcoat) {
    props.push(
      `clearcoat={${formatNumber(clearcoat.clearcoatFactor)}}`,
      `clearcoatRoughness={${formatNumber(clearcoat.clearcoatRoughnessFactor)}}`,
    );
  }

  const dispersion = extensions.KHR_materials_dispersion;
  if (dispersion) {
    props.push(`dispersion={${formatNumber(dispersion.dispersion)}}`);
  }

  const ior = extensions.KHR_materials_ior;
  if (ior) {
    // Match Three GLTFLoader's documented compatibility path for glTF's
    // special IOR value 0 instead of passing an undefined shader state.
    props.push(`ior={${formatNumber(ior.ior === 0 ? 1000 : ior.ior)}}`);
  }

  const iridescence = extensions.KHR_materials_iridescence;
  if (iridescence) {
    // The generated world is built with the official template's three (0.183),
    // which only has the range. three r187 maps the range onto the minimum and
    // maximum that the editor sets directly.
    props.push(
      `iridescence={${formatNumber(iridescence.iridescenceFactor)}}`,
      `iridescenceIOR={${formatNumber(iridescence.iridescenceIor)}}`,
      `iridescenceThicknessRange={[${formatNumber(iridescence.iridescenceThicknessMinimum)}, ${formatNumber(iridescence.iridescenceThicknessMaximum)}]}`,
    );
  }

  const sheen = extensions.KHR_materials_sheen;
  if (sheen) {
    props.push(
      "sheen={1}",
      `sheenColor={${renderThreeColor(sheen.sheenColorFactor, context)}}`,
      `sheenRoughness={${formatNumber(sheen.sheenRoughnessFactor)}}`,
    );
  }

  const specular = extensions.KHR_materials_specular;
  if (specular) {
    props.push(
      `specularIntensity={${formatNumber(specular.specularFactor)}}`,
      `specularColor={${renderThreeColor(specular.specularColorFactor, context)}}`,
    );
  }

  const transmission = extensions.KHR_materials_transmission;
  if (transmission) {
    props.push(
      `transmission={${formatNumber(transmission.transmissionFactor)}}`,
    );
  }

  const volume = extensions.KHR_materials_volume;
  if (volume) {
    props.push(
      `thickness={${formatNumber(volume.thicknessFactor)}}`,
      `attenuationColor={${renderThreeColor(volume.attenuationColor, context)}}`,
    );
    if (volume.attenuationDistance !== undefined) {
      props.push(
        `attenuationDistance={${formatNumber(volume.attenuationDistance)}}`,
      );
    }
  }
}

function renderThreeColor(
  color: readonly [number, number, number],
  context: CompileContext,
): string {
  context.threeValueImports.add("Color");
  return `new Color(${color.map(formatNumber).join(", ")})`;
}

function diagnoseMaterialExtensions(
  entity: SceneEntity,
  mesh: MeshComponent,
  asset: MaterialAsset,
  properties: MaterialProperties,
  context: CompileContext,
): void {
  const rawExtensions = (
    asset.properties as unknown as {
      extensions?: Record<string, unknown>;
    }
  ).extensions;
  for (const extensionName of Object.keys(rawExtensions ?? {})) {
    if (SUPPORTED_COMPILED_MATERIAL_EXTENSIONS.has(extensionName)) continue;
    addDiagnostic(context, {
      severity: "blocking",
      code: "material-extension-unsupported",
      message: `マテリアル拡張は公開用コードへ変換できません: ${extensionName}`,
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: mesh.id,
      assetId: asset.id,
      fieldPath: `properties.extensions.${extensionName}`,
    });
  }
  const extensionNames = Object.keys(properties.extensions);
  if (
    properties.extensions.KHR_materials_unlit !== undefined &&
    extensionNames.some((name) => name !== "KHR_materials_unlit")
  ) {
    addDiagnostic(context, {
      severity: "blocking",
      code: "material-unlit-extension-conflict",
      message: "Unlitマテリアルに照明用のマテリアル拡張は併用できません",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: mesh.id,
      assetId: asset.id,
      fieldPath: "properties.extensions.KHR_materials_unlit",
    });
  }
  if (
    properties.extensions.KHR_materials_volume !== undefined &&
    properties.extensions.KHR_materials_transmission === undefined
  ) {
    addDiagnostic(context, {
      severity: "blocking",
      code: "material-volume-requires-transmission",
      message: "VolumeマテリアルにはTransmission拡張が必要です",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: mesh.id,
      assetId: asset.id,
      fieldPath: "properties.extensions.KHR_materials_volume",
    });
  }
  if (
    properties.extensions.KHR_materials_dispersion !== undefined &&
    properties.extensions.KHR_materials_volume === undefined
  ) {
    addDiagnostic(context, {
      severity: "blocking",
      code: "material-dispersion-requires-volume",
      message: "DispersionマテリアルにはVolume拡張が必要です",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: mesh.id,
      assetId: asset.id,
      fieldPath: "properties.extensions.KHR_materials_dispersion",
    });
  }
  if (properties.extensions.KHR_materials_ior?.ior === 0) {
    addDiagnostic(context, {
      severity: "warning",
      code: "material-ior-zero-three-compatibility",
      message: "glTF互換のIOR 0はThree.js互換値1000として出力します",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: mesh.id,
      assetId: asset.id,
      fieldPath: "properties.extensions.KHR_materials_ior.ior",
    });
  }
}

function hasMaterialTextures(
  properties: MaterialProperties,
  materialKind: MaterialShaderModel,
): boolean {
  if (properties.pbrMetallicRoughness.baseColorTexture || properties.opacityTexture) return true;
  if (materialKind === "basic") return false;
  if (
    properties.pbrMetallicRoughness.metallicRoughnessTexture ||
    properties.normalTexture ||
    properties.occlusionTexture ||
    properties.emissiveTexture
  ) {
    return true;
  }
  if (materialKind !== "physical") return false;
  const extensions = properties.extensions;
  return Boolean(
    extensions.KHR_materials_anisotropy?.anisotropyTexture ||
      extensions.KHR_materials_clearcoat?.clearcoatTexture ||
      extensions.KHR_materials_clearcoat?.clearcoatRoughnessTexture ||
      extensions.KHR_materials_clearcoat?.clearcoatNormalTexture ||
      extensions.KHR_materials_iridescence?.iridescenceTexture ||
      extensions.KHR_materials_iridescence?.iridescenceThicknessTexture ||
      extensions.KHR_materials_sheen?.sheenColorTexture ||
      extensions.KHR_materials_sheen?.sheenRoughnessTexture ||
      extensions.KHR_materials_specular?.specularTexture ||
      extensions.KHR_materials_specular?.specularColorTexture ||
      extensions.KHR_materials_transmission?.transmissionTexture ||
      extensions.KHR_materials_volume?.thicknessTexture,
  );
}

function renderParticleEmitter(
  entity: SceneEntity,
  component: ParticleEmitterComponent,
  context: CompileContext,
): string | null {
  context.referencedAssetIds.add(component.particleAssetId);
  const candidate = context.assets.assets[component.particleAssetId];
  if (candidate?.kind !== "particle") {
    addDiagnostic(context, {
      severity: "blocking",
      code: "particle-asset-missing",
      message: "パーティクルの放出が参照するパーティクルが見つかりません",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: component.id,
      assetId: component.particleAssetId,
      fieldPath: "particleAssetId",
    });
    return null;
  }

  const properties = normalizeParticleProperties(candidate.properties);
  const material = resolveParticleMaterial(entity, component, candidate, context);
  const textureUrl = resolveParticleTextureUrl(
    entity,
    component,
    candidate,
    context,
  );
  registerCompiledParticleRuntime(context);

  if (properties.emission.bursts.length > 0) {
    addDiagnostic(context, {
      severity: "warning",
      code: "particle-burst-runtime-fallback",
      message: "Burstは連続放出と合わせた粒子数として出力します",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: component.id,
      assetId: candidate.id,
      fieldPath: "properties.emission.bursts",
    });
  }
  if (properties.renderer.mode === "stretched-billboard") {
    addDiagnostic(context, {
      severity: "warning",
      code: "particle-stretched-billboard-fallback",
      message: "Stretched BillboardはBillboard互換表示で出力します",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: component.id,
      assetId: candidate.id,
      fieldPath: "properties.renderer.mode",
    });
  }

  const configName = generatedIdentifier("PARTICLE_CONFIG", candidate.id);
  const componentName = generatedIdentifier(
    "CompiledParticle",
    `${candidate.id}:${component.id}`,
  );
  context.supportDeclarations.set(
    `particle-config:${configName}`,
    `const ${configName}: XriftParticleConfig = ${JSON.stringify(properties)};`,
  );

  let textureLine = "";
  let textureProp = "";
  if (textureUrl) {
    const textureAsset = getTextureAsset(
      context.assets,
      properties.renderer.textureAssetId ?? "",
    );
    if (textureAsset) {
      context.reactValueImports.add("useEffect");
      context.reactValueImports.add("useMemo");
      const usesKtx2 = isPublishedAsKtx2(textureAsset);
      if (usesKtx2) registerCompiledKtx2Runtime(context);
      else context.dreiImports.add("useTexture");
      const urlConstant = registerAssetUrl(textureAsset, textureUrl, context);
      const settings = textureAsset.importSettings;
      const colorSpace =
        settings.colorSpace === "linear" ? "NoColorSpace" : "SRGBColorSpace";
      const wrapS = {
        "clamp-to-edge": "ClampToEdgeWrapping",
        "mirrored-repeat": "MirroredRepeatWrapping",
        repeat: "RepeatWrapping",
      }[settings.sampler.wrapS];
      const wrapT = {
        "clamp-to-edge": "ClampToEdgeWrapping",
        "mirrored-repeat": "MirroredRepeatWrapping",
        repeat: "RepeatWrapping",
      }[settings.sampler.wrapT];
      const magFilter = {
        linear: "LinearFilter",
        nearest: "NearestFilter",
      }[settings.sampler.magFilter];
      const minFilter = {
        linear: "LinearFilter",
        "linear-mipmap-linear": "LinearMipmapLinearFilter",
        "linear-mipmap-nearest": "LinearMipmapNearestFilter",
        nearest: "NearestFilter",
        "nearest-mipmap-linear": "NearestMipmapLinearFilter",
        "nearest-mipmap-nearest": "NearestMipmapNearestFilter",
      }[settings.sampler.minFilter];
      [
        colorSpace,
        wrapS,
        wrapT,
        magFilter,
        minFilter,
      ].forEach((name) => context.threeValueImports.add(name));
      textureLine = `  const particleMapUrl = useCompiledAssetUrl(${urlConstant});
  const particleMapSource = ${usesKtx2 ? "useCompiledKtx2" : "useTexture"}(particleMapUrl);
  const particleMap = useMemo(() => {
    const value = particleMapSource.clone();
    value.colorSpace = ${colorSpace};
    value.flipY = ${settings.flipY};
    value.generateMipmaps = ${usesKtx2 ? false : settings.generateMipmaps};
    value.wrapS = ${wrapS};
    value.wrapT = ${wrapT};
    value.magFilter = ${magFilter};
    value.minFilter = ${minFilter};
    value.needsUpdate = true;
    return value;
  }, [particleMapSource]);
  useEffect(() => () => particleMap.dispose(), [particleMap]);
`;
      textureProp = " map={particleMap}";
    }
  }

  const materialProperties = material
    ? normalizeMaterialProperties(
        material.properties as unknown as Parameters<
          typeof normalizeMaterialProperties
        >[0],
      )
    : undefined;
  let colorProp = 'color="#ffffff"';
  if (materialProperties) {
    context.threeValueImports.add("Color");
    context.threeValueImports.add("SRGBColorSpace");
    const factors = materialProperties.pbrMetallicRoughness.baseColorFactor;
    colorProp = `color={new Color().setRGB(${factors.slice(0, 3).join(", ")}, SRGBColorSpace)}`;
  }
  const opacity = materialProperties
    ? materialProperties.pbrMetallicRoughness.baseColorFactor[3]
    : 1;
  const source = `const ${componentName}: FC = () => {
${textureLine}  return <XriftScriptParticleEmitter componentId=${JSON.stringify(component.id)} config={${configName}} ${colorProp} opacity={${formatNumber(opacity)}}${textureProp} />;
};`;
  context.supportDeclarations.set(`particle:${componentName}`, source);
  return `<${componentName} />`;
}

function resolveParticleMaterial(
  entity: SceneEntity,
  component: ParticleEmitterComponent,
  particle: ParticleAsset,
  context: CompileContext,
): MaterialAsset | undefined {
  const materialAssetId = particle.properties.renderer.materialAssetId;
  if (!materialAssetId) return undefined;
  context.referencedAssetIds.add(materialAssetId);
  const material = getMaterialAsset(context.assets, materialAssetId);
  if (!material) {
    addDiagnostic(context, {
      severity: "blocking",
      code: "particle-material-missing",
      message: "パーティクル描画が参照するマテリアルが見つかりません",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: component.id,
      assetId: materialAssetId,
      fieldPath: "properties.renderer.materialAssetId",
    });
  }
  return material;
}

function resolveParticleTextureUrl(
  entity: SceneEntity,
  component: ParticleEmitterComponent,
  particle: ParticleAsset,
  context: CompileContext,
): string | undefined {
  const textureAssetId = particle.properties.renderer.textureAssetId;
  if (!textureAssetId) return undefined;
  context.referencedAssetIds.add(textureAssetId);
  const texture = getTextureAsset(context.assets, textureAssetId);
  if (!texture) {
    addDiagnostic(context, {
      severity: "blocking",
      code: "particle-texture-missing",
      message: "パーティクル描画が参照するテクスチャが見つかりません",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: component.id,
      assetId: textureAssetId,
      fieldPath: "properties.renderer.textureAssetId",
    });
    return undefined;
  }
  const runtimeUrl = context.assetRuntimeUrls.get(textureAssetId);
  if (!runtimeUrl) {
    addDiagnostic(context, {
      severity: "blocking",
      code: "particle-texture-source-unsupported",
      message: "パーティクルに使う画像を公開できません。プロジェクト内に保存された対応形式の画像を選び直してください",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: component.id,
      assetId: textureAssetId,
      fieldPath: "source.relativePath",
    });
  }
  return runtimeUrl;
}

function registerCompiledParticleRuntime(context: CompileContext): void {
  context.extraImports.add(
    "import { XriftScriptParticleEmitter, type XriftParticleConfig } from \"./xrift-studio/particle-runtime\";",
  );
}

function renderLight(
  light: LightComponent,
  context: CompileContext,
): string {
  context.extraImports.add(
    'import { XriftScriptLight } from "./xrift-studio/light-runtime";',
  );
  const lightJsx = `<XriftScriptLight componentId=${JSON.stringify(light.id)} lightType=${JSON.stringify(light.lightType)} enabled={${light.enabled}} color=${JSON.stringify(light.color)} intensity={${formatNumber(light.intensity)}} castShadow={${light.castShadow}} targetPosition={${JSON.stringify(light.targetPosition ?? [0, 0, -1])}} shadowIntensity={${formatNumber(light.shadowIntensity ?? 1)}} shadowStyle=${JSON.stringify(light.shadowStyle ?? "soft")} shadowMapSize={${formatNumber(light.shadowMapSize ?? 256)}} shadowMapWidth={${formatNumber(light.shadowMapWidth ?? light.shadowMapSize ?? 256)}} shadowMapHeight={${formatNumber(light.shadowMapHeight ?? light.shadowMapSize ?? 256)}} shadowRadius={${formatNumber(light.shadowRadius ?? 2)}} shadowBias={${formatNumber(light.shadowBias ?? -0.0002)}} shadowNormalBias={${formatNumber(light.shadowNormalBias ?? 0.35)}} shadowBlurSamples={${formatNumber(light.shadowBlurSamples ?? 8)}} shadowAutoUpdate={${light.shadowAutoUpdate ?? true}} shadowCameraNear={${formatNumber(light.shadowCameraNear ?? (light.lightType === "directional" ? 1 : 0.5))}} shadowCameraFar={${formatNumber(light.shadowCameraFar ?? (light.lightType === "directional" ? 400 : 500))}} shadowCameraLeft={${formatNumber(light.shadowCameraLeft ?? -120)}} shadowCameraRight={${formatNumber(light.shadowCameraRight ?? 120)}} shadowCameraTop={${formatNumber(light.shadowCameraTop ?? 120)}} shadowCameraBottom={${formatNumber(light.shadowCameraBottom ?? -120)}} shadowFocus={${formatNumber(light.shadowFocus ?? 1)}} shadowAspect={${formatNumber(light.shadowAspect ?? 1)}} groundColor=${JSON.stringify(light.groundColor ?? "#334155")} distance={${formatNumber(light.distance ?? 0)}} decay={${formatNumber(light.decay ?? 2)}} angle={${formatNumber(light.angle ?? Math.PI / 3)}} penumbra={${formatNumber(light.penumbra ?? 0.5)}} width={${formatNumber(light.width ?? 1)}} height={${formatNumber(light.height ?? 1)}}${context.bakedLightComponentIds.has(light.id) ? " baked" : ""}${light.lightType === "spot" && light.mapAssetId ? " map={spotMap}" : ""} />`;
  if (light.lightType !== "spot" || !light.mapAssetId) return lightJsx;
  const texture = getTextureAsset(context.assets, light.mapAssetId);
  const runtimeUrl = texture ? context.assetRuntimeUrls.get(texture.id) : undefined;
  if (!texture || !runtimeUrl) return lightJsx.replace(" map={spotMap}", "");
  context.referencedAssetIds.add(texture.id);
  const usesKtx2 = isPublishedAsKtx2(texture);
  if (usesKtx2) registerCompiledKtx2Runtime(context);
  else context.dreiImports.add("useTexture");
  context.reactTypeImports.add("FC");
  const urlConstant = registerAssetUrl(texture, runtimeUrl, context);
  const componentName = generatedIdentifier("CompiledSpotLight", light.id);
  context.reactValueImports.add("useEffect");
  context.reactValueImports.add("useMemo");
  context.threeValueImports.add("SRGBColorSpace");
  context.supportDeclarations.set(`spot-map:${componentName}`, `const ${componentName}: FC = () => {
  const spotMapUrl = useCompiledAssetUrl(${urlConstant});
  const sourceSpotMap = ${usesKtx2 ? "useCompiledKtx2" : "useTexture"}(spotMapUrl);
  const spotMap = useMemo(() => {
    const next = sourceSpotMap.clone();
    next.colorSpace = SRGBColorSpace;
    next.needsUpdate = true;
    return next;
  }, [sourceSpotMap]);
  useEffect(() => () => spotMap.dispose(), [spotMap]);
  return ${lightJsx};
};`);
  return `<${componentName} />`;
}

/**
 * Sceneが使うライトマップを、公開するワールドでも貼る。
 *
 * 画像とUV2データは、エディターが描画に使っているファイルのコピーで、貼る処理も
 * エディターと同じソースである。公開のために焼き直すことはしない。
 */
function renderSceneLightmap(
  context: CompileContext,
  assetCopyPlan: readonly AssetCopyPlanEntry[],
): string | null {
  const lightmap = resolveSceneLightmap(context.scene, context.assets);
  if (!lightmap || context.lightmappedEntityIds.size === 0) return null;
  const targetFor = (sourceRelativePath: string) =>
    assetCopyPlan.find(
      (entry) =>
        entry.assetId === lightmap.id &&
        entry.sourceRelativePath === sourceRelativePath &&
        entry.supportedByCompiler,
    )?.targetRelativePath;
  const imageTarget = targetFor(lightmap.source.relativePath);
  const dataTarget = targetFor(lightmap.lightmap.dataPath);
  if (!imageTarget || !dataTarget) {
    addDiagnostic(context, {
      severity: "warning",
      code: "lightmap-unavailable",
      message: "ライトマップのファイルを公開物へ含められません。焼いた陰影なしで書き出します",
      sceneId: context.scene.sceneId,
      assetId: lightmap.id,
      fieldPath: "settings.lightBake.lightmapAssetId",
    });
    return null;
  }
  context.referencedAssetIds.add(lightmap.id);
  const imageConstant = registerAssetUrl(lightmap, publicAssetPath(imageTarget), context);
  const dataConstant = `${imageConstant}_UV`;
  context.supportDeclarations.set(
    `asset-url:${dataConstant}`,
    `const ${dataConstant} = ${JSON.stringify(publicAssetPath(dataTarget))} as const;`,
  );
  context.extraImports.add(
    'import { XriftSceneLightmap } from "./xrift-studio/lightmap-runtime";',
  );
  context.supportDeclarations.set(
    "scene-environment:lightmap",
    `const XRiftStudioLightmap: FC = () => {
  const atlasUrl = useCompiledAssetUrl(${imageConstant});
  const dataUrl = useCompiledAssetUrl(${dataConstant});
  return <XriftSceneLightmap atlasUrl={atlasUrl} dataUrl={dataUrl} />;
};`,
  );
  return "<XRiftStudioLightmap />";
}

/**
 * Names a Custom Shader Material in the console when its GLSL does not compile
 * in the published world.
 *
 * A Material drawn from generated code has no name, so the message three.js
 * prints cannot say which Material failed. The world is told the names by the
 * key of each Material's GLSL rather than by a tag on the Material, which
 * leaves how a Material is built and drawn exactly as it was. Nothing is shown
 * in the world; the editor is where the failure is presented to the author.
 */
function renderCustomShaderErrorLog(context: CompileContext): string | null {
  const materials = [...context.referencedAssetIds].sort().flatMap((assetId) => {
    const asset = context.assets.assets[assetId];
    return asset?.kind === "material" &&
      asset.shader?.kind === "classic-r3f" &&
      validateClassicR3fMaterialShader(asset.shader).length === 0
      ? [
          {
            name: asset.name,
            key: xriftShaderSourceKey(
              asset.shader.vertexShader,
              asset.shader.fragmentShader,
            ),
          },
        ]
      : [];
  });
  if (materials.length === 0) return null;
  context.extraImports.add(
    'import { XriftCustomShaderErrorLog } from "./xrift-studio/shader-compile-watch";',
  );
  context.supportDeclarations.set(
    "custom-shader-error-log",
    `const CUSTOM_SHADER_MATERIAL_NAMES = ${JSON.stringify(materials)};`,
  );
  return "<XriftCustomShaderErrorLog materials={CUSTOM_SHADER_MATERIAL_NAMES} />";
}

/**
 * Emits the Text component as the shared runtime panel.
 *
 * Text and its background plate are one object at runtime because the plate is
 * measured from the typeset block. Emitting a bare `<Text>` plus a guessed
 * `<mesh>` would put the plate in a different place than the editor showed.
 */
function renderText(
  entity: SceneEntity,
  text: TextComponent,
  context: CompileContext,
): string {
  registerCompiledTextPanelRuntime(context);
  const configName = generatedIdentifier("TEXT_PANEL_CONFIG", `${entity.id}:${text.id}`);
  context.supportDeclarations.set(
    `text-panel-config:${configName}`,
    `const ${configName}: XriftTextPanelConfig = ${JSON.stringify(
      compiledTextPanelConfig(text),
    )};`,
  );
  const backgroundTexture = resolveTextBackgroundTexture(entity, text, context);
  const projectFont = resolveTextProjectFont(entity, text, context);
  const componentName = generatedIdentifier(
    "CompiledTextPanel",
    `${entity.id}:${text.id}`,
  );
  // Every published Text reads a font file the world ships — the automatic face
  // is substituted at compile time, because it is a CDN resolver a published
  // world cannot reach. Use the same publication version as the generated code.
  registerCompiledAssetBase(context);
  const props = [
    `config={${configName}}`,
    // A graph aimed at one of an Entity's two signs must not re-letter both.
    `componentId={${JSON.stringify(text.id)}}`,
    "fontDirectoryUrl={baseUrl}",
    ...(projectFont ? ["fontUrl={textPanelFontUrl}"] : []),
    ...(backgroundTexture ? ["map={textPanelMap}"] : []),
  ].join(" ");
  context.supportDeclarations.set(
    `text-panel:${componentName}`,
    `const ${componentName}: FC = () => {
  const baseUrl = useCompiledAssetBaseUrl();
${projectFont?.lines ?? ""}${backgroundTexture?.lines ?? ""}  return <XriftTextPanel ${props} />;
};`,
  );
  return `<${componentName} />`;
}

/**
 * Resolves the imported font file a Text renders with.
 *
 * The file is copied into the world like any other project Asset, so the
 * published world reads its lettering from its own files. A reference that
 * cannot be published is reported and dropped: the Text then ships with the
 * bundled catalog face rather than disappearing.
 */
function resolveTextProjectFont(
  entity: SceneEntity,
  text: TextComponent,
  context: CompileContext,
): { lines: string } | null {
  const fontAssetId = text.fontAssetId?.trim();
  if (!fontAssetId) return null;
  const asset = context.assets.assets[fontAssetId];
  if (asset?.kind !== "font") {
    addDiagnostic(context, {
      severity: "warning",
      code: "text-font-asset-missing",
      message:
        "テキストが参照するフォント素材が見つからないため、同梱の書体で出力します",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: text.id,
      assetId: fontAssetId,
      fieldPath: "fontAssetId",
    });
    return null;
  }
  context.referencedAssetIds.add(asset.id);
  const runtimeUrl = context.assetRuntimeUrls.get(asset.id);
  if (!runtimeUrl) {
    addDiagnostic(context, {
      severity: "warning",
      code: "text-font-asset-unsupported",
      message:
        "フォント素材を公開用にコピーできないため、同梱の書体で出力します",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: text.id,
      assetId: asset.id,
      fieldPath: "fontAssetId",
    });
    return null;
  }
  const assetPath = registerAssetUrl(asset, runtimeUrl, context);
  return {
    lines: `  const textPanelFontUrl = useCompiledAssetUrl(${assetPath});\n`,
  };
}

/**
 * Drops the background when its Texture cannot be published.
 *
 * A missing plate image is reported and the caption still ships: losing the
 * words as well would turn a broken asset reference into an empty wall.
 */
function resolveTextBackgroundTexture(
  entity: SceneEntity,
  text: TextComponent,
  context: CompileContext,
): { lines: string } | null {
  const background = text.background;
  if (background?.mode !== "texture") return null;
  const textureAssetId = background.textureAssetId?.trim() ?? "";
  if (!textureAssetId) {
    addDiagnostic(context, {
      severity: "warning",
      code: "text-background-texture-unset",
      message: "テキスト背景が画像に設定されていますが、テクスチャが未選択です",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: text.id,
      fieldPath: "background.textureAssetId",
    });
    return null;
  }
  context.referencedAssetIds.add(textureAssetId);
  const texture = getTextureAsset(context.assets, textureAssetId);
  const runtimeUrl = texture
    ? context.assetRuntimeUrls.get(texture.id)
    : undefined;
  if (!texture || !runtimeUrl) {
    addDiagnostic(context, {
      severity: "warning",
      code: "text-background-texture-missing",
      message: "テキスト背景のテクスチャを出力できないため、文字だけを出力します",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: text.id,
      assetId: textureAssetId,
      fieldPath: "background.textureAssetId",
    });
    return null;
  }
  const usesKtx2 = isPublishedAsKtx2(texture);
  registerCompiledTextureRuntime(context, usesKtx2);
  const urlConstant = registerAssetUrl(texture, runtimeUrl, context);
  const optionsConstant = generatedIdentifier(
    "TEXTURE_OPTIONS",
    `text-panel:${text.id}`,
  );
  const settings = texture.importSettings;
  context.supportDeclarations.set(
    `texture-options:${optionsConstant}`,
    `const ${optionsConstant}: CompiledTextureOptions = ${JSON.stringify({
      channel: 0,
      colorSpace: settings.colorSpace === "linear" ? "linear" : "srgb",
      flipY: settings.flipY,
      generateMipmaps: settings.generateMipmaps,
      magFilter: settings.sampler.magFilter,
      minFilter: settings.sampler.minFilter,
      wrapS: settings.sampler.wrapS,
      wrapT: settings.sampler.wrapT,
    })};`,
  );
  return {
    lines: `  const textPanelMapUrl = useCompiledAssetUrl(${urlConstant});
  const textPanelMap = useCompiledTexture(${
    usesKtx2 ? "useCompiledKtx2" : "useTexture"
  }(textPanelMapUrl), ${optionsConstant});
`,
  };
}

function compiledTextPanelConfig(text: TextComponent): Record<string, unknown> {
  return {
    text: text.text,
    color: text.color,
    fontSize: text.fontSize,
    ...(text.maxWidth === undefined ? {} : { maxWidth: text.maxWidth }),
    anchorX: text.anchorX,
    anchorY: text.anchorY,
    outlineWidth: text.outlineWidth,
    outlineColor: text.outlineColor,
    fontId: resolveRenderedTextFontId(text.fontId),
    ...(text.fontWeight === undefined ? {} : { fontWeight: text.fontWeight }),
    ...(text.textAlign === undefined ? {} : { textAlign: text.textAlign }),
    ...(text.lineHeight === undefined ? {} : { lineHeight: text.lineHeight }),
    ...(text.letterSpacing === undefined
      ? {}
      : { letterSpacing: text.letterSpacing }),
    ...(text.background === undefined ? {} : { background: text.background }),
  };
}

function registerCompiledTextPanelRuntime(context: CompileContext): void {
  context.extraImports.add(
    'import { XriftTextPanel } from "./xrift-studio/text-panel-runtime";',
  );
  context.extraImports.add(
    'import type { XriftTextPanelConfig } from "./xrift-studio/text-panel-layout";',
  );
}

/**
 * Emits the Image component as the shared runtime quad.
 *
 * The quad is sized from the decoded picture at runtime, so the emission
 * hands over the config and the loaded Texture and lets the same object the
 * editor drew decide the height — emitting a `<mesh>` with a guessed plane
 * would put a photo at a different shape than the editor showed.
 */
function renderImage(
  entity: SceneEntity,
  image: ImageComponent,
  context: CompileContext,
): string {
  registerCompiledImageQuadRuntime(context);
  context.reactTypeImports.add("FC");
  const configName = generatedIdentifier("IMAGE_QUAD_CONFIG", `${entity.id}:${image.id}`);
  context.supportDeclarations.set(
    `image-quad-config:${configName}`,
    `const ${configName}: XriftImageQuadConfig = ${JSON.stringify(
      compiledImageQuadConfig(image),
    )};`,
  );
  const texture = resolveImageTexture(entity, image, context);
  const componentName = generatedIdentifier(
    "CompiledImageQuad",
    `${entity.id}:${image.id}`,
  );
  const props = [
    `config={${configName}}`,
    // A graph aimed at one of an Entity's two pictures must not fade both.
    `componentId={${JSON.stringify(image.id)}}`,
    ...(texture ? ["map={imageQuadMap}", "awaitingMap"] : []),
  ].join(" ");
  context.supportDeclarations.set(
    `image-quad:${componentName}`,
    `const ${componentName}: FC = () => {
${texture?.lines ?? ""}  return <XriftImageQuad ${props} />;
};`,
  );
  return `<${componentName} />`;
}

/**
 * Drops the picture when its Texture cannot be published.
 *
 * A missing picture is reported and the quad still ships as its tinted
 * plate: the author sees exactly the empty frame the editor showed, and the
 * diagnostic says which Asset to fix.
 */
function resolveImageTexture(
  entity: SceneEntity,
  image: ImageComponent,
  context: CompileContext,
): { lines: string } | null {
  const textureAssetId = image.textureAssetId?.trim() ?? "";
  if (!textureAssetId) {
    addDiagnostic(context, {
      severity: "warning",
      code: "image-texture-unset",
      message: "画像にテクスチャが未選択のため、色だけの板を出力します",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: image.id,
      fieldPath: "textureAssetId",
    });
    return null;
  }
  context.referencedAssetIds.add(textureAssetId);
  const texture = getTextureAsset(context.assets, textureAssetId);
  const runtimeUrl = texture
    ? context.assetRuntimeUrls.get(texture.id)
    : undefined;
  if (!texture || !runtimeUrl) {
    addDiagnostic(context, {
      severity: "warning",
      code: "image-texture-missing",
      message: "画像のテクスチャを出力できないため、色だけの板を出力します",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: image.id,
      assetId: textureAssetId,
      fieldPath: "textureAssetId",
    });
    return null;
  }
  const usesKtx2 = isPublishedAsKtx2(texture);
  registerCompiledTextureRuntime(context, usesKtx2);
  const urlConstant = registerAssetUrl(texture, runtimeUrl, context);
  const optionsConstant = generatedIdentifier(
    "TEXTURE_OPTIONS",
    `image-quad:${image.id}`,
  );
  const settings = texture.importSettings;
  context.supportDeclarations.set(
    `texture-options:${optionsConstant}`,
    `const ${optionsConstant}: CompiledTextureOptions = ${JSON.stringify({
      channel: 0,
      colorSpace: settings.colorSpace === "linear" ? "linear" : "srgb",
      flipY: settings.flipY,
      generateMipmaps: settings.generateMipmaps,
      magFilter: settings.sampler.magFilter,
      minFilter: settings.sampler.minFilter,
      wrapS: settings.sampler.wrapS,
      wrapT: settings.sampler.wrapT,
    })};`,
  );
  return {
    lines: `  const imageQuadMapUrl = useCompiledAssetUrl(${urlConstant});
  const imageQuadMap = useCompiledTexture(${
    usesKtx2 ? "useCompiledKtx2" : "useTexture"
  }(imageQuadMapUrl), ${optionsConstant});
`,
  };
}

function compiledImageQuadConfig(image: ImageComponent): Record<string, unknown> {
  return {
    width: image.width,
    ...(image.height === undefined ? {} : { height: image.height }),
    anchorX: image.anchorX,
    anchorY: image.anchorY,
    color: image.color,
    opacity: image.opacity,
    alphaMode: image.alphaMode,
    doubleSided: image.doubleSided,
    lit: image.lit,
  };
}

function registerCompiledImageQuadRuntime(context: CompileContext): void {
  context.extraImports.add(
    'import { XriftImageQuad } from "./xrift-studio/image-quad-runtime";',
  );
  context.extraImports.add(
    'import type { XriftImageQuadConfig } from "./xrift-studio/image-quad-layout";',
  );
}

function renderAudioSource(
  entity: SceneEntity,
  audio: AudioSourceComponent,
  context: CompileContext,
): string | null {
  const audioAssetId = audio.audioAssetId?.trim() ?? "";
  registerCompiledAudioRuntime(context);
  if (!audio.enabled) {
    return `<XriftAudioSource componentId=${JSON.stringify(audio.id)} audioAssetId=${JSON.stringify(audioAssetId)} assetUrl={null} sourceStatus="missing" enabled={false} volume={${formatNumber(audio.volume)}} loop={${audio.loop}} autoplay={${audio.autoplay}} spatial={${audio.spatial}} refDistance={${formatNumber(audio.refDistance)}} rolloffFactor={${formatNumber(audio.rolloffFactor)}} maxDistance={${formatNumber(audio.maxDistance)}} />`;
  }
  if (!audioAssetId) {
    addDiagnostic(context, {
      severity: "warning",
      code: "audio-source-asset-missing",
      message: audio.sourceUrl?.trim()
        ? "直接URLの音源は出力されません。MP3またはWAVを音声素材として取り込んでください"
        : "音声素材が未設定のため、音声を出力しません",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: audio.id,
      fieldPath: "audioAssetId",
    });
    return null;
  }
  context.referencedAssetIds.add(audioAssetId);
  const asset = getAudioAsset(context.assets, audioAssetId);
  if (!asset) {
    addDiagnostic(context, {
      severity: "blocking",
      code: "audio-source-asset-invalid",
      message: "音源の参照先が音声素材ではありません",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: audio.id,
      assetId: audioAssetId,
      fieldPath: "audioAssetId",
    });
    return null;
  }
  const runtimeUrl = context.assetRuntimeUrls.get(asset.id);
  if (!runtimeUrl) {
    addDiagnostic(context, {
      severity: "blocking",
      code: "audio-asset-source-unsupported",
      message: "音声素材はプロジェクト内のMP3またはWAVファイルである必要があります",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: audio.id,
      assetId: asset.id,
      fieldPath: "audioAssetId",
    });
    return null;
  }
  const assetPath = registerAssetUrl(asset, runtimeUrl, context);

  context.supportDeclarations.set(
    "audio-source",
    `const XRiftStudioCompiledAudioSource: FC<{
  componentId: string;
  audioAssetId: string;
  assetPath: string;
  volume: number;
  loop: boolean;
  autoplay: boolean;
  spatial: boolean;
  refDistance: number;
  rolloffFactor: number;
  maxDistance: number;
}> = ({ componentId, audioAssetId, assetPath, ...props }) => {
  const assetUrl = useCompiledAssetUrl(assetPath);
  return <XriftAudioSource componentId={componentId} audioAssetId={audioAssetId} assetUrl={assetUrl} sourceStatus="available" enabled {...props} />;
};`,
  );

  return `<XRiftStudioCompiledAudioSource componentId=${JSON.stringify(audio.id)} audioAssetId=${JSON.stringify(audioAssetId)} assetPath={${assetPath}} volume={${formatNumber(audio.volume)}} loop={${audio.loop}} autoplay={${audio.autoplay}} spatial={${audio.spatial}} refDistance={${formatNumber(audio.refDistance)}} rolloffFactor={${formatNumber(audio.rolloffFactor)}} maxDistance={${formatNumber(audio.maxDistance)}} />`;
}

function registerCompiledAudioRuntime(context: CompileContext): void {
  context.extraImports.add(
    'import { XriftAudioSource } from "./xrift-studio/audio-source-runtime";',
  );
}

function renderSpawnPoint(
  entity: SceneEntity,
  componentId: string,
  target: "player" | "item-preview",
  transform: TransformComponent | undefined,
  context: CompileContext,
): string | null {
  if (context.projectKind !== "world" || target !== "player") {
    addDiagnostic(context, {
      severity: "warning",
      code: "editor-only-spawn-point",
      message: "アイテムプレビュー用の基準点は公開データへ出力しません",
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId,
    });
    return null;
  }
  context.imports.add("SpawnPoint");
  const yaw = ((transform?.rotation[1] ?? 0) * 180) / Math.PI;
  return `<SpawnPoint yaw={${formatNumber(yaw)}} />`;
}

/**
 * The `Grabbable` callbacks a Node Graph listens to, as generated expressions.
 *
 * These are the same four lines the Runtime JSON adapter passes, so both
 * publish paths report a grab to the graph the same way. `onGrab` and
 * `onRelease` go through `emitXriftGrabHold`, which keeps the graph on the
 * screen of the player holding the object.
 */
function renderGrabEventBindings(
  entityId: string,
  usage: { hold: boolean; use: boolean } | undefined,
): Record<string, string> {
  const id = JSON.stringify(entityId);
  return {
    ...(usage?.hold
      ? {
          onGrab: `(event) => emitXriftGrabHold(${id}, "grab", event)`,
          onRelease: `(event) => emitXriftGrabHold(${id}, "release", event)`,
        }
      : {}),
    ...(usage?.use
      ? {
          onUseStart: `() => emitXriftInteraction(${id}, "use-start")`,
          onUseEnd: `() => emitXriftInteraction(${id}, "use-end")`,
        }
      : {}),
  };
}

/** Registry callbacks whose generated expression calls each bus function. */
const EMIT_INTERACTION_BINDINGS: ReadonlySet<string> = new Set([
  "onInteract",
  "onUseStart",
  "onUseEnd",
]);
const EMIT_GRAB_HOLD_BINDINGS: ReadonlySet<string> = new Set([
  "onGrab",
  "onRelease",
]);

function renderRegisteredXriftComponent(
  entity: SceneEntity,
  component: XRiftComponent,
  context: CompileContext,
  localContent: string[],
  wrappers: RenderedXriftWrapper[],
  bindingOverrides: Readonly<Record<string, string>> = {},
): void {
  component.assetReferences.forEach((assetId) => context.referencedAssetIds.add(assetId));
  const compiled = compileXriftComponent(
    component,
    context.projectKind,
    {
      sceneId: context.scene.sceneId,
      entityId: entity.id,
      componentId: component.id,
    },
    bindingOverrides,
  );
  compiled.diagnostics.forEach((diagnostic) => addDiagnostic(context, diagnostic));
  // An Item placed twice is the same code twice, with every authored id in
  // both, and XRift keys a grab, a seat, a screen and a board's state by them.
  // So an Item renders such a Component through `withXriftPlacement`, which
  // puts the placement's id in front and has its callbacks report as that
  // placement. A world is not placed, and its code is left as it was.
  const placedIdField =
    context.projectKind === "item"
      ? compiled.definition?.fields.find(
          (field) => field.kind === "string" && field.uniqueWithinScene,
        )?.name
      : undefined;
  const register = () => {
    // `emitXriftInteraction` is imported only once a registry callback actually
    // takes the override. An Entity whose Trigger has no Interactable renders
    // no `onInteract`, and an unused import fails the published world's `tsc`.
    const applied = compiled.appliedBindingOverrides ?? [];
    if (applied.some((name) => EMIT_INTERACTION_BINDINGS.has(name))) {
      context.extraImports.add(
        'import { emitXriftInteraction } from "./xrift-studio/interaction-trigger-runtime";',
      );
    }
    if (applied.some((name) => EMIT_GRAB_HOLD_BINDINGS.has(name))) {
      context.extraImports.add(
        'import { emitXriftGrabHold } from "./xrift-studio/interaction-trigger-runtime";',
      );
    }
    const importName = compiled.importName;
    const localName = placedIdField && importName ? `Unplaced${importName}` : importName;
    if (importName === "Interactable") {
      context.extraImports.add(`import { XriftInteractable as ${localName} } from "./xrift-studio/interactable";`);
    } else if (importName) {
      context.imports.add(localName === importName ? importName : `${importName} as ${localName}`);
    }
    if (placedIdField && importName) {
      context.extraImports.add('import { withXriftPlacement } from "./xrift-studio/placement";');
      context.supportDeclarations.set(
        `${PLACED_COMPONENT_DECLARATION_PREFIX}${importName}`,
        `const ${importName} = withXriftPlacement(${localName}, ${JSON.stringify(placedIdField)});`,
      );
    }
    compiled.reactValueImports.forEach((name) => context.reactValueImports.add(name));
    compiled.reactTypeImports.forEach((name) => context.reactTypeImports.add(name));
    compiled.supportDeclarations.forEach((declaration) =>
      context.supportDeclarations.set(declaration.key, declaration.source),
    );
  };
  if (compiled.mode === "wrapper" && compiled.jsx) {
    // Registered by `renderEntity` once it knows the wrapper has something to
    // hold.
    wrappers.push({
      jsx: compiled.jsx,
      componentId: component.id,
      importName: compiled.importName ?? component.schemaId,
      childrenRequired:
        compiled.definition?.attachBehavior.childrenRequired ?? false,
      register,
    });
    return;
  }
  register();
  if (compiled.mode === "leaf" && compiled.jsx) localContent.push(compiled.jsx);
}

function diagnoseReferencedUnsupportedAssets(context: CompileContext): void {
  for (const assetId of [...context.referencedAssetIds].sort()) {
    const asset = context.assets.assets[assetId];
    if (!asset) {
      // A Component that names a missing Asset has already said so, with the
      // Entity it sits on. A second line without a place would count one
      // deleted material as two problems.
      if (
        context.diagnostics.some(
          (diagnostic) =>
            diagnostic.severity === "blocking" && diagnostic.assetId === assetId,
        )
      ) {
        continue;
      }
      addDiagnostic(context, {
        severity: "blocking",
        code: "referenced-asset-missing",
        message: "参照先素材が見つかりません",
        sceneId: context.scene.sceneId,
        assetId,
      });
    } else if (
      (asset.kind === "texture" || asset.kind === "skybox" || asset.kind === "model" || asset.kind === "audio") &&
      !context.assetRuntimeUrls.has(asset.id)
    ) {
      addDiagnostic(
        context,
        unsupportedAssetDiagnostic(
          asset,
          `${asset.kind}-asset-source-unsupported`,
          `${asset.name}のファイル形式または保存場所は公開に対応していません`,
          "blocking",
        ),
      );
    } else if (asset.kind === "template" && !isPrefabAsset(asset)) {
      addDiagnostic(context, unsupportedAssetDiagnostic(asset, "prefab-asset-unsupported", "テンプレート・プレハブ素材の展開は未対応です", "blocking"));
    }
  }
}

/**
 * Repeats the Editor's Play-runtime warnings on the publish side.
 *
 * The canonical graph is published intact either way, so these are warnings,
 * not blockers. What they prevent is the split where the Editor marks a node
 * as unsupported and the publish result says nothing, leaving an author to
 * believe the graph gained behavior by being uploaded.
 */
/**
 * Reports Text left on a font Studio no longer ships.
 *
 * Studio used to offer a catalog of families it downloaded from a CDN. Those
 * files cannot travel with a published world, so the catalog is now the one
 * family Studio bundles. A document that still names a removed family renders,
 * but on the automatic face rather than the one its author chose — a change to
 * the lettering that would otherwise only be visible by looking at the world.
 */
function diagnoseUnbundledTextFonts(
  scene: SceneDocument,
  diagnostics: CompilerDiagnostic[],
): void {
  for (const entity of Object.values(scene.entities).sort((left, right) =>
    left.id.localeCompare(right.id),
  )) {
    for (const component of entity.components) {
      if (component.type !== "text") continue;
      const fontId = component.fontId;
      // The automatic face is a deliberate choice and is substituted with the
      // bundled fallback at publish time, so it is not worth a warning. An id
      // that is neither is a stale document the author should look at.
      if (
        !fontId ||
        fontId === AUTOMATIC_TEXT_FONT_ID ||
        getTextFontDefinition(fontId)
      ) {
        continue;
      }
      diagnostics.push({
        severity: "warning",
        code: "text-font-not-bundled",
        message: `書体「${fontId}」はStudioに同梱されていないため、同梱の書体で表示されます。設定で書体を選び直してください。`,
        entityId: entity.id,
        componentId: component.id,
        fieldPath: "fontId",
      });
    }
  }
}

function diagnoseInteractivityRuntimeSupport(
  assets: AssetManifest,
  diagnostics: CompilerDiagnostic[],
): void {
  for (const asset of Object.values(assets.assets).sort((left, right) =>
    left.id.localeCompare(right.id),
  )) {
    if (asset.kind !== "interactivity") continue;
    for (const diagnostic of collectInteractivityRuntimeDiagnostics(asset.extension)) {
      diagnostics.push({
        severity: "warning",
        code: "interactivity-operation-not-executed",
        message: diagnostic.message,
        assetId: asset.id,
        fieldPath: diagnostic.path,
      });
    }
  }
}

function diagnoseUnsupportedAssets(
  assets: AssetManifest,
  diagnostics: CompilerDiagnostic[],
): void {
  const diagnosed = new Set(diagnostics.flatMap((diagnostic) => diagnostic.assetId ? [diagnostic.assetId] : []));
  for (const asset of Object.values(assets.assets).sort((left, right) => left.id.localeCompare(right.id))) {
    if (diagnosed.has(asset.id)) continue;
    if (
      (asset.kind === "template" && !isPrefabAsset(asset)) ||
      ((asset.kind === "texture" || asset.kind === "skybox" || asset.kind === "model" || asset.kind === "audio" || asset.kind === "font") &&
        !isAssetSupportedByCompiler(asset))
    ) {
      diagnostics.push(
        unsupportedAssetDiagnostic(
          asset,
          "unused-unsupported-asset",
          `${asset.kind} 素材は未使用のため出力に含まれません`,
          "warning",
        ),
      );
    }
  }
}

function createAssetCopyPlan(
  assets: AssetManifest,
  diagnostics: CompilerDiagnostic[],
  outputMode: NonNullable<VisualCompilerOptions["outputMode"]>,
): AssetCopyPlanEntry[] {
  const plan: AssetCopyPlanEntry[] = [];
  const targets = new Set<string>();
  for (const asset of Object.values(assets.assets).sort((left, right) => left.id.localeCompare(right.id))) {
    // Prefab JSON is an authoring document hashed into provenance and expanded
    // into generated source. It must never be copied into public runtime assets.
    if (isPrefabAsset(asset)) continue;
    // Script sources are emitted as staging overlay modules and imported
    // statically, never copied into public runtime assets. See script-emit.ts.
    if (asset.kind === "script" || asset.kind === "shader") continue;
    if (asset.source.kind !== "project") continue;
    if (asset.kind === "lightmap") {
      // ライトマップは画像とUV2データの二つで一組。エディターが描画に使っている
      // ファイルを、焼き直しも変換もせずにそのままコピーする。
      const files = [asset.source.relativePath, asset.lightmap.dataPath];
      if (!files.every(isSafeRelativePath)) {
        diagnostics.push({
          severity: "blocking",
          code: "asset-copy-source-invalid",
          message: "ライトマップのコピー元がプロジェクト内のパスではありません",
          assetId: asset.id,
          fieldPath: "source.relativePath",
        });
        continue;
      }
      for (const sourceRelativePath of files) {
        const fileName = sourceRelativePath.split("/").filter(Boolean).pop() ?? "lightmap.bin";
        const targetRelativePath =
          outputMode === "classic-runtime"
            ? `public/${PUBLISHED_RUNTIME_ASSET_PREFIX}${safeFileSegment(asset.id)}-${safeFileSegment(fileName)}`
            : `public/xrift-studio-${safeFileSegment(asset.id)}-${safeFileSegment(fileName)}`;
        targets.add(targetRelativePath);
        plan.push({
          assetId: asset.id,
          sourceRelativePath,
          targetRelativePath,
          purpose: "other",
          supportedByCompiler: asset.status === "ready",
        });
      }
      continue;
    }
    if (!isSafeRelativePath(asset.source.relativePath)) {
      diagnostics.push({
        severity: "blocking",
        code: "asset-copy-source-invalid",
        message: "素材のコピー元がプロジェクト内のパスではありません",
        assetId: asset.id,
        fieldPath: "source.relativePath",
      });
      continue;
    }
    if (!isAllowedStaticAssetSource(asset)) {
      diagnostics.push({
        severity: "blocking",
        code: "asset-copy-source-type-unsupported",
        message: "素材の種類と拡張子が、公開できる素材の一覧に含まれていません",
        assetId: asset.id,
        fieldPath: "source.relativePath",
      });
      continue;
    }
    // Copy the asset currently rendered by the editor without resizing or encoding.
    const fileName =
      asset.source.relativePath.split("/").filter(Boolean).pop() ?? "asset.bin";
    const targetRelativePath =
      outputMode === "classic-runtime"
        ? `public/${PUBLISHED_RUNTIME_ASSET_PREFIX}${safeFileSegment(asset.id)}-${safeFileSegment(fileName)}`
        : `public/xrift-studio-${safeFileSegment(asset.id)}-${safeFileSegment(fileName)}`;
    if (targets.has(targetRelativePath)) {
      diagnostics.push({
        severity: "blocking",
        code: "asset-copy-target-collision",
        message: "複数素材のコピー先パスが衝突しています",
        assetId: asset.id,
        fieldPath: "source.relativePath",
      });
      continue;
    }
    targets.add(targetRelativePath);
    plan.push({
      assetId: asset.id,
      sourceRelativePath: asset.source.relativePath,
      targetRelativePath,
      purpose: assetPurpose(asset),
      supportedByCompiler: isAssetSupportedByCompiler(asset),
    });
  }
  return plan;
}

function addDiagnostic(context: CompileContext, diagnostic: CompilerDiagnostic): void {
  const key = [diagnostic.severity, diagnostic.code, diagnostic.sceneId, diagnostic.entityId, diagnostic.componentId, diagnostic.assetId, diagnostic.fieldPath].join("|");
  if (context.diagnosticKeys.has(key)) return;
  context.diagnosticKeys.add(key);
  context.diagnostics.push(diagnostic);
}

function deduplicateDiagnostics(
  diagnostics: readonly CompilerDiagnostic[],
): CompilerDiagnostic[] {
  const seen = new Set<string>();
  return diagnostics.filter((diagnostic) => {
    const key = [
      diagnostic.severity,
      diagnostic.code,
      diagnostic.sceneId,
      diagnostic.prefabId,
      diagnostic.entityId,
      diagnostic.componentId,
      diagnostic.assetId,
      diagnostic.fieldPath,
      diagnostic.message,
    ].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function componentDiagnostic(
  entity: SceneEntity,
  componentId: string,
  code: string,
  message: string,
  assetId?: string,
): CompilerDiagnostic {
  return { severity: "blocking", code, message, entityId: entity.id, componentId, assetId };
}

function entityDiagnostic(
  entity: SceneEntity,
  code: string,
  message: string,
  severity: CompilerDiagnostic["severity"],
): CompilerDiagnostic {
  return { severity, code, message, entityId: entity.id };
}

function unsupportedAssetDiagnostic(
  asset: SceneAsset,
  code: string,
  message: string,
  severity: CompilerDiagnostic["severity"],
): CompilerDiagnostic {
  return { severity, code, message, assetId: asset.id };
}

function geometryJsx(
  geometry: PrimitiveGeometry,
  context: CompileContext,
  cylinder?: XriftCylinderGeometryOptions,
): string {
  context.extraImports.add('import { XriftPrimitiveGeometry } from "./xrift-studio/primitive-geometry";');
  includePrimitiveGeometry(context);
  if (geometry === "cylinder" && cylinder) {
    return `<XriftPrimitiveGeometry primitive="cylinder" cylinder={${JSON.stringify(cylinder)}} />`;
  }
  return `<XriftPrimitiveGeometry primitive=${JSON.stringify(geometry)} />`;
}

function includePrimitiveGeometry(context: CompileContext): void {
  for (const [name, source] of [
    ["primitive-geometry.tsx", primitiveGeometrySource],
    ["cylinder-geometry.ts", cylinderGeometrySource],
    ["extrude-geometry.ts", extrudeGeometrySource],
    ["extrude-profile.ts", extrudeProfileSource],
  ]) {
    const path = `src/xrift-studio/${name}`;
    context.runtimeOverlayFiles.set(path, compilerFile(path, source!));
  }
}

function generateXriftJson(
  kind: VisualProjectKind,
  title: string,
  description: string,
  settings?: SceneSettings,
  permissions?: ResolvedPublishPermissions,
  items: string[] = [],
): string {
  // physics and camera are world-only in xrift.json; an item has neither, and
  // emitting them would produce a config the CLI does not recognise.
  const worldSettings =
    kind === "world" && settings
      ? {
          physics: {
            gravity: settings.physics.gravity,
            allowInfiniteJump: settings.physics.allowInfiniteJump,
          },
          camera: {
            near: settings.camera.near,
            far: settings.camera.far,
          },
        }
      : {};
  return stableSerializeJson({
    [kind]: {
      distDir: "./dist",
      title,
      description,
      thumbnailPath: "thumbnail.png",
      buildCommand: "npm run build",
      ignore: ["**/.DS_Store", "**/Thumbs.db", "**/*.js.map", "**/*.d.ts", "**/*.d.ts.map", "**/.gitkeep"],
      ...worldSettings,
      ...(kind === "world" && items.length > 0 ? { items } : {}),
      // `permissions` applies to both kinds, unlike physics and camera above.
      ...publishPermissionsJson(permissions),
    },
  });
}

function compilerFile(
  relativePath: string,
  content: string,
  kind: CompilerOverlayFile["kind"] = "source",
): CompilerOverlayFile {
  return { relativePath, content, kind, owner: "xrift-studio-compiler" };
}

function vectorProp(value: Vec3): string {
  return `[${value.map(formatNumber).join(", ")}]`;
}

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return "0";
  if (Object.is(value, -0)) return "0";
  // Preserve the viewport's values; decimal rounding changes transforms and
  // translucent material output even when the original assets are unchanged.
  return String(value);
}

function colorToHex(value: readonly number[]): string {
  return `#${value.slice(0, 3).map((entry) => Math.round(Math.max(0, Math.min(1, entry)) * 255).toString(16).padStart(2, "0")).join("")}`;
}

function indent(value: string, levels: number): string {
  const prefix = "  ".repeat(levels);
  return value.split("\n").map((line) => `${prefix}${line}`).join("\n");
}

function safeFileSegment(value: string): string {
  const normalized = value.trim().replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  return normalized || "untitled";
}

function generatedIdentifier(prefix: string, value: string): string {
  const stem = value
    .trim()
    .replace(/[^a-zA-Z0-9_$]+/g, "_")
    .replace(/^([^a-zA-Z_$])/, "_$1")
    .slice(0, 36);
  return `${prefix}_${stem || "asset"}_${sha256Utf8(value).slice(0, 8)}`;
}

function compiledAssetBaseSource(): string {
  return `${publishedAssetBaseSource.replace(/^export /gm, "")}
const compiledAssetModuleBaseUrl = publishedAssetBaseUrl(import.meta.url);
const useCompiledAssetBaseUrl = (): string => {
  const { baseUrl } = useXRift();
  return compiledAssetModuleBaseUrl ?? baseUrl;
};`;
}

function registerCompiledAssetBase(context: CompileContext): void {
  context.imports.add("useXRift");
  context.supportDeclarations.set("asset-url:00-base", compiledAssetBaseSource());
}

function registerAssetUrl(
  asset: SceneAsset,
  runtimeUrl: string,
  context: CompileContext,
): string {
  const constantName = generatedIdentifier("ASSET_URL", asset.id);
  registerCompiledAssetBase(context);
  context.supportDeclarations.set(
    "asset-url:00-runtime",
    `const useCompiledAssetUrl = (assetPath: string): string => {
  const baseUrl = useCompiledAssetBaseUrl();
  return \`\${baseUrl}\${assetPath}\`;
};`,
  );
  context.supportDeclarations.set(
    `asset-url:${constantName}`,
    `const ${constantName} = ${JSON.stringify(runtimeUrl)} as const;`,
  );
  return constantName;
}

function publicAssetPath(targetRelativePath: string): string {
  const normalized = targetRelativePath.replace(/\\/g, "/");
  return normalized.startsWith("public/")
    ? normalized.slice("public/".length)
    : normalized.replace(/^\/+/, "");
}

function isSafeRelativePath(value: string): boolean {
  const normalized = value.replace(/\\/g, "/");
  return (
    normalized.length > 0 &&
    !normalized.startsWith("/") &&
    !/^[a-zA-Z]:/.test(normalized) &&
    !normalized.includes("://") &&
    normalized.split("/").every((segment) => segment && segment !== "." && segment !== "..")
  );
}

function isAllowedStaticAssetSource(asset: SceneAsset): boolean {
  if (asset.source.kind !== "project") return false;
  const extension = fileExtension(asset.source.relativePath);
  if (asset.kind === "model") {
    return ["glb", "gltf", "obj", "vrm"].includes(extension);
  }
  if (asset.kind === "texture") {
    return isEnvironmentTextureAsset(asset)
      ? ["hdr", "exr", "png", "jpg", "jpeg", "webp", "avif", "gif", "bmp", "svg"].includes(extension)
      : ["png", "jpg", "jpeg", "webp", "avif", "gif", "bmp", "svg", "ktx2"].includes(extension);
  }
  if (asset.kind === "skybox") return ["hdr", "exr", "png", "jpg", "jpeg", "webp", "avif", "gif", "bmp", "svg"].includes(extension);
  if (asset.kind === "audio")
    return ["mp3", "wav", "ogg", "flac", "m4a", "webm"].includes(extension);
  // troika parses these three and rejects WOFF2, which import already refuses.
  if (asset.kind === "font") return ["ttf", "otf", "woff"].includes(extension);
  return false;
}

function isAssetSupportedByCompiler(asset: SceneAsset): boolean {
  if (
    asset.status !== "ready" ||
    asset.source.kind !== "project" ||
    !isSafeRelativePath(asset.source.relativePath) ||
    !isAllowedStaticAssetSource(asset)
  ) {
    return false;
  }
  if (asset.kind === "model") return true;
  if (asset.kind === "audio") return true;
  if (asset.kind === "font") return true;
  if (asset.kind === "skybox") return ["hdr", "exr", "png", "jpg", "jpeg", "webp", "avif", "gif", "bmp", "svg"].includes(fileExtension(asset.source.relativePath));
  // Pending image-processing settings do not alter publication assets.
  return asset.kind === "texture";
}

function fileExtension(relativePath: string): string {
  const fileName = relativePath.split("/").pop() ?? "";
  const index = fileName.lastIndexOf(".");
  return index >= 0 ? fileName.slice(index + 1).toLowerCase() : "";
}

function assetPurpose(asset: SceneAsset): AssetCopyPlanEntry["purpose"] {
  if (isEnvironmentTextureAsset(asset)) return "skybox";
  if (
    asset.kind === "texture" ||
    asset.kind === "skybox" ||
    asset.kind === "model" ||
    asset.kind === "audio" ||
    asset.kind === "font" ||
    asset.kind === "particle"
  ) return asset.kind;
  if (asset.kind === "template") return "prefab";
  return "other";
}

function generateRuntimeAdapterSource(kind: VisualProjectKind): string {
  const component = kind === "world" ? "World" : "Item";
  const runtimeComponent = kind === "world" ? "XriftWorld" : "XriftItem";
  const physicsProp = kind === "world" ? ' physics="inherit"' : "";
  const defaultExport = kind === "item" ? `\nexport default ${component};\n` : "";
  // Pin the manifest to the same module version, just like Classic JSX assets.
  return `import type { FC } from "react";
import { useXRift } from "@xrift/world-components";
import { ${runtimeComponent} } from "xrift-studio-runtime/react-three-fiber";

${compiledAssetBaseSource()}

export interface ${component}Props {
  position?: [number, number, number];
  scale?: number;
}

export const ${component}: FC<${component}Props> = ({ position = [0, 0, 0], scale = 1 }) => {
  const baseUrl = useCompiledAssetBaseUrl();
  return (
    <group position={position} scale={scale}>
      <${runtimeComponent} manifest={\`\${baseUrl}${PUBLISHED_RUNTIME_MANIFEST_FILE}\`}${physicsProp} />
    </group>
  );
};${defaultExport}`;
}

function emptySource(kind: VisualProjectKind): string {
  const component = kind === "world" ? "World" : "Item";
  const defaultExport = kind === "item" ? `\nexport default ${component};\n` : "";
  return `import type { FC } from "react";\n\nexport const ${component}: FC = () => <group />;${defaultExport}`;
}
