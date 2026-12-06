import { GRABBABLE_USER_DATA_KEY } from "@xrift/world-components";
import { createDevGrabStore } from "@xrift/world-components/dist/components/DevEnvironment/components/GrabSystem/store";
import { compileVisualProject } from "../src/lib/visual-editor/compiler/compile";
import { createXriftComponent, XRIFT_COMPONENT_SCHEMA_IDS } from "../src/lib/visual-editor/component-registry";
import {
  addDefaultInteractivityAsset,
  configureInteractivityTriggerAction,
  getXriftInteractionProperty,
  setInteractivityTriggerActionValue,
  XRIFT_INTERACTION_OPERATIONS,
  XRIFT_INTERACTION_SELF_ENTITY_ID,
  type KhrInteractivityGraph,
} from "../src/lib/visual-editor/interactivity-graph";
import {
  appendInteractivityOperation,
  connectInteractivityFlow,
  createInteractionTriggerGraphExtension,
} from "../src/lib/visual-editor/interactivity-recipes";
import { createPrototypeProject } from "../src/lib/visual-editor/prototype-project";
import { createAudioSourceComponent, createInteractionTriggerComponent } from "../src/lib/visual-editor/scene-document";
import * as rendering from "./vrm-mtoon-render.fixture";

type Rgb = [number, number, number];

/**
 * One chain per event the official `Grabbable` reports, each writing a colour
 * nothing else in the graph writes, so the Material says which chain ran.
 */
const GRAB_CHAINS: readonly { entry: string; property: "baseColor" | "emissive"; value: Rgb }[] = [
  { entry: XRIFT_INTERACTION_OPERATIONS.onGrab, property: "baseColor", value: [1, 0, 0] },
  { entry: XRIFT_INTERACTION_OPERATIONS.onRelease, property: "baseColor", value: [0, 0, 1] },
  { entry: XRIFT_INTERACTION_OPERATIONS.onUseStart, property: "emissive", value: [0, 1, 0] },
  { entry: XRIFT_INTERACTION_OPERATIONS.onUseEnd, property: "emissive", value: [0, 0, 0] },
];

/** What the held Entity's own Audio Source is asked to do, and on which event. */
const SOUND_CHAINS = [
  { entry: XRIFT_INTERACTION_OPERATIONS.onGrab, playback: "play" },
  { entry: XRIFT_INTERACTION_OPERATIONS.onRelease, playback: "stop" },
] as const;

const OWN_AUDIO_COMPONENT_ID = "component-shell-own-audio";

/**
 * The same key the runtime keeps an Audio Source's bridge under.
 *
 * Spelled out rather than imported: the shell under test carries its own
 * build of the runtime, and what has to match is the string on the object.
 */
const AUDIO_SOURCE_BRIDGE_KEY = "xriftAudioSourceRuntime";

type AudioSourceBridge = { read(): { componentId: string; playback: "play" | "pause" | "stop" } };

/**
 * The Runtime JSON of a project whose visible Entity recolours itself when it
 * is picked up, used, and put down.
 *
 * An Item is Studio's own starter: the `Grabbable` sits on the parent「Grab」and
 * the graph on the child「アイテム」. A World has no starter item, so its cube
 * carries both.
 *
 * The Entity also carries an Audio Source the graph starts and stops without
 * naming it.「掴んだら音を鳴らす」on the graph's own Entity has no Component id
 * to give, so this is the action a reusable item graph actually writes.
 */
export function buildGrabRuntimeManifest(kind: "item" | "world", audioByteLength: number): string {
  const bundle = createPrototypeProject(kind, "Runtime shell grab events");
  const extension = createInteractionTriggerGraphExtension("grab");
  const graph = extension.graphs[0] as KhrInteractivityGraph;
  graph.nodes = [];
  graph.declarations = [];
  GRAB_CHAINS.forEach((chain, index) => {
    const entry = appendInteractivityOperation(graph, chain.entry, { x: 80, y: 160 + index * 220 });
    const action = appendInteractivityOperation(graph, XRIFT_INTERACTION_OPERATIONS.setProperty, { x: 400, y: 160 + index * 220 });
    const descriptor = getXriftInteractionProperty("material", chain.property);
    if (!descriptor || !configureInteractivityTriggerAction(graph, action, {
      entityId: XRIFT_INTERACTION_SELF_ENTITY_ID, componentId: "", targetKind: "material", property: chain.property,
    }) || !setInteractivityTriggerActionValue(graph, action, descriptor, chain.value)) {
      throw new Error(`The grab fixture could not write ${chain.property}`);
    }
    connectInteractivityFlow(graph, entry, "out", action);
  });
  // A second thing a grab and a release do, on a Component the graph cannot
  // name: it points at whichever Entity carries it, so the Audio Source is
  //「the one that Entity has」.
  const playback = getXriftInteractionProperty("audio-source", "playback");
  SOUND_CHAINS.forEach((chain, index) => {
    const y = 160 + (GRAB_CHAINS.length + index) * 220;
    const entry = appendInteractivityOperation(graph, chain.entry, { x: 80, y });
    const action = appendInteractivityOperation(graph, XRIFT_INTERACTION_OPERATIONS.setProperty, { x: 400, y });
    const option = playback?.options?.findIndex(candidate => candidate.value === chain.playback) ?? -1;
    if (!playback || option < 0 || !configureInteractivityTriggerAction(graph, action, {
      entityId: XRIFT_INTERACTION_SELF_ENTITY_ID, componentId: "", targetKind: "audio-source", property: "playback",
    }) || !setInteractivityTriggerActionValue(graph, action, playback, [option])) {
      throw new Error(`The grab fixture could not write playback ${chain.playback}`);
    }
    connectInteractivityFlow(graph, entry, "out", action);
  });

  const audioAssetId = "asset-shell-grab-audio";
  bundle.assets.assets[audioAssetId] = { id: audioAssetId, name: "Silent audio", kind: "audio", status: "ready",
    source: { kind: "project", relativePath: "Assets/silence.ogg" },
    importMetadata: { sourceFormat: "ogg", mimeType: "audio/ogg", byteLength: audioByteLength } };
  const assetId = "asset-shell-grab-graph";
  const added = addDefaultInteractivityAsset(bundle.assets, { id: assetId, name: "Grab events", folderId: null, extension });
  if (!added.added) throw new Error("The grab fixture could not add its Node Graph");
  const entity = bundle.scene.entities[kind === "item" ? "entity-item-object" : "entity-world-object"];
  if (!entity) throw new Error(`The ${kind} starter has no Entity to hold`);
  if (kind === "world") {
    const grabbable = createXriftComponent(XRIFT_COMPONENT_SCHEMA_IDS.grabbable, { componentId: "component-shell-grabbable" });
    if (!grabbable) throw new Error("Grabbable is missing from the XRift component registry");
    entity.components.push(grabbable);
  }
  // Silent, and waiting to be started: what it is asked to do is read from
  // its bridge, which does not depend on the browser letting audio play.
  entity.components.push({ ...createAudioSourceComponent(OWN_AUDIO_COMPONENT_ID, audioAssetId, true)!, volume: 0, loop: true, autoplay: false });
  entity.components.push(createInteractionTriggerComponent("component-shell-grab-trigger", assetId)!);

  const compilation = compileVisualProject({ project: bundle.project, scenes: { [bundle.scene.sceneId]: bundle.scene },
    assets: added.manifest, prefabs: bundle.prefabs }, { outputMode: "classic-runtime" });
  if (!compilation.canStage || !compilation.runtimeManifestFile) throw new Error(JSON.stringify(compilation.diagnostics));
  return compilation.runtimeManifestFile.content;
}

/**
 * Holds, uses and puts down the object in the built shell, and reports what
 * its graph left after each step: the Material's colours, and what the
 * Entity's Audio Source was last asked to do.
 *
 * The grab state comes from the official local store, which is what the
 * platform's own is modelled on. `heldByOther` adds the one thing a single
 * player cannot produce: somebody else in the room picking the object up.
 */
export async function runGrabEventsInBuiltShell(kind: "item" | "world") {
  const m = rendering;
  const T = m.THREE;
  // Every three class by its own name, as the editor's Canvas registers them.
  m.extend(T as unknown as Parameters<typeof m.extend>[0]);
  const base = `${location.origin}/xrift-runtime-shell/`;
  const Component = await m.loadBuiltShellWorld(`${base}remoteEntry.js`, kind === "item" ? "./Item" : "./World");
  const renderer = new T.WebGLRenderer(); renderer.setSize(64, 64);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(60, 1, 0.1, 100); camera.position.set(0, 2, 4);
  const root = m.createRoot(document.createElement("canvas"));
  await root.configure({ gl: renderer, scene, camera, frameloop: "never",
    size: { width: 64, height: 64, top: 0, left: 0 }, events: undefined });

  const grabs = createDevGrabStore();
  let heldByOther: string | null = null;
  const holdListeners = new Set<() => void>();
  const grabbableImplementation = {
    ...grabs.contextValue,
    isHeld: (id: string) => id === heldByOther || grabs.contextValue.isHeldByMe(id),
    subscribeGrabbedId: (listener: () => void) => {
      holdListeners.add(listener);
      const unsubscribe = grabs.contextValue.subscribeGrabbedId(listener);
      return () => { holdListeners.delete(listener); unsubscribe(); };
    },
  };
  const setHeldByOther = (id: string | null) => { heldByOther = id; for (const listener of [...holdListeners]) listener(); };

  const authored = m.React.createElement(Component);
  const content = kind === "world" ? m.React.createElement(m.Physics, { paused: true, children: authored }) : authored;
  root.render(m.React.createElement(m.XRiftProvider, { baseUrl: base, grabbableImplementation, children: content }));

  type Surface = import("three").Mesh<import("three").BufferGeometry, import("three").MeshStandardMaterial>;
  const findHeld = (): { id: string; mesh: Surface } | undefined => {
    let found: { id: string; mesh: Surface } | undefined;
    scene.traverse(object => {
      const mesh = object as Surface;
      if (found || !mesh.isMesh) return;
      for (let node: import("three").Object3D | null = mesh; node; node = node.parent) {
        const id = node.userData[GRABBABLE_USER_DATA_KEY];
        if (typeof id === "string" && grabs.getEntry(id)) { found = { id, mesh }; return; }
      }
    });
    return found;
  };
  let held: { id: string; mesh: Surface } | undefined;
  for (let attempt = 0; attempt < 120 && !held; attempt++) {
    held = findHeld();
    if (!held) await new Promise(resolve => setTimeout(resolve, 50));
  }
  if (!held) throw new Error(`The built ${kind} shell registered no Grabbable around a Mesh`);
  const { id, mesh } = held;
  // The Audio Source the held Entity carries, which the graph reaches without
  // naming. Its bridge appears once the shell has mounted the source.
  const findSound = (): AudioSourceBridge | undefined => {
    let found: AudioSourceBridge | undefined;
    scene.traverse(object => {
      const bridge = object.userData[AUDIO_SOURCE_BRIDGE_KEY] as AudioSourceBridge | undefined;
      if (!found && bridge?.read().componentId === OWN_AUDIO_COMPONENT_ID) found = bridge;
    });
    return found;
  };
  let sound: AudioSourceBridge | undefined;
  for (let attempt = 0; attempt < 120 && !sound; attempt++) {
    sound = findSound();
    if (!sound) await new Promise(resolve => setTimeout(resolve, 50));
  }
  if (!sound) throw new Error(`The built ${kind} shell mounted no Audio Source on the held Entity`);
  const heard = sound;

  const rounded = (color: import("three").Color | undefined) =>
    color ? color.toArray().map(value => Math.round(value * 1000) / 1000) : null;
  // The graph gives the Mesh its own Material on the first write, so the
  // Material is read from the Mesh each time rather than kept.
  const colours = () => ({
    base: rounded(mesh.material.color), emissive: rounded(mesh.material.emissive),
    sound: heard.read().playback,
  });
  // React reports the hold from an effect, and the graph runs from there.
  const settle = () => new Promise(resolve => setTimeout(resolve, 150));

  const before = colours();
  const canUse = grabs.getEntry(id)?.canUse?.() ?? false;
  setHeldByOther(id); await settle();
  const whileOtherHolds = colours();
  setHeldByOther(null); await settle();
  const afterOtherReleases = colours();
  grabs.grab(id, camera.position); await settle();
  const afterGrab = colours();
  grabs.useStart(); await settle();
  const afterUseStart = colours();
  grabs.useEnd(); await settle();
  const afterUseEnd = colours();
  // Putting the object down while「使う」is held ends the use as well.
  grabs.useStart(); await settle();
  grabs.release(); await settle();
  const afterRelease = colours();

  root.unmount();
  await new Promise(resolve => setTimeout(resolve, 50));
  renderer.dispose();
  return { canUse, before, whileOtherHolds, afterOtherReleases, afterGrab, afterUseStart, afterUseEnd, afterRelease };
}
