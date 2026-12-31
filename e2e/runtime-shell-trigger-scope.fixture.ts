import { createDefaultCustomShader } from "../src/lib/visual-editor/custom-shader-contract";
import { GRABBABLE_USER_DATA_KEY } from "@xrift/world-components";
import { createDevGrabStore } from "@xrift/world-components/dist/components/DevEnvironment/components/GrabSystem/store";
import { createWebScriptCompiler } from "../src/lib/script-modules";
import { normalizeTextureImportSettings, SCRIPT_ASSET_CONTRACT_VERSION, type AssetManifest } from "../src/lib/visual-editor/asset-manifest";
import { compileVisualProject } from "../src/lib/visual-editor/compiler/compile";
import { createXriftComponent, XRIFT_COMPONENT_SCHEMA_IDS } from "../src/lib/visual-editor/component-registry";
import { BUILTIN_PRIMITIVE_CREATION_IDS } from "../src/lib/visual-editor/creation-catalog";
import { syncInteractionTriggerReferences } from "../src/lib/visual-editor/interaction-trigger-targets";
import {
  addDefaultInteractivityAsset,
  configureInteractivityTriggerAction,
  getXriftInteractionProperty,
  setInteractivityTriggerActionAsset,
  setInteractivityTriggerActionShared,
  setInteractivityTriggerActionValue,
  XRIFT_INTERACTION_OPERATIONS,
  XRIFT_INTERACTION_SCENE_ENTITY_ID,
  XRIFT_INTERACTION_SELF_ENTITY_ID,
  type KhrInteractivityExtension,
  type KhrInteractivityGraph,
} from "../src/lib/visual-editor/interactivity-graph";
import {
  appendInteractivityOperation,
  connectInteractivityFlow,
  createInteractionTriggerGraphExtension,
} from "../src/lib/visual-editor/interactivity-recipes";
import { BUILTIN_ASSET_IDS, createPrototypeProject, type PrototypeVisualProject } from "../src/lib/visual-editor/prototype-project";
import {
  addBuiltinPrimitiveEntity,
  createInteractionTriggerComponent,
  createVegetationWindComponent,
  createScriptComponent,
  type SceneDocument,
} from "../src/lib/visual-editor/scene-document";
import { resolveSceneSettings } from "../src/lib/visual-editor/scene-settings";
import { emitWebScriptModules, webScriptSources } from "../src/lib/visual-editor/web-script-modules";
import { loadRuntimeShellManifest } from "../src/lib/visual-editor/web-upload";
import * as rendering from "./vrm-mtoon-render.fixture";

type Rgb = [number, number, number];

/** The event the held Entity's graph sends, and everything else listens for. */
const SCOPE_EVENT = "trigger-scope.reached";
/** Where the Script leaves what it saw, on its own Entity. */
const PROBE_KEY = "xriftTriggerScopeProbe";
/** The field of view the Script asks this viewer's picture for. */
const ASKED_FOV = 33;
/** Fog a world would notice losing. */
const WORLD_FOG = { enabled: true, color: "#336699", near: 2, far: 40 };
const WORLD_HELD_ID = "entity-world-object";
const WORLD_FLOOR_ID = "entity-world-floor";
const ITEM_ROOT_ID = "entity-item-grab";
const ITEM_HELD_ID = "entity-item-object";
const PLACED_ITEM_ID = "12345678-1234-1234-1234-123456789abc";
/** The image the held Entity's graph puts up as the sky. */
const SKY_ASSET_ID = "asset-scope-night-sky";
const SKY_NAME = "Night sky";
const SKY_SIZE = { width: 8, height: 4 };

/**
 * The same key the runtime keeps the Scene's bridge under.
 *
 * Spelled out rather than imported: the shell under test carries its own
 * build of the runtime, and what has to match is the string on the object.
 */
const SCENE_BRIDGE_KEY = "xriftSceneRuntime";

/**
 * Hears the graph's event and asks for a narrower field of view.
 *
 * `ctx.scene` is kept as the Script was given it, so the test can say which
 * object a Script on a portalled Entity is handed.
 */
const PROBE_SOURCE = `import { defineScript } from "xrift:script";

export default defineScript({
  name: "Scope probe",
  start(ctx) {
    const probe = { scene: ctx.scene, heard: 0 };
    ctx.object3d.userData.${PROBE_KEY} = probe;
    ctx.graph.on(${JSON.stringify(SCOPE_EVENT)}, () => {
      probe.heard += 1;
      ctx.viewer.setCameraFov(${ASKED_FOV});
    });
  },
});
`;

/**
 * One project published from the browser: its Runtime JSON, the Script modules
 * beside it, and the images it carries, as base64 by their place in the upload.
 */
export type PublishedProject = { manifest: string; files: Record<string, string>; images: Record<string, string> };

/** One project published from the desktop: the sources the build is given. */
export type GeneratedProject = { sources: { relativePath: string; content: string }[]; entry: string };

function emptyGraph(): { extension: KhrInteractivityExtension; graph: KhrInteractivityGraph } {
  const extension = createInteractionTriggerGraphExtension("grab");
  const graph = extension.graphs[0] as KhrInteractivityGraph;
  graph.nodes = [];
  graph.declarations = [];
  graph.events = [{ id: SCOPE_EVENT }];
  return { extension, graph };
}

function place(graph: KhrInteractivityGraph, op: string): number {
  return appendInteractivityOperation(graph, op, { x: 80 + (graph.nodes?.length ?? 0) * 320, y: 160 });
}

function writeMaterial(graph: KhrInteractivityGraph, entityId: string, property: "baseColor" | "emissive", value: Rgb, shared = false): number {
  const action = place(graph, XRIFT_INTERACTION_OPERATIONS.setProperty);
  const descriptor = getXriftInteractionProperty("material", property);
  if (!descriptor || !configureInteractivityTriggerAction(graph, action, {
    entityId, componentId: "", targetKind: "material", property,
  }) || !setInteractivityTriggerActionValue(graph, action, descriptor, value)) {
    throw new Error(`The trigger scope fixture could not write ${property}`);
  }
  // 「同じ部屋の全員に反映する」: the value also travels as the room's state.
  if (shared && !setInteractivityTriggerActionShared(graph, action, true)) {
    throw new Error(`The trigger scope fixture could not share ${property}`);
  }
  return action;
}

function switchFogOff(graph: KhrInteractivityGraph): number {
  const action = place(graph, XRIFT_INTERACTION_OPERATIONS.setProperty);
  const descriptor = getXriftInteractionProperty("scene", "fog");
  if (!descriptor || !configureInteractivityTriggerAction(graph, action, {
    entityId: XRIFT_INTERACTION_SCENE_ENTITY_ID, componentId: "", targetKind: "scene", property: "fog",
  }) || !setInteractivityTriggerActionValue(graph, action, descriptor, [false])) {
    throw new Error("The trigger scope fixture could not switch the fog off");
  }
  return action;
}

function swapSky(graph: KhrInteractivityGraph): number {
  const action = place(graph, XRIFT_INTERACTION_OPERATIONS.setProperty);
  if (!configureInteractivityTriggerAction(graph, action, {
    entityId: XRIFT_INTERACTION_SCENE_ENTITY_ID, componentId: "", targetKind: "scene", property: "skyboxImage",
  }) || !setInteractivityTriggerActionAsset(graph, action, SKY_ASSET_ID)) {
    throw new Error("The trigger scope fixture could not swap the sky image");
  }
  return action;
}

function scopeEvent(graph: KhrInteractivityGraph, op: "event/send" | "event/receive"): number {
  const index = place(graph, op);
  const node = graph.nodes?.[index];
  if (!node) throw new Error(`The trigger scope fixture could not place ${op}`);
  node.configuration = { ...(node.configuration ?? {}), event: { value: [0] } };
  return index;
}

/**
 * What picking the Entity up does, one step after another: its own colour,
 * another Entity's colour, the Scene's fog and sky, then an event for whoever
 * listens.
 *
 * The first is the only one a trigger could do while it started its search at
 * its own Entity. With `shared`, the other Entity's colour is the room's.
 */
function heldGraph(otherEntityId: string, shared: boolean): KhrInteractivityExtension {
  const { extension, graph } = emptyGraph();
  const steps = [
    place(graph, XRIFT_INTERACTION_OPERATIONS.onGrab),
    writeMaterial(graph, XRIFT_INTERACTION_SELF_ENTITY_ID, "baseColor", [1, 0, 0]),
    writeMaterial(graph, otherEntityId, "baseColor", [0, 0, 1], shared),
    switchFogOff(graph),
    swapSky(graph),
    scopeEvent(graph, "event/send"),
  ];
  steps.slice(1).forEach((step, index) => connectInteractivityFlow(graph, steps[index]!, "out", step));
  return extension;
}

/** Lights its own Entity when the event arrives from another Entity's graph. */
function listeningGraph(): KhrInteractivityExtension {
  const { extension, graph } = emptyGraph();
  const receive = scopeEvent(graph, "event/receive");
  connectInteractivityFlow(graph, receive, "out", writeMaterial(graph, XRIFT_INTERACTION_SELF_ENTITY_ID, "emissive", [0, 1, 0]));
  return extension;
}

function addGraph(assets: AssetManifest, id: string, name: string, extension: KhrInteractivityExtension): AssetManifest {
  const added = addDefaultInteractivityAsset(assets, { id, name, folderId: null, extension });
  if (!added.added) throw new Error(`The trigger scope fixture could not add ${name}`);
  return added.manifest;
}

/** What a project is before it is published either way. */
type AuthoredProject = {
  bundle: PrototypeVisualProject;
  scene: SceneDocument;
  assets: AssetManifest;
  scriptSources: Record<string, string>;
};

/** A small picture of a known size, standing in for the sky image's file. */
function skyImageBase64(): string {
  const canvas = document.createElement("canvas");
  canvas.width = SKY_SIZE.width;
  canvas.height = SKY_SIZE.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The trigger scope fixture could not draw its sky image");
  context.fillStyle = "#102040";
  context.fillRect(0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png").split(",")[1] ?? "";
}

/** Compiles as the browser's publish does, Script modules included. */
async function publish({ bundle, scene, assets, scriptSources }: AuthoredProject): Promise<PublishedProject> {
  const compilation = compileVisualProject({ project: bundle.project, scenes: { [scene.sceneId]: scene },
    assets, prefabs: bundle.prefabs, scriptSources }, { outputMode: "classic-runtime" });
  if (!compilation.canStage || !compilation.runtimeManifestFile) throw new Error(JSON.stringify(compilation.diagnostics));
  // Refuses a shell older than the runtime in this checkout, as the upload does.
  const shell = await loadRuntimeShellManifest(undefined, undefined, bundle.project.projectKind);
  const emitted = await emitWebScriptModules(
    webScriptSources(compilation.scriptModules.map(({ assetId }) => assetId), assets, scriptSources),
    createWebScriptCompiler(),
    new Set(shell.files),
  );
  // The image goes where the Runtime JSON says the world keeps it.
  const published = JSON.parse(compilation.runtimeManifestFile.content) as { assets: Record<string, { url?: string }> };
  const skyUrl = published.assets[SKY_ASSET_ID]?.url;
  const images = skyUrl ? { [new URL(skyUrl, "https://upload.invalid/").pathname.slice(1)]: skyImageBase64() } : {};
  return { manifest: compilation.runtimeManifestFile.content, files: Object.fromEntries(emitted.files), images };
}

/** Compiles as the desktop's publish does: the sources its build is given. */
function publishGenerated({ bundle, scene, assets, scriptSources }: AuthoredProject): GeneratedProject {
  const compilation = compileVisualProject({ project: bundle.project, scenes: { [scene.sceneId]: scene },
    assets, prefabs: bundle.prefabs, scriptSources });
  if (!compilation.canStage) throw new Error(JSON.stringify(compilation.diagnostics));
  return {
    sources: compilation.overlayFiles.filter(file => file.relativePath.startsWith("src/"))
      .map(({ relativePath, content }) => ({ relativePath, content })),
    entry: bundle.project.projectKind === "world" ? "src/World.tsx" : "src/Item.tsx",
  };
}

/**
 * A project whose held Entity reaches past itself.
 *
 * A World holds its starter cube and reaches for the floor. An Item is Studio's
 * own starter with a second Entity beside the held one, under the same「Grab」.
 * Either way the other Entity carries a graph and a Script that both wait for
 * the held Entity's event.
 */
function authorTriggerScopeProject(kind: "item" | "world", shared = false) {
  const bundle = createPrototypeProject(kind, `Runtime shell trigger scope ${kind}`);
  let scene = bundle.scene;
  let heldEntityId = WORLD_HELD_ID;
  let otherEntityId = WORLD_FLOOR_ID;
  if (kind === "world") {
    const grabbable = createXriftComponent(XRIFT_COMPONENT_SCHEMA_IDS.grabbable, { componentId: "component-scope-grabbable" });
    if (!grabbable) throw new Error("Grabbable is missing from the XRift component registry");
    scene.entities[heldEntityId]?.components.push(grabbable);
    scene.settings = { ...resolveSceneSettings(scene.settings), fog: WORLD_FOG };
  } else {
    const added = addBuiltinPrimitiveEntity(scene, bundle.assets, BUILTIN_PRIMITIVE_CREATION_IDS.sphere,
      BUILTIN_ASSET_IDS.material.green, [1.5, 0, 0]);
    const root = added?.scene.entities[ITEM_ROOT_ID];
    const beside = added?.scene.entities[added.entityId];
    if (!added || !root || !beside) throw new Error("The item starter could not take a second Entity");
    scene = added.scene;
    heldEntityId = ITEM_HELD_ID;
    otherEntityId = added.entityId;
    scene.rootEntityIds = scene.rootEntityIds.filter(id => id !== otherEntityId);
    beside.parentId = ITEM_ROOT_ID;
    root.children.push(otherEntityId);
    // Wind on the Entity beside the held one. Whatever sways it has to find it
    // among the Entities of its own placement.
    const wind = createVegetationWindComponent("component-scope-wind");
    if (!wind) throw new Error("The item starter could not take Wind");
    beside.components.push(wind);
    const settings = resolveSceneSettings(scene.settings);
    scene.settings = { ...settings, vegetation: { ...settings.vegetation, enabled: true } };
  }
  const held = scene.entities[heldEntityId];
  const other = scene.entities[otherEntityId];
  if (!held || !other) throw new Error(`The ${kind} starter has no Entity to hold or to reach`);

  const scriptAssetId = "asset-scope-probe-script";
  bundle.assets.assets[scriptAssetId] = { id: scriptAssetId, name: "Scope probe", kind: "script", status: "ready",
    contractVersion: SCRIPT_ASSET_CONTRACT_VERSION, language: "ts", source: { kind: "project", relativePath: "scripts/scope-probe.ts" } };
  // Flipped on import, so the published sky has to be flipped as well.
  bundle.assets.assets[SKY_ASSET_ID] = { id: SKY_ASSET_ID, name: SKY_NAME, kind: "texture", status: "ready",
    source: { kind: "project", relativePath: "assets/textures/night-sky.png" }, thumbnail: { status: "missing" },
    importSettings: normalizeTextureImportSettings({ flipY: true }) };
  const heldGraphId = "asset-scope-held-graph";
  const listeningGraphId = "asset-scope-listening-graph";
  const assets = addGraph(addGraph(bundle.assets, heldGraphId, "Reach past itself", heldGraph(otherEntityId, shared)),
    listeningGraphId, "Wait for the event", listeningGraph());
  held.components.push(createInteractionTriggerComponent("component-scope-held-trigger", heldGraphId)!);
  other.components.push(createInteractionTriggerComponent("component-scope-listening-trigger", listeningGraphId)!);
  other.components.push(createScriptComponent("component-scope-probe", scriptAssetId)!);
  // The editor records what a graph names on its trigger, the sky image
  // included; the compiler publishes what is recorded.
  scene = syncInteractionTriggerReferences(scene, assets);

  const authored: AuthoredProject = { bundle, scene, assets, scriptSources: { [scriptAssetId]: PROBE_SOURCE } };
  return { authored, heldEntityId, otherEntityId };
}

/** The project as the browser publishes it. */
export async function buildTriggerScopeProject(kind: "item" | "world", shared = false) {
  const { authored, ...entities } = authorTriggerScopeProject(kind, shared);
  return { ...(await publish(authored)), ...entities };
}

/** The same project as the desktop publishes it. */
export function buildGeneratedTriggerScopeProject(kind: "item" | "world", shared = false) {
  const { authored, ...entities } = authorTriggerScopeProject(kind, shared);
  return { ...publishGenerated(authored), ...entities };
}

/**
 * A world that carries the Item on its starter cube, with fog of its own.
 *
 * Its floor waits for the same event the Item sends. That gives the world a
 * Scene bridge to be reached by mistake, and a graph to be run by mistake.
 *
 * With two placements a second Entity carries the same Item again, under a
 * Placement ID of its own, as a world that sets out two of one Item does.
 */
function authorTriggerScopeHostWorld(placements: 1 | 2) {
  const bundle = createPrototypeProject("world", "Runtime shell trigger scope host");
  let scene = bundle.scene;
  const carrierEntityIds = [WORLD_HELD_ID];
  if (placements === 2) {
    const added = addBuiltinPrimitiveEntity(scene, bundle.assets, BUILTIN_PRIMITIVE_CREATION_IDS.sphere,
      BUILTIN_ASSET_IDS.material.green, [4, 0, 0]);
    if (!added) throw new Error("The world starter could not take a second Entity to carry the Item");
    scene = added.scene;
    carrierEntityIds.push(added.entityId);
  }
  carrierEntityIds.forEach((carrierId, index) => {
    const suffix = index === 0 ? "" : `-${index + 1}`;
    const item = createXriftComponent("xrift.item", {
      componentId: `component-scope-host-item${suffix}`,
      properties: { itemId: PLACED_ITEM_ID, placementId: `placed-scope-item${suffix}` },
    });
    const carrier = scene.entities[carrierId];
    if (!carrier || !item) throw new Error("The world starter could not carry the Item");
    carrier.components.push(item);
  });
  const floor = scene.entities[WORLD_FLOOR_ID];
  if (!floor) throw new Error("The world starter has no floor to listen from");
  scene.settings = { ...resolveSceneSettings(scene.settings), fog: WORLD_FOG };
  const graphId = "asset-scope-host-graph";
  const assets = addGraph(bundle.assets, graphId, "Wait for the event", listeningGraph());
  floor.components.push(createInteractionTriggerComponent("component-scope-host-trigger", graphId)!);
  const authored: AuthoredProject = { bundle, scene, assets, scriptSources: {} };
  return { authored, carrierEntityIds };
}

/** The host world as the browser publishes it. */
export async function buildTriggerScopeHostWorld(placements: 1 | 2 = 1) {
  const { authored, carrierEntityIds } = authorTriggerScopeHostWorld(placements);
  return { ...(await publish(authored)), listenerEntityId: WORLD_FLOOR_ID, carrierEntityIds };
}

/** The same host world as the desktop publishes it. */
export function buildGeneratedTriggerScopeHostWorld(placements: 1 | 2 = 1) {
  const { authored, carrierEntityIds } = authorTriggerScopeHostWorld(placements);
  return { ...publishGenerated(authored), listenerEntityId: WORLD_FLOOR_ID, carrierEntityIds };
}

export type TriggerScopeRun = {
  /** The Entity that is picked up, and the one its graph reaches for. */
  heldEntityId: string;
  otherEntityId: string;
  /** Both belong to an Item served here, placed in the world under test. */
  itemShellBase?: string;
  /** The world's own Entity that waits for the Item's event. */
  hostListenerEntityId?: string;
  /** The sky the grab is expected to put up, which arrives after a decode. */
  awaitedSky?: string;
};

/** The entry modules the desktop's publish generated, as this page reaches them. */
export type GeneratedTriggerScopeRun = TriggerScopeRun & { worldModuleUrl: string; itemModuleUrl?: string };

/** One Item behind two of the world's Entities. The first one is picked up. */
export type PlacedTwiceRun = {
  heldEntityId: string;
  otherEntityId: string;
  /** The world's Entities that each carry the Item, in the order they are reported. */
  carrierEntityIds: string[];
  itemShellBase: string;
};

/** The same, in the code the desktop's publish generated. */
export type GeneratedPlacedTwiceRun = Omit<PlacedTwiceRun, "itemShellBase"> & { worldModuleUrl: string; itemModuleUrl: string };

type Surface = import("three").Mesh<import("three").BufferGeometry, import("three").MeshStandardMaterial>;
type ScopeProbe = { scene: unknown; heard: number };
type SceneBridge = { read(): { fog: boolean | null; cameraFov: number | null } };
type Mounted = import("react").ComponentType;
type Uploads = {
  /** Where the world's own files are served from. */
  base: string;
  World: Mounted;
  /** The Item the world's official `Item` is given, and where it came from. */
  placed?: { Item: Mounted; sceneUrl: string };
};

/**
 * The built shell as XRift's player loads it.
 *
 * With `itemShellBase` the world carries a second upload behind its official
 * `Item`: two remotes, one set of shared libraries.
 */
async function builtShellUploads(itemShellBase?: string): Promise<Uploads> {
  const base = `${location.origin}/xrift-runtime-shell/`;
  const World = await rendering.loadBuiltShellWorld(`${base}remoteEntry.js`, "./World");
  const placed = itemShellBase
    ? { Item: await rendering.loadBuiltShellWorld(`${itemShellBase}remoteEntry.js`, "./Item"), sceneUrl: `${itemShellBase}remoteEntry.js` }
    : undefined;
  return { base, World, ...(placed ? { placed } : {}) };
}

/**
 * The code the desktop's publish generates.
 *
 * A world and an Item published from the desktop are each built from their own
 * copy of the runtime sources, which is what importing the two generated
 * entries gives here: two sets of modules, one set of shared libraries.
 */
async function generatedUploads(worldModuleUrl: string, itemModuleUrl?: string): Promise<Uploads> {
  const entry = async (url: string) => await import(/* @vite-ignore */ url) as { World?: Mounted; Item?: Mounted };
  const publicBase = (url: string) => new URL("../public/", new URL(url, location.href)).href;
  const World = (await entry(worldModuleUrl)).World;
  const Item = itemModuleUrl ? (await entry(itemModuleUrl)).Item : undefined;
  if (!World || (itemModuleUrl && !Item)) throw new Error("The generated entry did not export its World or Item");
  const placed = Item && itemModuleUrl ? { Item, sceneUrl: `${publicBase(itemModuleUrl)}remoteEntry.js` } : undefined;
  return { base: publicBase(worldModuleUrl), World, ...(placed ? { placed } : {}) };
}

/**
 * Picks the Entity up in the built shell and reports what changed around it.
 *
 * With `itemShellBase` the grab belongs to the Item behind the world's official
 * `Item`, and the report says what it did to the world it was placed in.
 */
export async function runTriggerScopeInBuiltShell(run: TriggerScopeRun) {
  return runTriggerScope(run, await builtShellUploads(run.itemShellBase));
}

/** The same grab, in the code the desktop's publish generates. */
export async function runTriggerScopeInGeneratedCode(run: GeneratedTriggerScopeRun) {
  return runTriggerScope(run, await generatedUploads(run.worldModuleUrl, run.itemModuleUrl));
}

/** Picks up one of two placements of an Item published from the browser. */
export async function runPlacedTwiceInBuiltShell(run: PlacedTwiceRun) {
  return runPlacedTwice(run, await builtShellUploads(run.itemShellBase));
}

/** Picks up one of two placements of an Item published from the desktop. */
export async function runPlacedTwiceInGeneratedCode(run: GeneratedPlacedTwiceRun) {
  return runPlacedTwice(run, await generatedUploads(run.worldModuleUrl, run.itemModuleUrl));
}

/** Mounts the upload as XRift's player does, with frames advanced by hand. */
async function mountUploads({ base, World, placed }: Uploads) {
  const m = rendering;
  const T = m.THREE;
  // Every three class by its own name, as the editor's Canvas registers them.
  m.extend(T as unknown as Parameters<typeof m.extend>[0]);
  const renderer = new T.WebGLRenderer(); renderer.setSize(64, 64);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(60, 1, 0.1, 100); camera.position.set(0, 2, 4);
  const root = m.createRoot(document.createElement("canvas"));
  // Frames are advanced by hand: the fog and a graph's receivers change on a
  // frame, and the report has to say what one frame left.
  await root.configure({ gl: renderer, scene, camera, frameloop: "never",
    size: { width: 64, height: 64, top: 0, left: 0 }, events: undefined });

  const grabs = createDevGrabStore();
  // One upload for every placement, as a player that has loaded the Item once.
  const itemLoaderImplementation = { load: async () => placed! };
  const store = root.render(m.React.createElement(m.XRiftProvider, {
    baseUrl: base, grabbableImplementation: grabs.contextValue,
    ...(placed ? { itemLoaderImplementation } : {}),
    children: m.React.createElement(m.Physics, { paused: true, children: m.React.createElement(World) }),
  }));
  let time = 0;
  const frame = () => { time += 1 / 60; store.getState().advance(time, false); };

  /** The Entity an object stands for: the shell and generated code each mark it their own way. */
  const entityIdOf = (object: import("three").Object3D): string | undefined => {
    const owner = object.userData.xriftStudioEntityId ?? object.userData.xriftEntityId;
    return typeof owner === "string" ? owner : undefined;
  };
  /** The Mesh an Entity draws somewhere under `within`, not one of an Entity below it. */
  const entityMesh = (entityId: string, within: import("three").Object3D = scene): Surface | undefined => {
    let found: Surface | undefined;
    within.traverse(object => {
      const mesh = object as Surface;
      if (found || !mesh.isMesh || mesh.userData.xriftCollisionOnlyMesh === true) return;
      for (let node: import("three").Object3D | null = mesh; node; node = node.parent) {
        const owner = entityIdOf(node);
        if (owner === undefined) continue;
        if (owner === entityId) found = mesh;
        return;
      }
    });
    return found;
  };
  const grabIdAround = (mesh: Surface): string | undefined => {
    for (let node: import("three").Object3D | null = mesh; node; node = node.parent) {
      const id = node.userData[GRABBABLE_USER_DATA_KEY];
      if (typeof id === "string" && grabs.getEntry(id)) return id;
    }
    return undefined;
  };
  /** Where a Script left what it saw, somewhere under `within`. */
  const findProbe = (within: import("three").Object3D = scene): ScopeProbe | undefined => {
    let found: ScopeProbe | undefined;
    within.traverse(object => { found ??= object.userData[PROBE_KEY] as ScopeProbe | undefined; });
    return found;
  };
  /** Waits for what a test reads to be mounted, one frame after another. */
  const mounted = async <Found>(look: () => Found | undefined): Promise<Found | undefined> => {
    let found = look();
    for (let attempt = 0; attempt < 200 && !found; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 50));
      frame();
      found = look();
    }
    return found;
  };
  const rounded = (color: import("three").Color | undefined) =>
    color ? color.toArray().map(value => Math.round(value * 1000) / 1000) : null;
  // React reports the hold from an effect and the graph runs from there. What
  // it asked of the Scene, and of the graphs that listen, lands on a frame.
  const settle = async () => {
    await new Promise(resolve => setTimeout(resolve, 150));
    for (let index = 0; index < 3; index++) frame();
  };
  const unmount = async () => {
    root.unmount();
    await new Promise(resolve => setTimeout(resolve, 50));
    renderer.dispose();
  };
  return { scene, camera, renderer, grabs, frame, entityIdOf, entityMesh, grabIdAround, findProbe, mounted, rounded, settle, unmount };
}

async function runTriggerScope(run: TriggerScopeRun, uploads: Uploads) {
  const stage = await mountUploads(uploads);
  const { scene, camera, grabs, frame, entityIdOf, rounded, settle } = stage;
  const found = await stage.mounted(() => {
    const held = stage.entityMesh(run.heldEntityId);
    const other = stage.entityMesh(run.otherEntityId);
    const hostListener = run.hostListenerEntityId ? stage.entityMesh(run.hostListenerEntityId) : undefined;
    const probe = stage.findProbe();
    const grabId = held ? stage.grabIdAround(held) : undefined;
    if (!held || !other || !probe || !grabId || (run.hostListenerEntityId && !hostListener)) return undefined;
    return { held, other, hostListener, probe, grabId };
  });
  if (!found) {
    await stage.unmount();
    throw new Error("The published world did not mount the held Entity, the other Entity and its Script");
  }
  const { held, other, hostListener, probe, grabId } = found;

  /**
   * Which object the Script was handed as `ctx.scene`.
   *
   * An Item's root is above everything the Item holds and stands for no Entity
   * itself; an Entity is what a Script was handed while it started from its own.
   */
  const scriptScene = () => {
    if (probe.scene === scene) return "world-scene";
    for (let node: import("three").Object3D | null = held; node; node = node.parent) {
      if (node === probe.scene) return entityIdOf(node) === undefined ? "item-root" : "an-entity";
    }
    return "elsewhere";
  };
  /** What the Scene draws behind everything: an image by its name, size and way up. */
  const sky = () => {
    const background = scene.background as import("three").Texture | import("three").Color | null;
    if (!background) return null;
    if (!("isTexture" in background)) return `#${background.getHexString()}`;
    const image = background.image as { width?: number; height?: number } | null;
    return `${background.name} ${image?.width}x${image?.height}${background.flipY ? " flipped" : ""}`;
  };
  // The graph gives a Mesh its own Material on the first write, so each
  // Material is read from its Mesh every time rather than kept.
  const read = () => {
    const fog = scene.fog as import("three").Fog | null;
    const picture = ((scene.userData as Record<string, unknown>)[SCENE_BRIDGE_KEY] as SceneBridge | undefined)?.read();
    return {
      held: rounded(held.material.color),
      other: rounded(other.material.color),
      otherEmissive: rounded(other.material.emissive),
      heard: probe.heard,
      scriptScene: scriptScene(),
      fog: fog ? `${fog.color.getHexString()} ${fog.near}-${fog.far}` : null,
      sky: sky(),
      fov: camera.fov,
      // What graphs and Scripts have asked the world's picture for.
      asked: picture ? { fog: picture.fog, cameraFov: picture.cameraFov } : null,
      ...(hostListener ? { hostListenerEmissive: rounded(hostListener.material.emissive) } : {}),
    };
  };

  await settle();
  const before = read();
  grabs.grab(grabId, camera.position);
  await settle();
  // An image is decoded off the frame and put up on the one after it arrives.
  for (let attempt = 0; run.awaitedSky !== undefined && attempt < 100 && sky() !== run.awaitedSky; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 50));
    frame();
  }
  const afterGrab = read();

  await stage.unmount();
  return { before, afterGrab };
}

/**
 * Picks up the first of two placements and reports both.
 *
 * Both placements are the same upload, so they share its modules and every id
 * the author gave an Entity or a Component. What tells them apart is where the
 * world put them: each is read from under the Entity that carries it.
 */
async function runPlacedTwice(run: Omit<PlacedTwiceRun, "itemShellBase">, uploads: Uploads) {
  const stage = await mountUploads(uploads);
  const { scene, camera, grabs, entityIdOf, rounded, settle } = stage;
  const carrier = (entityId: string) => {
    let found: import("three").Object3D | undefined;
    scene.traverse(object => { if (!found && entityIdOf(object) === entityId) found = object; });
    return found;
  };
  const copies = await stage.mounted(() => {
    const found = run.carrierEntityIds.map(carrierId => {
      const within = carrier(carrierId);
      const held = within ? stage.entityMesh(run.heldEntityId, within) : undefined;
      const other = within ? stage.entityMesh(run.otherEntityId, within) : undefined;
      const probe = within ? stage.findProbe(within) : undefined;
      const grabId = held ? stage.grabIdAround(held) : undefined;
      return held && other && probe && grabId ? { held, other, probe, grabId } : undefined;
    });
    return found.every(copy => copy !== undefined) ? found.map(copy => copy!) : undefined;
  });
  const first = copies?.[0];
  if (!copies || !first) {
    await stage.unmount();
    throw new Error("The world did not mount both placements of the Item");
  }
  const read = () => copies.map(({ held, other, probe }) => ({
    held: rounded(held.material.color),
    other: rounded(other.material.color),
    otherEmissive: rounded(other.material.emissive),
    heard: probe.heard,
  }));

  await settle();
  const before = read();
  grabs.grab(first.grabId, camera.position);
  await settle();
  const afterGrab = read();

  // Wind turns the Entity beside the held one a little further every frame.
  const turned = copies.map(copy => copy.other.rotation.z);
  for (let index = 0; index < 30; index++) stage.frame();
  const swaying = copies.map((copy, index) => copy.other.rotation.z !== turned[index]);

  await stage.unmount();
  // The id each placement gave the platform for its `Grabbable`.
  return { grabIds: copies.map(copy => copy.grabId), before, afterGrab, swaying };
}

export function sharedSkyUniforms() {
  const { authored, otherEntityId } = authorTriggerScopeProject("world");
  const { scene, assets, bundle, scriptSources } = authored;
  const mesh = scene.entities[otherEntityId]?.components.find(c => c.type === "mesh");
  const id = mesh?.materialBindings[0]?.materialAssetId;
  const material = id && assets.assets[id];
  if (!material || material.kind !== "material") throw new Error("Missing floor material");
  const shader = createDefaultCustomShader();
  shader.uniforms.uSunColor = { kind: "color", value: "#f13809" };
  shader.fragmentShader = "uniform vec3 uSunColor; void main(){gl_FragColor=vec4(uSunColor,1.0);}";
  material.shader = shader;
  const settings = resolveSceneSettings(scene.settings);
  scene.settings = { ...settings, skybox: { ...settings.skybox, enabled: true, materialAssetId: material.id } };
  const output = compileVisualProject({ project: bundle.project, scenes: { [scene.sceneId]: scene },
    assets, prefabs: bundle.prefabs, scriptSources }, { outputMode: "classic-runtime" });
  if (!output.canStage || !output.runtimeManifestFile) throw new Error(JSON.stringify(output.diagnostics));
  const manifest = JSON.parse(output.runtimeManifestFile.content);
  return {
    sky: manifest.scenes[manifest.entryScene].skyShader.uniforms.uSunColor,
    mesh: manifest.assets[material.id].shader.uniforms.uSunColor,
  };
}

export async function buildDisabledTriggerWorld() {
  const { authored, otherEntityId, heldEntityId } = authorTriggerScopeProject("world");
  const settings = resolveSceneSettings(authored.scene.settings);
  authored.scene.settings = { ...settings, skybox: {
    ...settings.skybox, enabled: true, projection: "infinite", imageAssetId: SKY_ASSET_ID, iblEnabled: false,
  } };
  const published = await publish(authored);
  // Keep a valid graph on a disabled Entity, with a Script on another Entity.
  const manifest = JSON.parse(published.manifest);
  const entities = manifest.scenes[manifest.entryScene].entities;
  entities[heldEntityId].enabled = false;
  const other = entities[otherEntityId];
  other.components = other.components.filter((c: { type: string }) => c.type !== "interaction-trigger");
  other.components.push({ type: "light", id: "test-unbaked", enabled: true, lightType: "point",
    bakeMode: "baked", intensity: 2, color: "#ffffff", castShadow: false });
  return { ...published, manifest: JSON.stringify(manifest) };
}

export async function inspectDisabledTriggerWorld() {
  const stage = await mountUploads(await builtShellUploads());
  try {
    if (!await stage.mounted(() => stage.findProbe())) throw new Error("Script did not mount");
    await stage.settle();
    const { scene, camera, renderer } = stage;
    const bridge = scene.userData[SCENE_BRIDGE_KEY];
    if (!bridge) throw new Error("Missing world Scene bridge");
    let lightVisible = false;
    scene.traverseVisible(object => {
      if (object.userData.xriftStudioComponentId === "test-unbaked") lightVisible = true;
    });
    const image = scene.background instanceof rendering.THREE.Texture;
    const noIbl = scene.environment === null;
    camera.near = 0.1;
    camera.far = 0.18;
    camera.updateProjectionMatrix();
    bridge.setOwner({}, 0, "test", { cameraFov: 33, fade: 1, fadeColor: [1, 0, 0] });
    stage.frame();
    const gl = renderer.getContext();
    const pixel = new Uint8Array(4);
    gl.readPixels(1, 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    return { light: lightVisible, image, noIbl, fov: camera.fov, pixel: Array.from(pixel) };
  } finally {
    await stage.unmount();
  }
}
