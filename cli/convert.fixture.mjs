import {
  runStarterTemplateFixtureAssertions,
  runVisualCompilerFixtureAssertions,
  runXriftMcpEditorToolFixtures,
  runXriftMcpProjectToolFixtures,
  runXriftComponentPlacementFixtureAssertions,
  runPlaySessionFixtureAssertions,
  runTerrainFixtureAssertions,
  compileGrassAppearanceTypecheckWorld,
  runTerrainGrassFixtureAssertions,
  runTerrainGrassPublishFixtureAssertions,
  runTerrainPresetFixtureAssertions,
  runAssetImportTransactionFixtureAssertions,
  runModelOptimizationFixtureAssertions,
  runModelAnimationGroupFixtureAssertions,
  runAudioImportFixtureAssertions,
  runBuiltinPrefabCatalogFixtureAssertions,
  runClassicProjectImportFixtureAssertions,
  runMaterialExtensionFixtureAssertions,
  runDocumentAssetCreationFixtureAssertions,
  runEditorSessionHierarchyFixtureAssertions,
  runEntityBoundsFixtureAssertions,
  runModelCompanionBatchFixtureAssertions,
  runModelHierarchyFixtureAssertions,
  runModelImportContractFixtureAssertions,
  runModelReimportImpactFixtureAssertions,
  runOpenBrushFixtureAssertions,
  runVisualPublishFixtureAssertions,
  runVisualUploadFixtureAssertions,
  runRuntimeSpawnFixtureAssertions,
  runSkyboxImportFixtureAssertions,
  runSkyShaderFixtureAssertions,
  runGizmoFocusFixtureAssertions,
  runGizmoSnapFixtureAssertions,
  runWindContractFixtureAssertions,
  runWaterShaderFixtureAssertions,
  runUnityPackageImportFixture,
} from "../src/lib/visual-editor/fixtures.ts";
import { compilePlacedItemProject } from "../src/lib/visual-editor/compiler/fixture.ts";
import { runFoliageShaderFixtureAssertions } from "../src/lib/visual-editor/foliage-shader.fixture.ts";
import { runSceneLoadStateFixtureAssertions } from "../src/components/visual-editor/scene-load-state.fixture.ts";
import { runMeshColliderGeometryFixtureAssertions } from "../src/lib/visual-editor/mesh-collider-geometry.fixture.ts";
import { runMeshCollisionActionsFixtureAssertions } from "../src/lib/visual-editor/mesh-collision-actions.fixture.ts";
import { runAuthoringWorkflowFixtureAssertions } from "../src/lib/visual-editor/authoring-workflow.fixture.ts";
import { runHierarchyTransferFixtureAssertions } from "../src/lib/visual-editor/hierarchy-transfer.fixture.ts";
import { runEditorUiDefaultsFixtureAssertions } from "../src/components/visual-editor/editor-ui-defaults.fixture.ts";
import { runWorldAssetImportFixtureAssertions as assertWorldAssetImports } from "../src/lib/visual-editor/scripting/world-asset-import.fixture.ts";
import { runRuntimePackageFixtureAssertions } from "../src/lib/visual-editor/compiler/runtime-packages.fixture.ts";
import { spawn } from "node:child_process";
import { runModelDownloadFixtureAssertions } from "../src/lib/visual-editor/model-download.fixture.ts";
import { runModelInstancingFixtureAssertions } from "../src/lib/visual-editor/model-instancing.fixture.ts";
import { runLightBakeFixtureAssertions } from "../src/lib/visual-editor/light-bake/light-bake.fixture.ts";
import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { convertVisualProject, ConvertError } from "./convert.mjs";
import { createPrototypeProject } from "../src/lib/visual-editor/prototype-project.ts";
import {
  assetManifestCodec,
  sceneDocumentCodec,
  visualProjectDocumentCodec,
} from "../src/lib/visual-editor/serialization.ts";
import { XriftThreeLoader } from "../packages/xrift-studio-runtime/src/three/index.ts";
import { compileVisualProject } from "../src/lib/visual-editor/compiler/index.ts";
import {
  attributeBuildTypeErrors,
  formatScriptTypeErrorSummary,
  parseTypeScriptBuildDiagnostics,
} from "../src/lib/visual-editor/script-type-errors.ts";
import { createStagedTypecheckWorldDocuments } from "../src/lib/visual-editor/compiler/staged-world.fixture.ts";
import {
  generateClassicEntrySource,
  planClassicExportFiles,
} from "../src/lib/visual-editor/classic-export.ts";
import { createStarterWorldProject } from "../src/lib/visual-editor/starter-templates.ts";
import { prepareStarterVisualProject } from "../src/lib/visual-editor/persistence.ts";
import { compileStagedTypecheckWorld } from "../src/lib/visual-editor/compiler/staged-world.fixture.ts";
import * as runtimeEmission from "../src/lib/visual-editor/compiler/script-emit.ts";
import { runClassicExportFixtureAssertions } from "../src/lib/visual-editor/classic-export.fixture.ts";
import { runComponentCodeImportFixtureAssertions } from "../src/lib/visual-editor/component-code-import.fixture.ts";
import { runScriptSpecifierFixtureAssertions } from "../src/lib/visual-editor/scripting/specifiers.fixture.ts";
import { runScriptTemplateFixtureAssertions } from "../src/lib/visual-editor/scripting/script-templates.fixture.ts";
import { runScriptPropsFixtureAssertions } from "../src/lib/visual-editor/scripting/script-props.fixture.ts";
import { runParticleRuntimeFixtureAssertions } from "../src/lib/visual-editor/scripting/particle-runtime.fixture.ts";
import { runScriptLifecycleFixtureAssertions } from "../src/lib/visual-editor/scripting/lifecycle.fixture.ts";
import { runScriptAudioFixtureAssertions } from "../src/lib/visual-editor/scripting/audio-runtime.fixture.ts";
import { runAudioSourceRuntimeFixtureAssertions } from "../packages/xrift-studio-runtime/src/script/audio-source.fixture.ts";
import { runRuntimeSchemaFixtureAssertions } from "../packages/xrift-studio-runtime/src/schema.fixture.ts";
import { runRuntimePhysicsModeFixtureAssertions } from "../packages/xrift-studio-runtime/src/physics-mode.fixture.ts";
import { runMirrorReflectionFixtureAssertions } from "../packages/xrift-studio-runtime/src/mirror-reflection.fixture.ts";
import { runGltfInstanceAttributesFixtureAssertions } from "../packages/xrift-studio-runtime/src/gltf-instance-attributes.fixture.ts";
import { runInteractivityEngineFixtureAssertions } from "../packages/xrift-studio-runtime/src/interactivity/engine.fixture.ts";
import { runTimerQueueFixtureAssertions } from "../packages/xrift-studio-runtime/src/interactivity/timer-queue.fixture.ts";
import {
  runAnimationActionComponentIdFixtureAssertions,
  runAnimationComponentLoadMigrationFixtureAssertions,
  runAnimationComponentMigrationFixtureAssertions,
} from "../src/lib/visual-editor/animation-component-migration.fixture.ts";
import { runAnimationRuntimeBridgeFixtureAssertions } from "../packages/xrift-studio-runtime/src/script/animation.fixture.ts";
import { runAnimationMixerControllerFixtureAssertions } from "../packages/xrift-studio-runtime/src/script/animation-mixer.fixture.ts";
import { runInteractivityAnimationPlanFixtureAssertions } from "../packages/xrift-studio-runtime/src/interactivity-animation-plan.fixture.ts";
import { runInteractivityGraphListFixtureAssertions } from "../src/lib/visual-editor/interactivity-recipes.fixture.ts";
import { runShaderTimeFixtureAssertions } from "../packages/xrift-studio-runtime/src/shader-time.fixture.ts";
import { runClassicShaderRuntimeFixtureAssertions } from "../packages/xrift-studio-runtime/src/classic-shader-runtime.fixture.ts";
import { runCustomShaderContractFixtureAssertions } from "../src/lib/visual-editor/custom-shader-contract.fixture.ts";
import {
  runClassicShaderCompilerFixtureAssertions,
  runClassicShaderRuntimeManifestFixtureAssertions,
} from "../src/lib/visual-editor/compiler/classic-shader.fixture.ts";
import { runShaderCompileErrorsFixtureAssertions } from "../packages/xrift-studio-runtime/src/shader-compile-errors.fixture.ts";
import { runCustomShaderCompileFixtureAssertions } from "../src/lib/visual-editor/custom-shader-compile.fixture.ts";
import { runTextPanelFixtureAssertions } from "../packages/xrift-studio-runtime/src/text-panel.fixture.ts";
import { runFontImportFixtureAssertions } from "../src/lib/visual-editor/font-import.fixture.ts";
import { runTextComponentFixtureAssertions } from "../src/lib/visual-editor/text-component.fixture.ts";
import { runImageComponentFixtureAssertions } from "../src/lib/visual-editor/image-component.fixture.ts";
import { runScriptAudioSourceHostFixtureAssertions } from "../packages/xrift-studio-runtime/src/script/audio-source-host.fixture.ts";
import { runLightRuntimeFixtureAssertions } from "../packages/xrift-studio-runtime/src/script/light.fixture.ts";
import { runScriptMaterialTextureFixtureAssertions } from "../packages/xrift-studio-runtime/src/script/material-texture.fixture.ts";
import { runScriptMaterialUniformFixtureAssertions } from "../packages/xrift-studio-runtime/src/script/material-uniform.fixture.ts";
import { runScriptTrustFixtureAssertions } from "../src/lib/visual-editor/scripting/script-trust.fixture.ts";
import { runScriptRuntimeReportFixtureAssertions } from "../src/lib/visual-editor/scripting/runtime-report.fixture.ts";
import { runScriptEmitFixtureAssertions } from "../src/lib/visual-editor/compiler/script-emit.fixture.ts";
import { runWebScriptSecurityFixtureAssertions } from "../src/lib/visual-editor/web-script-security.fixture.ts";
import { runBasisTranscoderFixtureAssertions } from "../src/lib/visual-editor/basis-transcoder.fixture.ts";
import { runTerrainSurfaceFixtureAssertions } from "../src/lib/visual-editor/terrain-surface.fixture.ts";
import { runTextureProcessingFixtureAssertions } from "../src/lib/visual-editor/texture-processing.fixture.ts";
import { runTextureImportDefaultsFixtureAssertions } from "../src/components/visual-editor/texture-import-defaults.fixture.ts";
import { runModelDecimationFixtureAssertions } from "../src/lib/visual-editor/model-decimation.fixture.ts";
import { runModelStaticMergeFixtureAssertions } from "../src/lib/visual-editor/model-static-merge.fixture.ts";
import { runAssetOperationLockFixtureAssertions } from "../src/components/visual-editor/asset-operation-lock.fixture.ts";
import { runAutosaveCoordinatorFixtureAssertions } from "../src/components/visual-editor/autosave-coordinator.fixture.ts";
import { runCustomMaterialPreviewFixtureAssertions } from "../src/components/visual-editor/CustomMaterialPreview.fixture.ts";
import { runEditorDragDataFixture } from "../src/components/visual-editor/editor-drag-data.fixture.ts";
import { runEditorLayoutFixtureAssertions } from "../src/components/visual-editor/editor-layout.fixture.ts";
import { runSceneViewportQualityFixtureAssertions } from "../src/components/visual-editor/scene-viewport-quality.fixture.ts";
import { runSceneViewCaptureFixtureAssertions } from "../src/components/visual-editor/scene-view-capture.fixture.ts";
import { runSceneVramEstimateFixtureAssertions } from "../src/components/visual-editor/scene-vram-estimate.fixture.ts";
import { runVramEstimateFixtureAssertions } from "../src/lib/visual-editor/vram-estimate.fixture.ts";
import { runWorldPlaySpawnFixtureAssertions } from "../src/components/visual-editor/world-play-spawn.fixture.ts";
import { runItemPlaySampleFieldFixtureAssertions } from "../src/components/visual-editor/item-play-sample-field.fixture.ts";
import { runEditorLibraryDragFixture } from "../src/components/visual-editor/editor-library-drag.fixture.ts";
import { runMaterialDragFixtureAssertions } from "../src/components/visual-editor/material-drag.fixture.ts";
import { runProjectModelMaterialPreviewFixtureAssertions } from "../src/components/visual-editor/ProjectModelVisual.fixture.ts";
import { runProjectModelPoseControllerFixtureAssertions } from "../src/components/visual-editor/project-model-pose-controller.fixture.ts";
import { runScriptExecutionScopeFixtureAssertions } from "../src/components/visual-editor/script-execution-scope.fixture.ts";
import { runXriftComponentRegistryFixtureAssertions } from "../src/lib/visual-editor/compiler/xrift-component-registry.fixture.ts";
import { runEntityClipboardFixtureAssertions } from "../src/lib/visual-editor/entity-clipboard.fixture.ts";
import { runAssetDuplicationFixtureAssertions } from "../src/lib/visual-editor/asset-duplication.fixture.ts";
import { runEditorShortcutFixtureAssertions } from "../src/lib/visual-editor/shortcuts.fixture.ts";
import { runSceneEntityTreeStoreFixtureAssertions } from "../src/components/visual-editor/scene-entity-tree-store.fixture.ts";
import { runRenderIsolationFixtureAssertions } from "../src/components/visual-editor/render-isolation.fixture.ts";
import { runSceneClickSelectionFixtureAssertions } from "../src/lib/visual-editor/scene-click-selection.fixture.ts";
import { runMcpHarnessGuardFixtureAssertions } from "../src/lib/visual-editor/mcp-harness-guard.fixture.ts";
import { runGltfDerivedAssetFixtureAssertions } from "../src/lib/visual-editor/gltf-derived-assets.fixture.ts";
import { runOpenBrushMaterialCompilerFixtureAssertions } from "../src/lib/visual-editor/compiler/open-brush-material.fixture.ts";
import { compileNativeOpenBrushModelTypecheckWorld } from "../src/lib/visual-editor/compiler/open-brush-model.fixture.ts";
import { runMToonMaterialCompilerFixtureAssertions, runMToonThreeRuntimeFixtureAssertions } from "../src/lib/visual-editor/compiler/mtoon-material.fixture.ts";
import { compileVrmAvatarWorld, runVrmAvatarRuntimeFixtureAssertions, runVrmSpringBoneFixtureAssertions } from "../src/lib/visual-editor/compiler/vrm-avatar.fixture.ts";
import { runPrimitiveGeometryCompilerFixtureAssertions } from "../src/lib/visual-editor/compiler/primitive-geometry.fixture.ts";
import { runSupportReportFixtureAssertions } from "../src/lib/support-report.fixture.ts";
import { runXriftCliFixtureAssertions } from "../src/lib/xrift-cli.fixture.ts";
import { runGlowMaterialCatalogFixtureAssertions } from "../src/lib/visual-editor/glow-material-catalog.fixture.ts";
import { runPrefabSourceDetachFixtureAssertions } from "../src/lib/visual-editor/prefab-source-detach.fixture.ts";
import { runAssetReferenceDetachFixtureAssertions } from "../src/lib/visual-editor/asset-reference-detach.fixture.ts";
import { compilePublishProblemWorld, runPublishProblemFixtureAssertions } from "../src/lib/visual-editor/publish-problems.fixture.ts";
import { runLightingContractFixtureAssertions } from "../src/lib/visual-editor/lighting-contract.fixture.ts";
import { runMaterialAlphaFixtureAssertions } from "../src/lib/visual-editor/material-alpha.fixture.ts";
import { runMaterialMToonFixtureAssertions } from "../src/lib/visual-editor/material-mtoon.fixture.ts";
import { runVrmMaterialConversionFixtureAssertions } from "../src/lib/visual-editor/vrm-material-conversion.fixture.ts";
import {
  runInteractivityRecipeFixtureAssertions,
  runInteractivityRuntimeAdapterFixtureAssertions,
  runModelAnimationGraphFixtureAssertions,
} from "../src/lib/visual-editor/interactivity-recipes.fixture.ts";
import { runSceneRecipeRuntimeFixtureAssertions } from "../src/lib/visual-editor/scene-recipe-runtime.fixture.ts";
import { runInteractableLayerFixtureAssertions } from "../packages/xrift-studio-runtime/src/script/interactable.fixture.ts";
import { runSceneRecipeCatalogFixtureAssertions } from "../src/lib/visual-editor/scene-recipe-catalog.fixture.ts";
import { runMaterialShowcaseCatalogFixtureAssertions } from "../src/lib/visual-editor/material-showcase-catalog.fixture.ts";
import { compileBehaviorProject, runInteractionTriggerFixtureAssertions } from "../src/lib/visual-editor/interaction-trigger.fixture.ts";
import { runInteractionTriggerApplierFixtureAssertions } from "../packages/xrift-studio-runtime/src/script/interaction-trigger-applier.fixture.ts";
import { runBrowserPublicationFixtureAssertions } from "../src/preview/browser-project-session.fixture.ts";
import { runSceneSettingsCompatFixtureAssertions } from "../src/lib/visual-editor/scene-settings-compat.fixture.ts";
import { runRecordingFixtureAssertions } from "../src/lib/recording/recording.fixture.ts";

// Asset import runs in the Tauri webview, so it uses the browser file APIs.  Node
// already provides Blob, fetch and URL.createObjectURL, but not these two, and
// without them the import fixtures fail on the environment instead of the
// contract they assert.  These shims only exist for the fixture process.
//
// Three.js reports FileLoader download progress with a DOM ProgressEvent fired
// from a stream callback rather than the awaited promise, so a missing global
// escapes as an uncaught exception that no fixture suite can attribute.
if (typeof globalThis.ProgressEvent === "undefined") {
  globalThis.ProgressEvent = class ProgressEvent extends Event {
    constructor(type, init = {}) {
      super(type, init);
      this.lengthComputable = init.lengthComputable ?? false;
      this.loaded = init.loaded ?? 0;
      this.total = init.total ?? 0;
    }
  };
}

// GLTFExporter reads results through `onloadend`, while the Studio import code
// listens with `addEventListener`, so both delivery styles have to work.
if (typeof globalThis.FileReader === "undefined") {
  globalThis.FileReader = class FileReader extends EventTarget {
    constructor() {
      super();
      this.result = null;
      this.error = null;
      this.onload = null;
      this.onloadend = null;
      this.onerror = null;
    }

    readAsArrayBuffer(blob) {
      this.#read(blob, (source) => source.arrayBuffer());
    }

    readAsText(blob) {
      this.#read(blob, (source) => source.text());
    }

    readAsDataURL(blob) {
      this.#read(blob, async (source) => {
        const base64 = Buffer.from(await source.arrayBuffer()).toString("base64");
        return `data:${source.type || "application/octet-stream"};base64,${base64}`;
      });
    }

    #read(blob, decode) {
      Promise.resolve()
        .then(() => decode(blob))
        .then((result) => {
          this.result = result;
          this.#emit("load");
        })
        .catch((cause) => {
          this.error = cause instanceof Error ? cause : new Error(String(cause));
          this.#emit("error");
        })
        .finally(() => this.#emit("loadend"));
    }

    #emit(type) {
      const event = new Event(type);
      this[`on${type}`]?.call(this, event);
      this.dispatchEvent(event);
    }
  };
}

const fixtureRoot = await mkdtemp(path.join(os.tmpdir(), "xrift-studio-convert-"));
const previousXriftBin = process.env.XRIFT_STUDIO_XRIFT_BIN;
try {
  const visualRoot = path.join(fixtureRoot, "visual-world");
  const classicRoot = path.join(fixtureRoot, "classic-world");
  const prototype = createPrototypeProject("world", "Runtime Fixture");
  await mkdir(path.join(visualRoot, "scenes"), { recursive: true });
  await mkdir(path.join(visualRoot, "assets"), { recursive: true });
  await mkdir(path.join(visualRoot, "public"), { recursive: true });
  await writeFile(
    path.join(visualRoot, "xrift-studio.project.json"),
    visualProjectDocumentCodec.serialize(prototype.project),
  );
  await writeFile(
    path.join(visualRoot, "scenes", "main.scene.json"),
    sceneDocumentCodec.serialize(prototype.scene),
  );
  await writeFile(
    path.join(visualRoot, "assets", "assets.json"),
    assetManifestCodec.serialize(prototype.assets),
  );
  await writeFile(path.join(visualRoot, "public", "thumbnail.png"), "thumbnail");

  process.env.XRIFT_STUDIO_XRIFT_BIN = await createFakeXrift(fixtureRoot);
  const dryRun = await convertVisualProject({
    source: visualRoot,
    out: classicRoot,
    dryRun: true,
    update: false,
    cliVersion: "fixture",
  });
  assert(dryRun.status === "ready", `dry-run must report a writable export, got ${dryRun.status}: ${JSON.stringify(dryRun.diagnostics ?? dryRun).slice(0, 400)}`);
  assert(
    dryRun.plannedFiles.includes("src/World.tsx") &&
      !dryRun.plannedFiles.includes("public/xrift-runtime.json"),
    "dry-run must plan the compiled Scene source, not a Runtime JSON",
  );

  const converted = await convertVisualProject({
    source: visualRoot,
    out: classicRoot,
    dryRun: false,
    update: false,
    cliVersion: "fixture",
  });
  assert(converted.status === "succeeded", "convert must succeed");
  const worldSource = await readFile(path.join(classicRoot, "src", "World.tsx"), "utf8");
  assert(
    worldSource.includes("export const World: FC<WorldProps>") &&
      worldSource.includes("<group position={position} scale={scale}") &&
      worldSource.includes('from "./xrift-studio/light-runtime"'),
    "Classic entry is not the compiled JSX Scene",
  );
  assert(
    !worldSource.includes("xrift-studio-runtime"),
    "Classic entry must not import the unpublished runtime package",
  );
  const packageJson = JSON.parse(
    await readFile(path.join(classicRoot, "package.json"), "utf8"),
  );
  assert(
    packageJson.dependencies?.["xrift-studio-runtime"] === undefined,
    "Classic package must not depend on the unpublished runtime package",
  );
  assert(
    packageJson.dependencies?.["@xrift/world-components"] === "0.82.0",
    "Classic package must pin @xrift/world-components to the compiler's version when the template has none",
  );
  assert(packageJson.dependencies?.["@xrift/sdk"] === "0.3.0", "Classic package must install the SDK that provides xriftDev()");
  assert(
    packageJson.dependencies?.react === "19.2.9" &&
      packageJson.dependencies?.["react-dom"] === "19.2.9",
    "Classic export must constrain the React pair before npm resolves peers",
  );
  const xriftJson = JSON.parse(
    await readFile(path.join(classicRoot, "xrift.json"), "utf8"),
  );
  assert(
    xriftJson.world?.title === prototype.project.metadata.title &&
      xriftJson.world.ignore.includes("**/index.html") &&
      !xriftJson.world.ignore.includes("**/__federation_shared_@react-three/drei-*.js") &&
      !xriftJson.world.ignore.includes("**/__federation_shared_three/addons/**") &&
      !xriftJson.world.ignore.includes("**/hls-*.js") &&
      xriftJson.world.ignore.includes("**/*.d.ts") &&
      xriftJson.world.ignore.includes("**/*.d.ts.map") &&
      xriftJson.world.ignore.includes("**/.DS_Store"),
    `xrift.json must preserve metadata exclusions without dropping executable module dependencies, got ${JSON.stringify(xriftJson.world?.ignore)}`,
  );

  // The Runtime JSON output still exists for the browser upload's prebuilt
  // shell, so the Three loader keeps reading what the compiler writes for it.
  const runtimeCompilation = compileVisualProject(
    {
      project: prototype.project,
      scenes: { [prototype.scene.sceneId]: prototype.scene },
      assets: prototype.assets,
      prefabs: prototype.prefabs,
    },
    { outputMode: "classic-runtime" },
  );
  const runtime = JSON.parse(runtimeCompilation.runtimeManifestFile.content);
  assert(runtime.format === "xrift-studio.runtime", "runtime format is incorrect");
  const loaded = await new XriftThreeLoader().parse(runtime);
  assert(loaded.entities.size === 4, "Three loader did not create all fixture entities");

  const updated = await convertVisualProject({
    source: visualRoot,
    out: classicRoot,
    dryRun: false,
    update: true,
    cliVersion: "fixture",
  });
  assert(updated.status === "succeeded", "owned export update must succeed");

  await writeFile(path.join(classicRoot, "src", "World.tsx"), "// user edit\n");
  let modifiedRejected = false;
  try {
    await convertVisualProject({
      source: visualRoot,
      out: classicRoot,
      dryRun: true,
      update: true,
      cliVersion: "fixture",
    });
  } catch (error) {
    modifiedRejected =
      error instanceof ConvertError && error.code === "update-file-modified";
  }
  assert(modifiedRejected, "--update must reject a modified Classic export");

  await convertRichWorld(fixtureRoot);
  await runFixtureSuites([
    ["Play scene readiness", runSceneLoadStateFixtureAssertions],
    ["Mesh collider geometry", runMeshColliderGeometryFixtureAssertions],
    ["Mesh collision actions", runMeshCollisionActionsFixtureAssertions],
    ["Authoring workflow", runAuthoringWorkflowFixtureAssertions],
    ["Hierarchy transfer", runHierarchyTransferFixtureAssertions],
    ["Interactable late model layers", runInteractableLayerFixtureAssertions],
    ["model download optimization", runModelDownloadFixtureAssertions],
    ["model instancing", runModelInstancingFixtureAssertions],
    ["light bake", runLightBakeFixtureAssertions],
    ["visual compiler", runVisualCompilerFixtureAssertions],
    ["primitive geometry compiler", runPrimitiveGeometryCompilerFixtureAssertions],
    ["OpenBrush assigned material compiler", runOpenBrushMaterialCompilerFixtureAssertions],
    ["MToon assigned material compiler", runMToonMaterialCompilerFixtureAssertions],
    ["MToon Three manifest runtime", runMToonThreeRuntimeFixtureAssertions],
    ["VRM 0.x and 1.0 native avatar runtime", runVrmAvatarRuntimeFixtureAssertions],
    ["VRM spring bones on drawn clones", runVrmSpringBoneFixtureAssertions],
    ["runtime package compatibility", runRuntimePackageFixtureAssertions],
    ["model material compiler", runModelMaterialCompilerFixtures],
    ["terrain", runTerrainFixtureAssertions],
    ["terrain grass", runTerrainGrassFixtureAssertions],
    ["terrain presets", runTerrainPresetFixtureAssertions],
    ["terrain grass publish", runTerrainGrassPublishFixtureAssertions],
    ["terrain surface", runTerrainSurfaceFixtureAssertions],
    ["entity bounds", runEntityBoundsFixtureAssertions],
    ["mcp harness guard", runMcpHarnessGuardFixtureAssertions],
    ["runtime schema", runRuntimeSchemaFixtureAssertions],
    ["runtime Physics placement", runRuntimePhysicsModeFixtureAssertions],
    ["mirror reflection interval", runMirrorReflectionFixtureAssertions],
    ["glTF instance attributes", runGltfInstanceAttributesFixtureAssertions],
    ["interactivity engine", runInteractivityEngineFixtureAssertions],
    ["interactivity timer queue", runTimerQueueFixtureAssertions],
    ["animation runtime bridge", runAnimationRuntimeBridgeFixtureAssertions],
    ["animation component migration", runAnimationComponentMigrationFixtureAssertions],
    ["animation component load migration", runAnimationComponentLoadMigrationFixtureAssertions],
    ["animation action component ids", runAnimationActionComponentIdFixtureAssertions],
    ["animation mixer controller", runAnimationMixerControllerFixtureAssertions],
    ["interactivity animation plan", runInteractivityAnimationPlanFixtureAssertions],
    ["interactivity graph list", runInteractivityGraphListFixtureAssertions],
    ["shader time", runShaderTimeFixtureAssertions],
    ["custom shader material builder", runClassicShaderRuntimeFixtureAssertions],
    ["custom shader contract", runCustomShaderContractFixtureAssertions],
    ["custom shader compiler", runClassicShaderCompilerFixtureAssertions],
    ["custom shader Runtime JSON loader", runClassicShaderRuntimeManifestFixtureAssertions],
    ["shader compile errors", runShaderCompileErrorsFixtureAssertions],
    ["custom shader compile results", runCustomShaderCompileFixtureAssertions],
    ["text panel", runTextPanelFixtureAssertions],
    ["font import", runFontImportFixtureAssertions],
    ["text component", runTextComponentFixtureAssertions],
    ["image component", runImageComponentFixtureAssertions],
    ["mcp editor tools", runXriftMcpEditorToolFixtures],
    ["mcp project tools", runXriftMcpProjectToolFixtures],
    ["play session", runPlaySessionFixtureAssertions],
    ["script specifiers", runScriptSpecifierFixtureAssertions],
    ["script templates", runScriptTemplateFixtureAssertions],
    ["world asset imports", runWorldAssetImportFixtureAssertions],
    ["script props", runScriptPropsFixtureAssertions],
    ["particle runtime", runParticleRuntimeFixtureAssertions],
    ["script lifecycle", runScriptLifecycleFixtureAssertions],
    ["script audio", runScriptAudioFixtureAssertions],
    ["audio source runtime", runAudioSourceRuntimeFixtureAssertions],
    ["script audio source host", runScriptAudioSourceHostFixtureAssertions],
    ["light runtime", runLightRuntimeFixtureAssertions],
    ["script material texture", runScriptMaterialTextureFixtureAssertions],
    ["script material uniform", runScriptMaterialUniformFixtureAssertions],
    ["script trust", runScriptTrustFixtureAssertions],
    ["script runtime report", runScriptRuntimeReportFixtureAssertions],
    ["script emit", runScriptEmitFixtureAssertions],
    ["web Script code check", runWebScriptSecurityFixtureAssertions],
    ["basis transcoder", runBasisTranscoderFixtureAssertions],
    ["starter templates", runStarterTemplateFixtureAssertions],
    ["prepared official starter", verifyPreparedOfficialStarter],
    ["component code import", runComponentCodeImportFixtureAssertions],
    ["classic export", runClassicExportFixtureAssertions],
    ["xrift component registry", runXriftComponentRegistryFixtureAssertions],
    ["xrift component placement", runXriftComponentPlacementFixtureAssertions],
    ["material extensions", runMaterialExtensionFixtureAssertions],
    ["builtin prefab catalog", runBuiltinPrefabCatalogFixtureAssertions],
    ["document asset creation", runDocumentAssetCreationFixtureAssertions],
    ["editor session hierarchy", runEditorSessionHierarchyFixtureAssertions],
    ["entity clipboard and mirror paste", runEntityClipboardFixtureAssertions],
    ["asset duplication and clipboard paste", runAssetDuplicationFixtureAssertions],
    ["editor shortcuts", runEditorShortcutFixtureAssertions],
    ["editor UI defaults", runEditorUiDefaultsFixtureAssertions],
    ["scene entity tree store", runSceneEntityTreeStoreFixtureAssertions],
    ["Scene View render isolation", runRenderIsolationFixtureAssertions],
    ["scene click selection", runSceneClickSelectionFixtureAssertions],
    ["editor layout", runEditorLayoutFixtureAssertions],
    ["scene viewport quality", runSceneViewportQualityFixtureAssertions],
    ["Scene View capture without editing helpers", runSceneViewCaptureFixtureAssertions],
    ["scene VRAM estimate", runSceneVramEstimateFixtureAssertions],
    ["world play spawn", runWorldPlaySpawnFixtureAssertions],
    ["item play sample field", runItemPlaySampleFieldFixtureAssertions],
    ["script execution scope", runScriptExecutionScopeFixtureAssertions],
    ["model hierarchy", runModelHierarchyFixtureAssertions],
    ["model reimport impact", runModelReimportImpactFixtureAssertions],
    ["open brush", runOpenBrushFixtureAssertions],
    ["runtime spawn", runRuntimeSpawnFixtureAssertions],
    ["visual publish", runVisualPublishFixtureAssertions],
    ["publish problem list", runPublishProblemFixtureAssertions],
    ["support report", runSupportReportFixtureAssertions],
    ["XRift CLI account", runXriftCliFixtureAssertions],
    ["glow material catalog", runGlowMaterialCatalogFixtureAssertions],
    ["prefab source detach", runPrefabSourceDetachFixtureAssertions],
    ["asset reference detach", runAssetReferenceDetachFixtureAssertions],
    ["lighting contract", runLightingContractFixtureAssertions],
    ["material alpha", runMaterialAlphaFixtureAssertions],
    ["material MToon", runMaterialMToonFixtureAssertions],
    ["VRM legacy material conversion", runVrmMaterialConversionFixtureAssertions],
    ["interactivity recipes", runInteractivityRecipeFixtureAssertions],
    ["scene recipe catalog", runSceneRecipeCatalogFixtureAssertions],
    ["scene recipe runtime", runSceneRecipeRuntimeFixtureAssertions],
    ["material showcase catalog", runMaterialShowcaseCatalogFixtureAssertions],
    ["model animation graph", runModelAnimationGraphFixtureAssertions],
    ["interaction trigger", runInteractionTriggerFixtureAssertions],
    ["interaction trigger applier", runInteractionTriggerApplierFixtureAssertions],
    ["interactivity runtime adapter", runInteractivityRuntimeAdapterFixtureAssertions],
    ["visual upload branch", runVisualUploadFixtureAssertions],
    ["browser publication persistence", runBrowserPublicationFixtureAssertions],
    ["classic project import", runClassicProjectImportFixtureAssertions],
    ["texture processing", runTextureProcessingFixtureAssertions],
    ["current texture VRAM estimate", runVramEstimateFixtureAssertions],
    ["texture import defaults", runTextureImportDefaultsFixtureAssertions],
    ["asset import transaction", runAssetImportTransactionFixtureAssertions],
    ["model optimization", runModelOptimizationFixtureAssertions],
    ["model decimation", runModelDecimationFixtureAssertions],
    ["model static merge", runModelStaticMergeFixtureAssertions],
    ["model animation groups", runModelAnimationGroupFixtureAssertions],
    ["asset operation lock", runAssetOperationLockFixtureAssertions],
    ["audio import", runAudioImportFixtureAssertions],
    ["autosave coordinator", runAutosaveCoordinatorFixtureAssertions],
    ["gltf derived assets", runGltfDerivedAssetFixtureAssertions],
    ["model companion batch", runModelCompanionBatchFixtureAssertions],
    ["model import contract", runModelImportContractFixtureAssertions],
    ["skybox import", runSkyboxImportFixtureAssertions],
    ["sky shader", runSkyShaderFixtureAssertions],
    ["scene settings compat", runSceneSettingsCompatFixtureAssertions],
    ["gizmo focus", runGizmoFocusFixtureAssertions],
    ["recording", runRecordingFixtureAssertions],
    ["gizmo snap", runGizmoSnapFixtureAssertions],
    ["wind contract", runWindContractFixtureAssertions],
    ["water shader", runWaterShaderFixtureAssertions],
    ["foliage shader", runFoliageShaderFixtureAssertions],
    ["unity package import", runUnityPackageImportFixture],
    ["editor drag data", runEditorDragDataFixture],
    ["editor library drag", runEditorLibraryDragFixture],
    ["material drag", runMaterialDragFixtureAssertions],
    ["custom material preview", runCustomMaterialPreviewFixtureAssertions],
    ["project model material preview", runProjectModelMaterialPreviewFixtureAssertions],
    ["project model pose controller", runProjectModelPoseControllerFixtureAssertions],
    ["staged world typecheck", runStagedWorldTypecheck],
    ["script type errors name the Script", runScriptTypeErrorAttribution],
  ]);
  process.stdout.write("convert/runtime fixture passed\n");
} finally {
  if (previousXriftBin === undefined) {
    delete process.env.XRIFT_STUDIO_XRIFT_BIN;
  } else {
    process.env.XRIFT_STUDIO_XRIFT_BIN = previousXriftBin;
  }
  await rm(fixtureRoot, { recursive: true, force: true });
}

/**
 * Converts a world that reaches the emit paths a primitive-only Scene cannot:
 * a Script (read from disk and emitted as a module), Text (a font copied to
 * the world root and troika recorded), a Texture (copied to the world root)
 * and the Sky / Water shaders. What the generated entry imports has to exist
 * in the output, or the author's first `npm run build` fails.
 */
async function convertRichWorld(fixtureRoot) {
  const documents = createStagedTypecheckWorldDocuments();
  const visualRoot = path.join(fixtureRoot, "rich-visual-world");
  const classicRoot = path.join(fixtureRoot, "rich-classic-world");
  await mkdir(path.join(visualRoot, "scenes"), { recursive: true });
  await mkdir(path.join(visualRoot, "assets", "textures"), { recursive: true });
  await mkdir(path.join(visualRoot, "scripts"), { recursive: true });
  await mkdir(path.join(visualRoot, "public"), { recursive: true });
  await writeFile(
    path.join(visualRoot, "xrift-studio.project.json"),
    visualProjectDocumentCodec.serialize(documents.project),
  );
  const [sceneId, scene] = Object.entries(documents.scenes)[0];
  await writeFile(
    path.join(visualRoot, documents.project.scenePaths[sceneId]),
    sceneDocumentCodec.serialize(scene),
  );
  await writeFile(
    path.join(visualRoot, documents.project.assetManifestPath),
    assetManifestCodec.serialize(documents.assets),
  );
  for (const asset of Object.values(documents.assets.assets)) {
    if (asset.source?.kind !== "project") continue;
    const target = path.join(visualRoot, asset.source.relativePath);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(
      target,
      asset.kind === "script"
        ? documents.scriptSources[asset.id]
        : `fixture bytes for ${asset.id}`,
    );
    if (asset.kind === "lightmap") {
      // A lightmap is two files: the image and the lightmap UVs baked with it.
      const data = path.join(visualRoot, asset.lightmap.dataPath);
      await mkdir(path.dirname(data), { recursive: true });
      await writeFile(data, `fixture lightmap uv data for ${asset.id}`);
    }
  }
  await writeFile(path.join(visualRoot, "public", "thumbnail.png"), "thumbnail");

  const converted = await convertVisualProject({
    source: visualRoot,
    out: classicRoot,
    dryRun: false,
    update: false,
    cliVersion: "fixture",
  });
  assert(
    converted.status === "succeeded",
    `rich convert must succeed, got ${converted.status}: ${JSON.stringify(converted.diagnostics).slice(0, 600)}`,
  );
  const worldSource = await readFile(path.join(classicRoot, "src", "World.tsx"), "utf8");
  const scriptImport = worldSource.match(/from "(\.\/scripts\/[^"]+)"/)?.[1];
  assert(scriptImport, "the rich world's Script was not imported by the entry");
  const scriptModule = await readFile(
    path.join(classicRoot, "src", `${scriptImport.slice(2)}.ts`),
    "utf8",
  );
  assert(
    scriptModule.includes('from "../xrift-studio/script-api"'),
    "the emitted Script module was not written from the Visual project's source",
  );
  const outputFiles = (await listFilesRecursively(classicRoot)).map((file) =>
    path.relative(classicRoot, file).replaceAll(path.sep, "/"),
  );
  // The baked lightmap ships as the two files the editor draws with, flat in
  // the world root, byte for byte.
  for (const [suffix, expected] of [
    ["lightmap.exr", "fixture bytes for staged-typecheck-lightmap"],
    ["lightmap-uv.bin", "fixture lightmap uv data for staged-typecheck-lightmap"],
  ]) {
    const file = outputFiles.find((entry) => entry === `public/xrift-studio-staged-typecheck-lightmap-${suffix}`);
    assert(file, `the lightmap file ${suffix} was not copied to the world root`);
    assert(
      (await readFile(path.join(classicRoot, file), "utf8")) === expected,
      `the published ${suffix} must be the exact file the editor uses`,
    );
  }
  const font = outputFiles.find((file) => /^public\/[^/]+\.woff$/.test(file));
  assert(font, `the Text font was not copied to the world root, got ${outputFiles.filter((file) => file.startsWith("public/")).join(", ")}`);
  assert(
    (await stat(path.join(classicRoot, font))).size > 1000,
    "the copied font is not the real @fontsource file",
  );
  assert(
    outputFiles.some((file) => /^public\/xrift-studio-.*\.png$/.test(file)),
    "the Texture was not copied to the world root",
  );
  assert(
    outputFiles.includes("src/xrift-studio/script-host.tsx") &&
      outputFiles.includes("src/xrift-studio/text-panel-runtime.tsx"),
    "the runtime modules the entry imports were not written",
  );
  const packageJson = JSON.parse(
    await readFile(path.join(classicRoot, "package.json"), "utf8"),
  );
  assert(
    typeof packageJson.dependencies?.["troika-three-text"] === "string" &&
      packageJson.dependencies?.["xrift-studio-runtime"] === undefined,
    "the rich world's package.json does not record what the Text runtime needs",
  );
}

async function listFilesRecursively(root) {
  const found = [];
  for (const entry of await readdir(root, { withFileTypes: true })) {
    const absolute = path.join(root, entry.name);
    if (entry.isDirectory()) found.push(...(await listFilesRecursively(absolute)));
    else found.push(absolute);
  }
  return found;
}

/**
 * The platform scans the built bundle and rejects a world whose own code makes
 * a network call it did not declare. The rule does not care that a request is
 * same-origin, so an emitted overlay reaching for `fetch` is a rejected publish
 * even when it only reads a file the compiler bundled beside it.
 *
 * This is the source-level half of that check: emitted code may use a network
 * API only when the compiled world declares `no-network-without-permission`.
 * A feature that has to reach the network says so through a
 * `PublishPermissionRequirement`; a feature that does not must not carry one
 * in, because that would put the declaration on every world using it.
 */
function assertStagedWorldDeclaresItsNetworkUse(compiled) {
  const networkApis = [
    /\bfetch\s*\(/,
    /\bXMLHttpRequest\b/,
    /\bnew\s+WebSocket\b/,
    /\bnew\s+EventSource\b/,
    /\bnavigator\s*\.\s*sendBeacon\b/,
    /\bimportScripts\s*\(/,
  ];
  const offenders = compiled.overlayFiles
    .filter((file) => /\.(ts|tsx)$/.test(file.relativePath))
    .filter((file) => networkApis.some((api) => api.test(file.content)))
    .map((file) => file.relativePath);
  const declared =
    compiled.publishPermissions?.allowedCodeRules.includes(
      "no-network-without-permission",
    ) ?? false;
  assert(
    offenders.length === 0 || declared,
    `staged world uses a network API without declaring it: ${offenders.join(", ")}`,
  );
}

async function runModelMaterialCompilerFixtures() {
  let sources;
  runVisualCompilerFixtureAssertions((value) => { sources = value; });
  const ts = await import("typescript-test-api");
  const source = sources.model;
  const ast = ts.createSourceFile("World.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const statement = ast.statements.find((node) =>
    ts.isVariableStatement(node) && node.declarationList.declarations.some((declaration) =>
      ts.isIdentifier(declaration.name) && declaration.name.text.startsWith("injectModelMaterials_"),
    ),
  );
  assert(statement, "Generated model material resolver is missing");
  const declaration = statement.declarationList.declarations[0];
  const components = [...statement.getText(ast).matchAll(/return <(\w+)/g)].map((match) => match[1]);
  const names = [...new Set(components)];
  const compiled = ts.transpileModule(statement.getText(ast), {
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const factory = new Function("React", ...names, `${compiled}\nreturn ${declaration.name.text};`)(
    { createElement: (type, props) => ({ type, props }) }, ...names,
  );
  // GLTFLoader associations identify material objects even when their names
  // are identical. Clone / SkeletonUtils retain these material references.
  const first = { name: "Shared Material" };
  const second = { name: "Shared Material" };
  const inject = factory(new Map([[first, { materials: 0 }], [second, { materials: 1 }]]));
  const object = { name: "mesh", material: [first, second], userData: {}, parent: null };
  const global = inject(object);
  assert(global.length === 2 && global[0].type !== global[1].type,
    "Same-name materials must receive distinct global assignments");
  assert(global[0].props.attach === "material-0" && global[1].props.attach === "material-1",
    "Multi-material meshes must retain each attachment index");
  const node = inject({ ...object, parent: { userData: { xriftSourceNodeIndex: 0 }, parent: null } });
  assert(node[0].type === global[0].type && node[1].type !== global[1].type,
    "The node-specific override must replace only its source material");
  assert(inject({ ...object, material: { name: "unassigned" } }) === null,
    "An unrelated material must not receive an override");
  // A second model can share the emitted factory, but never the first
  // model's parser associations or resulting resolver closure.
  const other = factory(new Map([[first, { materials: 1 }], [second, { materials: 0 }]]));
  assert(other(object)[0].type === global[1].type,
    "Shared generated code must use the current model's associations");
  for (const [label, files] of [
    ["same-name-model-materials", sources.modelFiles],
    ["single-model-material", sources.wildcardModelFiles],
  ]) {
    await typecheckWithTemplateOptions(label, files,
      'export { World } from "./World";\nexport type { WorldProps } from "./World";\n');
  }
}

/**
 * Publishing runs the template's `tsc` over everything the compiler emitted,
 * so Studio's own gate has to be that same check. This compiles one world that
 * combines as many emit paths as documents can reach (sky shader, HDR post,
 * grass terrain, water, particles, a built-in script) and typechecks the
 * staged sources with the @xrift/cli world template's compiler options.
 * Emit mistakes that only appear when features meet — duplicate import
 * bindings, unused imports under noUnusedLocals — fail here instead of in the
 * author's publish dialog.
 */
async function runStagedWorldTypecheck() {
  for (const mode of ["model", "node"]) {
    await typecheckWithTemplateOptions(
      `native-open-brush-${mode}-only`,
      compileNativeOpenBrushModelTypecheckWorld(mode).overlayFiles,
      'export { World } from "./World";\nexport type { WorldProps } from "./World";\n',
    );
  }
  await typecheckWithTemplateOptions(
    "primitive-geometry-only",
    runPrimitiveGeometryCompilerFixtureAssertions().overlayFiles,
    'export { World } from "./World";\nexport type { WorldProps } from "./World";\n',
  );
  for (const mode of ["primitive", "model"]) {
    await typecheckWithTemplateOptions(
      `open-brush-${mode}-only`,
      runOpenBrushMaterialCompilerFixtureAssertions(mode).overlayFiles,
      'export { World } from "./World";\nexport type { WorldProps } from "./World";\n',
    );
    await typecheckWithTemplateOptions(
      `mtoon-${mode}-only`,
      runMToonMaterialCompilerFixtureAssertions(mode).overlayFiles,
      'export { World } from "./World";\nexport type { WorldProps } from "./World";\n',
    );
  }
  // The shared Custom Shader Material module ships with the world, so the
  // world that uses every uniform kind is typechecked on its own too.
  for (const mode of ["primitive", "model"]) {
    await typecheckWithTemplateOptions(
      `custom-shader-${mode}-only`,
      runClassicShaderCompilerFixtureAssertions(mode).overlayFiles,
      'export { World } from "./World";\nexport type { WorldProps } from "./World";\n',
    );
  }
  await typecheckWithTemplateOptions(
    "mtoon-vrm-only",
    runMToonMaterialCompilerFixtureAssertions("vrm").overlayFiles,
    'export { World } from "./World";\nexport type { WorldProps } from "./World";\n',
  );
  await typecheckWithTemplateOptions(
    "grass-appearance-only",
    compileGrassAppearanceTypecheckWorld().overlayFiles,
    'export { World } from "./World";\nexport type { WorldProps } from "./World";\n',
  );
  // Keep independent feature outputs separate: combining them can conceal a
  // missing dependency supplied accidentally by another feature.
  for (const [label, files] of [
    ["runtime-bridges-only", runtimeEmission.createRuntimeBridgeOverlayFiles()],
    ["interactivity-only", runtimeEmission.createInteractivityRuntimeOverlayFiles()],
    ["text-only", runtimeEmission.createTextPanelOverlayFiles()],
    ["image-only", runtimeEmission.createImageQuadOverlayFiles()],
    ["audio-only", [runtimeEmission.createScriptAudioSourceOverlayFile()]],
    ["light-only", [runtimeEmission.createScriptLightOverlayFile()]],
    ["particle-only", [runtimeEmission.createScriptParticleOverlayFile()]],
  ]) {
    await typecheckWithTemplateOptions(label, files, "export {};\n");
  }
  // Feature-rich worlds carry the Script API incidentally. Also check the
  // compositor alone so missing type-only dependencies cannot hide there.
  const prototype = createPrototypeProject("world", "postprocessing-only");
  prototype.scene.settings = {
    ...prototype.scene.settings,
    postprocessing: { enabled: true },
  };
  const postprocessingOnly = compileVisualProject({
    project: prototype.project,
    scenes: { [prototype.scene.sceneId]: prototype.scene },
    assets: prototype.assets,
    prefabs: prototype.prefabs,
  });
  assert(postprocessingOnly.canStage, "postprocessing-only world must be stageable");
  assert(
    postprocessingOnly.overlayFiles.some((file) => file.relativePath.endsWith("/scene-runtime.tsx")) &&
      !postprocessingOnly.overlayFiles.some((file) => file.relativePath.endsWith("/script-host.tsx")),
    "regression world must carry the Scene bridge without the Script host",
  );
  await typecheckWithTemplateOptions(
    "postprocessing-only",
    postprocessingOnly.overlayFiles,
    'export { World } from "./World";\nexport type { WorldProps } from "./World";\n',
  );
  // An empty Seat and a trigger whose graph is gone are left out of the
  // world. Whatever they would have imported has to go with them, or the
  // template's noUnusedLocals stops the publish they no longer stop.
  const leftOut = compilePublishProblemWorld();
  assert(leftOut.canStage, "the world with left-out parts must be stageable");
  await typecheckWithTemplateOptions(
    "left-out-wrappers",
    leftOut.overlayFiles,
    'export { World } from "./World";\nexport type { WorldProps } from "./World";\n',
  );
  // A VRM avatar ships the pinned three-vrm, the MToon runtime and the spring
  // bones; none of them appears in the feature-rich world below.
  for (const version of ["0", "1"]) {
    const vrmWorld = compileVrmAvatarWorld(version);
    assert(vrmWorld.canStage, `VRM ${version} avatar world must be stageable`);
    await typecheckWithTemplateOptions(
      `vrm-${version}-avatar`,
      vrmWorld.overlayFiles,
      'export { World } from "./World";\nexport type { WorldProps } from "./World";\n',
    );
  }
  // An Item with a graph and a Script is wrapped in a root of its own, and
  // carries the bridges without the Scene bridge a World mounts beside them.
  const behaviorItem = compileBehaviorProject("item");
  assert(behaviorItem.canStage, "the Item with a graph and a Script must be stageable");
  await typecheckWithTemplateOptions(
    "item-behavior",
    behaviorItem.overlayFiles,
    'export { Item } from "./Item";\nexport type { ItemProps } from "./Item";\n',
  );
  // An Item with no graph still has to be told apart from its other
  // placements: its Grabbable goes through the placement module, which then
  // ships without the trigger runtime beside it, and its Wind holds a ref.
  const placedItem = compilePlacedItemProject();
  assert(placedItem.canStage, "the Item starter with Wind must be stageable");
  await typecheckWithTemplateOptions(
    "item-placement",
    placedItem.overlayFiles,
    'export { Item } from "./Item";\nexport type { ItemProps } from "./Item";\n',
  );
  const compiled = compileStagedTypecheckWorld();
  const blocking = compiled.diagnostics.filter(
    (diagnostic) => diagnostic.severity === "blocking",
  );
  assert(
    compiled.canStage && blocking.length === 0,
    `staged typecheck world must be stageable: ${JSON.stringify(blocking).slice(0, 400)}`,
  );
  const written = compiled.overlayFiles.map((file) => file.relativePath);
  assert(
    written.includes("src/World.tsx") &&
      written.includes("src/xrift-studio/script-host.tsx") &&
      written.some((file) => file.startsWith("src/scripts/")),
    `staged typecheck world is missing expected sources: ${written.join(", ")}`,
  );
  assertStagedWorldDeclaresItsNetworkUse(compiled);
  // The template consumes the world through src/index.tsx, so the staged
  // sources are imported the same way here.
  await typecheckWithTemplateOptions(
    "staged-typecheck",
    compiled.overlayFiles,
    'export { World } from "./World";\nexport type { WorldProps } from "./World";\n',
  );

  // The desktop export relocates the same sources under the export's own
  // directory inside an existing project. Every relative import has to
  // survive the move, and the replacement entry has to keep the names the
  // template's index.tsx re-exports.
  const plan = planClassicExportFiles(
    compiled,
    "staged-typecheck-export",
    "world",
  );
  await typecheckWithTemplateOptions(
    "classic-export-relocated",
    [
      ...plan.sourceFiles,
      {
        relativePath: "src/World.tsx",
        content: generateClassicEntrySource("world", plan.exportId),
      },
    ],
    'export { World } from "./World";\nexport type { WorldProps } from "./World";\n',
  );
}

/**
 * A Script that runs in Play can still stop the publish build: Play only
 * transpiles it, and the template's `tsc` typechecks it under `strict`. The
 * build reports the error against the staged copy (`src/scripts/<Name>.ts`),
 * so publishing ties it back to the Script Asset. This runs the real `tsc`
 * with the template's settings over a world whose Script has one strict-only
 * error and checks that the error comes back naming that Script, at the line
 * and column the author wrote it.
 */
async function runScriptTypeErrorAttribution() {
  const documents = createStagedTypecheckWorldDocuments();
  const entries = Object.entries(documents.scriptSources ?? {});
  assert(entries.length === 1, "the staged world must carry exactly one Script");
  const [scriptAssetId, source] = entries[0];
  const brokenStatement = 'export const stagedTypeError: number = "not a number";';
  const brokenSource = `${source.replace(/\n*$/, "\n")}${brokenStatement}\n`;
  const expectedLine = brokenSource.split("\n").indexOf(brokenStatement) + 1;
  const expectedColumn = brokenStatement.indexOf("stagedTypeError") + 1;
  const compiled = compileVisualProject(
    {
      ...documents,
      scriptSources: { ...documents.scriptSources, [scriptAssetId]: brokenSource },
    },
    { generatedAt: "2026-01-01T00:00:00.000Z" },
  );
  assert(compiled.canStage, "a type error must not stop staging: only the build sees it");
  const emitted = compiled.scriptModules.find((entry) => entry.assetId === scriptAssetId);
  assert(
    emitted?.relativePath.startsWith("src/scripts/"),
    `the compile result must say where the Script was emitted: ${JSON.stringify(compiled.scriptModules)}`,
  );
  const emittedFile = compiled.overlayFiles.find((file) => file.relativePath === emitted.relativePath);
  assert(
    emittedFile?.content.split("\n").length === brokenSource.split("\n").length,
    "emitting a Script must keep every line where the author wrote it",
  );
  const result = await runTemplateTypecheck(
    "script-type-error",
    compiled.overlayFiles,
    'export { World } from "./World";\nexport type { WorldProps } from "./World";\n',
  );
  assert(result.code !== 0, "the strict build must reject the Script's type error");
  const { scriptErrors, otherErrors } = attributeBuildTypeErrors(
    parseTypeScriptBuildDiagnostics(result.output),
    compiled.scriptModules,
    documents.assets,
  );
  assert(
    otherErrors.length === 0,
    `only the Script may fail; Studio-generated files did too:\n${result.output.slice(0, 2000)}`,
  );
  assert(
    scriptErrors.length === 1,
    `expected one Script type error, got ${scriptErrors.length}:\n${result.output.slice(0, 2000)}`,
  );
  const [error] = scriptErrors;
  const asset = documents.assets.assets[scriptAssetId];
  assert(
    error.assetId === scriptAssetId &&
      error.scriptName === asset.name &&
      error.sourcePath === asset.source.relativePath &&
      error.line === expectedLine &&
      error.column === expectedColumn &&
      error.code === "TS2322",
    `the error must point at the author's Script and line: ${JSON.stringify(error)}`,
  );
  const summary = formatScriptTypeErrorSummary(scriptErrors);
  assert(
    summary.includes(`「${asset.name}」（${asset.source.relativePath}）${expectedLine}行${expectedColumn}列`) &&
      summary.includes("TS2322") &&
      summary.includes("Play") &&
      !summary.includes(emitted.relativePath),
    `the summary must name the Script, not the staged copy: ${summary}`,
  );
}

async function typecheckWithTemplateOptions(label, files, indexSource) {
  const result = await runTemplateTypecheck(label, files, indexSource);
  assert(
    result.code === 0,
    `${label}: sources do not typecheck under the publish template's tsconfig (${result.stagedRoot}):\n${result.output.slice(0, 4000)}`,
  );
}

async function runTemplateTypecheck(label, files, indexSource) {
  // Inside node_modules on purpose: the staged sources import three, react and
  // @xrift/world-components, and tsc resolves them by walking up to this
  // repository's node_modules — the same versions the compiler was built
  // against.
  const stagedRoot = path.resolve(
    "node_modules",
    ".cache",
    "xrift-studio",
    label,
  );
  await rm(stagedRoot, { recursive: true, force: true });
  for (const file of files) {
    if (!/\.(ts|tsx)$/.test(file.relativePath)) continue;
    const target = path.join(stagedRoot, file.relativePath);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, file.content);
  }
  await writeFile(path.join(stagedRoot, "src", "index.tsx"), indexSource);
  // Mirrors the @xrift/cli world template's tsconfig (verified against a real
  // publish staging). "types" deliberately leaves out @types/node: the staged
  // build has no Node globals, so the gate must not either.
  await writeFile(
    path.join(stagedRoot, "tsconfig.json"),
    JSON.stringify(
      {
        compilerOptions: {
          target: "ES2020",
          useDefineForClassFields: true,
          lib: ["ES2020", "DOM", "DOM.Iterable"],
          module: "ESNext",
          skipLibCheck: true,
          moduleResolution: "bundler",
          allowImportingTsExtensions: true,
          resolveJsonModule: true,
          isolatedModules: true,
          noEmit: true,
          jsx: "react-jsx",
          strict: true,
          noUnusedLocals: true,
          noUnusedParameters: true,
          noFallthroughCasesInSwitch: true,
          esModuleInterop: true,
          // No "vite/client": the real template does not pull Vite's ambient
          // types in, so an overlay reaching for `import.meta.env` has to
          // fail here rather than in the author's publish dialog.
          types: ["react", "react-dom"],
          // The template writes this as baseUrl "." + "src/*"; the relative
          // form means the same thing and also parses under TypeScript 7,
          // which removed baseUrl.
          paths: { "~/*": ["./src/*"] },
        },
        include: ["src"],
      },
      null,
      2,
    ),
  );
  const tsc = path.resolve("node_modules", "typescript", "bin", "tsc");
  const result = await new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      [tsc, "-p", stagedRoot, "--pretty", "false"],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("error", (error) => resolve({ code: -1, output: String(error) }));
    child.on("close", (code) => resolve({ code, output }));
  });
  return { ...result, stagedRoot };
}

async function verifyPreparedOfficialStarter() {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = new URL(String(input), "http://starter.fixture");
    if (!url.pathname.startsWith("/visual-editor/starter-assets/")) {
      return new Response(null, { status: 404 });
    }
    const relativePath = url.pathname.replace(/^\//, "");
    const bytes = await readFile(path.resolve("public", relativePath));
    return new Response(bytes, { status: 200 });
  };
  try {
    const prepared = await prepareStarterVisualProject(
      createStarterWorldProject("xrift-official", "official-starter-fixture"),
    );
    const assets = Object.values(prepared.plan.assets.assets);
    const models = assets.filter((asset) => asset.kind === "model");
    const textures = assets.filter((asset) => asset.kind === "texture");
    assert(models.length === 0, "prepared official starter must omit removed upstream Models");
    assert(
      textures.length === 1,
      "prepared official starter must contain only the panorama Texture",
    );
    assert(
      prepared.binaryDocuments.some((document) =>
        document.relativePath.endsWith("xrift-official/tokyo-station.png"),
      ) && !prepared.binaryDocuments.some((document) =>
        /xrift-official\/(duck|bunny)\.glb$/.test(document.relativePath),
      ),
      "prepared official starter must persist the panorama without removed Models",
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function createFakeXrift(root) {
  const scriptPath = path.join(root, "fake-xrift.mjs");
  await writeFile(
    scriptPath,
    `import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
const [command, kind, name] = process.argv.slice(2);
if (command !== "create" || !["world", "item"].includes(kind) || !name) process.exit(2);
const root = path.join(process.cwd(), name);
await mkdir(path.join(root, "src"), { recursive: true });
await mkdir(path.join(root, "public"), { recursive: true });
await writeFile(path.join(root, "package.json"), JSON.stringify({ name, private: true, type: "module", scripts: { build: "vite build" }, dependencies: { react: "^19.0.0", three: "^0.185.0" } }, null, 2) + "\\n");
await writeFile(path.join(root, "xrift.json"), JSON.stringify({ [kind]: { ignore: ["**/index.html", "**/__federation_shared_@react-three/drei-*.js", "**/__federation_shared_three/addons/**", "**/hls-*.js"] } }) + "\\n");
await writeFile(path.join(root, "src", kind === "world" ? "World.tsx" : "Item.tsx"), "export {};\\n");
await writeFile(path.join(root, "README.md"), "# Fixture\\n");
`,
  );
  if (process.platform === "win32") {
    const wrapper = path.join(root, "fake-xrift.cmd");
    await writeFile(wrapper, `@echo off\r\n"${process.execPath}" "${scriptPath}" %*\r\n`);
    return wrapper;
  }
  const wrapper = path.join(root, "fake-xrift");
  await writeFile(wrapper, `#!/bin/sh\nexec "${process.execPath}" "${scriptPath}" "$@"\n`);
  await chmod(wrapper, 0o755);
  return wrapper;
}

/**
 * Runs every fixture suite in order and names the one that fails.  A bare stack
 * from inside a bundled dependency does not say which suite reached it, so the
 * failing suite name is attached before the error leaves this runner.
 */
async function runFixtureSuites(suites) {
  for (const [name, suite] of suites) {
    try {
      await suite();
    } catch (error) {
      const cause = error instanceof Error ? error : new Error(String(error));
      cause.message = `fixture suite "${name}" failed: ${cause.message}`;
      throw cause;
    }
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}


async function runWorldAssetImportFixtureAssertions() {
  const bytes = Object.fromEntries(await Promise.all(["vehicle", "seat", "wheel"].map(async kind =>
    [kind, new Uint8Array(await readFile(path.resolve("public/visual-editor/world-assets", `${kind}.glb`)))])));
  await assertWorldAssetImports(bytes);
}
