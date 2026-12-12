import { GRABBABLE_USER_DATA_KEY } from "@xrift/world-components";
import { createDevGrabStore } from "@xrift/world-components/dist/components/DevEnvironment/components/GrabSystem/store";
import { createWebScriptCompiler } from "../src/lib/script-modules";
import { SCRIPT_ASSET_CONTRACT_VERSION, type AssetManifest } from "../src/lib/visual-editor/asset-manifest";
import { compileVisualProject } from "../src/lib/visual-editor/compiler/compile";
import { createXriftComponent, XRIFT_COMPONENT_SCHEMA_IDS } from "../src/lib/visual-editor/component-registry";
import { BUILTIN_PRIMITIVE_CREATION_IDS } from "../src/lib/visual-editor/creation-catalog";
import {
  addDefaultInteractivityAsset,
  configureInteractivityTriggerAction,
  getXriftInteractionProperty,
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

/** One published project: its Runtime JSON, and the Script modules beside it. */
export type PublishedProject = { manifest: string; files: Record<string, string> };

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

function writeMaterial(graph: KhrInteractivityGraph, entityId: string, property: "baseColor" | "emissive", value: Rgb): number {
  const action = place(graph, XRIFT_INTERACTION_OPERATIONS.setProperty);
  const descriptor = getXriftInteractionProperty("material", property);
  if (!descriptor || !configureInteractivityTriggerAction(graph, action, {
    entityId, componentId: "", targetKind: "material", property,
  }) || !setInteractivityTriggerActionValue(graph, action, descriptor, value)) {
    throw new Error(`The trigger scope fixture could not write ${property}`);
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

function scopeEvent(graph: KhrInteractivityGraph, op: "event/send" | "event/receive"): number {
  const index = place(graph, op);
  const node = graph.nodes?.[index];
  if (!node) throw new Error(`The trigger scope fixture could not place ${op}`);
  node.configuration = { ...(node.configuration ?? {}), event: { value: [0] } };
  return index;
}

/**
 * What picking the Entity up does, one step after another: its own colour,
 * another Entity's colour, the Scene's fog, then an event for whoever listens.
 *
 * The first is the only one a trigger could do while it started its search at
 * its own Entity.
 */
function heldGraph(otherEntityId: string): KhrInteractivityExtension {
  const { extension, graph } = emptyGraph();
  const steps = [
    place(graph, XRIFT_INTERACTION_OPERATIONS.onGrab),
    writeMaterial(graph, XRIFT_INTERACTION_SELF_ENTITY_ID, "baseColor", [1, 0, 0]),
    writeMaterial(graph, otherEntityId, "baseColor", [0, 0, 1]),
    switchFogOff(graph),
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

/** Compiles as the browser's publish does, Script modules included. */
async function publish(
  bundle: PrototypeVisualProject,
  scene: SceneDocument,
  assets: AssetManifest,
  scriptSources: Record<string, string>,
): Promise<PublishedProject> {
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
  return { manifest: compilation.runtimeManifestFile.content, files: Object.fromEntries(emitted.files) };
}

/**
 * A project whose held Entity reaches past itself.
 *
 * A World holds its starter cube and reaches for the floor. An Item is Studio's
 * own starter with a second Entity beside the held one, under the same「Grab」.
 * Either way the other Entity carries a graph and a Script that both wait for
 * the held Entity's event.
 */
export async function buildTriggerScopeProject(kind: "item" | "world") {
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
  }
  const held = scene.entities[heldEntityId];
  const other = scene.entities[otherEntityId];
  if (!held || !other) throw new Error(`The ${kind} starter has no Entity to hold or to reach`);

  const scriptAssetId = "asset-scope-probe-script";
  bundle.assets.assets[scriptAssetId] = { id: scriptAssetId, name: "Scope probe", kind: "script", status: "ready",
    contractVersion: SCRIPT_ASSET_CONTRACT_VERSION, language: "ts", source: { kind: "project", relativePath: "scripts/scope-probe.ts" } };
  const heldGraphId = "asset-scope-held-graph";
  const listeningGraphId = "asset-scope-listening-graph";
  const assets = addGraph(addGraph(bundle.assets, heldGraphId, "Reach past itself", heldGraph(otherEntityId)),
    listeningGraphId, "Wait for the event", listeningGraph());
  held.components.push(createInteractionTriggerComponent("component-scope-held-trigger", heldGraphId)!);
  other.components.push(createInteractionTriggerComponent("component-scope-listening-trigger", listeningGraphId)!);
  other.components.push(createScriptComponent("component-scope-probe", scriptAssetId)!);

  const published = await publish(bundle, scene, assets, { [scriptAssetId]: PROBE_SOURCE });
  return { ...published, heldEntityId, otherEntityId };
}

/**
 * A world that carries the Item on its starter cube, with fog of its own.
 *
 * Its floor waits for the same event the Item sends. That gives the world a
 * Scene bridge to be reached by mistake, and a graph to be run by mistake.
 */
export async function buildTriggerScopeHostWorld() {
  const bundle = createPrototypeProject("world", "Runtime shell trigger scope host");
  const carrier = bundle.scene.entities[WORLD_HELD_ID];
  const floor = bundle.scene.entities[WORLD_FLOOR_ID];
  const item = createXriftComponent("xrift.item", {
    componentId: "component-scope-host-item",
    properties: { itemId: PLACED_ITEM_ID, placementId: "placed-scope-item" },
  });
  if (!carrier || !floor || !item) throw new Error("The world starter could not carry the Item");
  carrier.components.push(item);
  bundle.scene.settings = { ...resolveSceneSettings(bundle.scene.settings), fog: WORLD_FOG };
  const graphId = "asset-scope-host-graph";
  const assets = addGraph(bundle.assets, graphId, "Wait for the event", listeningGraph());
  floor.components.push(createInteractionTriggerComponent("component-scope-host-trigger", graphId)!);
  const published = await publish(bundle, bundle.scene, assets, {});
  return { ...published, listenerEntityId: WORLD_FLOOR_ID };
}

export type TriggerScopeRun = {
  /** The Entity that is picked up, and the one its graph reaches for. */
  heldEntityId: string;
  otherEntityId: string;
  /** Both belong to an Item served here, placed in the world under test. */
  itemShellBase?: string;
  /** The world's own Entity that waits for the Item's event. */
  hostListenerEntityId?: string;
};

type Surface = import("three").Mesh<import("three").BufferGeometry, import("three").MeshStandardMaterial>;
type ScopeProbe = { scene: unknown; heard: number };
type SceneBridge = { read(): { fog: boolean | null; cameraFov: number | null } };

/**
 * Picks the Entity up in the built shell and reports what changed around it.
 *
 * With `itemShellBase` the world under test carries a second upload behind its
 * official `Item`, as XRift's player does: two remotes, one set of shared
 * libraries. The grab then belongs to the Item, and the report says what it
 * did to the world it was placed in.
 */
export async function runTriggerScopeInBuiltShell(run: TriggerScopeRun) {
  const m = rendering;
  const T = m.THREE;
  // Every three class by its own name, as the editor's Canvas registers them.
  m.extend(T as unknown as Parameters<typeof m.extend>[0]);
  const base = `${location.origin}/xrift-runtime-shell/`;
  const World = await m.loadBuiltShellWorld(`${base}remoteEntry.js`, "./World");
  const itemShellBase = run.itemShellBase;
  const PlacedItem = itemShellBase ? await m.loadBuiltShellWorld(`${itemShellBase}remoteEntry.js`, "./Item") : null;
  const renderer = new T.WebGLRenderer(); renderer.setSize(64, 64);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(60, 1, 0.1, 100); camera.position.set(0, 2, 4);
  const root = m.createRoot(document.createElement("canvas"));
  // Frames are advanced by hand: the fog and a graph's receivers change on a
  // frame, and the report has to say what one frame left.
  await root.configure({ gl: renderer, scene, camera, frameloop: "never",
    size: { width: 64, height: 64, top: 0, left: 0 }, events: undefined });

  const grabs = createDevGrabStore();
  const itemLoaderImplementation = {
    load: async () => ({ Item: PlacedItem!, sceneUrl: `${itemShellBase}remoteEntry.js` }),
  };
  const store = root.render(m.React.createElement(m.XRiftProvider, {
    baseUrl: base, grabbableImplementation: grabs.contextValue,
    ...(PlacedItem ? { itemLoaderImplementation } : {}),
    children: m.React.createElement(m.Physics, { paused: true, children: m.React.createElement(World) }),
  }));
  let time = 0;
  const frame = () => { time += 1 / 60; store.getState().advance(time, false); };

  /** The Mesh an Entity draws, not one of an Entity below it. */
  const entityMesh = (entityId: string): Surface | undefined => {
    let found: Surface | undefined;
    scene.traverse(object => {
      const mesh = object as Surface;
      if (found || !mesh.isMesh || mesh.userData.xriftCollisionOnlyMesh === true) return;
      for (let node: import("three").Object3D | null = mesh; node; node = node.parent) {
        const owner = node.userData.xriftStudioEntityId;
        if (typeof owner !== "string") continue;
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
  const findProbe = (): ScopeProbe | undefined => {
    let found: ScopeProbe | undefined;
    scene.traverse(object => { found ??= object.userData[PROBE_KEY] as ScopeProbe | undefined; });
    return found;
  };
  const mount = () => {
    const held = entityMesh(run.heldEntityId);
    const other = entityMesh(run.otherEntityId);
    const hostListener = run.hostListenerEntityId ? entityMesh(run.hostListenerEntityId) : undefined;
    const probe = findProbe();
    const grabId = held ? grabIdAround(held) : undefined;
    if (!held || !other || !probe || !grabId || (run.hostListenerEntityId && !hostListener)) return undefined;
    return { held, other, hostListener, probe, grabId };
  };
  let mounted = mount();
  for (let attempt = 0; attempt < 200 && !mounted; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 50));
    frame();
    mounted = mount();
  }
  if (!mounted) {
    root.unmount(); renderer.dispose();
    throw new Error("The built shell did not mount the held Entity, the other Entity and its Script");
  }
  const { held, other, hostListener, probe, grabId } = mounted;

  const rounded = (color: import("three").Color | undefined) =>
    color ? color.toArray().map(value => Math.round(value * 1000) / 1000) : null;
  /** Which object the Script was handed as `ctx.scene`. */
  const scriptScene = () => {
    if (probe.scene === scene) return "world-scene";
    for (let node: import("three").Object3D | null = held; node; node = node.parent) {
      if (node === probe.scene) return typeof node.userData.xriftStudioSceneId === "string" ? "item-root" : "an-entity";
    }
    return "elsewhere";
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
      fov: camera.fov,
      // What graphs and Scripts have asked the world's picture for.
      asked: picture ? { fog: picture.fog, cameraFov: picture.cameraFov } : null,
      ...(hostListener ? { hostListenerEmissive: rounded(hostListener.material.emissive) } : {}),
    };
  };
  // React reports the hold from an effect and the graph runs from there. What
  // it asked of the Scene, and of the graphs that listen, lands on a frame.
  const settle = async () => {
    await new Promise(resolve => setTimeout(resolve, 150));
    for (let index = 0; index < 3; index++) frame();
  };

  await settle();
  const before = read();
  grabs.grab(grabId, camera.position);
  await settle();
  const afterGrab = read();

  root.unmount();
  await new Promise(resolve => setTimeout(resolve, 50));
  renderer.dispose();
  return { before, afterGrab };
}
