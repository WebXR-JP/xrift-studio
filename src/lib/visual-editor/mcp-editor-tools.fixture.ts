import { createDefaultParticleAsset } from "./particle-system";
import { getWorldComponentAuthoring } from "./world-component-authoring";
import { BUILTIN_ASSET_IDS, createPrototypeProject } from "./prototype-project";
import {
  createTextureAsset,
  createDefaultMaterialAsset,
  updateMaterialAsset,
  type MaterialAsset,
  type AudioAsset,
  type InteractivityAsset,
  type ModelAsset,
} from "./asset-manifest";
import { createDefaultCustomShader } from "./custom-shader-contract";
import { prefabDocumentCodec } from "./serialization";
import { canonicalJson } from "./prefab-document";
import { createAnimationComponent, getTransform } from "./scene-document";
import { createScriptAsset } from "./scripting/script-files";
import { extractScriptContract } from "./scripting/script-contract";
import {
  executeXriftMcpEditorTool,
  XRIFT_MCP_LOCAL_ASSET_TOOLS,
  XriftMcpEditorToolError,
  type XriftMcpEditorContext,
  type XriftMcpEditorToolName,
} from "./mcp-editor-tools";
import {
  XRIFT_MCP_DEBUG_TOOLS,
  XRIFT_MCP_ASYNC_DOCUMENT_TOOLS,
  XRIFT_MCP_EDITOR_TOOLS,
  XRIFT_MCP_EXTERNAL_STORE_TOOLS,
  XRIFT_MCP_PROJECT_TOOLS,
  XRIFT_MCP_SCRIPT_TOOLS,
  XRIFT_MCP_TOOLS,
  xriftMcpToolSurface,
} from "./mcp-tool-registry";

/**
 * The tool contract used to be written out by hand in six places and had
 * already drifted: the Rust allow-list carried three tools the TypeScript
 * arrays did not. These assertions hold the single registry to the shape every
 * derived list and the generated Rust schema depend on.
 */
function assertMcpToolRegistryIsCoherent(): void {
  const names = XRIFT_MCP_TOOLS.map((tool) => tool.name);
  assert(
    new Set(names).size === names.length,
    "A tool name is declared more than once in the MCP registry",
  );
  const surfaces = XRIFT_MCP_TOOLS.reduce<Record<string, number>>(
    (counts, tool) => ({
      ...counts,
      [tool.surface]: (counts[tool.surface] ?? 0) + 1,
    }),
    {},
  );
  const derivedTotal =
    XRIFT_MCP_EDITOR_TOOLS.length +
    XRIFT_MCP_ASYNC_DOCUMENT_TOOLS.length +
    XRIFT_MCP_LOCAL_ASSET_TOOLS.length +
    XRIFT_MCP_SCRIPT_TOOLS.length +
    XRIFT_MCP_EXTERNAL_STORE_TOOLS.length +
    XRIFT_MCP_DEBUG_TOOLS.length +
    XRIFT_MCP_PROJECT_TOOLS.length;
  assert(
    derivedTotal === names.length,
    `Derived tool lists cover ${derivedTotal} of ${names.length} registered tools`,
  );
  assert(
    Object.keys(surfaces).length === 7,
    "A registered tool uses a surface no derived list reads",
  );
  for (const name of names) {
    assert(
      xriftMcpToolSurface(name) !== undefined,
      `Registered tool ${name} has no resolvable surface`,
    );
  }
  assert(
    xriftMcpToolSurface("not_a_registered_tool") === undefined,
    "An unregistered tool name resolved to a surface",
  );
}

export function runXriftMcpEditorToolFixtures(): void {
  assertMcpToolRegistryIsCoherent();
  assertMcpMaterialBatchAuthoring();
  assertMcpPrefabReuse();
  const initial = createPrototypeProject("world", "mcp-fixture");
  const particle = createDefaultParticleAsset({
    id: "asset-mcp-particle",
    name: "MCP Fireflies",
  });
  assert(particle, "Particle fixture could not be created");
  const texture = createTextureAsset({
    id: "asset-mcp-texture",
    name: "MCP Grid",
    source: { kind: "document" },
    importSettings: {},
  });
  assert(texture, "Texture fixture could not be created");
  const audio: AudioAsset = {
    id: "asset-mcp-audio",
    name: "MCP Tone",
    kind: "audio",
    status: "ready",
    source: {
      kind: "project",
      relativePath: "assets/audio/mcp-tone.wav",
    },
    sourceHash:
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    thumbnail: { status: "missing" },
    importMetadata: {
      sourceFormat: "wav",
      mimeType: "audio/wav",
      byteLength: 44,
    },
  };
  const skyboxTexture = createTextureAsset({
    id: "asset-mcp-skybox-texture",
    name: "MCP Skybox",
    source: {
      kind: "project",
      relativePath: "assets/environment/mcp-skybox.hdr",
    },
    importSettings: {},
  });
  assert(skyboxTexture, "Skybox Texture fixture could not be created");
  // The skybox fixture above is an ordinary Texture with an .hdr path, which is
  // not what the environment guards read. This one is marked as one.
  const environmentTexture = {
    ...skyboxTexture,
    id: "asset-mcp-environment-texture",
    name: "MCP Environment",
    usage: "environment" as const,
  };
  const model: ModelAsset = {
    id: "asset-mcp-model",
    name: "MCP Model",
    kind: "model",
    status: "ready",
    source: { kind: "project", relativePath: "assets/models/mcp.glb" },
    sourceHash:
      "4f8b42c22dd3729b51b5c7e6b4e2b5f3d6a9c1f4b6a4d79b9f8f3e1f6a1c8d20",
    thumbnail: { status: "missing" },
    importSettings: {
      scale: 1,
      generateColliders: true,
      optimizeMeshes: true,
      importAnimations: true,
    },
    materialSlots: [{ slot: "body", name: "Body", sourceMaterialIndex: 0 }],
  };
  const script = createScriptAsset(
    "asset-mcp-script",
    "MCP Script",
    "scripts/mcp-script.ts",
  );
  const bundle = {
    ...initial,
    assets: {
      ...initial.assets,
      assets: {
        ...initial.assets.assets,
        [particle.id]: particle,
        [texture.id]: texture,
        [audio.id]: audio,
        [skyboxTexture.id]: skyboxTexture,
        [environmentTexture.id]: environmentTexture,
        [model.id]: model,
        [script.id]: script,
      },
    },
  };
  const context: XriftMcpEditorContext = {
    bundle,
    sceneSelection: null,
    assetSelection: null,
    editorMode: "edit",
    importBusy: false,
    revision: 4,
    saveStatus: "saved",
    now: () => "2026-07-21T00:00:00.000Z",
    scriptContracts: {
      [script.id]: extractScriptContract(`
        import { defineScript, prop } from "xrift:script";
        export default defineScript({
          name: "MCP Script",
          props: {
            speed: prop.number({ default: 2, min: 0, max: 10 }),
            axis: prop.vec3({ default: [0, 1, 0] }),
            tint: prop.color({ default: "#ffffff" }),
          },
        });
      `),
    },
  };

  assertWorldComponentAuthoring(context);

  const sceneSettingsResult = executeXriftMcpEditorTool(
    { ...context, editorMode: "play" },
    {
      id: "fixture-scene-settings",
      tool: "update_scene_settings",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: 4,
        skybox: {
          enabled: true,
          projection: "dome",
          imageAssetId: skyboxTexture.id,
          topColor: "#336699",
          bottomColor: "#ddeeff",
          offset: 0.2,
          exponent: 1.5,
          rotationDegrees: 45,
          flipY: true,
          exposure: 1.25,
          meshPosition: [1, 2, 3],
          meshRotationDegrees: [0, 90, 0],
          meshScale: [80, 90, 100],
          center: [0, 0.02, 0],
        },
        fog: { enabled: false, color: "#102030", near: 12, far: 96 },
        ambient: { color: "#abcdef", intensity: 0.8 },
        camera: { near: 0.05, far: 500, fov: 60 },
        postprocessing: {
          enabled: true,
          hdr: { enabled: true, toneMapping: "aces" },
          bloom: { enabled: true, threshold: 2.4, strength: 0.18, radius: 0.24 },
          ao: { enabled: true, radius: 8, minDistance: 0.005, maxDistance: 0.12 },
          grading: { enabled: true, contrast: 1.1, saturation: 0.9, temperature: 0.2, tint: -0.1 },
          order: ["grading", "bloom"],
          exposure: 0.78,
        },
        vegetation: { enabled: true, windStrength: 0.1, windSpeed: 0.9, gustStrength: 0.4 },
        editor: {
          backgroundColor: "#111827",
          gizmo: {
            size: 1.1,
            gridVisible: false,
            gridSize: 64,
            gridDivisions: 32,
            snapEnabled: true,
            translateSnap: 0.25,
            rotateSnapDegrees: 30,
            scaleSnap: 0.05,
          },
        },
      },
    },
  );

  const editorContext = executeXriftMcpEditorTool(
    {
      ...context,
      bundle: sceneSettingsResult.bundle,
      revision: 5,
    },
    {
      id: "fixture-context",
      tool: "get_editor_context",
      arguments: {},
    },
  );
  const scriptingCapabilities = executeXriftMcpEditorTool(context, {
    id: "fixture-scripting-capabilities",
    tool: "get_scripting_capabilities",
    arguments: {},
  });
  const trustBoundary = scriptingCapabilities.result.trustBoundary as {
    clientRule?: unknown;
    mcpAuthority?: unknown;
    approvalRequiredError?: {
      code?: unknown;
      description?: unknown;
    };
    debugAutomationBridge?: unknown;
  };
  assert(
    ["skybox", "fog", "ambient", "camera", "postprocessing", "vegetation", "editor"].every(
      (section) =>
        typeof (
          editorContext.result.sceneSettings as Record<string, unknown>
        )?.[section] === "object",
    ),
    "Editor context should expose every persisted Scene settings section",
  );
  assert(
    (
      scriptingCapabilities.result.runtime as {
        assets?: { methods?: string[] };
        render?: { props?: string };
      }
    )?.assets?.methods?.some((method) => method.includes("loadTexture")) &&
      (
        scriptingCapabilities.result.runtime as {
          assets?: { methods?: string[] };
        }
      )?.assets?.methods?.some((method) => method.includes("loadAudio")) &&
      (
        scriptingCapabilities.result.runtime as {
          render?: { props?: string };
        }
      )?.render?.props?.includes("ScriptRenderProps"),
    "Scripting capabilities should expose Texture, Audio, and Render context APIs",
  );
  const audioSourceCapabilities = (
    scriptingCapabilities.result.runtime as {
      audioSources?: {
        methods?: string[];
        selection?: { fields?: string[]; semantics?: unknown };
        autoplay?: unknown;
        persistence?: unknown;
      };
    }
  )?.audioSources;
  assert(
    audioSourceCapabilities?.methods?.some((method) =>
      method.includes("audioSources.select"),
    ) &&
      audioSourceCapabilities.methods.some((method) =>
        method.includes("audioSources.play"),
      ) &&
      audioSourceCapabilities.methods.some((method) =>
        method.includes("audioSources.setVolume"),
      ) &&
      audioSourceCapabilities.selection?.fields?.includes("audioAssetId") &&
      typeof audioSourceCapabilities.selection.semantics === "string" &&
      typeof audioSourceCapabilities.autoplay === "string" &&
      audioSourceCapabilities.autoplay.includes("always resolves") &&
      audioSourceCapabilities.autoplay.includes("autoplay-blocked") &&
      typeof audioSourceCapabilities.persistence === "string" &&
      audioSourceCapabilities.persistence.includes("Runtime-only"),
    "Scripting capabilities should expose owner-scoped Audio Source controls",
  );
  const lightCapabilities = (
    scriptingCapabilities.result.runtime as {
      lights?: {
        methods?: string[];
        selection?: {
          fields?: string[];
          lightTypes?: string[];
          distance?: unknown;
        };
        persistence?: unknown;
      };
      events?: {
        methods?: string[];
        scope?: unknown;
        proximityConvention?: unknown;
      };
      entities?: {
        worldPosition?: unknown;
        playerBoundary?: unknown;
      };
    }
  );
  assert(
    lightCapabilities.lights?.methods?.some((method) =>
      method.includes("lights.select"),
    ) &&
      lightCapabilities.lights.methods.some((method) =>
        method.includes("lights.setIntensity"),
      ) &&
      lightCapabilities.lights.methods.some((method) =>
        method.includes("lights.setDistance"),
      ) &&
      lightCapabilities.lights.selection?.fields?.includes("lightType") &&
      lightCapabilities.lights.selection.lightTypes?.includes("spot") &&
      typeof lightCapabilities.lights.selection.distance === "string" &&
      typeof lightCapabilities.lights.persistence === "string" &&
      lightCapabilities.lights.persistence.includes("Runtime-only"),
    "Scripting capabilities should expose owner-scoped Light controls",
  );
  assert(
    lightCapabilities.events?.methods?.some((method) =>
      method.includes("ctx.emit"),
    ) &&
      typeof lightCapabilities.events.scope === "string" &&
      lightCapabilities.events.scope.includes("not KHR_interactivity") &&
      typeof lightCapabilities.events.proximityConvention === "string" &&
      lightCapabilities.events.proximityConvention.includes(
        "xrift:proximity-state",
      ) &&
      lightCapabilities.events.proximityConvention.includes(
        "sourceEntityId",
      ) &&
      lightCapabilities.events.proximityConvention.includes(
        'kind: "enter" | "exit" | "sync"',
      ) &&
      typeof lightCapabilities.entities?.worldPosition === "string" &&
      lightCapabilities.entities.worldPosition.includes("getWorldPosition") &&
      typeof lightCapabilities.entities.playerBoundary === "string" &&
      lightCapabilities.entities.playerBoundary.includes("player/avatar"),
    "Scripting capabilities should document proximity event and Entity boundaries",
  );
  const proximityRecipe = (
    scriptingCapabilities.result.recipes as {
      proximityLight?: {
        templates?: string[];
        steps?: string[];
        boundary?: unknown;
      };
    }
  )?.proximityLight;
  assert(
    proximityRecipe?.templates?.includes("proximity-event") &&
      proximityRecipe.templates.includes("event-light") &&
      proximityRecipe.steps?.some((step) => step.includes("core.light")) &&
      typeof proximityRecipe.boundary === "string" &&
      proximityRecipe.boundary.includes("player/avatar"),
    "Scripting capabilities should expose the MCP proximity-to-Light recipe",
  );
  const textureCapabilities = (
    scriptingCapabilities.result.runtime as {
      assets?: {
        methods?: string[];
        textureOptions?: {
          magFilter?: string[];
          minFilter?: string[];
          flipY?: unknown;
          generateMipmaps?: unknown;
          assetDefaults?: unknown;
          precedence?: unknown;
        };
      };
    }
  )?.assets;
  assert(
    textureCapabilities?.methods?.some(
      (method) =>
        method.includes("magFilter?") &&
        method.includes("minFilter?") &&
        method.includes("generateMipmaps?"),
    ) &&
      textureCapabilities.textureOptions?.magFilter?.includes("linear") &&
      textureCapabilities.textureOptions?.minFilter?.includes(
        "linear-mipmap-linear",
      ) &&
      textureCapabilities.textureOptions.flipY === "boolean" &&
      textureCapabilities.textureOptions.generateMipmaps === "boolean" &&
      typeof textureCapabilities.textureOptions.assetDefaults === "string" &&
      typeof textureCapabilities.textureOptions.precedence === "string",
    "Scripting capabilities should expose Texture Asset defaults, filters, and mipmaps",
  );
  assert(
    (
      scriptingCapabilities.result.persistentAuthoring as {
        modes?: string[];
        tools?: string[];
      }
    )?.tools?.includes("update_material_asset") &&
      (
        scriptingCapabilities.result.persistentAuthoring as {
          modes?: string[];
          tools?: string[];
        }
      )?.tools?.includes("update_scene_settings") &&
      (
        scriptingCapabilities.result.persistentAuthoring as {
          modes?: string[];
        }
      )?.modes?.includes("play"),
    "Scripting capabilities should expose Play-safe Scene settings authoring",
  );
  assert(
    (
      scriptingCapabilities.result.persistentAuthoring as {
        tools?: string[];
      }
    )?.tools?.includes("update_texture_asset") &&
      (
        scriptingCapabilities.result.editOnlyAuthoring as {
          tools?: string[];
        }
      )?.tools?.includes("import_texture_asset"),
    "Scripting capabilities should distinguish Play-safe Texture settings from Edit-only import",
  );
  assert(
    XRIFT_MCP_LOCAL_ASSET_TOOLS.includes("import_audio_asset") &&
      (
        scriptingCapabilities.result.editOnlyAuthoring as {
          tools?: string[];
        }
      )?.tools?.includes("import_audio_asset"),
    "Scripting capabilities should expose Audio import as Edit-only native authoring",
  );
  assert(
    (
      scriptingCapabilities.result.runtime as {
        materials?: { methods?: string[] };
      }
    )?.materials?.methods?.some((method) => method.includes("materials.select")),
    "Scripting capabilities should expose Material slot selection",
  );
  const materialCapabilities = (
    scriptingCapabilities.result.runtime as {
      materials?: {
        methods?: string[];
        textureTransforms?: {
          isolation?: unknown;
          cleanup?: unknown;
        };
      };
    }
  )?.materials;
  assert(
    materialCapabilities?.methods?.some((method) =>
      method.includes("setTextureTransform"),
    ) &&
      materialCapabilities.methods.some((method) =>
        method.includes("resetTextureTransform"),
      ) &&
      typeof materialCapabilities.textureTransforms?.isolation === "string" &&
      materialCapabilities.textureTransforms.isolation.includes(
        "Entity-owned",
      ) &&
      materialCapabilities.textureTransforms.isolation.includes(
        "shared Texture Asset",
      ) &&
      typeof materialCapabilities.textureTransforms.cleanup === "string" &&
      materialCapabilities.textureTransforms.cleanup.includes("Stop"),
    "Scripting capabilities should expose isolated Material Texture transforms",
  );
  const uniformCapabilities = (
    scriptingCapabilities.result.runtime as {
      materials?: { uniforms?: Record<string, unknown> };
    }
  )?.materials?.uniforms;
  assert(
    materialCapabilities?.methods?.some((method) =>
      method.includes("materials.setUniform(name, value)"),
    ) &&
      materialCapabilities.methods.some((method) =>
        method.includes("materials.resetUniform(name)"),
      ) &&
      [
        "targets",
        "returns",
        "shape",
        "errors",
        "clock",
        "composition",
        "isolation",
        "cleanup",
        "persistence",
      ].every((key) => typeof uniformCapabilities?.[key] === "string") &&
      String(uniformCapabilities?.targets).includes("get_custom_shader") &&
      String(uniformCapabilities?.errors).includes("TypeError") &&
      String(uniformCapabilities?.persistence).includes(
        "update_custom_shader",
      ) &&
      String(uniformCapabilities?.example).includes(
        'ctx.materials.setUniform("uWalker", position)',
      ),
    "Scripting capabilities should say how a Script drives Custom Shader uniforms",
  );
  const persistentAssetOperations =
    scriptingCapabilities.result.persistentAuthoring as {
      groups?: {
        audio?: string[];
        lights?: string[];
        materials?: string[];
        textures?: string[];
      };
      assetOperations?: {
        audio?: {
          read?: unknown;
          createInEdit?: unknown;
          placeAsSource?: unknown;
          componentDefinitionId?: unknown;
          addComponent?: unknown;
          updateComponent?: unknown;
          removeComponent?: unknown;
          componentFields?: string[];
        };
        lights?: {
          componentDefinitionIds?: string[];
          addComponent?: unknown;
          updateComponent?: unknown;
          removeComponent?: unknown;
          liveFields?: string[];
          structuralFields?: string[];
        };
        textures?: {
          read?: unknown;
          update?: unknown;
          createInEdit?: unknown;
          fields?: string[];
        };
        materials?: {
          assign?: unknown;
          create?: unknown;
          read?: unknown;
          update?: unknown;
          updateTextureTransform?: unknown;
          fields?: string[];
        };
      };
    };
  assert(
    persistentAssetOperations.groups?.textures?.includes(
      "update_texture_asset",
    ) &&
      persistentAssetOperations.groups?.audio?.includes("get_audio_asset") &&
      persistentAssetOperations.assetOperations?.audio?.read ===
        "get_audio_asset" &&
      persistentAssetOperations.assetOperations.audio.createInEdit ===
        "import_audio_asset" &&
      persistentAssetOperations.assetOperations.audio.placeAsSource ===
        "place_asset" &&
      persistentAssetOperations.assetOperations.audio.componentDefinitionId ===
        "core.audio-source" &&
      persistentAssetOperations.assetOperations.audio.addComponent ===
        "add_component" &&
      persistentAssetOperations.assetOperations.audio.updateComponent ===
        "update_component" &&
      persistentAssetOperations.assetOperations.audio.removeComponent ===
        "remove_component" &&
      persistentAssetOperations.assetOperations.audio.componentFields?.includes(
        "spatial",
      ) &&
      persistentAssetOperations.groups?.lights?.includes("add_component") &&
      persistentAssetOperations.assetOperations?.lights
        ?.componentDefinitionIds?.includes("core.light.point") &&
      persistentAssetOperations.assetOperations.lights.updateComponent ===
        "update_component" &&
      persistentAssetOperations.assetOperations.lights.liveFields?.includes(
        "intensity",
      ) &&
      persistentAssetOperations.assetOperations.lights.structuralFields?.includes(
        "lightType",
      ) &&
      persistentAssetOperations.groups?.materials?.includes(
        "update_material_asset",
      ) &&
      persistentAssetOperations.assetOperations?.textures?.read ===
        "get_texture_asset" &&
      persistentAssetOperations.assetOperations.textures.update ===
        "update_texture_asset" &&
      persistentAssetOperations.assetOperations.textures.createInEdit ===
        "import_texture_asset" &&
      persistentAssetOperations.assetOperations.textures.fields?.includes(
        "sampler.minFilter",
      ) &&
      persistentAssetOperations.assetOperations?.materials?.assign ===
        "set_material" &&
      persistentAssetOperations.assetOperations.materials.update ===
        "update_material_asset" &&
      persistentAssetOperations.assetOperations.materials
        .updateTextureTransform === "set_material_texture_transform" &&
      persistentAssetOperations.assetOperations.materials.fields?.includes(
        "pbrMetallicRoughness",
      ),
    "Scripting capabilities should organize persistent Texture and Material authoring tools",
  );
  assert(
    (
      scriptingCapabilities.result.runtime as {
        particles?: { methods?: string[] };
      }
    )?.particles?.methods?.some((method) => method.includes("particles.restart")),
    "Scripting capabilities should expose runtime Particle controls",
  );
  assert(
    (
      scriptingCapabilities.result.runtime as {
        lifecycle?: { methods?: string[] };
      }
    )?.lifecycle?.methods?.some((method) => method.includes("lifecycle.task")),
    "Scripting capabilities should expose managed lifecycle tasks",
  );
  assert(
    scriptingCapabilities.result.sandboxed === false &&
      scriptingCapabilities.result.trustGate === false &&
      typeof trustBoundary?.clientRule === "string" &&
      typeof trustBoundary?.mcpAuthority === "string" &&
      trustBoundary.mcpAuthority.includes("stdio MCP editor tools/server") &&
      trustBoundary.approvalRequiredError === undefined &&
      typeof trustBoundary.debugAutomationBridge === "string" &&
      trustBoundary.debugAutomationBridge.includes("webview JavaScript") &&
      trustBoundary.debugAutomationBridge.includes("release builds"),
    "Scripting capabilities must describe direct, non-sandboxed Play without an approval gate",
  );
  assert(
    sceneSettingsResult.changed &&
      sceneSettingsResult.result.synchronizedDuringPlay === true,
    "Scene settings edit should change the bundle during Play",
  );
  assert(
    sceneSettingsResult.bundle.scene.settings?.skybox.imageAssetId ===
      skyboxTexture.id &&
      sceneSettingsResult.bundle.scene.settings.skybox.iblEnabled &&
      sceneSettingsResult.bundle.scene.settings.skybox.projection === "dome" &&
      sceneSettingsResult.bundle.scene.settings.fog.enabled === false &&
      sceneSettingsResult.bundle.scene.settings.ambient.intensity === 0.8 &&
      sceneSettingsResult.bundle.scene.settings.camera.fov === 60 &&
      sceneSettingsResult.bundle.scene.settings.postprocessing.hdr.enabled &&
      sceneSettingsResult.bundle.scene.settings.postprocessing.ao.maxDistance === 0.12 &&
      sceneSettingsResult.bundle.scene.settings.vegetation.windSpeed === 0.9 &&
      sceneSettingsResult.bundle.scene.settings.editor.gizmo.snapEnabled &&
      sceneSettingsResult.bundle.scene.settings.editor.backgroundColor ===
        "#111827",
    "Scene settings edit should persist Skybox, Fog, Ambient, Camera, and Editor values",
  );
  // The order is what a look is made of as much as the values are, so MCP has
  // to reach it — and grading, which was previously Inspector-only.
  assert(
    sceneSettingsResult.bundle.scene.settings?.postprocessing.order.join(",") ===
      "grading,bloom" &&
      sceneSettingsResult.bundle.scene.settings.postprocessing.grading.enabled &&
      sceneSettingsResult.bundle.scene.settings.postprocessing.grading.temperature === 0.2,
    "Scene settings edit should persist the post effect layer order and grading",
  );
  let invalidPostEffectOrderCode: string | undefined;
  try {
    executeXriftMcpEditorTool(context, {
      id: "fixture-invalid-post-effect-order",
      tool: "update_scene_settings",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: context.revision,
        // AO re-renders the scene, so it cannot be placed among the layers,
        // and a partial order would leave the missing layer's slot to a guess.
        postprocessing: { order: ["ao", "bloom"] },
      },
    });
  } catch (error) {
    invalidPostEffectOrderCode =
      error instanceof XriftMcpEditorToolError ? error.code : undefined;
  }
  assert(
    invalidPostEffectOrderCode === "INVALID_ARGUMENT",
    "Post effect order should reject a list that is not every orderable layer once",
  );
  assert(
    context.bundle.scene.settings?.skybox.imageAssetId === undefined &&
      context.bundle.scene.settings?.fog.enabled !== false,
    "Scene settings edit must not mutate the input bundle",
  );

  const clearedSkybox = executeXriftMcpEditorTool(
    { ...context, bundle: sceneSettingsResult.bundle, revision: 5 },
    {
      id: "fixture-clear-skybox",
      tool: "update_scene_settings",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: 5,
        skybox: { imageAssetId: null },
      },
    },
  );
  assert(
    clearedSkybox.bundle.scene.settings?.skybox.imageAssetId === undefined &&
      clearedSkybox.bundle.scene.settings?.skybox.iblEnabled === false,
    "Clearing the Skybox image should also disable unavailable IBL",
  );
  let invalidSceneSettingsCode: string | undefined;
  try {
    executeXriftMcpEditorTool(context, {
      id: "fixture-invalid-skybox-asset",
      tool: "update_scene_settings",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: context.revision,
        skybox: { imageAssetId: particle.id },
      },
    });
  } catch (error) {
    invalidSceneSettingsCode =
      error instanceof XriftMcpEditorToolError ? error.code : undefined;
  }
  assert(
    invalidSceneSettingsCode === "ASSET_KIND_MISMATCH",
    "Skybox settings should reject non-Texture Asset references",
  );
  let invalidSkyboxSourceCode: string | undefined;
  try {
    executeXriftMcpEditorTool(context, {
      id: "fixture-invalid-skybox-source",
      tool: "update_scene_settings",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: context.revision,
        skybox: { imageAssetId: texture.id },
      },
    });
  } catch (error) {
    invalidSkyboxSourceCode =
      error instanceof XriftMcpEditorToolError ? error.code : undefined;
  }
  assert(
    invalidSkyboxSourceCode === "INVALID_ARGUMENT",
    "Skybox settings should reject Texture Assets without a project source",
  );

  const textureRead = executeXriftMcpEditorTool(context, {
    id: "fixture-get-texture",
    tool: "get_texture_asset",
    arguments: { textureAssetId: texture.id },
  });
  assert(
    (textureRead.result.texture as { id?: string }).id === texture.id,
    "get_texture_asset should return the requested Texture",
  );

  const audioRead = executeXriftMcpEditorTool(context, {
    id: "fixture-get-audio",
    tool: "get_audio_asset",
    arguments: { audioAssetId: audio.id },
  });
  const audioResult = audioRead.result.audio as {
    id?: string;
    source?: { kind?: string; relativePath?: string };
    importMetadata?: { sourceFormat?: string; byteLength?: number };
  };
  const serializedAudioResult = JSON.stringify(audioRead.result);
  assert(
    audioResult.id === audio.id &&
      audioResult.source?.kind === "project" &&
      audioResult.source.relativePath === "assets/audio/mcp-tone.wav" &&
      audioResult.importMetadata?.sourceFormat === "wav" &&
      audioResult.importMetadata.byteLength === 44 &&
      !serializedAudioResult.includes("data:audio/") &&
      !serializedAudioResult.includes("sourcePath") &&
      !serializedAudioResult.includes('"bytes"'),
    "get_audio_asset should return managed metadata without binary bytes or an external source path",
  );

  let missingAudioCode: string | undefined;
  try {
    executeXriftMcpEditorTool(context, {
      id: "fixture-get-audio-kind-mismatch",
      tool: "get_audio_asset",
      arguments: { audioAssetId: texture.id },
    });
  } catch (error) {
    missingAudioCode =
      error instanceof XriftMcpEditorToolError ? error.code : undefined;
  }
  assert(
    missingAudioCode === "AUDIO_NOT_FOUND",
    "get_audio_asset should reject non-Audio Assets",
  );

  const textureUpdated = executeXriftMcpEditorTool(
    { ...context, editorMode: "play" },
    {
      id: "fixture-update-texture",
      tool: "update_texture_asset",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: context.revision,
        textureAssetId: texture.id,
        patch: {
          colorSpace: "linear",
          generateMipmaps: false,
          flipY: true,
          resize: { mode: "max-size", maxSize: 2048 },
          sampler: {
            wrapS: "mirrored-repeat",
            wrapT: "clamp-to-edge",
            magFilter: "nearest",
            minFilter: "linear-mipmap-linear",
          },
          compression: { format: "webp", quality: 72 },
        },
      },
    },
  );
  const updatedTexture = textureUpdated.bundle.assets.assets[texture.id];
  assert(
    textureUpdated.result.synchronizedDuringPlay === true &&
      updatedTexture?.kind === "texture" &&
      updatedTexture.importSettings.colorSpace === "linear" &&
      updatedTexture.importSettings.flipY === true &&
      updatedTexture.importSettings.sampler.wrapS === "mirrored-repeat" &&
      updatedTexture.importSettings.sampler.minFilter === "linear" &&
      updatedTexture.importSettings.compression.quality === 72,
    "update_texture_asset should persist normalized settings during Play",
  );
  assert(
    (
      context.bundle.assets.assets[texture.id] as {
        importSettings?: { flipY?: boolean };
      }
    ).importSettings?.flipY === false,
    "Texture settings update must not mutate the input bundle",
  );

  let invalidTextureCode: string | undefined;
  try {
    executeXriftMcpEditorTool(context, {
      id: "fixture-invalid-texture",
      tool: "update_texture_asset",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: context.revision,
        textureAssetId: texture.id,
        patch: { sampler: { wrapS: "unsafe-wrap" } },
      },
    });
  } catch (error) {
    invalidTextureCode =
      error instanceof XriftMcpEditorToolError ? error.code : undefined;
  }
  assert(
    invalidTextureCode === "INVALID_ARGUMENT",
    "Texture settings should reject unknown enum values",
  );

  const modelUpdated = executeXriftMcpEditorTool(context, {
    id: "fixture-update-model",
    tool: "update_model_asset",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: context.revision,
      modelAssetId: model.id,
      patch: {
        importSettings: {
          scale: 0.5,
          generateColliders: false,
          importAnimations: false,
          instanceMeshes: true,
        },
        materialSlotBindings: { body: BUILTIN_ASSET_IDS.material.blue },
      },
    },
  });
  const updatedModel = modelUpdated.bundle.assets.assets[model.id];
  assert(
    modelUpdated.changed &&
      updatedModel?.kind === "model" &&
      updatedModel.importSettings.scale === 0.5 &&
      updatedModel.importSettings.generateColliders === false &&
      updatedModel.importSettings.instanceMeshes === true &&
      updatedModel.materialSlots[0]?.defaultMaterialAssetId ===
        BUILTIN_ASSET_IDS.material.blue,
    "update_model_asset should persist import settings and Material slot bindings",
  );

  const placed = executeXriftMcpEditorTool(
    { ...context, bundle: sceneSettingsResult.bundle, revision: 5 },
    {
      id: "fixture-place",
      tool: "place_asset",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: 5,
        assetId: particle.id,
        position: [2, 1, -3],
      },
    },
  );
  assert(placed.changed, "Asset placement should change the bundle");
  assert(placed.sceneSelection, "Placed Entity should become selected");
  assert(
    placed.bundle.scene.entities[placed.sceneSelection.id]?.components.some(
      (component) =>
        component.type === "particle-emitter" &&
        component.particleAssetId === particle.id,
    ),
    "Placed Entity should reference the requested Asset",
  );

  const prefabCreated = executeXriftMcpEditorTool(
    { ...context, bundle: placed.bundle, revision: 6 },
    {
      id: "fixture-create-prefab",
      tool: "create_prefab",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: 6,
        entityId: placed.sceneSelection.id,
        name: "MCP Particle Prefab",
      },
    },
  );
  const prefabResult = prefabCreated.result as {
    prefabId?: string;
    prefabAssetId?: string;
  };
  assert(
    prefabCreated.changed &&
      prefabResult.prefabId &&
      prefabResult.prefabAssetId &&
      prefabCreated.bundle.prefabs[prefabResult.prefabId],
    "create_prefab should persist a reusable Prefab Asset and document",
  );

  let staleCode: string | undefined;
  try {
    executeXriftMcpEditorTool(context, {
      id: "fixture-stale",
      tool: "update_scene_settings",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: 3,
        fog: { enabled: false },
      },
    });
  } catch (error) {
    staleCode = error instanceof XriftMcpEditorToolError ? error.code : undefined;
  }
  assert(staleCode === "STALE_REVISION", "Stale write should be rejected");

  let current: XriftMcpEditorContext = {
    ...context,
    bundle: prefabCreated.bundle,
    revision: 7,
  };
  const placedEntityId = placed.sceneSelection?.id;
  assert(
    typeof placedEntityId === "string",
    "Placed Particle Asset should expose its Entity ID",
  );

  const folderCreated = executeXriftMcpEditorTool(current, {
    id: "fixture-create-asset-folder",
    tool: "create_asset_folder",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      name: "MCP Folder",
    },
  });
  const folderId = (folderCreated.result.folder as { id?: string }).id;
  assert(folderCreated.changed && folderId, "create_asset_folder should create a folder");
  current = { ...current, bundle: folderCreated.bundle, revision: current.revision + 1 };

  const metadataUpdated = executeXriftMcpEditorTool(current, {
    id: "fixture-update-project-metadata",
    tool: "update_project_metadata",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      patch: { title: "MCP Fixture Title", description: "MCP Fixture Description" },
    },
  });
  assert(
    metadataUpdated.changed &&
      (metadataUpdated.result.metadata as { title?: string }).title ===
        "MCP Fixture Title",
    "update_project_metadata should persist publish metadata",
  );
  current = { ...current, bundle: metadataUpdated.bundle, revision: current.revision + 1 };

  const assetRenamed = executeXriftMcpEditorTool(current, {
    id: "fixture-rename-asset",
    tool: "rename_asset",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: texture.id,
      name: "MCP Grid Renamed",
    },
  });
  assert(
    (assetRenamed.result.asset as { name?: string }).name === "MCP Grid Renamed",
    "rename_asset should persist an Asset name",
  );
  current = { ...current, bundle: assetRenamed.bundle, revision: current.revision + 1 };

  const folderRenamed = executeXriftMcpEditorTool(current, {
    id: "fixture-rename-asset-folder",
    tool: "rename_asset_folder",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      folderId,
      name: "MCP Folder Renamed",
    },
  });
  assert(
    (folderRenamed.result.folder as { name?: string }).name === "MCP Folder Renamed",
    "rename_asset_folder should persist a folder name",
  );
  current = { ...current, bundle: folderRenamed.bundle, revision: current.revision + 1 };

  const assetMoved = executeXriftMcpEditorTool(current, {
    id: "fixture-move-asset",
    tool: "move_asset",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: texture.id,
      folderId,
    },
  });
  assert(
    (assetMoved.result as { folderId?: string }).folderId === folderId,
    "move_asset should persist the target folder",
  );
  current = { ...current, bundle: assetMoved.bundle, revision: current.revision + 1 };

  const colliderInspection = executeXriftMcpEditorTool(current, {
    id: "fixture-inspect-colliders",
    tool: "inspect_colliders",
    arguments: { entityIds: [placedEntityId] },
  });
  assert(
    (colliderInspection.result.inspection as { colliderCount?: number }).colliderCount === 0,
    "inspect_colliders should return diagnostics for the requested Entity",
  );
  const colliderOptimization = executeXriftMcpEditorTool(current, {
    id: "fixture-optimize-colliders",
    tool: "optimize_colliders",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      entityIds: [placedEntityId],
    },
  });
  assert(
    colliderOptimization.changed === false,
    "optimize_colliders should be a no-op when no safe fix is needed",
  );

  const nestedFolderCreated = executeXriftMcpEditorTool(current, {
    id: "fixture-create-nested-folder",
    tool: "create_asset_folder",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      name: "MCP Nested Folder",
      parentId: folderId,
    },
  });
  const nestedFolderId = (nestedFolderCreated.result.folder as { id?: string }).id;
  assert(nestedFolderCreated.changed && nestedFolderId, "create_asset_folder should support nesting");
  current = { ...current, bundle: nestedFolderCreated.bundle, revision: current.revision + 1 };

  const nestedFolderMoved = executeXriftMcpEditorTool(current, {
    id: "fixture-move-asset-folder",
    tool: "move_asset_folder",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      folderId: nestedFolderId,
      parentId: null,
    },
  });
  assert(
    (nestedFolderMoved.result.folder as { parentId?: string | null }).parentId === null,
    "move_asset_folder should persist the target parent",
  );
  current = { ...current, bundle: nestedFolderMoved.bundle, revision: current.revision + 1 };

  const nestedFolderDeleted = executeXriftMcpEditorTool(current, {
    id: "fixture-delete-asset-folder",
    tool: "delete_asset_folder",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      folderId: nestedFolderId,
    },
  });
  assert(nestedFolderDeleted.changed, "delete_asset_folder should remove an empty folder");
  current = { ...current, bundle: nestedFolderDeleted.bundle, revision: current.revision + 1 };

  let referencedAssetDeleteCode: string | undefined;
  try {
    executeXriftMcpEditorTool(current, {
      id: "fixture-delete-referenced-asset",
      tool: "delete_asset",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: current.revision,
        assetId: particle.id,
      },
    });
  } catch (error) {
    referencedAssetDeleteCode =
      error instanceof XriftMcpEditorToolError ? error.code : undefined;
  }
  assert(
    referencedAssetDeleteCode === "ASSET_DELETE_REJECTED",
    "delete_asset should protect referenced Assets",
  );

  // The rejection above is only useful if the agent can act on it, so the same
  // unlink the delete dialog offers is reachable as a tool: detach, then delete.
  const particleReferencesDetached = executeXriftMcpEditorTool(current, {
    id: "fixture-detach-asset-references",
    tool: "detach_asset_references",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: particle.id,
    },
  });
  assert(
    (particleReferencesDetached.result.detached as unknown[]).length > 0 &&
      (particleReferencesDetached.result.remainingReferences as unknown[]).length === 0,
    "detach_asset_references should unlink every reference it reports",
  );
  // The unlink is checked on a branch of the fixture state: the rest of the
  // suite still needs the Particle emitter this would have removed.
  const detachedContext = {
    ...current,
    bundle: particleReferencesDetached.bundle,
    revision: current.revision + 1,
  };
  const detachedParticleDeleted = executeXriftMcpEditorTool(detachedContext, {
    id: "fixture-delete-detached-asset",
    tool: "delete_asset",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: detachedContext.revision,
      assetId: particle.id,
    },
  });
  assert(
    detachedParticleDeleted.changed &&
      detachedParticleDeleted.bundle.assets.assets[particle.id] === undefined,
    "delete_asset should accept an Asset whose references were unlinked",
  );

  const componentDefinitions = executeXriftMcpEditorTool(current, {
    id: "fixture-component-definitions",
    tool: "list_component_definitions",
    arguments: {},
  });
  assert(
    (
      componentDefinitions.result.definitions as Array<{
        id: string;
        supportedInProject: boolean;
      }>
    ).some(
      (definition) =>
        definition.id === "physics.rigid-body" &&
        definition.supportedInProject,
    ),
    "Component definitions should be generated from the central registry",
  );

  const materialCreated = executeXriftMcpEditorTool(current, {
    id: "fixture-create-document-material",
    tool: "create_document_asset",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      kind: "material",
      name: "MCP Authored Material",
    },
  });
  assert(
    (materialCreated.result.asset as { kind?: string }).kind === "material",
    "create_document_asset should create a Material",
  );
  current = {
    ...current,
    bundle: materialCreated.bundle,
    revision: current.revision + 1,
  };

  const particleCreated = executeXriftMcpEditorTool(current, {
    id: "fixture-create-document-particle",
    tool: "create_document_asset",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      kind: "particle",
      name: "MCP Authored Particle",
    },
  });
  const authoredParticleId = (
    particleCreated.result.asset as { id?: string }
  ).id;
  assert(
    typeof authoredParticleId === "string",
    "create_document_asset should return the Particle Asset ID",
  );
  current = {
    ...current,
    bundle: particleCreated.bundle,
    revision: current.revision + 1,
  };

  const particleRead = executeXriftMcpEditorTool(current, {
    id: "fixture-get-particle",
    tool: "get_particle_asset",
    arguments: { particleAssetId: authoredParticleId },
  });
  assert(
    (
      particleRead.result.particleAsset as {
        properties?: { emission?: { rateOverTime?: number } };
      }
    ).properties?.emission?.rateOverTime === 28,
    "get_particle_asset should expose normalized authoring properties",
  );

  const particleUpdated = executeXriftMcpEditorTool(current, {
    id: "fixture-update-particle",
    tool: "update_particle_asset",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      particleAssetId: authoredParticleId,
      patch: {
        emission: { rateOverTime: 64 },
        startSize: { min: 0.2, max: 0.4 },
      },
    },
  });
  assert(
    (
      particleUpdated.result.properties as {
        emission?: { rateOverTime?: number };
      }
    ).emission?.rateOverTime === 64,
    "update_particle_asset should persist Particle properties",
  );
  current = {
    ...current,
    bundle: particleUpdated.bundle,
    revision: current.revision + 1,
  };

  const placedComponents = executeXriftMcpEditorTool(current, {
    id: "fixture-get-placed-components",
    tool: "get_entity_components",
    arguments: { entityId: placedEntityId },
  });
  const placedParticleComponent = (
    placedComponents.result.components as Array<{
      id: string;
      type: string;
      definitionId: string | null;
    }>
  ).find((component) => component.type === "particle-emitter");
  assert(
    placedParticleComponent?.definitionId === "core.particle",
    "get_entity_components should include stable definition IDs",
  );

  const particleEmitterUpdated = executeXriftMcpEditorTool(
    { ...current, editorMode: "play" },
    {
      id: "fixture-update-particle-emitter",
      tool: "update_component",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: current.revision,
        entityId: placedEntityId,
        componentId: placedParticleComponent?.id,
        patch: { particleAssetId: authoredParticleId },
      },
    },
  );
  assert(
    particleEmitterUpdated.result.synchronizedDuringPlay === true &&
      (
        particleEmitterUpdated.result.component as {
          particleAssetId?: string;
        }
      ).particleAssetId === authoredParticleId,
    "update_component should synchronize Particle Emitter references during Play",
  );
  current = {
    ...current,
    bundle: particleEmitterUpdated.bundle,
    revision: current.revision + 1,
  };

  const entityDisabled = executeXriftMcpEditorTool(
    { ...current, editorMode: "play" },
    {
      id: "fixture-disable-entity",
      tool: "set_entity_enabled",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: current.revision,
        entityId: placedEntityId,
        enabled: false,
      },
    },
  );
  assert(
    entityDisabled.result.synchronizedDuringPlay === true &&
      entityDisabled.bundle.scene.entities[placedEntityId]?.enabled === false,
    "set_entity_enabled should persist and synchronize during Play",
  );
  current = {
    ...current,
    bundle: entityDisabled.bundle,
    revision: current.revision + 1,
  };

  const entityList = executeXriftMcpEditorTool(current, {
    id: "fixture-list-entities",
    tool: "list_entities",
    arguments: {},
  });
  const listedEntities = entityList.result.entities as Array<{ id: string }>;
  assert(
    listedEntities.some((entity) => entity.id === placed.sceneSelection?.id),
    "list_entities should include the previously placed Entity",
  );

  // create_custom_shader takes arbitrary GLSL, so a caller without the catalog
  // invents numbers for "a sky" that the catalog already has.
  const materialPresets = executeXriftMcpEditorTool(current, {
    id: "fixture-list-material-presets",
    tool: "list_material_presets",
    arguments: {},
  });
  const skyPresets = materialPresets.result.sky as Array<{
    id: string;
    parameters: Array<{ uniform: string; default: unknown }>;
  }>;
  const glowPresets = materialPresets.result.glow as Array<{ id: string }>;
  assert(
    skyPresets.length > 0 &&
      (materialPresets.result.water as unknown[]).length > 0 &&
      glowPresets.length > 0,
    "list_material_presets should expose the sky, water and glow catalogs",
  );

  const skyMaterial = executeXriftMcpEditorTool(current, {
    id: "fixture-create-sky-material",
    tool: "create_material_from_preset",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      kind: "sky",
      presetId: skyPresets[0].id,
    },
  });
  const skyMaterialId = skyMaterial.result.materialAssetId as string;
  assert(
    skyMaterial.changed &&
      skyMaterial.bundle.assets.assets[skyMaterialId]?.kind === "material" &&
      typeof skyMaterial.result.nextStep === "string",
    "create_material_from_preset should install a sky Material and say what is left to do",
  );
  current = { ...current, bundle: skyMaterial.bundle, revision: current.revision + 1 };

  // A preset that is already installed is not a second copy of it.
  const skyAgain = executeXriftMcpEditorTool(current, {
    id: "fixture-create-sky-material-again",
    tool: "create_material_from_preset",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      kind: "sky",
      presetId: skyPresets[0].id,
    },
  });
  assert(
    skyAgain.result.alreadyInstalled === true &&
      skyAgain.result.materialAssetId === skyMaterialId,
    "Re-creating an installed preset should reuse its Material rather than duplicate it",
  );
  current = { ...current, bundle: skyAgain.bundle, revision: current.revision + 1 };

  // A river takes its direction and its centre line from the mesh it is put
  // on, and it keeps flowing in still air. A caller told only "assign it to a
  // mesh" lays it on a square floor and gets a strip across the middle.
  const waterPresets = materialPresets.result.water as Array<{
    id: string;
    category: string;
    notes: string;
    parameters: Array<{ uniform: string }>;
  }>;
  const riverPreset = waterPresets.find((entry) => entry.category === "river");
  assert(
    riverPreset !== undefined &&
      riverPreset.notes.includes("風が止まっていても") &&
      riverPreset.parameters.some(
        (parameter) => parameter.uniform === "uFlowSpeed",
      ),
    "list_material_presets should list a river and say that it flows without wind",
  );
  // The outcome is read and dropped: the Scene the later assertions use stays
  // as it was.
  const riverMaterial = executeXriftMcpEditorTool(current, {
    id: "fixture-create-river-material",
    tool: "create_material_from_preset",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      kind: "water",
      presetId: riverPreset.id,
      parameters: { uFlowSpeed: 1.25 },
    },
  });
  const riverNextStep = String(riverMaterial.result.nextStep);
  assert(
    riverMaterial.changed &&
      riverNextStep.includes("Plane") &&
      riverNextStep.includes("uChannelWidth") &&
      (riverMaterial.result.parameters as Record<string, unknown>)
        .uFlowSpeed === 1.25,
    "create_material_from_preset should say how a river is laid out and keep the caller's flow speed",
  );

  let glowParameterCode: string | undefined;
  try {
    executeXriftMcpEditorTool(current, {
      id: "fixture-glow-parameters-rejected",
      tool: "create_material_from_preset",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: current.revision,
        kind: "glow",
        presetId: glowPresets[0].id,
        parameters: { uWhatever: 1 },
      },
    });
  } catch (error) {
    glowParameterCode =
      error instanceof XriftMcpEditorToolError ? error.code : undefined;
  }
  assert(
    glowParameterCode === "INVALID_ARGUMENT",
    "A glow preset is a tint, so it should reject shader parameters rather than ignore them",
  );

  // A caller that cannot see the ready-made sets builds a campfire out of
  // primitives, which is a dozen calls for a worse result.
  const sceneRecipes = executeXriftMcpEditorTool(current, {
    id: "fixture-list-scene-recipes",
    tool: "list_scene_recipes",
    arguments: {},
  });
  const listedRecipes = sceneRecipes.result.recipes as Array<{
    id: string;
    note: string;
    partCount: number;
    assembly?: string;
    scriptBehaviours?: string[];
    categoryLabel: string;
  }>;
  assert(
    listedRecipes.length > 0 &&
      listedRecipes.every(
        (recipe) => recipe.partCount > 0 && recipe.categoryLabel.length > 0,
      ),
    "list_scene_recipes should report each set's parts and its category label",
  );
  assert(
    listedRecipes.some((recipe) => recipe.note.length > 0),
    "list_scene_recipes should carry the note about what the author still does",
  );

  const customVehicle = listedRecipes.find(recipe => recipe.id === "scene-recipe.custom-vehicle");
  assert(customVehicle?.assembly === "vehicle" && customVehicle.partCount === 8 && customVehicle.scriptBehaviours?.length === 4,
    "The custom vehicle catalog must describe its authored parts and Script behaviours");

  // create_terrain makes a flat plate, which is the right primitive and the
  // wrong starting point: everything the Create menu offers arrives shaped.
  const terrainCatalog = executeXriftMcpEditorTool(current, {
    id: "fixture-list-terrain-presets",
    tool: "list_terrain_presets",
    arguments: {},
  });
  const shapePresets = terrainCatalog.result.presets as Array<{ id: string }>;
  const surfacePresets = terrainCatalog.result.surfaces as Array<{
    id: string;
    parameters: Array<{ uniform: string; default: unknown }>;
  }>;
  assert(
    shapePresets.some((preset) => preset.id === "rolling-hills") &&
      surfacePresets.length > 0 &&
      surfacePresets.every((surface) =>
        surface.parameters.every((parameter) => parameter.default !== undefined),
      ),
    "list_terrain_presets should expose both catalogs with usable defaults",
  );

  const presetTerrain = executeXriftMcpEditorTool(current, {
    id: "fixture-create-terrain-from-preset",
    tool: "create_terrain_from_preset",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      presetId: "rolling-hills",
    },
  });
  const presetTerrainId = presetTerrain.sceneSelection?.id as string;
  assert(
    presetTerrain.changed &&
      presetTerrain.result.grassPresetId !== null &&
      presetTerrain.result.overlappingTerrainCount === 0,
    "create_terrain_from_preset should place a shaped, planted Terrain clear of the others",
  );
  current = { ...current, bundle: presetTerrain.bundle, revision: current.revision + 1 };

  const presetShape = executeXriftMcpEditorTool(current, {
    id: "fixture-preset-terrain-shape",
    tool: "get_terrain",
    arguments: { entityId: presetTerrainId },
  });
  assert(
    (presetShape.result.maxHeight as number) >
      (presetShape.result.minHeight as number),
    "A preset Terrain should arrive sculpted rather than flat",
  );

  const surfaceApplied = executeXriftMcpEditorTool(current, {
    id: "fixture-apply-terrain-surface",
    tool: "apply_terrain_surface",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      entityId: presetTerrainId,
      surfaceId: surfacePresets[0].id,
    },
  });
  const surfaceParameters = surfaceApplied.result.parameters as Record<
    string,
    number | string
  >;
  assert(
    surfaceApplied.changed &&
      typeof surfaceApplied.result.materialAssetId === "string" &&
      Object.keys(surfaceParameters).length > 0,
    "apply_terrain_surface should install a Material and report the values it used",
  );
  // The bands are metres and this Terrain is not the preset's size, so leaving
  // them at the preset's own numbers is what makes the ground one flat colour.
  const range = {
    min: presetShape.result.minHeight as number,
    max: presetShape.result.maxHeight as number,
  };
  const lowBand = surfaceParameters.uLowHeight;
  assert(
    typeof lowBand !== "number" ||
      (lowBand >= range.min - 1e-6 && lowBand <= range.max + 1e-6),
    `The fitted height band ${String(lowBand)} fell outside ${range.min}..${range.max}`,
  );
  current = { ...current, bundle: surfaceApplied.bundle, revision: current.revision + 1 };

  const terrainCreated = executeXriftMcpEditorTool(current, {
    id: "fixture-create-terrain",
    tool: "create_terrain",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      name: "MCP Terrain",
      width: 12,
      depth: 10,
      resolution: 17,
      materialAssetId: BUILTIN_ASSET_IDS.material.green,
    },
  });
  const terrainId = terrainCreated.sceneSelection?.id;
  assert(
    terrainCreated.changed && typeof terrainId === "string",
    "create_terrain should select its new Terrain Entity",
  );
  current = { ...current, bundle: terrainCreated.bundle, revision: current.revision + 1 };

  const terrainSummary = executeXriftMcpEditorTool(current, {
    id: "fixture-get-terrain",
    tool: "get_terrain",
    arguments: { entityId: terrainId },
  });
  assert(
    terrainSummary.result.resolution === 17 &&
      terrainSummary.result.sampleCount === 17 * 17,
    "get_terrain should return Terrain dimensions without exposing samples",
  );

  const terrainSculpted = executeXriftMcpEditorTool(current, {
    id: "fixture-sculpt-terrain",
    tool: "sculpt_terrain",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      entityId: terrainId,
      kind: "raise",
      center: [0, 0],
      radius: 2,
      strength: 1.5,
    },
  });
  assert(
    terrainSculpted.changed &&
      typeof terrainSculpted.result.maxHeight === "number" &&
      terrainSculpted.result.maxHeight > 1,
    "sculpt_terrain should persist a deterministic brush stamp",
  );
  current = { ...current, bundle: terrainSculpted.bundle, revision: current.revision + 1 };

  const terrainResampled = executeXriftMcpEditorTool(current, {
    id: "fixture-update-terrain",
    tool: "update_terrain",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      entityId: terrainId,
      width: 20,
      depth: 14,
      resolution: 33,
    },
  });
  assert(
    terrainResampled.changed &&
      terrainResampled.result.width === 20 &&
      terrainResampled.result.resolution === 33,
    "update_terrain should resample Terrain Settings through the MCP boundary",
  );
  current = { ...current, bundle: terrainResampled.bundle, revision: current.revision + 1 };

  // Terrain grass was the one Inspector panel MCP could not reach, so a Terrain
  // an agent built arrived bare. These assertions walk the same path the panel
  // does: catalog, preset, one layer, one stroke, and the layer's removal.
  const grassCatalog = executeXriftMcpEditorTool(current, {
    id: "fixture-list-terrain-grass-types",
    tool: "list_terrain_grass_types",
    arguments: {},
  });
  const grassTypes = grassCatalog.result.types as Array<{ id: string }>;
  const grassPresets = grassCatalog.result.presets as Array<{ id: string }>;
  assert(
    grassTypes.some((type) => type.id === "short-grass") &&
      grassPresets.some((preset) => preset.id === "meadow"),
    "list_terrain_grass_types should expose the grass catalog and its presets",
  );

  const grassPresetApplied = executeXriftMcpEditorTool(current, {
    id: "fixture-apply-terrain-grass-preset",
    tool: "apply_terrain_grass_preset",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      entityId: terrainId,
      presetId: "meadow",
    },
  });
  assert(
    grassPresetApplied.changed &&
      (grassPresetApplied.result.grass as unknown[]).length === 3,
    "apply_terrain_grass_preset should expand a preset into its layer stack",
  );
  current = {
    ...current,
    bundle: grassPresetApplied.bundle,
    revision: current.revision + 1,
  };

  const grassLayerAdded = executeXriftMcpEditorTool(current, {
    id: "fixture-add-terrain-grass-layer",
    tool: "add_terrain_grass_layer",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      entityId: terrainId,
      typeId: "dry-grass",
      density: 6,
      appearance: { baseColor: "#4a5f2a" },
    },
  });
  const grassLayerId = grassLayerAdded.result.layerId as string;
  const addedLayer = grassLayerAdded.result.layer as {
    resolvedAppearance: { baseColor: string };
    estimatedBlades: number;
    seed: number;
  };
  assert(
    grassLayerAdded.changed &&
      grassLayerAdded.result.layerCount === 4 &&
      addedLayer.resolvedAppearance.baseColor === "#4a5f2a" &&
      addedLayer.estimatedBlades > 0,
    "add_terrain_grass_layer should append a layer carrying its appearance override",
  );
  current = {
    ...current,
    bundle: grassLayerAdded.bundle,
    revision: current.revision + 1,
  };

  const grassLayerCleared = executeXriftMcpEditorTool(current, {
    id: "fixture-update-terrain-grass-layer",
    tool: "update_terrain_grass_layer",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      entityId: terrainId,
      layerId: grassLayerId,
      index: 0,
      patch: { density: 9, appearance: null },
    },
  });
  const clearedLayer = grassLayerCleared.result.layer as {
    appearance: unknown;
    density: number;
  };
  assert(
    grassLayerCleared.changed &&
      clearedLayer.appearance === null &&
      clearedLayer.density === 9 &&
      (grassLayerCleared.result.order as string[])[0] === grassLayerId,
    "update_terrain_grass_layer should clear an override and move the layer",
  );
  current = {
    ...current,
    bundle: grassLayerCleared.bundle,
    revision: current.revision + 1,
  };

  const grassPainted = executeXriftMcpEditorTool(current, {
    id: "fixture-paint-terrain-grass",
    tool: "paint_terrain_grass",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      entityId: terrainId,
      layerId: grassLayerId,
      mode: "erase",
      center: [0, 0],
      radius: 3,
      strength: 1,
    },
  });
  assert(
    grassPainted.changed &&
      (grassPainted.result.layer as { painted: boolean }).painted,
    "paint_terrain_grass should record painted coverage on the layer",
  );
  current = { ...current, bundle: grassPainted.bundle, revision: current.revision + 1 };

  let missingGrassLayerCode: string | undefined;
  try {
    executeXriftMcpEditorTool(current, {
      id: "fixture-paint-terrain-grass-missing-layer",
      tool: "paint_terrain_grass",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: current.revision,
        entityId: terrainId,
        layerId: "grass-layer-does-not-exist",
        mode: "paint",
        center: [0, 0],
        radius: 1,
        strength: 0.5,
      },
    });
  } catch (error) {
    missingGrassLayerCode =
      error instanceof XriftMcpEditorToolError ? error.code : undefined;
  }
  assert(
    missingGrassLayerCode === "TERRAIN_GRASS_LAYER_NOT_FOUND",
    "paint_terrain_grass should reject a layer id the Terrain does not carry",
  );

  const grassLayerDeleted = executeXriftMcpEditorTool(current, {
    id: "fixture-delete-terrain-grass-layer",
    tool: "delete_terrain_grass_layer",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      entityId: terrainId,
      layerId: grassLayerId,
    },
  });
  assert(
    grassLayerDeleted.changed && grassLayerDeleted.result.layerCount === 3,
    "delete_terrain_grass_layer should drop the layer it names",
  );
  current = {
    ...current,
    bundle: grassLayerDeleted.bundle,
    revision: current.revision + 1,
  };

  const grassSummary = executeXriftMcpEditorTool(current, {
    id: "fixture-get-terrain-grass",
    tool: "get_terrain",
    arguments: { entityId: terrainId },
  });
  assert(
    (grassSummary.result.grass as unknown[]).length === 3,
    "get_terrain should report the Terrain's remaining grass layers",
  );

  // The sculpt above raised the middle of this Terrain, so a caller that still
  // reads y=0 there is placing things inside the hill.
  const sampledPeak = executeXriftMcpEditorTool(current, {
    id: "fixture-sample-terrain-peak",
    tool: "sample_terrain_point",
    arguments: { entityId: terrainId, point: [0, 0] },
  });
  const sampledEdge = executeXriftMcpEditorTool(current, {
    id: "fixture-sample-terrain-edge",
    tool: "sample_terrain_point",
    arguments: { entityId: terrainId, point: [9.5, 6.5] },
  });
  assert(
    (sampledPeak.result.height as number) >
      (sampledEdge.result.height as number),
    "sample_terrain_point should report the sculpted height, not a flat plane",
  );
  assert(
    (sampledPeak.result.worldPosition as number[])[1] ===
      (sampledPeak.result.height as number),
    "A Terrain at the origin should report the same local and world height",
  );
  assert(
    (sampledPeak.result.grass as unknown[]).length === 3 &&
      sampledPeak.result.insideFootprint === true &&
      sampledPeak.result.hole === false,
    "sample_terrain_point should report holes and grass coverage at the point",
  );

  const outsideFootprint = executeXriftMcpEditorTool(current, {
    id: "fixture-sample-terrain-outside",
    tool: "sample_terrain_point",
    arguments: { entityId: terrainId, point: [500, 500] },
  });
  assert(
    outsideFootprint.result.insideFootprint === false,
    "A point off the Terrain should say so rather than return the clamped rim silently",
  );

  const primitiveCreated = executeXriftMcpEditorTool(current, {
    id: "fixture-create-primitive",
    tool: "create_primitive",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      shape: "box",
      materialAssetId: BUILTIN_ASSET_IDS.material.blue,
      position: [1, 1, 1],
    },
  });
  assert(primitiveCreated.changed, "create_primitive should change the bundle");
  const primitiveId = primitiveCreated.sceneSelection?.id;
  assert(typeof primitiveId === "string", "create_primitive should select the new Entity");
  current = {
    ...current,
    bundle: primitiveCreated.bundle,
    revision: current.revision + 1,
  };

  // A caller reading only the Transform knows where the box is and not that it
  // is one metre across, which is the whole reason placement over MCP drifts.
  const primitiveBounds = executeXriftMcpEditorTool(current, {
    id: "fixture-get-entity-bounds",
    tool: "get_entity_bounds",
    arguments: { entityId: primitiveId },
  });
  const worldBox = primitiveBounds.result.world as {
    size: number[];
    center: number[];
  };
  assert(
    worldBox.size.every((value) => Math.abs(value - 1) < 1e-6),
    `A builtin box should measure one metre per axis, got ${worldBox.size.join(", ")}`,
  );
  assert(
    worldBox.center.every((value) => Math.abs(value - 1) < 1e-6) &&
      (primitiveBounds.result.measuredEntityIds as string[]).length === 1 &&
      (primitiveBounds.result.unmeasuredEntityIds as string[]).length === 0,
    "get_entity_bounds should place the box at the position it was created at",
  );
  assert(
    primitiveCreated.bundle.scene.entities[primitiveId as string]?.components.some(
      (component) => component.type === "mesh",
    ),
    "Created primitive should have a Mesh component",
  );
  current = { ...current, bundle: primitiveCreated.bundle, revision: current.revision + 1 };

  const rigidBodyAdded = executeXriftMcpEditorTool(current, {
    id: "fixture-add-rigid-body",
    tool: "add_component",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      entityId: primitiveId,
      definitionId: "physics.rigid-body",
    },
  });
  const rigidBodyComponentId = rigidBodyAdded.result.componentId as string;
  assert(
    typeof rigidBodyComponentId === "string",
    "add_component should return the Rigid Body Component ID",
  );
  current = {
    ...current,
    bundle: rigidBodyAdded.bundle,
    revision: current.revision + 1,
  };

  const rigidBodyUpdated = executeXriftMcpEditorTool(
    { ...current, editorMode: "play" },
    {
      id: "fixture-update-rigid-body",
      tool: "update_component",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: current.revision,
        entityId: primitiveId,
        componentId: rigidBodyComponentId,
        patch: {
          bodyType: "kinematicPosition",
          gravityScale: 0,
          ccd: true,
        },
      },
    },
  );
  assert(
    rigidBodyUpdated.result.synchronizedDuringPlay === true &&
      (
        rigidBodyUpdated.result.component as {
          bodyType?: string;
          ccd?: boolean;
        }
      ).bodyType === "kinematicPosition" &&
      (
        rigidBodyUpdated.result.component as {
          ccd?: boolean;
        }
      ).ccd === true,
    "update_component should dispatch to the Rigid Body patch helper",
  );
  current = {
    ...current,
    bundle: rigidBodyUpdated.bundle,
    revision: current.revision + 1,
  };

  /*
   * The Animation Component is gone, and an agent that finds one in a document
   * that has not been opened since must be told, not allowed to keep it alive
   * by editing it. Removing it still works, because that is the way out.
   */
  const modelAnimationComponentId = "component-mcp-animation";
  const seededAnimation = createAnimationComponent(modelAnimationComponentId);
  assert(seededAnimation, "Animation fixture component could not be created");
  const primitiveEntity = current.bundle.scene.entities[primitiveId];
  assert(primitiveEntity, "Animation fixture needs the placed primitive Entity");
  current = {
    ...current,
    bundle: {
      ...current.bundle,
      scene: {
        ...current.bundle.scene,
        entities: {
          ...current.bundle.scene.entities,
          [primitiveId]: {
            ...primitiveEntity,
            components: [...primitiveEntity.components, seededAnimation],
          },
        },
      },
    },
  };

  let removedComponentCode: string | undefined;
  try {
    executeXriftMcpEditorTool(current, {
      id: "fixture-update-animation",
      tool: "update_component",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: current.revision,
        entityId: primitiveId,
        componentId: modelAnimationComponentId,
        patch: { clipName: "Wave", speed: 1.5 },
      },
    });
  } catch (error) {
    removedComponentCode =
      error instanceof XriftMcpEditorToolError ? error.code : undefined;
  }
  assert(
    removedComponentCode === "COMPONENT_REMOVED",
    "update_component should refuse to edit a removed Animation Component",
  );

  const modelAnimationRemoved = executeXriftMcpEditorTool(current, {
    id: "fixture-remove-animation",
    tool: "remove_component",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      entityId: primitiveId,
      componentId: modelAnimationComponentId,
    },
  });
  current = {
    ...current,
    bundle: modelAnimationRemoved.bundle,
    revision: current.revision + 1,
  };

  const rigidBodyRemoved = executeXriftMcpEditorTool(
    { ...current, editorMode: "play" },
    {
      id: "fixture-remove-rigid-body",
      tool: "remove_component",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: current.revision,
        entityId: primitiveId,
        componentId: rigidBodyComponentId,
      },
    },
  );
  assert(
    rigidBodyRemoved.result.synchronizedDuringPlay === true &&
      !rigidBodyRemoved.bundle.scene.entities[
        primitiveId as string
      ]?.components.some((component) => component.id === rigidBodyComponentId),
    "remove_component should remove non-Transform Components during Play",
  );
  current = {
    ...current,
    bundle: rigidBodyRemoved.bundle,
    revision: current.revision + 1,
  };

  const primitiveComponents = executeXriftMcpEditorTool(current, {
    id: "fixture-get-primitive-components",
    tool: "get_entity_components",
    arguments: { entityId: primitiveId },
  });
  const transformComponentId = (
    primitiveComponents.result.components as Array<{
      id: string;
      type: string;
    }>
  ).find((component) => component.type === "transform")?.id;
  let transformRemoveCode: string | undefined;
  try {
    executeXriftMcpEditorTool(current, {
      id: "fixture-remove-transform",
      tool: "remove_component",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: current.revision,
        entityId: primitiveId,
        componentId: transformComponentId,
      },
    });
  } catch (error) {
    transformRemoveCode =
      error instanceof XriftMcpEditorToolError ? error.code : undefined;
  }
  assert(
    transformRemoveCode === "TRANSFORM_COMPONENT_REQUIRED",
    "remove_component should protect the required Transform",
  );

  const componentAdded = executeXriftMcpEditorTool(current, {
    id: "fixture-add-component",
    tool: "add_component",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      entityId: primitiveId,
      definitionId: "xrift.interactable",
    },
  });
  assert(componentAdded.changed, "add_component should change the bundle");
  assert(
    componentAdded.bundle.scene.entities[primitiveId as string]?.components.some(
      (component) =>
        component.type === "xrift-component" && component.schemaId === "xrift.interactable",
    ),
    "Entity should gain an Interactable component",
  );
  current = { ...current, bundle: componentAdded.bundle, revision: current.revision + 1 };

  const scriptAdded = executeXriftMcpEditorTool(current, {
    id: "fixture-add-script",
    tool: "add_component",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      entityId: primitiveId,
      definitionId: "scripting.script",
      scriptAssetId: script.id,
    },
  });
  assert(scriptAdded.changed, "add_component should add a Script Component");
  assert(
    scriptAdded.bundle.scene.entities[primitiveId as string]?.components.some(
      (component) =>
        component.type === "script" &&
        component.scriptAssetId === script.id &&
        component.properties.speed === 2 &&
        JSON.stringify(component.properties.axis) === "[0,1,0]",
    ),
    "Script Component should reference the requested Script and persist its declared defaults",
  );
  const scriptComponent = scriptAdded.bundle.scene.entities[
    primitiveId as string
  ]?.components.find((component) => component.type === "script");
  assert(scriptComponent, "Added Script Component should be readable");
  current = {
    ...current,
    bundle: scriptAdded.bundle,
    revision: current.revision + 1,
  };

  let genericScriptUpdateCode: string | undefined;
  try {
    executeXriftMcpEditorTool(current, {
      id: "fixture-generic-script-update",
      tool: "update_component",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: current.revision,
        entityId: primitiveId,
        componentId: scriptComponent?.id,
        patch: { properties: { speed: 2 } },
      },
    });
  } catch (error) {
    genericScriptUpdateCode =
      error instanceof XriftMcpEditorToolError ? error.code : undefined;
  }
  assert(
    genericScriptUpdateCode === "USE_UPDATE_SCRIPT_COMPONENT",
    "Generic Script property edits should direct MCP clients to update_script_component",
  );

  let missingReferenceCode: string | undefined;
  try {
    executeXriftMcpEditorTool(current, {
      id: "fixture-missing-script-reference",
      tool: "update_script_component",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: current.revision,
        entityId: primitiveId,
        componentId: scriptComponent?.id,
        assetReferences: ["asset-does-not-exist"],
      },
    });
  } catch (error) {
    missingReferenceCode =
      error instanceof XriftMcpEditorToolError ? error.code : undefined;
  }
  assert(
    missingReferenceCode === "ASSET_NOT_FOUND",
    "MCP should reject missing Asset IDs before changing Script references",
  );

  for (const [properties, label] of [
    [{ speed: 99 }, "number range"],
    [{ tint: "red" }, "color format"],
  ] as const) {
    let invalidPropertyCode: string | undefined;
    try {
      executeXriftMcpEditorTool(current, {
        id: `fixture-invalid-script-${label}`,
        tool: "update_script_component",
        arguments: {
          projectId: bundle.project.projectId,
          sceneId: bundle.scene.sceneId,
          expectedRevision: current.revision,
          entityId: primitiveId,
          componentId: scriptComponent?.id,
          properties,
        },
      });
    } catch (error) {
      invalidPropertyCode =
        error instanceof XriftMcpEditorToolError ? error.code : undefined;
    }
    assert(
      invalidPropertyCode === "SCRIPT_PROPERTY_TYPE_MISMATCH",
      `MCP should reject an invalid Script ${label}`,
    );
  }

  const scriptPropertyUpdated = executeXriftMcpEditorTool(
    { ...current, editorMode: "play" },
    {
      id: "fixture-update-script-property",
      tool: "update_script_component",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: current.revision,
        entityId: primitiveId,
        componentId: scriptComponent?.id,
        properties: { speed: 4.5 },
        assetReferences: [texture.id],
        entityReferences: [primitiveId],
      },
    },
  );
  assert(
    scriptPropertyUpdated.result.restartedDuringPlay === true,
    "Play-time Script property edits should report an Entity restart",
  );
  assert(
    scriptPropertyUpdated.bundle.scene.entities[
      primitiveId as string
    ]?.components.some(
      (component) =>
        component.type === "script" &&
        component.properties.speed === 4.5,
    ),
    "Play-time Script property edits should update authoring data",
  );
  assert(
    scriptPropertyUpdated.bundle.scene.entities[
      primitiveId as string
    ]?.components.some(
      (component) =>
        component.type === "script" &&
        component.assetReferences.includes(texture.id) &&
        component.entityReferences.includes(primitiveId as string),
    ),
    "MCP should declare the Asset and Entity references used by Script APIs",
  );
  current = {
    ...current,
    bundle: scriptPropertyUpdated.bundle,
    revision: current.revision + 1,
  };

  const liveScriptPropertyUpdated = executeXriftMcpEditorTool(
    { ...current, editorMode: "play" },
    {
      id: "fixture-update-live-script-property",
      tool: "update_script_component",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: current.revision,
        entityId: primitiveId,
        componentId: scriptComponent?.id,
        properties: { speed: 6 },
      },
    },
  );
  assert(
    liveScriptPropertyUpdated.result.restartedDuringPlay === false &&
      liveScriptPropertyUpdated.result.appliedOnNextFrame === true,
    "Property-only MCP edits should preserve the running Script instance",
  );
  current = {
    ...current,
    bundle: liveScriptPropertyUpdated.bundle,
    revision: current.revision + 1,
  };

  const transformUpdated = executeXriftMcpEditorTool(current, {
    id: "fixture-update-transform",
    tool: "update_transform",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      entityId: primitiveId,
      position: [9, 9, 9],
    },
  });
  assert(transformUpdated.changed, "update_transform should change the bundle");
  current = { ...current, bundle: transformUpdated.bundle, revision: current.revision + 1 };

  const primitiveMesh = current.bundle.scene.entities[primitiveId as string]?.components.find(
    (component) => component.type === "mesh",
  );
  assert(primitiveMesh?.type === "mesh", "Primitive should expose a Mesh Renderer");
  const meshUpdated = executeXriftMcpEditorTool(current, {
    id: "fixture-update-mesh",
    tool: "update_component",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      entityId: primitiveId,
      componentId: primitiveMesh.id,
      patch: {
        materialBindings: [
          {
            slot: "default",
            materialAssetId: BUILTIN_ASSET_IDS.material.blue,
          },
        ],
        castShadow: false,
        receiveShadow: false,
        maxDistance: 120,
      },
    },
  });
  const updatedMesh = meshUpdated.result.component as {
    type?: string;
    materialBindings?: Array<{ materialAssetId?: string }>;
    castShadow?: boolean;
    receiveShadow?: boolean;
    maxDistance?: number;
  };
  assert(
    meshUpdated.changed &&
      updatedMesh.type === "mesh" &&
      updatedMesh.materialBindings?.[0]?.materialAssetId ===
        BUILTIN_ASSET_IDS.material.blue &&
      updatedMesh.castShadow === false &&
      updatedMesh.receiveShadow === false &&
      updatedMesh.maxDistance === 120,
    "update_component should persist Mesh Renderer bindings and shadow settings",
  );
  current = { ...current, bundle: meshUpdated.bundle, revision: current.revision + 1 };

  const materialSet = executeXriftMcpEditorTool(current, {
    id: "fixture-set-material",
    tool: "set_material",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      entityId: primitiveId,
      materialAssetId: BUILTIN_ASSET_IDS.material.orange,
    },
  });
  assert(materialSet.changed, "set_material should change the bundle");
  current = { ...current, bundle: materialSet.bundle, revision: current.revision + 1 };

  const materialUpdated = executeXriftMcpEditorTool(current, {
    id: "fixture-update-material",
    tool: "update_material_asset",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      materialAssetId: BUILTIN_ASSET_IDS.material.orange,
      patch: {
        pbrMetallicRoughness: {
          roughnessFactor: 0.4,
        },
      },
    },
  });
  assert(materialUpdated.changed, "update_material_asset should change the Material");
  current = {
    ...current,
    bundle: materialUpdated.bundle,
    revision: current.revision + 1,
  };

  const materialTextureUpdated = executeXriftMcpEditorTool(current, {
    id: "fixture-update-material-texture-alias",
    tool: "update_material_asset",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      materialAssetId: BUILTIN_ASSET_IDS.material.orange,
      patch: { baseColor: { textureAssetId: texture.id } },
    },
  });
  assert(
    materialTextureUpdated.changed &&
      (
        materialTextureUpdated.result.properties as {
          pbrMetallicRoughness?: {
            baseColorTexture?: { textureAssetId?: string };
          };
        }
      ).pbrMetallicRoughness?.baseColorTexture?.textureAssetId === texture.id,
    "update_material_asset should accept the MCP baseColor texture slot alias",
  );
  current = {
    ...current,
    bundle: materialTextureUpdated.bundle,
    revision: current.revision + 1,
  };

  const allPbrParametersUpdated = executeXriftMcpEditorTool(current, {
    id: "fixture-update-all-pbr-parameters",
    tool: "update_material_asset",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      materialAssetId: BUILTIN_ASSET_IDS.material.orange,
      patch: {
        pbrMetallicRoughness: {
          baseColorFactor: [0.2, 0.3, 0.4, 0.8],
          metallicFactor: 0.7,
          roughnessFactor: 0.2,
          metallicRoughnessTexture: texture.id,
        },
        normalTexture: { textureAssetId: texture.id, scale: 0.6 },
        occlusionTexture: { textureAssetId: texture.id, strength: 0.5 },
        emissiveFactor: [0.1, 0.2, 0.3],
        emissiveTexture: texture.id,
        alphaMode: "BLEND",
        alphaCutoff: 0.4,
        doubleSided: true,
        blending: "additive",
        depthWrite: "off",
        alphaToCoverage: true,
        vertexColors: true,
        opacityTexture: texture.id,
        opacityChannel: "r",
        extensions: {
          KHR_materials_anisotropy: { anisotropyStrength: 0.3, anisotropyRotation: 0.5, anisotropyTexture: texture.id },
          KHR_materials_clearcoat: { clearcoatFactor: 0.7, clearcoatTexture: texture.id, clearcoatRoughnessFactor: 0.2, clearcoatRoughnessTexture: texture.id, clearcoatNormalTexture: { textureAssetId: texture.id, scale: 0.8 } },
          KHR_materials_dispersion: { dispersion: 0.4 },
          KHR_materials_emissive_strength: { emissiveStrength: 2 },
          KHR_materials_ior: { ior: 1.4 },
          KHR_materials_iridescence: { iridescenceFactor: 0.5, iridescenceTexture: texture.id, iridescenceIor: 1.3, iridescenceThicknessMinimum: 100, iridescenceThicknessMaximum: 300, iridescenceThicknessTexture: texture.id },
          KHR_materials_sheen: { sheenColorFactor: [0.2, 0.3, 0.4], sheenColorTexture: texture.id, sheenRoughnessFactor: 0.6, sheenRoughnessTexture: texture.id },
          KHR_materials_specular: { specularFactor: 0.7, specularTexture: texture.id, specularColorFactor: [1.2, 1.1, 1], specularColorTexture: texture.id },
          KHR_materials_transmission: { transmissionFactor: 0.5, transmissionTexture: texture.id },
          KHR_materials_volume: { thicknessFactor: 0.2, thicknessTexture: texture.id, attenuationDistance: 2, attenuationColor: [0.8, 0.9, 1] },
        },
      },
    },
  });
  const pbrProperties = allPbrParametersUpdated.result.properties as {
    pbrMetallicRoughness: { baseColorFactor: number[]; metallicFactor: number; roughnessFactor: number };
    blending: string;
    depthWrite: string;
    extensions: { KHR_materials_clearcoat?: { clearcoatFactor: number }; KHR_materials_volume?: { attenuationDistance: number } };
  };
  assert(
    allPbrParametersUpdated.changed &&
      pbrProperties.pbrMetallicRoughness.baseColorFactor[3] === 0.8 &&
      pbrProperties.pbrMetallicRoughness.metallicFactor === 0.7 &&
      pbrProperties.pbrMetallicRoughness.roughnessFactor === 0.2 &&
      pbrProperties.blending === "additive" &&
      pbrProperties.depthWrite === "off" &&
      pbrProperties.extensions.KHR_materials_clearcoat?.clearcoatFactor === 0.7 &&
      pbrProperties.extensions.KHR_materials_volume?.attenuationDistance === 2,
    "update_material_asset should persist core and extension PBR parameters",
  );
  current = { ...current, bundle: allPbrParametersUpdated.bundle, revision: current.revision + 1 };

  const mtoonUpdated = executeXriftMcpEditorTool(current, {
    id: "fixture-update-mtoon-material",
    tool: "update_material_asset",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      materialAssetId: BUILTIN_ASSET_IDS.material.orange,
      patch: { extensions: { VRMC_materials_mtoon: {
        specVersion: "1.0",
        shadeColorFactor: [0.2, 0.15, 0.1],
        outlineWidthMode: "worldCoordinates",
        outlineWidthFactor: 0.004,
        outlineColorFactor: [0.1, 0.3, 0.5],
        outlineWidthMultiplyTexture: texture.id,
      } } },
    },
  });
  const mtoonMaterial = mtoonUpdated.bundle.assets.assets[BUILTIN_ASSET_IDS.material.orange];
  assert(mtoonUpdated.changed && mtoonMaterial?.kind === "material" &&
    mtoonMaterial.properties.extensions.VRMC_materials_mtoon?.outlineColorFactor[2] === 0.5 &&
    mtoonMaterial.properties.extensions.VRMC_materials_mtoon.outlineWidthMultiplyTexture?.textureAssetId === texture.id &&
    mtoonMaterial.properties.extensions.KHR_materials_clearcoat?.clearcoatFactor === 0.7,
    "MCP should author MToon outlines without losing existing PBR settings");
  current = { ...current, bundle: mtoonUpdated.bundle, revision: current.revision + 1 };
  const mtoonRemoved = executeXriftMcpEditorTool(current, {
    id: "fixture-remove-mtoon-material",
    tool: "update_material_asset",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      materialAssetId: BUILTIN_ASSET_IDS.material.orange,
      patch: { extensions: { VRMC_materials_mtoon: null } },
    },
  });
  assert(mtoonRemoved.changed && JSON.stringify(mtoonRemoved.result.properties) === JSON.stringify(allPbrParametersUpdated.result.properties),
    "MCP removing MToon should restore the stored PBR Material");
  current = { ...current, bundle: mtoonRemoved.bundle, revision: current.revision + 1 };

  const customShaderCreated = executeXriftMcpEditorTool(current, {
    id: "fixture-create-custom-shader",
    tool: "create_custom_shader",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      name: "Fixture Custom Shader",
    },
  });
  const customShaderAssetId = String(
    customShaderCreated.result.materialAssetId,
  );
  assert(
    customShaderCreated.changed &&
      customShaderCreated.result.shader &&
      typeof customShaderAssetId === "string",
    "create_custom_shader should create a Material-backed shader",
  );
  current = {
    ...current,
    bundle: customShaderCreated.bundle,
    revision: current.revision + 1,
  };

  const customShaderRead = executeXriftMcpEditorTool(current, {
    id: "fixture-get-custom-shader",
    tool: "get_custom_shader",
    arguments: { materialAssetId: customShaderAssetId },
  });
  assert(
    (customShaderRead.result.shader as { kind?: string }).kind === "classic-r3f",
    "get_custom_shader should return the Material shader contract",
  );

  const customShaderUpdated = executeXriftMcpEditorTool(current, {
    id: "fixture-update-custom-shader",
    tool: "update_custom_shader",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      materialAssetId: customShaderAssetId,
      patch: {
        animatedTimeUniform: "uTime",
        fragmentShader:
          "uniform float uTime; void main() { gl_FragColor = vec4(abs(sin(uTime)), 0.0, 0.0, 1.0); }",
      },
    },
  });
  assert(
    customShaderUpdated.changed &&
      (customShaderUpdated.result.shader as { fragmentShader?: string })
        .fragmentShader?.includes("uTime"),
    "update_custom_shader should persist GLSL source",
  );
  current = {
    ...current,
    bundle: customShaderUpdated.bundle,
    revision: current.revision + 1,
  };

  // Every uniform kind and variant setting goes in and comes back unchanged.
  const customShaderArguments = (patch: Record<string, unknown>) => ({
    projectId: bundle.project.projectId,
    sceneId: bundle.scene.sceneId,
    expectedRevision: current.revision,
    materialAssetId: customShaderAssetId,
    patch,
  });
  const customShaderCode = (patch: Record<string, unknown>) => {
    try {
      executeXriftMcpEditorTool(current, {
        id: "fixture-update-custom-shader-rejected",
        tool: "update_custom_shader",
        arguments: customShaderArguments(patch),
      });
    } catch (error) {
      return error instanceof XriftMcpEditorToolError
        ? { code: error.code, details: JSON.stringify(error.details) }
        : undefined;
    }
    return { code: "ACCEPTED", details: "" };
  };
  const customShaderFields = {
    uniforms: {
      uTime: { kind: "number", value: 0 },
      uProjector: { kind: "matrix", value: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 2, 3, 4, 1] },
      uBasis: { kind: "matrix", value: [1, 0, 0, 0, 1, 0, 0, 0, 1] },
      uHens: { kind: "array", value: [0, 0, 1, 2, 0, 3, -4, 0, 5] },
    },
    variants: [
      {
        name: "hens",
        meshNameIncludes: "Hen",
        defines: { HEN: "1" },
        side: "double",
        transparent: false,
        depthWrite: true,
        frustumCulled: false,
      },
      {
        name: "glow",
        meshNameIncludes: "Lamp",
        defines: {},
        side: "front",
        transparent: true,
        depthWrite: false,
        blending: "additive",
      },
      { name: "default", defines: {}, side: "front", transparent: false, depthWrite: true },
    ],
  };
  const customShaderExtended = executeXriftMcpEditorTool(current, {
    id: "fixture-update-custom-shader-fields",
    tool: "update_custom_shader",
    arguments: customShaderArguments(customShaderFields),
  });
  current = {
    ...current,
    bundle: customShaderExtended.bundle,
    revision: current.revision + 1,
  };
  const customShaderExtendedRead = executeXriftMcpEditorTool(current, {
    id: "fixture-get-custom-shader-fields",
    tool: "get_custom_shader",
    arguments: { materialAssetId: customShaderAssetId },
  }).result.shader as { uniforms: unknown; variants: unknown; fragmentShader: string };
  assert(
    customShaderExtended.changed &&
      JSON.stringify(customShaderExtendedRead.uniforms) ===
        JSON.stringify(customShaderFields.uniforms) &&
      JSON.stringify(customShaderExtendedRead.variants) ===
        JSON.stringify(customShaderFields.variants) &&
      customShaderExtendedRead.fragmentShader.includes("uTime"),
    "update_custom_shader must store matrix and array uniforms, blending and frustumCulled, and get_custom_shader must return them, leaving the other fields alone",
  );
  const rejectedMatrix = customShaderCode({
    uniforms: { uProjector: { kind: "matrix", value: Array(10).fill(0) } },
  });
  assert(
    rejectedMatrix?.code === "CUSTOM_SHADER_INVALID" &&
      rejectedMatrix.details.includes("uniforms.uProjector"),
    `a matrix that is neither mat3 nor mat4 must be refused with its uniform named: ${JSON.stringify(rejectedMatrix)}`,
  );
  const rejectedBlending = customShaderCode({
    variants: [{ ...customShaderFields.variants[2], blending: "screen" }],
  });
  assert(
    rejectedBlending?.code === "CUSTOM_SHADER_INVALID" &&
      rejectedBlending.details.includes("variants[0]"),
    `an unknown blending must be refused with its variant named: ${JSON.stringify(rejectedBlending)}`,
  );
  for (const [label, uniform] of [
    ["texture", { kind: "texture", textureAssetId: "texture-that-does-not-exist" }],
    ["texture-3d", { kind: "texture-3d", textureAssetId: "texture-that-does-not-exist", slices: 8 }],
    [
      "texture-cube",
      {
        kind: "texture-cube",
        faces: Array.from({ length: 6 }, () => ({ textureAssetId: "texture-that-does-not-exist" })),
      },
    ],
  ] as const) {
    const rejected = customShaderCode({ uniforms: { uMap: uniform } });
    assert(
      rejected?.code === "CUSTOM_SHADER_TEXTURE_INVALID" &&
        rejected.details.includes("uMap"),
      `a ${label} uniform naming a missing Texture must be refused before it is saved: ${JSON.stringify(rejected)}`,
    );
  }
  // The sampler options of a texture uniform: mip levels and anisotropy.
  const rejectedAnisotropy = customShaderCode({
    uniforms: { uMap: { kind: "texture", textureAssetId: texture.id, anisotropy: 8 } },
  });
  assert(
    rejectedAnisotropy?.code === "CUSTOM_SHADER_INVALID" &&
      rejectedAnisotropy.details.includes("uniforms.uMap") &&
      rejectedAnisotropy.details.includes("generateMipmaps"),
    `an anisotropy the renderer would ignore must be refused, naming what it needs: ${JSON.stringify(rejectedAnisotropy)}`,
  );
  const rejectedAnisotropyRange = customShaderCode({
    uniforms: { uMap: { kind: "texture", textureAssetId: texture.id, generateMipmaps: true, anisotropy: 32 } },
  });
  assert(
    rejectedAnisotropyRange?.code === "CUSTOM_SHADER_INVALID" &&
      rejectedAnisotropyRange.details.includes("uniforms.uMap"),
    `an anisotropy over 16 must be refused with its uniform named: ${JSON.stringify(rejectedAnisotropyRange)}`,
  );
  const sampledUniforms = {
    ...customShaderFields.uniforms,
    uMap: { kind: "texture", textureAssetId: texture.id, generateMipmaps: true, anisotropy: 8 },
  };
  const customShaderSampled = executeXriftMcpEditorTool(current, {
    id: "fixture-update-custom-shader-sampler",
    tool: "update_custom_shader",
    arguments: customShaderArguments({ uniforms: sampledUniforms }),
  });
  current = {
    ...current,
    bundle: customShaderSampled.bundle,
    revision: current.revision + 1,
  };
  assert(
    customShaderSampled.changed &&
      JSON.stringify(
        (
          executeXriftMcpEditorTool(current, {
            id: "fixture-get-custom-shader-sampler",
            tool: "get_custom_shader",
            arguments: { materialAssetId: customShaderAssetId },
          }).result.shader as { uniforms: unknown }
        ).uniforms,
      ) === JSON.stringify(sampledUniforms),
    "update_custom_shader must store generateMipmaps and anisotropy on a texture uniform, and get_custom_shader must return them",
  );
  // Back to the uniforms the rest of this fixture was written against.
  const customShaderUnsampled = executeXriftMcpEditorTool(current, {
    id: "fixture-update-custom-shader-sampler-undo",
    tool: "update_custom_shader",
    arguments: customShaderArguments({ uniforms: customShaderFields.uniforms }),
  });
  current = {
    ...current,
    bundle: customShaderUnsampled.bundle,
    revision: current.revision + 1,
  };
  const customShaderWithFields = executeXriftMcpEditorTool(current, {
    id: "fixture-create-custom-shader-fields",
    tool: "create_custom_shader",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      name: "Fixture Lamp Glow",
      shader: { variants: [customShaderFields.variants[1]], uniforms: customShaderFields.uniforms },
    },
  });
  assert(
    customShaderWithFields.changed &&
      JSON.stringify(
        (customShaderWithFields.result.shader as { variants: unknown }).variants,
      ) === JSON.stringify([customShaderFields.variants[1]]),
    "create_custom_shader must accept and return the new variant settings",
  );
  current = {
    ...current,
    bundle: customShaderWithFields.bundle,
    revision: current.revision + 1,
  };

  const textureTransformUpdated = executeXriftMcpEditorTool(current, {
    id: "fixture-material-tiling",
    tool: "set_material_texture_transform",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      materialAssetId: BUILTIN_ASSET_IDS.material.orange,
      slot: "baseColor",
      scale: [3, 2],
      offset: [0.25, 0],
    },
  });
  assert(
    JSON.stringify(
      (
        textureTransformUpdated.result.texture as {
          transform?: { scale?: number[] };
        }
      ).transform?.scale,
    ) === JSON.stringify([3, 2]),
    "Material tiling should be authored as KHR_texture_transform scale",
  );
  current = {
    ...current,
    bundle: textureTransformUpdated.bundle,
    revision: current.revision + 1,
  };

  const renamed = executeXriftMcpEditorTool(current, {
    id: "fixture-rename",
    tool: "rename_entity",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      entityId: primitiveId,
      name: "MCP Fixture Box",
    },
  });
  assert(renamed.changed, "rename_entity should change the bundle");
  assert(
    renamed.bundle.scene.entities[primitiveId as string]?.name === "MCP Fixture Box",
    "Entity should be renamed",
  );
  current = { ...current, bundle: renamed.bundle, revision: current.revision + 1 };

  const duplicated = executeXriftMcpEditorTool(current, {
    id: "fixture-duplicate",
    tool: "duplicate_entity",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      entityId: primitiveId,
      position: [2, 2, 2],
    },
  });
  assert(duplicated.changed, "duplicate_entity should change the bundle");
  const duplicateId = duplicated.sceneSelection?.id;
  assert(
    typeof duplicateId === "string" && duplicateId !== primitiveId,
    "Duplicate should get a new Entity ID",
  );
  current = { ...current, bundle: duplicated.bundle, revision: current.revision + 1 };

  const prefabPlaced = executeXriftMcpEditorTool(current, {
    id: "fixture-prefab",
    tool: "place_builtin_prefab",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      recipeId: "xrift-prefab.spawn-point",
    },
  });
  assert(prefabPlaced.changed, "place_builtin_prefab should change the bundle");
  current = { ...current, bundle: prefabPlaced.bundle, revision: current.revision + 1 };

  const emptyCreated = executeXriftMcpEditorTool(
    { ...current, editorMode: "play" },
    {
    id: "fixture-empty",
    tool: "create_empty_entity",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      name: "MCP Group",
    },
    },
  );
  assert(emptyCreated.changed, "create_empty_entity should change the bundle");
  const emptyId = emptyCreated.sceneSelection?.id;
  current = { ...current, bundle: emptyCreated.bundle, revision: current.revision + 1 };

  const reparented = executeXriftMcpEditorTool(
    { ...current, editorMode: "play" },
    {
      id: "fixture-reparent",
      tool: "reparent_entity",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: current.revision,
        entityId: duplicateId,
        parentEntityId: emptyId,
      },
    },
  );
  assert(
    reparented.result.synchronizedDuringPlay === true &&
      reparented.bundle.scene.entities[duplicateId as string]?.parentId ===
        emptyId,
    "reparent_entity should synchronize Hierarchy changes during Play",
  );
  current = {
    ...current,
    bundle: reparented.bundle,
    revision: current.revision + 1,
  };

  const deleted = executeXriftMcpEditorTool(
    { ...current, editorMode: "play" },
    {
    id: "fixture-delete",
    tool: "delete_entity",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      entityId: duplicateId,
    },
    },
  );
  assert(deleted.changed, "delete_entity should change the bundle");
  assert(
    !deleted.bundle.scene.entities[duplicateId as string],
    "Deleted Entity should be removed from the Scene",
  );
  current = { ...current, bundle: deleted.bundle, revision: current.revision + 1 };

  const interactivityCreated = executeXriftMcpEditorTool(current, {
    id: "fixture-interactivity-create",
    tool: "create_interactivity_asset",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      name: "MCP Animation Graph",
      template: "empty",
    },
  });
  const interactivityAssetId = interactivityCreated.result.assetId as string;
  assert(interactivityCreated.changed, "create_interactivity_asset should create an Asset");
  current = {
    ...current,
    bundle: interactivityCreated.bundle,
    revision: current.revision + 1,
  };

  const onStartAdded = executeXriftMcpEditorTool(current, {
    id: "fixture-interactivity-on-start",
    tool: "add_interactivity_node",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: interactivityAssetId,
      op: "event/onStart",
      position: [80, 120],
    },
  });
  assert(onStartAdded.result.nodeIndex === 0, "onStart should be the first graph node");
  current = { ...current, bundle: onStartAdded.bundle, revision: current.revision + 1 };

  const animationAdded = executeXriftMcpEditorTool(current, {
    id: "fixture-interactivity-animation",
    tool: "add_interactivity_node",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: interactivityAssetId,
      op: "animation/start",
      position: [420, 120],
    },
  });
  assert(animationAdded.result.nodeIndex === 1, "animation/start should be the second graph node");
  current = { ...current, bundle: animationAdded.bundle, revision: current.revision + 1 };

  const pointerAdded = executeXriftMcpEditorTool(current, {
    id: "fixture-interactivity-pointer",
    tool: "add_interactivity_node",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: interactivityAssetId,
      op: "pointer/interpolate",
      position: [420, 360],
    },
  });
  assert(pointerAdded.result.nodeIndex === 2, "pointer/interpolate should be the third node");
  current = { ...current, bundle: pointerAdded.bundle, revision: current.revision + 1 };

  const pointerConfigured = executeXriftMcpEditorTool(current, {
    id: "fixture-interactivity-material-pointer",
    tool: "configure_interactivity_material_pointer",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: interactivityAssetId,
      nodeIndex: 2,
      materialAssetId: BUILTIN_ASSET_IDS.material.orange,
      presetId: "base-color-tiling",
    },
  });
  assert(
    (pointerConfigured.result.preset as { pointer?: string }).pointer?.includes(
      "KHR_texture_transform/scale",
    ),
    "Interactivity material target should use the official texture transform pointer",
  );
  current = {
    ...current,
    bundle: pointerConfigured.bundle,
    revision: current.revision + 1,
  };

  const graphConnected = executeXriftMcpEditorTool(current, {
    id: "fixture-interactivity-connect",
    tool: "connect_interactivity_nodes",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: interactivityAssetId,
      kind: "flow",
      sourceNode: 0,
      sourceSocket: "out",
      targetNode: 1,
      targetSocket: "in",
    },
  });
  current = { ...current, bundle: graphConnected.bundle, revision: current.revision + 1 };

  const speedUpdated = executeXriftMcpEditorTool(current, {
    id: "fixture-interactivity-value",
    tool: "set_interactivity_value",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: interactivityAssetId,
      nodeIndex: 1,
      socket: "speed",
      signature: "float",
      value: [1.5],
    },
  });
  current = { ...current, bundle: speedUpdated.bundle, revision: current.revision + 1 };

  // The Inspector shows a fixed socket's type without offering to change it.
  // MCP has to refuse the same change, or a graph an AI wrote could carry a
  // playback speed shaped like a vector that the Editor can neither show nor
  // repair.
  let fixedSignatureCode: string | undefined;
  try {
    executeXriftMcpEditorTool(current, {
      id: "fixture-interactivity-fixed-signature",
      tool: "set_interactivity_value",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: current.revision,
        assetId: interactivityAssetId,
        nodeIndex: 1,
        socket: "speed",
        signature: "float4",
        value: [1, 1, 1, 1],
      },
    });
  } catch (error) {
    fixedSignatureCode =
      error instanceof XriftMcpEditorToolError ? error.code : undefined;
  }
  assert(
    fixedSignatureCode === "SIGNATURE_NOT_ALLOWED",
    "A socket whose type the operation fixes should refuse another signature",
  );

  const graphValidation = executeXriftMcpEditorTool(current, {
    id: "fixture-interactivity-validate",
    tool: "validate_interactivity_asset",
    arguments: { assetId: interactivityAssetId },
  });
  assert(graphValidation.result.valid === true, "MCP-authored KHR graph should validate");
  assert(graphValidation.result.nodeCount === 3, "MCP graph should retain all nodes");

  // A flow that runs backwards is a loop, which is how a graph repeats. The
  // engine bounds a loop with an activation budget, so the document no longer
  // has to forbid one to stay safe.
  const loopConnected = executeXriftMcpEditorTool(current, {
    id: "fixture-interactivity-loop",
    tool: "connect_interactivity_nodes",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: interactivityAssetId,
      kind: "flow",
      sourceNode: 2,
      sourceSocket: "done",
      targetNode: 1,
      targetSocket: "in",
    },
  });
  current = { ...current, bundle: loopConnected.bundle, revision: current.revision + 1 };

  const loopValidation = executeXriftMcpEditorTool(current, {
    id: "fixture-interactivity-loop-validate",
    tool: "validate_interactivity_asset",
    arguments: { assetId: interactivityAssetId },
  });
  assert(
    loopValidation.result.valid === true,
    "A flow loop should validate now that repeating is expressible",
  );

  // A socket the operation does not declare is refused, the same way the canvas
  // can only draw a wire between handles an operation actually has. Saving one
  // produces valid JSON that the runtime then ignores.
  let unknownSocketCode: string | undefined;
  try {
    executeXriftMcpEditorTool(current, {
      id: "fixture-interactivity-unknown-socket",
      tool: "connect_interactivity_nodes",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: current.revision,
        assetId: interactivityAssetId,
        kind: "value",
        sourceNode: 2,
        sourceSocket: "value",
        targetNode: 1,
        targetSocket: "speed",
      },
    });
  } catch (error) {
    unknownSocketCode =
      error instanceof XriftMcpEditorToolError ? error.code : undefined;
  }
  assert(
    unknownSocketCode === "SOCKET_NOT_FOUND",
    "Connecting a socket the operation does not declare should be refused",
  );

  // A cycle among values still cannot be evaluated, so it stays an error and
  // the write is rejected whole rather than leaving half a connection behind.
  for (const label of ["cycle-a", "cycle-b"]) {
    const added = executeXriftMcpEditorTool(current, {
      id: `fixture-interactivity-${label}`,
      tool: "add_interactivity_node",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: current.revision,
        assetId: interactivityAssetId,
        op: "math/add",
      },
    });
    current = { ...current, bundle: added.bundle, revision: current.revision + 1 };
  }

  const firstValueLink = executeXriftMcpEditorTool(current, {
    id: "fixture-interactivity-value-link",
    tool: "connect_interactivity_nodes",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: interactivityAssetId,
      kind: "value",
      sourceNode: 3,
      sourceSocket: "value",
      targetNode: 4,
      targetSocket: "a",
    },
  });
  current = {
    ...current,
    bundle: firstValueLink.bundle,
    revision: current.revision + 1,
  };

  let cycleCode: string | undefined;
  try {
    executeXriftMcpEditorTool(current, {
      id: "fixture-interactivity-cycle",
      tool: "connect_interactivity_nodes",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: current.revision,
        assetId: interactivityAssetId,
        kind: "value",
        sourceNode: 4,
        sourceSocket: "value",
        targetNode: 3,
        targetSocket: "a",
      },
    });
  } catch (error) {
    cycleCode = error instanceof XriftMcpEditorToolError ? error.code : undefined;
  }
  assert(
    cycleCode === "INTERACTIVITY_VALIDATION_FAILED",
    "MCP graph writes should reject value cycles atomically",
  );

  // An Interaction Trigger records the Entities its graph writes to, and the
  // compiler reads that list rather than the graph. The editor shell re-derives
  // it after every hand edit; these assertions hold the MCP path to the same
  // rule, so a trigger an agent wires up is not published with no dependencies.
  const triggerGraphCreated = executeXriftMcpEditorTool(current, {
    id: "fixture-trigger-graph",
    tool: "create_interactivity_asset",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      name: "MCP Interaction Trigger",
      template: "empty",
    },
  });
  const triggerGraphId = triggerGraphCreated.result.assetId as string;
  current = {
    ...current,
    bundle: triggerGraphCreated.bundle,
    revision: current.revision + 1,
  };

  const triggerAdded = executeXriftMcpEditorTool(current, {
    id: "fixture-trigger-add-component",
    tool: "add_component",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      entityId: primitiveId,
      definitionId: "interaction.trigger",
      interactivityAssetId: triggerGraphId,
    },
  });
  current = { ...current, bundle: triggerAdded.bundle, revision: current.revision + 1 };
  const triggerComponent = current.bundle.scene.entities[
    primitiveId as string
  ]?.components.find(
    (component) => component.type === "interaction-trigger",
  );
  assert(
    triggerComponent?.type === "interaction-trigger" &&
      triggerComponent.interactivityAssetId === triggerGraphId,
    "add_component should attach an Interaction Trigger to the named graph",
  );
  const triggerComponentId = triggerComponent?.id as string;

  // A recipe applied over MCP has to land runnable. The editor's palette drops
  // one into an open graph and the setup panel says what is still missing;
  // there is no panel here, so the tool has to finish the wiring itself or the
  // client is left with the same「テンプレートから作っても動かない」.
  const recipeList = executeXriftMcpEditorTool(current, {
    id: "fixture-recipe-list",
    tool: "list_interactivity_recipes",
    arguments: {},
  });
  const recipes = recipeList.result.recipes as Array<{
    id: string;
    usesInteract: boolean;
    usesGrab: boolean;
  }>;
  assert(
    recipes.some((recipe) => recipe.id === "interact-teleport" && recipe.usesInteract),
    "list_interactivity_recipes should offer the teleport recipe as press-driven",
  );
  const recipeApplied = executeXriftMcpEditorTool(current, {
    id: "fixture-recipe-apply",
    tool: "apply_interactivity_recipe",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      recipeId: "interact-teleport",
      entityId: primitiveId,
    },
  });
  current = {
    ...current,
    bundle: recipeApplied.bundle,
    revision: current.revision + 1,
  };
  assert(
    recipeApplied.result.attached === true &&
      recipeApplied.result.readyToRun === true,
    "apply_interactivity_recipe should attach the graph it created",
  );
  const recipeEntity = current.bundle.scene.entities[primitiveId as string];
  assert(
    (recipeEntity?.components ?? []).some(
      (component) =>
        component.type === "interaction-trigger" &&
        component.interactivityAssetId === recipeApplied.result.assetId,
    ),
    "the recipe's graph was not attached through an Interaction Trigger",
  );
  assert(
    (recipeEntity?.components ?? []).some(
      (component) =>
        component.type === "xrift-component" &&
        component.schemaId === "xrift.interactable",
    ),
    "a press-driven recipe left the Entity with nothing to press",
  );

  // An item is held, not pressed. A recipe that waits for a grab gets the
  // official Grabbable instead of an Interactable - and only when nothing at
  // or above the Entity can already be picked up, because Studio's own item
  // keeps its Grabbable on the parent of the Entity the graph recolours.
  assert(
    recipes.some(
      (recipe) =>
        recipe.id === "grab-set-color" && recipe.usesGrab && !recipe.usesInteract,
    ) &&
      recipes.some(
        (recipe) =>
          recipe.id === "use-glow-while-pressed" &&
          recipe.usesGrab &&
          !recipe.usesInteract,
      ) &&
      recipes.some(
        (recipe) => recipe.id === "interact-teleport" && !recipe.usesGrab,
      ),
    "list_interactivity_recipes should say which recipes wait for a grab",
  );
  const isOfficial = (schemaId: string) => (component: { type: string }) =>
    component.type === "xrift-component" &&
    (component as { schemaId?: string }).schemaId === schemaId;
  const heldCreated = executeXriftMcpEditorTool(current, {
    id: "fixture-recipe-held-entity",
    tool: "create_empty_entity",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      name: "Held",
    },
  });
  current = { ...current, bundle: heldCreated.bundle, revision: current.revision + 1 };
  const heldId = heldCreated.result.entityId as string;
  const heldChildCreated = executeXriftMcpEditorTool(current, {
    id: "fixture-recipe-held-child",
    tool: "create_empty_entity",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      name: "Held Visual",
      parentEntityId: heldId,
    },
  });
  current = {
    ...current,
    bundle: heldChildCreated.bundle,
    revision: current.revision + 1,
  };
  const heldChildId = heldChildCreated.result.entityId as string;

  const grabRecipeApplied = executeXriftMcpEditorTool(current, {
    id: "fixture-recipe-apply-grab",
    tool: "apply_interactivity_recipe",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      recipeId: "grab-set-color",
      entityId: heldId,
    },
  });
  current = {
    ...current,
    bundle: grabRecipeApplied.bundle,
    revision: current.revision + 1,
  };
  assert(
    grabRecipeApplied.result.usesGrab === true &&
      grabRecipeApplied.result.usesInteract === false &&
      grabRecipeApplied.result.grabbableAdded === true &&
      grabRecipeApplied.result.interactableAdded === false &&
      grabRecipeApplied.result.readyToRun === true,
    "a grab recipe should make its Entity something a player can pick up",
  );
  const heldComponents = current.bundle.scene.entities[heldId]?.components ?? [];
  assert(
    heldComponents.filter(isOfficial("xrift.grabbable")).length === 1 &&
      !heldComponents.some(isOfficial("xrift.interactable")),
    "a grab recipe should add one Grabbable and nothing to press",
  );

  const childRecipeApplied = executeXriftMcpEditorTool(current, {
    id: "fixture-recipe-apply-grab-child",
    tool: "apply_interactivity_recipe",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      recipeId: "grab-glow-while-held",
      entityId: heldChildId,
    },
  });
  current = {
    ...current,
    bundle: childRecipeApplied.bundle,
    revision: current.revision + 1,
  };
  const heldChildComponents =
    current.bundle.scene.entities[heldChildId]?.components ?? [];
  assert(
    childRecipeApplied.result.grabbableAdded === false &&
      childRecipeApplied.result.readyToRun === true &&
      !heldChildComponents.some(isOfficial("xrift.grabbable")) &&
      heldChildComponents.some(
        (component) =>
          component.type === "interaction-trigger" &&
          component.interactivityAssetId === childRecipeApplied.result.assetId,
      ),
    "a grab recipe under a Grabbable should reuse it instead of adding another",
  );

  // A Grabbable that is switched off reports no grab, and a second one cannot
  // be added beside it. The graph is attached but nobody can start it, so the
  // client is told what to turn on rather than「動作確認で確認できます」.
  const heldGrabbableId = heldComponents.find(isOfficial("xrift.grabbable"))?.id;
  const grabbableDisabled = executeXriftMcpEditorTool(current, {
    id: "fixture-recipe-disable-grabbable",
    tool: "update_component",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      entityId: heldId,
      componentId: heldGrabbableId,
      patch: { enabled: false },
    },
  });
  current = {
    ...current,
    bundle: grabbableDisabled.bundle,
    revision: current.revision + 1,
  };
  const offRecipeApplied = executeXriftMcpEditorTool(current, {
    id: "fixture-recipe-apply-grab-off",
    tool: "apply_interactivity_recipe",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      recipeId: "use-glow-while-pressed",
      entityId: heldId,
    },
  });
  current = {
    ...current,
    bundle: offRecipeApplied.bundle,
    revision: current.revision + 1,
  };
  assert(
    offRecipeApplied.result.attached === true &&
      offRecipeApplied.result.grabbableAdded === false &&
      offRecipeApplied.result.readyToRun === false &&
      String(offRecipeApplied.result.nextStep).includes("Grabbable") &&
      (current.bundle.scene.entities[heldId]?.components ?? []).filter(
        isOfficial("xrift.grabbable"),
      ).length === 1,
    "a grab recipe on a switched-off Grabbable should say what to enable, not report ready",
  );

  const triggerTargets = executeXriftMcpEditorTool(current, {
    id: "fixture-trigger-targets",
    tool: "list_interaction_trigger_targets",
    arguments: {},
  });
  const listedTargets = triggerTargets.result.targets as Array<{
    entityId: string;
    components: Array<{ properties: Array<{ name: string }> }>;
  }>;
  const primitiveTarget = listedTargets.find(
    (target) => target.entityId === primitiveId,
  );
  assert(
    primitiveTarget?.components[0]?.properties.some(
      (property) => property.name === "enabled",
    ) === true,
    "list_interaction_trigger_targets should report the writable properties per target",
  );

  let triggerAssetKindCode: string | undefined;
  try {
    executeXriftMcpEditorTool(current, {
      id: "fixture-trigger-wrong-asset",
      tool: "update_component",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: current.revision,
        entityId: primitiveId,
        componentId: triggerComponentId,
        patch: { interactivityAssetId: BUILTIN_ASSET_IDS.material.blue },
      },
    });
  } catch (error) {
    triggerAssetKindCode =
      error instanceof XriftMcpEditorToolError ? error.code : undefined;
  }
  assert(
    triggerAssetKindCode === "INVALID_ARGUMENT",
    "update_component should reject an Interaction Trigger graph that is not an Interactivity Asset",
  );

  const triggerEntry = executeXriftMcpEditorTool(current, {
    id: "fixture-trigger-on-interact",
    tool: "add_interactivity_node",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: triggerGraphId,
      op: "xrift/onInteract",
    },
  });
  current = { ...current, bundle: triggerEntry.bundle, revision: current.revision + 1 };

  const triggerAction = executeXriftMcpEditorTool(current, {
    id: "fixture-trigger-set-property",
    tool: "add_interactivity_node",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: triggerGraphId,
      op: "xrift/setProperty",
    },
  });
  current = { ...current, bundle: triggerAction.bundle, revision: current.revision + 1 };

  const triggerFlow = executeXriftMcpEditorTool(current, {
    id: "fixture-trigger-connect",
    tool: "connect_interactivity_nodes",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: triggerGraphId,
      kind: "flow",
      sourceNode: 0,
      sourceSocket: "out",
      targetNode: 1,
      targetSocket: "in",
    },
  });
  current = { ...current, bundle: triggerFlow.bundle, revision: current.revision + 1 };

  for (const [key, value] of [
    ["entity", [primitiveId as string]],
    ["targetKind", ["entity"]],
    ["property", ["enabled"]],
  ] as const) {
    const configured = executeXriftMcpEditorTool(current, {
      id: `fixture-trigger-configure-${key}`,
      tool: "set_interactivity_configuration",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: current.revision,
        assetId: triggerGraphId,
        nodeIndex: 1,
        key,
        value,
      },
    });
    current = { ...current, bundle: configured.bundle, revision: current.revision + 1 };
  }

  const wiredTrigger = current.bundle.scene.entities[
    primitiveId as string
  ]?.components.find(
    (component) => component.type === "interaction-trigger",
  );
  assert(
    wiredTrigger?.type === "interaction-trigger" &&
      wiredTrigger.entityReferences.includes(primitiveId as string),
    "An MCP graph write should re-derive the Interaction Trigger's entityReferences",
  );

  // The Editor's picker and the MCP tool have to agree on what a valid target
  // is: a graph that saves with an Entity the Scene does not have runs at Play
  // as silence, which is the failure this tool exists to make impossible.
  const actionTargeted = executeXriftMcpEditorTool(current, {
    id: "fixture-trigger-action-target",
    tool: "configure_interactivity_trigger_action",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: triggerGraphId,
      nodeIndex: 1,
      entityId: primitiveId,
      componentId: "transform",
      property: "position",
      value: [1, 2, 3],
      durationSeconds: 2.5,
      easing: "ease-out-back",
    },
  });
  assert(
    actionTargeted.result.targetKind === "transform" &&
      actionTargeted.result.durationSeconds === 2.5 &&
      actionTargeted.result.easing === "ease-out-back",
    "configure_interactivity_trigger_action should record the target, duration and easing",
  );
  current = { ...current, bundle: actionTargeted.bundle, revision: current.revision + 1 };
  {
    const graph = (
      current.bundle.assets.assets[triggerGraphId as string] as InteractivityAsset
    ).extension.graphs[0]!;
    const action = graph.nodes?.[1];
    assert(
      action?.configuration?.entity?.value?.[0] === primitiveId &&
        action?.configuration?.component?.value?.[0] === "transform" &&
        action?.configuration?.property?.value?.[0] === "position",
      "The action's configuration should name the Entity, Component and property",
    );
    const valueSocket = action?.values?.value;
    assert(
      graph.types?.[valueSocket?.type ?? -1]?.signature === "float3" &&
        JSON.stringify(valueSocket?.value) === JSON.stringify([1, 2, 3]),
      "A vector3 property should write a float3 value socket",
    );
    assert(
      (action?.values?.duration?.value?.[0] as number) === 2.5,
      "The duration should be an inline value on the action node",
    );
  }

  // Re-running the tool without the target keeps it, so adjusting the timing of
  // an action does not silently reset what it points at.
  const actionRetimed = executeXriftMcpEditorTool(current, {
    id: "fixture-trigger-action-retime",
    tool: "configure_interactivity_trigger_action",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: triggerGraphId,
      nodeIndex: 1,
      durationSeconds: 0,
    },
  });
  assert(
    actionRetimed.result.property === "position" &&
      actionRetimed.result.durationSeconds === 0,
    "Setting only the duration should keep the action's target",
  );
  current = { ...current, bundle: actionRetimed.bundle, revision: current.revision + 1 };

  for (const [id, args, expected] of [
    [
      "unknown-entity",
      { entityId: "entity-does-not-exist", property: "enabled" },
      "TARGET_ENTITY_NOT_FOUND",
    ],
    [
      "unknown-property",
      { entityId: primitiveId, componentId: "transform", property: "loudness" },
      "TARGET_PROPERTY_NOT_FOUND",
    ],
    [
      "wrong-value-shape",
      { entityId: primitiveId, componentId: "transform", property: "position", value: 4 },
      "INVALID_ARGUMENT",
    ],
    [
      "duration-on-a-switch",
      {
        entityId: primitiveId,
        componentId: "",
        property: "enabled",
        durationSeconds: 1,
      },
      "DURATION_NOT_SUPPORTED",
    ],
  ] as const) {
    let code: string | undefined;
    try {
      executeXriftMcpEditorTool(current, {
        id: `fixture-trigger-action-${id}`,
        tool: "configure_interactivity_trigger_action",
        arguments: {
          projectId: bundle.project.projectId,
          sceneId: bundle.scene.sceneId,
          expectedRevision: current.revision,
          assetId: triggerGraphId,
          nodeIndex: 1,
          ...args,
        },
      });
    } catch (error) {
      code = error instanceof XriftMcpEditorToolError ? error.code : undefined;
    }
    assert(
      code === expected,
      `configure_interactivity_trigger_action should reject ${id} with ${expected}`,
    );
  }

  // An enum property takes the option id a client can read off
  // list_interaction_trigger_targets, not the index the socket stores.
  const audioEntityId = executeXriftMcpEditorTool(current, {
    id: "fixture-trigger-action-audio-entity",
    tool: "create_empty_entity",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      name: "Speaker",
    },
  });
  current = { ...current, bundle: audioEntityId.bundle, revision: current.revision + 1 };
  const speakerId = audioEntityId.result.entityId as string;
  const audioAdded = executeXriftMcpEditorTool(current, {
    id: "fixture-trigger-action-audio-component",
    tool: "add_component",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      entityId: speakerId,
      definitionId: "core.audio-source",
    },
  });
  current = { ...current, bundle: audioAdded.bundle, revision: current.revision + 1 };
  const audioComponentId = audioAdded.result.componentId as string;
  const playbackSet = executeXriftMcpEditorTool(current, {
    id: "fixture-trigger-action-playback",
    tool: "configure_interactivity_trigger_action",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: triggerGraphId,
      nodeIndex: 1,
      entityId: speakerId,
      componentId: audioComponentId,
      property: "playback",
      value: "play",
    },
  });
  assert(
    Array.isArray(playbackSet.result.value) &&
      typeof (playbackSet.result.value as unknown[])[0] === "number",
    "An enum option id should be stored as its index",
  );
  current = { ...current, bundle: playbackSet.bundle, revision: current.revision + 1 };

  // 「このグラフが付いたEntity」has no Component id to give, so its Audio Source
  // row and the Entity itself both answer to an empty one. The property says
  // which is meant: taking the first row refused `playback` as something the
  // Entity does not have, and a client could not write「掴んだら音を鳴らす」for
  // a graph meant to be attached to more than one Entity.
  {
    const listed = executeXriftMcpEditorTool(current, {
      id: "fixture-trigger-action-own-entity-rows",
      tool: "list_interaction_trigger_targets",
      arguments: {},
    }).result.targets as Array<{
      entityId: string;
      components: Array<{ componentId: string; targetKind: string }>;
    }>;
    const ownEntity = listed.find((target) =>
      target.components.some(
        (component) =>
          component.targetKind === "audio-source" && component.componentId === "",
      ),
    );
    assert(
      ownEntity !== undefined,
      "list_interaction_trigger_targets should offer the graph's own Entity with an unnamed Audio Source",
    );
    const configureOwn = (
      context: typeof current,
      id: string,
      args: Record<string, unknown>,
    ) =>
      executeXriftMcpEditorTool(context, {
        id: `fixture-trigger-action-own-entity-${id}`,
        tool: "configure_interactivity_trigger_action",
        arguments: {
          projectId: bundle.project.projectId,
          sceneId: bundle.scene.sceneId,
          expectedRevision: context.revision,
          assetId: triggerGraphId,
          nodeIndex: 1,
          ...args,
        },
      });
    const ownAudio = configureOwn(current, "audio", {
      entityId: ownEntity!.entityId,
      componentId: "",
      property: "playback",
      value: "play",
    });
    assert(
      ownAudio.result.targetKind === "audio-source" &&
        ownAudio.result.property === "playback",
      "playback on the graph's own Entity should reach its Audio Source row",
    );
    // Changing only the value afterwards must not move the action to another
    // row that shares the id.
    const afterAudio = {
      ...current,
      bundle: ownAudio.bundle,
      revision: current.revision + 1,
    };
    const ownAudioAdjusted = configureOwn(afterAudio, "audio-adjusted", {
      value: "stop",
    });
    assert(
      ownAudioAdjusted.result.targetKind === "audio-source" &&
        ownAudioAdjusted.result.property === "playback",
      "Adjusting the value should keep the action on the Audio Source row",
    );
    // A name two rows share still means the Entity itself, as it always has.
    const ownEnabled = configureOwn(current, "enabled", {
      entityId: ownEntity!.entityId,
      componentId: "",
      property: "enabled",
    });
    assert(
      ownEnabled.result.targetKind === "entity",
      "enabled on the graph's own Entity should stay the Entity's own row",
    );
    // `enabled` is also what switches a Light on, so「掴んだらライトを点ける」
    // needs a way to say the Light is meant. `targetKind` is that way.
    const ownLight = configureOwn(current, "light", {
      entityId: ownEntity!.entityId,
      componentId: "",
      targetKind: "light",
      property: "enabled",
      value: true,
    });
    assert(
      ownLight.result.targetKind === "light" && ownLight.result.property === "enabled",
      "targetKind should point enabled on the graph's own Entity at its Light",
    );
    const afterLight = {
      ...current,
      bundle: ownLight.bundle,
      revision: current.revision + 1,
    };
    // Changing only the property stays on that row while the row has it...
    const ownLightColor = configureOwn(afterLight, "light-color", { property: "color" });
    assert(
      ownLightColor.result.targetKind === "light" &&
        ownLightColor.result.property === "color",
      "Changing only the property should keep the action on the Light row",
    );
    // ...and moves to the row that has it when this one does not.
    const ownLightToAudio = configureOwn(afterLight, "light-to-audio", {
      property: "playback",
    });
    assert(
      ownLightToAudio.result.targetKind === "audio-source",
      "A property the Light row lacks should move the action to the row that has it",
    );
    // Naming the Entity again asks the question afresh, so the same arguments
    // always mean the same row whatever the node held before.
    const ownEnabledAgain = configureOwn(afterLight, "enabled-again", {
      entityId: ownEntity!.entityId,
      componentId: "",
      property: "enabled",
    });
    assert(
      ownEnabledAgain.result.targetKind === "entity",
      "Naming the Entity again should resolve enabled to the Entity's own row",
    );
    // `color` belongs to four Components and not to the Entity. Guessing one
    // would save a graph that does nothing on an Entity holding another.
    let ambiguous: XriftMcpEditorToolError | undefined;
    try {
      configureOwn(current, "ambiguous-color", {
        entityId: ownEntity!.entityId,
        componentId: "",
        property: "color",
      });
    } catch (error) {
      ambiguous = error instanceof XriftMcpEditorToolError ? error : undefined;
    }
    assert(
      ambiguous?.code === "TARGET_KIND_REQUIRED" &&
        JSON.stringify(ambiguous.details?.targetKinds) ===
          JSON.stringify(["light", "particle", "text", "image"]),
      "A property only Components share should be refused with the kinds to choose from",
    );
    const ownParticleColor = configureOwn(current, "particle-color", {
      entityId: ownEntity!.entityId,
      componentId: "",
      targetKind: "particle",
      property: "color",
    });
    assert(
      ownParticleColor.result.targetKind === "particle" &&
        ownParticleColor.result.property === "color",
      "targetKind should settle a property several Components share",
    );
    // A kind that Component is not is no row, rather than a silent fallback.
    let wrongKind: XriftMcpEditorToolError | undefined;
    try {
      configureOwn(current, "wrong-kind", {
        entityId: speakerId,
        componentId: audioComponentId,
        targetKind: "light",
        property: "enabled",
      });
    } catch (error) {
      wrongKind = error instanceof XriftMcpEditorToolError ? error : undefined;
    }
    assert(
      wrongKind?.code === "TARGET_COMPONENT_NOT_FOUND",
      "A targetKind the Component does not have should be refused",
    );
  }

  // A second graph in the same Asset, plus the timing the sequence relies on.
  const secondGraph = executeXriftMcpEditorTool(current, {
    id: "fixture-interactivity-add-graph",
    tool: "add_interactivity_graph",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: interactivityAssetId,
      name: "Timeline",
    },
  });
  assert(
    secondGraph.result.graphIndex === 1 && secondGraph.result.graphCount === 2,
    "add_interactivity_graph should append a graph",
  );
  current = { ...current, bundle: secondGraph.bundle, revision: current.revision + 1 };

  const defaultGraph = executeXriftMcpEditorTool(current, {
    id: "fixture-interactivity-default-graph",
    tool: "update_interactivity_graph",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: interactivityAssetId,
      graphIndex: 1,
      name: "Sequence",
      isDefault: true,
    },
  });
  assert(
    defaultGraph.result.defaultGraphIndex === 1 &&
      defaultGraph.result.name === "Sequence",
    "update_interactivity_graph should rename and set the default graph",
  );
  current = { ...current, bundle: defaultGraph.bundle, revision: current.revision + 1 };

  const copiedGraph = executeXriftMcpEditorTool(current, {
    id: "fixture-interactivity-duplicate-graph",
    tool: "add_interactivity_graph",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: interactivityAssetId,
      duplicateFromGraphIndex: 0,
    },
  });
  assert(
    copiedGraph.result.graphIndex === 2 &&
      copiedGraph.result.duplicatedFromGraphIndex === 0,
    "add_interactivity_graph should copy an existing graph",
  );
  current = { ...current, bundle: copiedGraph.bundle, revision: current.revision + 1 };

  const removedGraph = executeXriftMcpEditorTool(current, {
    id: "fixture-interactivity-delete-graph",
    tool: "delete_interactivity_graph",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: interactivityAssetId,
      graphIndex: 2,
    },
  });
  assert(
    removedGraph.result.graphCount === 2 &&
      removedGraph.result.defaultGraphIndex === 1,
    "delete_interactivity_graph should keep the default index pointing where it did",
  );
  current = { ...current, bundle: removedGraph.bundle, revision: current.revision + 1 };

  // A whole sequence written in one call, then simulated: the pair a client
  // uses to build a timeline and check that it lands where it meant.
  const replaced = executeXriftMcpEditorTool(current, {
    id: "fixture-interactivity-replace-json",
    tool: "update_interactivity_asset",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: interactivityAssetId,
      extension: {
        graph: 0,
        graphs: [
          {
            name: "Sequence",
            types: [{ signature: "float" }],
            declarations: [
              { op: "event/onStart" },
              { op: "flow/setDelay" },
              { op: "animation/start" },
            ],
            nodes: [
              { declaration: 0, flows: { out: { node: 1 } } },
              {
                declaration: 1,
                values: { duration: { type: 0, value: [3] } },
                flows: { done: { node: 2 } },
              },
              { declaration: 2 },
            ],
          },
        ],
      },
    },
  });
  assert(
    replaced.result.graphCount === 1 && replaced.result.nodeCount === 3,
    "update_interactivity_asset should replace the whole extension",
  );
  current = { ...current, bundle: replaced.bundle, revision: current.revision + 1 };

  const simulated = executeXriftMcpEditorTool(current, {
    id: "fixture-interactivity-simulate",
    tool: "simulate_interactivity_asset",
    arguments: { assetId: interactivityAssetId, horizonSeconds: 10 },
  });
  const simulatedEntries = simulated.result.entries as Array<{
    kind: string;
    timeSeconds: number;
  }>;
  assert(
    simulatedEntries.some(
      (entry) => entry.kind === "animation-start" && entry.timeSeconds >= 3,
    ),
    "simulate_interactivity_asset should report the animation after the delay",
  );
  assert(
    (simulated.result.unreachedNodes as number[]).length === 0 &&
      simulated.changed === false,
    "A fully wired graph should report no unreached nodes and change nothing",
  );

  // A dry run starts from what a player does. The held-item recipes only move
  // when their own entry is fired, so a client checking「掴んだら」must be able
  // to name it - and a grab must not run the chain that waits for a release.
  const grabGraphId = childRecipeApplied.result.assetId as string;
  const propertyEntries = (entry: string) =>
    (
      executeXriftMcpEditorTool(current, {
        id: `fixture-interactivity-simulate-${entry}`,
        tool: "simulate_interactivity_asset",
        arguments: { assetId: grabGraphId, horizonSeconds: 5, entry },
      }).result.entries as Array<{ kind: string }>
    ).filter((candidate) => candidate.kind === "property").length;
  assert(
    propertyEntries("start") === 0 && propertyEntries("interact") === 0,
    "a graph that waits to be held should do nothing on start or on a press",
  );
  assert(
    propertyEntries("grab") > 0 && propertyEntries("release") > 0,
    "simulate_interactivity_asset should run the grab and release entries by name",
  );
  let unknownEntryCode: string | undefined;
  try {
    executeXriftMcpEditorTool(current, {
      id: "fixture-interactivity-simulate-unknown-entry",
      tool: "simulate_interactivity_asset",
      arguments: { assetId: grabGraphId, entry: "hold" },
    });
  } catch (error) {
    unknownEntryCode =
      error instanceof XriftMcpEditorToolError ? error.code : undefined;
  }
  assert(
    unknownEntryCode === "INVALID_ARGUMENT",
    "simulate_interactivity_asset should reject an entry it cannot fire",
  );

  const layout = executeXriftMcpEditorTool(current, {
    id: "fixture-interactivity-layout",
    tool: "layout_interactivity_graph",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: interactivityAssetId,
    },
  });
  const laidOut = layout.result.positions as Array<{
    nodeIndex: number;
    position: [number, number];
  }>;
  assert(
    laidOut.length === 3 &&
      laidOut[0]!.position[0] < laidOut[1]!.position[0] &&
      laidOut[1]!.position[0] < laidOut[2]!.position[0],
    "layout_interactivity_graph should order the flow left to right",
  );
  current = { ...current, bundle: layout.bundle, revision: current.revision + 1 };

  const movedNode = executeXriftMcpEditorTool(current, {
    id: "fixture-interactivity-move-node",
    tool: "move_interactivity_node",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: interactivityAssetId,
      nodeIndex: 2,
      position: [640, 320],
    },
  });
  assert(
    JSON.stringify(movedNode.result.position) === JSON.stringify([640, 320]),
    "move_interactivity_node should write the position it was given",
  );
  current = { ...current, bundle: movedNode.bundle, revision: current.revision + 1 };

  const duplicatedNode = executeXriftMcpEditorTool(current, {
    id: "fixture-interactivity-duplicate-node",
    tool: "duplicate_interactivity_node",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: interactivityAssetId,
      nodeIndex: 1,
    },
  });
  assert(
    duplicatedNode.result.nodeIndex === 3 &&
      duplicatedNode.result.connectionsCopied === false,
    "duplicate_interactivity_node should append a copy without its connections",
  );
  {
    const graph = (
      current.bundle.assets.assets[interactivityAssetId as string] as InteractivityAsset
    ).extension.graphs[0]!;
    const copy = (
      duplicatedNode.bundle.assets.assets[
        interactivityAssetId as string
      ] as InteractivityAsset
    ).extension.graphs[0]!.nodes?.[3];
    assert(
      copy?.flows === undefined &&
        JSON.stringify(copy?.values?.duration?.value) ===
          JSON.stringify(graph.nodes?.[1]?.values?.duration?.value),
      "The copy should keep its inline values and drop its flows",
    );
  }
  current = {
    ...current,
    bundle: duplicatedNode.bundle,
    revision: current.revision + 1,
  };

  // Carrying a node into another graph is not a clone: over there its
  // declaration index is a different operation and its type index a different
  // signature, so both have to be resolved again on arrival.
  const secondGraphForPaste = executeXriftMcpEditorTool(current, {
    id: "fixture-interactivity-paste-graph",
    tool: "add_interactivity_graph",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: interactivityAssetId,
      name: "Paste target",
    },
  });
  const pasteGraphIndex = secondGraphForPaste.result.graphIndex as number;
  current = {
    ...current,
    bundle: secondGraphForPaste.bundle,
    revision: current.revision + 1,
  };

  const pasted = executeXriftMcpEditorTool(current, {
    id: "fixture-interactivity-paste-node",
    tool: "duplicate_interactivity_node",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      assetId: interactivityAssetId,
      graphIndex: 0,
      targetGraphIndex: pasteGraphIndex,
      nodeIndex: 1,
    },
  });
  assert(
    pasted.result.nodeIndex === 0 && pasted.result.op === "flow/setDelay",
    "duplicate_interactivity_node should paste into the graph it was told to",
  );
  {
    const graphs = (
      pasted.bundle.assets.assets[interactivityAssetId as string] as InteractivityAsset
    ).extension.graphs;
    const source = graphs[0]!;
    const target = graphs[pasteGraphIndex]!;
    const copy = target.nodes?.[0];
    assert(
      target.declarations?.[copy?.declaration ?? -1]?.op === "flow/setDelay",
      "the pasted node's declaration was not resolved in the graph it landed in",
    );
    const sourceSocket = source.nodes?.[1]?.values?.duration;
    const copiedSocket = copy?.values?.duration;
    assert(
      target.types?.[copiedSocket?.type ?? -1]?.signature ===
        source.types?.[sourceSocket?.type ?? -1]?.signature &&
        JSON.stringify(copiedSocket?.value) === JSON.stringify(sourceSocket?.value),
      "the pasted node lost the type or the value of its inline socket",
    );
    assert(
      source.nodes?.length === 4,
      "pasting into another graph should not change the graph it came from",
    );
  }
  current = { ...current, bundle: pasted.bundle, revision: current.revision + 1 };

  let replaceRejectedCode: string | undefined;
  try {
    executeXriftMcpEditorTool(current, {
      id: "fixture-interactivity-replace-invalid",
      tool: "update_interactivity_asset",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: current.revision,
        assetId: interactivityAssetId,
        extension: { graphs: [{ name: "Broken", nodes: [{ declaration: 7 }] }] },
      },
    });
  } catch (error) {
    replaceRejectedCode =
      error instanceof XriftMcpEditorToolError ? error.code : undefined;
  }
  assert(
    replaceRejectedCode === "INVALID_EXTENSION",
    "update_interactivity_asset should refuse JSON that is not a valid extension",
  );

  let missingEntityCode: string | undefined;
  try {
    executeXriftMcpEditorTool(current, {
      id: "fixture-delete-missing",
      tool: "delete_entity",
      arguments: {
        projectId: bundle.project.projectId,
        sceneId: bundle.scene.sceneId,
        expectedRevision: current.revision,
        entityId: "entity-does-not-exist",
      },
    });
  } catch (error) {
    missingEntityCode = error instanceof XriftMcpEditorToolError ? error.code : undefined;
  }
  assert(
    missingEntityCode === "ENTITY_NOT_FOUND",
    "Deleting an unknown Entity should be rejected",
  );

  const analyzed = executeXriftMcpEditorTool(current, {
    id: "fixture-analyze-code",
    tool: "analyze_component_code",
    arguments: {
      source: `import { Box } from '@react-three/drei'

export function Scene() {
  return (
    <group position={[0, 0, 0]}>
      <mesh position={[0, 1, 0]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#8b5cf6" />
      </mesh>
    </group>
  )
}`,
    },
  });
  const analyzedResult = analyzed.result as {
    summary: { entityCount: number };
    plan: { nodes: unknown[] };
  };
  assert(
    analyzedResult.summary.entityCount === 2,
    "analyze_component_code should produce a group + primitive plan",
  );
  assert(
    Array.isArray(analyzedResult.plan.nodes) &&
      analyzedResult.plan.nodes.length === 2,
    "analyze_component_code should return a plan with nodes",
  );

  const applied = executeXriftMcpEditorTool(current, {
    id: "fixture-apply-code",
    tool: "apply_component_code_import_plan",
    arguments: {
      projectId: bundle.project.projectId,
      sceneId: bundle.scene.sceneId,
      expectedRevision: current.revision,
      plan: analyzedResult.plan,
    },
  });
  assert(
    applied.changed === true,
    "apply_component_code_import_plan should change the scene",
  );
  assert(
    (applied.result.entityIds as string[]).length === 2,
    "apply_component_code_import_plan should create two Entities",
  );
  current = { ...current, bundle: applied.bundle, revision: current.revision + 1 };
}

function assertMcpMaterialBatchAuthoring(): void {
  const bundle = createPrototypeProject("world", "MCP Material batch");
  const red = createDefaultMaterialAsset({ id: "mcp-batch-red", name: "Red" })!;
  const blue = createDefaultMaterialAsset({ id: "mcp-batch-blue", name: "Blue" })!;
  const custom = { ...createDefaultMaterialAsset({ id: "mcp-batch-custom", name: "Custom" })!, shader: createDefaultCustomShader() };
  const texture = createTextureAsset({ id: "mcp-batch-texture", name: "Map", source: { kind: "project", relativePath: "assets/map.png" }, importSettings: {} });
  assert(texture, "Material MCP fixture texture must be created");
  for (const asset of [red, blue, custom, texture]) bundle.assets.assets[asset.id] = asset;
  bundle.assets = updateMaterialAsset(bundle.assets, red.id, { pbrMetallicRoughness: { baseColorFactor: [.8, .1, .2, .35], baseColorTexture: { textureAssetId: texture.id, texCoord: 1, transform: { offset: [.1, .2], scale: [2, 3], rotation: .4 } } } });
  bundle.assets = updateMaterialAsset(bundle.assets, blue.id, { shadingModel: "mtoon-1.0", pbrMetallicRoughness: { baseColorFactor: [.2, .6, .9, .8], baseColorTexture: { textureAssetId: texture.id, texCoord: 0, transform: { offset: [.3, .4], scale: [4, 5], rotation: .6 } } }, normalTexture: { textureAssetId: texture.id, scale: .7 }, extensions: { VRMC_materials_mtoon: { shadeColorFactor: [.2, .3, .4], outlineWidthFactor: .009, outlineColorFactor: [.1, .2, .3] } } });
  let context: XriftMcpEditorContext = { bundle, sceneSelection: null, assetSelection: red.id, editorMode: "edit", importBusy: false, revision: 7, saveStatus: "saved", now: () => "2026-09-29T12:00:00Z" };
  const ids = [red.id, blue.id, custom.id, texture.id];
  const commonArguments = () => ({ projectId: context.bundle.project.projectId, sceneId: context.bundle.scene.sceneId, expectedRevision: context.revision });
  const asset = (id: string) => context.bundle.assets.assets[id] as MaterialAsset;
  const reject = (argumentsValue: Record<string, unknown>, code: string, override: Partial<XriftMcpEditorContext> = {}) => {
    const before = JSON.stringify(context.bundle);
    let error: unknown;
    try { executeXriftMcpEditorTool({ ...context, ...override }, { id: "reject-batch", tool: "update_material_assets", arguments: { ...commonArguments(), assetIds: ids, ...argumentsValue } }); } catch (caught) { error = caught; }
    assert(error instanceof XriftMcpEditorToolError && error.code === code, `Material bulk should reject with ${code}`);
    assert(JSON.stringify(context.bundle) === before, "Rejected bulk must leave all source documents unchanged");
  };
  const call = (operation: Record<string, unknown>) => {
    const result = executeXriftMcpEditorTool(context, { id: "edit-batch", tool: "update_material_assets", arguments: { ...commonArguments(), assetIds: ids, ...operation } });
    if (result.changed) {
      assert(result.result.revisionAfter === context.revision + 1 && result.result.revisionBefore === context.revision, "Any number of field updates must form one revision");
      assert(result.assetSelection === context.assetSelection, "Bulk MCP edits should preserve the UI's primary selection");
      context = { ...context, bundle: result.bundle, revision: context.revision + 1 };
    }
    return result;
  };
  reject({ patch: { roughness: .4 } }, "MATERIAL_SHADING_MISMATCH");
  reject({ patch: { shadingModel: "mtoon-0.x", roughness: .4 } }, "MATERIAL_SHADING_MISMATCH");
  reject({ patch: { shadingModel: "mtoon-0.x" }, fieldUpdates: [] }, "INVALID_ARGUMENT");
  reject({ assetIds: [red.id, "missing"], patch: { shadingModel: "mtoon-0.x" } }, "ASSET_NOT_FOUND");
  for (const id of ["constructor", "toString", "__proto__"]) reject({ assetIds: [red.id, id], patch: { shadingModel: "mtoon-0.x" } }, "ASSET_NOT_FOUND");
  reject({ patch: { shadingModel: "mtoon-0.x" } }, "EDITOR_READ_ONLY", { editorMode: "play" });
  reject({ patch: { shadingModel: "mtoon-0.x" } }, "EDITOR_BUSY", { importBusy: true });
  reject({ patch: { shadingModel: "mtoon-0.x" }, expectedRevision: 6 }, "STALE_REVISION");
  const original = structuredClone(context.bundle.assets);
  const switched = call({ patch: { shadingModel: "mtoon-0.x" } });
  assert(JSON.stringify(switched.result.updatedMaterialAssetIds) === JSON.stringify([red.id, blue.id]), "Bulk type switch must report exactly the two changed builtin Materials");
  assert(JSON.stringify(switched.result.skippedAssets) === JSON.stringify([{ assetId: custom.id, reason: "CUSTOM_SHADER" }, { assetId: texture.id, reason: "NOT_MATERIAL" }]), "Bulk must report why custom and non-Material Assets were skipped");
  for (const id of [red.id, blue.id]) {
    assert(JSON.stringify(asset(id).properties.pbrMetallicRoughness) === JSON.stringify((original.assets[id] as MaterialAsset).properties.pbrMetallicRoughness), "Type switching must retain each Material's RGBA and full TextureInfo");
  }
  const beforeFields = structuredClone(context.bundle.assets);
  const fields = call({ fieldUpdates: [
    { path: "extensions.VRMC_materials_mtoon.outlineWidthFactor", value: .006 },
    { path: "extensions.VRMC_materials_mtoon.shadeColorFactor.0", value: .55 },
    { path: "pbrMetallicRoughness.baseColorFactor.3", value: .62 },
    { path: "pbrMetallicRoughness.baseColorTexture.transform.offset.0", value: .75 },
    { path: "normalTexture.scale", value: -.5 },
  ] });
  assert(fields.changed, "MCP must apply advanced toon, component, alpha and UV field updates");
  for (const id of [red.id, blue.id]) {
    const current = asset(id).properties; const previous = (beforeFields.assets[id] as MaterialAsset).properties;
    const toon = current.extensions.VRMC_materials_mtoon!; const previousToon = previous.extensions.VRMC_materials_mtoon!;
    assert(toon.outlineWidthFactor === .006 && toon.shadeColorFactor[0] === .55 && JSON.stringify(toon.shadeColorFactor.slice(1)) === JSON.stringify(previousToon.shadeColorFactor.slice(1)), "RGB component edits must preserve each Material's other channels");
    assert(current.pbrMetallicRoughness.baseColorFactor[3] === .62 && JSON.stringify(current.pbrMetallicRoughness.baseColorFactor.slice(0, 3)) === JSON.stringify(previous.pbrMetallicRoughness.baseColorFactor.slice(0, 3)), "Alpha edits must retain distinct RGB");
    assert(current.pbrMetallicRoughness.baseColorTexture!.transform!.offset[0] === .75 && current.pbrMetallicRoughness.baseColorTexture!.transform!.offset[1] === previous.pbrMetallicRoughness.baseColorTexture!.transform!.offset[1], "UV leaf edits must retain each other axis");
  }
  assert(asset(red.id).properties.normalTexture === undefined && asset(blue.id).properties.normalTexture?.scale === -.5, "Unbound texture scale must skip rather than invent a binding");
  const unbound = call({ fieldUpdates: [{ path: "normalTexture.transform.offset.1", value: .2 }] });
  assert(JSON.stringify(unbound.result.updatedMaterialAssetIds) === JSON.stringify([blue.id]), "Only a Material with a bound map should be reported as changed by UV edits");
  for (const path of ["shader.fragmentShader", "savedMToonSettings.outlineWidthFactor", "name", "extensions.constructor.enabled", "normalTexture.transform.offset.2"]) reject({ fieldUpdates: [{ path, value: .2 }] }, "INVALID_ARGUMENT");
  for (const value of [NaN, Infinity, "wide", -1]) reject({ fieldUpdates: [{ path: "extensions.VRMC_materials_mtoon.outlineWidthFactor", value }] }, "INVALID_ARGUMENT");
  reject({ fieldUpdates: [{ path: "extensions.VRMC_materials_mtoon.outlineWidthFactor", value: .02 }, { path: "emissiveFactor.3", value: .1 }] }, "INVALID_ARGUMENT");
  reject({ fieldUpdates: [{ path: "emissiveTexture", value: { textureAssetId: texture.id, scale: .5 } }] }, "INVALID_ARGUMENT");
  reject({ fieldUpdates: [{ path: "normalTexture", value: { textureAssetId: texture.id, strength: .5 } }] }, "INVALID_ARGUMENT");
  reject({ fieldUpdates: [{ path: "pbrMetallicRoughness.baseColorTexture.textureAssetId", value: "unknown-map" }] }, "INVALID_TEXTURE_REFERENCE");
  reject({ fieldUpdates: [{ path: "normalTexture.textureAssetId", value: "unknown-map" }, { path: "roughness", value: .25 }] }, "INVALID_TEXTURE_REFERENCE");
  reject({ patch: { baseColor: custom.id } }, "INVALID_TEXTURE_REFERENCE");
  reject({ assetIds: [custom.id, texture.id], patch: { roughness: .4 } }, "NO_EDITABLE_MATERIALS");
  const savedToon = structuredClone(asset(blue.id).properties.extensions.VRMC_materials_mtoon);
  call({ patch: { shadingModel: "standard" } });
  assert(JSON.stringify(asset(blue.id).savedMToonSettings) === JSON.stringify(savedToon), "MCP switching to PBR must stash all toon settings");
  call({ patch: { shadingModel: "mtoon-1.0" } });
  assert(asset(blue.id).properties.extensions.VRMC_materials_mtoon!.outlineWidthFactor === .006 && asset(blue.id).properties.extensions.VRMC_materials_mtoon!.extras?.xriftVrm0CompatShade === false, "MCP switching back must restore toon settings and the chosen compatibility mode");
  assert(!call({ patch: { shadingModel: "mtoon-1.0" } }).changed, "An equal bulk operation must not consume a revision");
  assert(JSON.stringify(context.bundle.assets.assets[custom.id]) === JSON.stringify(original.assets[custom.id]) && JSON.stringify(context.bundle.assets.assets[texture.id]) === JSON.stringify(original.assets[texture.id]), "Skipped assets must remain byte-for-byte identical in the document");
  const single = executeXriftMcpEditorTool({ ...context, editorMode: "play" }, { id: "single-play-shading", tool: "update_material_asset", arguments: { ...commonArguments(), materialAssetId: red.id, patch: { shadingModel: "mtoon-0.x" } } });
  assert(single.changed && (single.bundle.assets.assets[red.id] as MaterialAsset).properties.extensions.VRMC_materials_mtoon?.extras?.xriftVrm0CompatShade === true, "The existing single-Material Play contract must include shadingModel switching");
}

function assertWorldComponentAuthoring(initial: XriftMcpEditorContext): void {
  let current = initial;
  const original = JSON.stringify(initial.bundle);
  const guideBefore = getWorldComponentAuthoring(initial.bundle.scene, "world")!;
  const ids: string[] = [];
  for (const recipeId of ["xrift-prefab.screen-share-display", "xrift-prefab.mirror", "xrift-prefab.tag-board", "xrift-prefab.entry-log-board"]) {
    const placed = executeXriftMcpEditorTool(current, {
      id: `fixture-experience-${recipeId}`, tool: "place_builtin_prefab",
      arguments: { projectId: current.bundle.project.projectId, sceneId: current.bundle.scene.sceneId,
        expectedRevision: current.revision, recipeId, position: [0, 2, -4] },
    });
    const entityId = placed.result.entityId as string;
    ids.push(entityId);
    assert(placed.bundle.scene.entities[entityId].components.some(component => component.id === placed.result.componentId),
      "Placement should return the actual official component ID for the next edit");
    assert((placed.result.placementGuidance as { recipeId: string }).recipeId === recipeId,
      "Placement guidance should match the component actually placed");
    current = { ...current, bundle: placed.bundle, revision: current.revision + 1 };
  }
  const discovered = executeXriftMcpEditorTool(current, {
    id: "fixture-experience-discovery", tool: "list_component_definitions", arguments: {},
  });
  const guide = discovered.result.worldComponents as NonNullable<ReturnType<typeof getWorldComponentAuthoring>>;
  const screen = guide.components.find(component => component.componentName === "ScreenShareDisplay")!;
  assert(screen.instances.some(instance => instance.entityId === ids[0] && instance.enabled),
    "Discovery should find the newly placed screen instead of recommending a duplicate");
  assert(guideBefore.screenShareDecision !== guide.screenShareDecision,
    "Screen share guidance should reflect the current document");
  assert(screen.fields.some(field => field.name === "width") && !screen.prefabEditablePropertyNames.includes("width"),
    "Discovery must distinguish official configurable fields from protected prefab fields");
  const scene = structuredClone(current.bundle.scene);
  scene.entities[ids[0]].parentId = ids[1];
  scene.entities[ids[1]].children.push(ids[0]);
  scene.entities[ids[1]].enabled = false;
  const disabled = getWorldComponentAuthoring(scene, "world")!;
  assert(!disabled.components.find(component => component.componentName === "ScreenShareDisplay")!.instances[0].enabled,
    "A screen under a disabled ancestor must not count as active");
  scene.entities[ids[1]].enabled = true;
  const screenComponent = scene.entities[ids[0]].components.find(component => component.type === "xrift-component")!;
  screenComponent.enabled = false;
  assert(!getWorldComponentAuthoring(scene, "world")!.components[0].instances[0].enabled,
    "Disabled components must not count as active");
  screenComponent.enabled = true;
  scene.entities[ids[1]].parentId = ids[0];
  assert(!getWorldComponentAuthoring(scene, "world")!.components[0].instances[0].enabled,
    "Malformed parent cycles must terminate without reporting an active screen");
  assert(getWorldComponentAuthoring(scene, "item") === null, "World planning should not be imposed on item projects");
  assert(JSON.stringify(initial.bundle) === original, "Discovery and branched placements must not mutate the source document");
}

/**
 * Repeated objects as Prefabs: one original, copies placed where they are
 * asked for, and later edits of the original reaching every copy. Before this
 * an agent could create a Prefab but never update one, and each copy was
 * drawn offset by the original's own position.
 */
function assertMcpPrefabReuse(): void {
  let current: XriftMcpEditorContext = {
    bundle: createPrototypeProject("world", "mcp-prefab-fixture"),
    sceneSelection: null,
    assetSelection: null,
    editorMode: "edit",
    importBusy: false,
    revision: 1,
    saveStatus: "saved",
    now: () => "2026-10-25T00:00:00.000Z",
  };
  const scope = () => ({
    projectId: current.bundle.project.projectId,
    sceneId: current.bundle.scene.sceneId,
    expectedRevision: current.revision,
  });
  const run = (tool: XriftMcpEditorToolName, args: Record<string, unknown> = {}) => {
    const outcome = executeXriftMcpEditorTool(current, { id: `fixture-prefab-${tool}`, tool, arguments: args });
    if (outcome.changed) current = { ...current, bundle: outcome.bundle, revision: current.revision + 1 };
    return outcome;
  };
  const call = (tool: XriftMcpEditorToolName, args: Record<string, unknown> = {}) => run(tool, args).result;
  const canonicalPrefab = (id: string) => canonicalJson(current.bundle.prefabs[id]);
  const rejection = (tool: XriftMcpEditorToolName, args: Record<string, unknown>, context = current) => {
    try {
      executeXriftMcpEditorTool(context, { id: `fixture-prefab-reject-${tool}`, tool, arguments: args });
    } catch (error) {
      return error instanceof XriftMcpEditorToolError ? error.code : String(error);
    }
    return null;
  };
  const near = (left: readonly number[], right: readonly number[]) =>
    left.length === right.length && left.every((value, index) => Math.abs(value - right[index]) < 1e-6);
  type Bounds = { min: [number, number, number]; max: [number, number, number] };
  const center = (bounds: Bounds) => bounds.min.map((value, index) => (value + bounds.max[index]) / 2);
  const worldBounds = (entityId: string) =>
    run("get_entity_bounds", { entityId }).result as { world: Bounds | null; measuredEntityIds: string[] };

  // The original sits away from the origin, rotated and stretched like a bench.
  const bench = run("create_primitive", { ...scope(), shape: "box" }).result.entityId as string;
  run("update_transform", { ...scope(), entityId: bench, position: [6, 0.5, -2], rotation: [0, 0.5, 0], scale: [2, 1, 1] });
  const created = run("create_prefab", { ...scope(), entityId: bench, name: "Bench" });
  const prefabAssetId = created.result.prefabAssetId as string;
  const prefabId = created.result.prefabId as string;
  const rootOf = (document: { rootEntityIds: string[]; entities: Record<string, { components: { type: string }[] }> }) =>
    document.entities[document.rootEntityIds[0]].components.find(
      (component): component is { type: "transform"; position: number[]; rotation: number[]; scale: number[] } =>
        component.type === "transform",
    )!;
  const createdRoot = rootOf(current.bundle.prefabs[prefabId]);
  assert(
    near(createdRoot.position, [0, 0, 0]) && near(createdRoot.rotation, [0, 0.5, 0]) && near(createdRoot.scale, [2, 1, 1]),
    "A Prefab's origin is its source root's own origin, keeping the root's rotation and scale",
  );
  assert(created.result.originWarning === undefined && created.result.contentBounds,
    "Content built around its root reports bounds without an origin warning");
  assert((created.result.nextActions as string[]).includes("place_asset"),
    "create_prefab should lead to placing the copies");

  const assetList = run("list_assets", { kind: "prefab" }).result.assets as { id: string; kind: string }[];
  assert(assetList.some((asset) => asset.id === prefabAssetId && asset.kind === "prefab"),
    "list_assets reports and filters Prefab Assets by the kind people see");
  assert((run("list_assets", { kind: "template" }).result.assets as { id: string }[]).some((asset) => asset.id === prefabAssetId),
    "The stored template kind keeps finding Prefabs");

  const copies = [[-3, 0.5, 4], [0, 0.5, 4]].map((position) =>
    run("place_asset", { ...scope(), assetId: prefabAssetId, position }).result.entityId as string);
  const listed = (run("get_editor_context").result.prefabs as {
    prefabAssetId: string; name: string; sourceEntityId: string | null; instanceCount: number;
  }[]).find((prefab) => prefab.prefabAssetId === prefabAssetId);
  assert(listed?.sourceEntityId === bench && listed.instanceCount === 2 && listed.name === "Bench",
    "get_editor_context lists the Prefab with its editable original and copy count");

  const firstCopy = worldBounds(copies[0]);
  assert(firstCopy.world && near(center(firstCopy.world), [-3, 0.5, 4]),
    `A placed copy draws at its own position, not offset by the original's: ${JSON.stringify(firstCopy.world)}`);
  assert(JSON.stringify(firstCopy.measuredEntityIds) === JSON.stringify([copies[0]]),
    "Expanded Prefab content is reported under the placed copy's own Entity ID");
  const widthBefore = firstCopy.world.max[0] - firstCopy.world.min[0];

  const instanceView = run("get_entity_components", { entityId: copies[0] }).result.prefabInstances as { prefabAssetId: string; sourceEntityId: string }[];
  assert(instanceView?.[0]?.prefabAssetId === prefabAssetId && instanceView[0].sourceEntityId === bench,
    "A copy points at the Scene Entity to edit, not at the Prefab document's internal ID");
  const sourceView = run("get_entity_components", { entityId: bench }).result.prefabSources as { prefabAssetId: string; instanceCount: number }[];
  assert(sourceView?.[0]?.prefabAssetId === prefabAssetId && sourceView[0].instanceCount === 2,
    "The original says which Prefab it feeds and how many copies follow it");

  // Moving the original is placing that one copy; widening it is the Prefab.
  run("update_transform", { ...scope(), entityId: bench, position: [9, 0.5, -2], scale: [3, 1, 1] });
  const revisionBefore = current.revision;
  const updated = run("update_prefab_from_source", { ...scope(), prefabAssetId });
  assert(updated.changed && updated.result.instanceCount === 2 && current.revision === revisionBefore + 1,
    "update_prefab_from_source commits the original's changes in one revision");
  const updatedRoot = rootOf(current.bundle.prefabs[prefabId]);
  assert(near(updatedRoot.position, [0, 0, 0]) && near(updatedRoot.scale, [3, 1, 1]),
    "Updating applies the original's scale but not the position of that one copy");
  const afterUpdate = worldBounds(copies[0]);
  assert(afterUpdate.world && near(center(afterUpdate.world), [-3, 0.5, 4])
    && afterUpdate.world.max[0] - afterUpdate.world.min[0] > widthBefore + 1e-3,
    "Every copy follows the updated original without moving");
  const unchanged = run("update_prefab_from_source", { ...scope(), prefabAssetId });
  assert(!unchanged.changed && unchanged.result.changed === false && current.revision === revisionBefore + 1,
    "An unchanged original must not consume a revision");
  // A saved Prefab comes back with sorted keys; that alone is not a change.
  const reopened = prefabDocumentCodec.parse(prefabDocumentCodec.serialize(current.bundle.prefabs[prefabId]));
  assert(reopened.ok, "The updated Prefab document must save and reopen");
  current = { ...current, bundle: { ...current.bundle, prefabs: { ...current.bundle.prefabs, [prefabId]: reopened.document } } };
  assert(!run("update_prefab_from_source", { ...scope(), prefabAssetId }).changed && current.revision === revisionBefore + 1,
    "A reopened, unchanged Prefab must not consume a revision");

  // Editing the original reports the copies that do not follow yet; moving the
  // original only places that copy, so it is not pending.
  const moveOnly = call("update_transform", { ...scope(), entityId: bench, position: [9.5, 0.5, -2] });
  assert(moveOnly.prefabsPendingUpdate === undefined,
    "Moving the original is its own placement, not a pending Prefab change");
  const widened = call("update_transform", { ...scope(), entityId: bench, scale: [3.5, 1, 1] });
  const pendingNotice = widened.prefabsPendingUpdate as { prefabAssetId: string; instanceCount: number }[] | undefined;
  assert(pendingNotice?.[0]?.prefabAssetId === prefabAssetId && pendingNotice[0].instanceCount === 2
    && (widened.nextActions as string[])[0] === "update_prefab_from_source",
    "A write that changes the original names the Prefab whose copies are now stale");
  const staleContext = (run("get_editor_context").result.prefabs as { prefabAssetId: string; sourceChanged?: boolean }[])
    .find((prefab) => prefab.prefabAssetId === prefabAssetId);
  assert(staleContext?.sourceChanged === true, "get_editor_context shows an original edited without updating");
  run("update_prefab_from_source", { ...scope(), prefabAssetId });
  assert((run("get_editor_context").result.prefabs as { prefabAssetId: string; sourceChanged?: boolean }[])
    .find((prefab) => prefab.prefabAssetId === prefabAssetId)?.sourceChanged === false,
    "Updating clears the pending original");

  // Editing a copy cannot work; the error says where the edit belongs.
  let copyError: XriftMcpEditorToolError | null = null;
  try {
    executeXriftMcpEditorTool(current, { id: "fixture-prefab-copy-material", tool: "set_material",
      arguments: { ...scope(), entityId: copies[0], materialAssetId: BUILTIN_ASSET_IDS.material.blue } });
  } catch (error) {
    copyError = error instanceof XriftMcpEditorToolError ? error : null;
  }
  assert(copyError?.code === "MESH_NOT_FOUND" && copyError.message.includes("update_prefab_from_source")
    && copyError.message.includes("unpack_prefab_instance")
    && (copyError.details as { prefab?: { sourceEntityId: string } }).prefab?.sourceEntityId === bench,
    "Editing a copy's Material points at the original and at unpacking");

  // One write places a varied copy.
  const turned = call("place_asset", { ...scope(), assetId: prefabAssetId, position: [3, 0.5, 6], rotation: [0, 1.2, 0], scale: [1.2, 1.2, 1.2] });
  const turnedTransform = getTransform(current.bundle.scene.entities[turned.entityId as string])!;
  assert(near(turnedTransform.rotation, [0, 1.2, 0]) && near(turnedTransform.scale, [1.2, 1.2, 1.2]) && near(turnedTransform.position, [3, 0.5, 6]),
    "place_asset applies rotation and scale in the same write");
  assert(rejection("place_asset", { ...scope(), assetId: prefabAssetId, scale: [1, 0, 1] }) === "INVALID_ARGUMENT",
    "A zero scale is rejected rather than silently ignored");
  run("delete_entity", { ...scope(), entityId: turned.entityId });

  // Duplicating the original makes unlinked Entities, and the result says so.
  const duplicated = call("duplicate_entity", { ...scope(), entityId: bench });
  assert(typeof duplicated.prefabNotice === "string"
    && (duplicated.originalOfPrefabs as { prefabAssetId: string }[])[0].prefabAssetId === prefabAssetId,
    "Duplicating a Prefab's original warns that the duplicate is unlinked");
  run("delete_entity", { ...scope(), entityId: duplicated.entityId });

  // Runtime counts include what every copy instantiates.
  const lamp = call("create_empty_entity", { ...scope(), name: "Street lamp" }).entityId as string;
  run("add_component", { ...scope(), entityId: lamp, definitionId: "core.light.point" });
  const lampPrefab = call("create_prefab", { ...scope(), entityId: lamp }).prefabAssetId as string;
  const lightsOf = () => ((call("analyze_performance").performance as { metrics: { lights: number } }).metrics.lights);
  const lightsBeforeCopies = lightsOf();
  for (const x of [-6, -3, 0]) run("place_asset", { ...scope(), assetId: lampPrefab, position: [x, 0, 9] });
  const performance = call("analyze_performance").performance as Record<string, unknown>;
  assert((performance.metrics as { lights: number }).lights === lightsBeforeCopies + 3
    && (performance.prefabExpansion as { placedCopies: number }).placedCopies === 5,
    `analyze_performance counts the Light in every placed lamp: ${JSON.stringify(performance.metrics)} ${JSON.stringify(performance.prefabExpansion)}`);

  // Unpacking makes one copy editable on its own and leaves the rest linked.
  const prefabBeforeUnpack = canonicalPrefab(prefabId);
  const boundsBeforeUnpack = worldBounds(copies[1]).world!;
  const unpacked = call("unpack_prefab_instance", { ...scope(), entityId: copies[1] });
  const unpackedRoot = unpacked.rootEntityId as string;
  assert(unpacked.madeSource === false && current.bundle.scene.entities[unpackedRoot]?.parentId === copies[1]
    && !current.bundle.scene.entities[copies[1]].components.some((component) => component.type === "prefab-instance"),
    "Unpacking replaces the copy with ordinary Entities under the same Entity");
  const boundsAfterUnpack = worldBounds(copies[1]).world!;
  assert(near(boundsAfterUnpack.min, boundsBeforeUnpack.min) && near(boundsAfterUnpack.max, boundsBeforeUnpack.max),
    "An unpacked copy is drawn exactly where and how it was");
  assert(canonicalPrefab(prefabId) === prefabBeforeUnpack, "Unpacking one copy leaves the Prefab unchanged");
  assert(call("set_material", { ...scope(), entityId: unpackedRoot, materialAssetId: BUILTIN_ASSET_IDS.material.blue }).materialAssetId
    === BUILTIN_ASSET_IDS.material.blue, "An unpacked copy can be edited on its own");
  assert(rejection("unpack_prefab_instance", { ...scope(), entityId: bench }) === "PREFAB_INSTANCE_NOT_FOUND",
    "Only a placed copy can be unpacked");

  // A Prefab saved before roots were anchored keeps the offset its copies show.
  const legacyDocument = structuredClone(current.bundle.prefabs[prefabId]);
  rootOf(legacyDocument).position = [5, 0, 0];
  const legacyContext: XriftMcpEditorContext = {
    ...current,
    bundle: { ...current.bundle, prefabs: { ...current.bundle.prefabs, [prefabId]: legacyDocument } },
  };
  const legacy = executeXriftMcpEditorTool(legacyContext, {
    id: "fixture-prefab-legacy",
    tool: "update_prefab_from_source",
    arguments: { ...scope(), prefabAssetId },
  });
  assert(near(rootOf(legacy.bundle.prefabs[prefabId]).position, [5, 0, 0]),
    "Updating an older Prefab keeps where its existing copies are drawn");

  // A child carrying the placement would move every copy; say so at creation.
  const group = run("create_empty_entity", { ...scope(), name: "Lamp" }).result.entityId as string;
  const post = run("create_primitive", { ...scope(), shape: "cylinder", position: [4, 0.5, 4] }).result.entityId as string;
  run("reparent_entity", { ...scope(), entityId: post, parentEntityId: group });
  const offset = run("create_prefab", { ...scope(), entityId: group });
  assert(typeof offset.result.originWarning === "string",
    "create_prefab warns when the content sits beside the Prefab's origin");

  assert(rejection("update_prefab_from_source", { ...scope(), prefabAssetId: "asset-missing" }) === "ASSET_NOT_FOUND",
    "An unknown Prefab is rejected");
  assert(rejection("update_prefab_from_source", { ...scope(), prefabAssetId: BUILTIN_ASSET_IDS.material.blue }) === "ASSET_KIND_MISMATCH",
    "A non-Prefab Asset is rejected");
  assert(rejection("update_prefab_from_source", { ...scope(), expectedRevision: current.revision - 1, prefabAssetId }) === "STALE_REVISION",
    "A stale revision is rejected");
  assert(rejection("update_prefab_from_source", { ...scope(), prefabAssetId }, { ...current, editorMode: "play" }) === "EDITOR_READ_ONLY",
    "Play mode is read-only for Prefab updates");

  const nested = run("place_asset", { ...scope(), assetId: prefabAssetId, parentEntityId: bench }).result.entityId as string;
  assert(rejection("update_prefab_from_source", { ...scope(), prefabAssetId }) === "PREFAB_CYCLE",
    "A copy of the Prefab inside its own original is rejected instead of saving a cycle");
  run("delete_entity", { ...scope(), entityId: nested });

  const lastCopy = call("place_asset", { ...scope(), assetId: prefabAssetId, position: [6, 0.5, 4] }).entityId as string;
  const beforeDeletion = JSON.stringify(current.bundle.prefabs[prefabId]);
  const deleted = call("delete_entity", { ...scope(), entityId: bench });
  assert((deleted.orphanedPrefabs as { prefabAssetId: string }[] | undefined)?.some((prefab) => prefab.prefabAssetId === prefabAssetId)
    && String(deleted.prefabNotice).includes("unpack_prefab_instance"),
    "Deleting an original says its copies can no longer change and how to recover");
  assert(rejection("update_prefab_from_source", { ...scope(), prefabAssetId }) === "PREFAB_SOURCE_MISSING",
    "A deleted original cannot be applied");
  assert(JSON.stringify(current.bundle.prefabs[prefabId]) === beforeDeletion && worldBounds(copies[0]).world,
    "Copies keep drawing the saved Prefab after the original is deleted");
  const orphan = (run("get_editor_context").result.prefabs as { prefabAssetId: string; sourceEntityId: string | null }[])
    .find((prefab) => prefab.prefabAssetId === prefabAssetId);
  assert(orphan?.sourceEntityId === null, "A deleted original is reported as unavailable");

  // One copy becomes the new original, and the others follow it again.
  const widthBeforeRestore = (() => { const box = worldBounds(lastCopy).world!; return box.max[0] - box.min[0]; })();
  const restored = call("unpack_prefab_instance", { ...scope(), entityId: copies[0], makeSource: true });
  assert(restored.madeSource === true && restored.sourceEntityId === restored.rootEntityId,
    "makeSource turns the unpacked copy into the Prefab's original");
  assert((call("get_editor_context").prefabs as { prefabAssetId: string; sourceEntityId: string | null; sourceChanged?: boolean }[])
    .some((prefab) => prefab.prefabAssetId === prefabAssetId && prefab.sourceEntityId === restored.rootEntityId && prefab.sourceChanged === false),
    "The restored original is listed and matches the Prefab");
  call("update_transform", { ...scope(), entityId: restored.rootEntityId, scale: [5, 1, 1] });
  assert(call("update_prefab_from_source", { ...scope(), prefabAssetId }).changed === true,
    "A restored original can update the Prefab again");
  const widthAfterRestore = (() => { const box = worldBounds(lastCopy).world!; return box.max[0] - box.min[0]; })();
  assert(widthAfterRestore > widthBeforeRestore + 0.5, "The remaining copies follow the restored original");
  assert(rejection("unpack_prefab_instance", { ...scope(), entityId: "entity-missing" }) === "ENTITY_NOT_FOUND",
    "An unknown Entity is rejected");
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`XRift MCP fixture failed: ${message}`);
}
