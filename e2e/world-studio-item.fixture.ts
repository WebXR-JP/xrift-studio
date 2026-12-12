import { compileVisualProject } from "../src/lib/visual-editor/compiler/compile";
import { createXriftComponent } from "../src/lib/visual-editor/component-registry";
import { createPrototypeProject } from "../src/lib/visual-editor/prototype-project";
import { resolveSceneSettings } from "../src/lib/visual-editor/scene-settings";
import * as rendering from "./vrm-mtoon-render.fixture";

export const PLACED_ITEM_ID = "12345678-1234-1234-1234-123456789abc";
export const BROKEN_ITEM_MESSAGE = "This Item cannot be drawn";
const PLACEMENT_ID = "placed-studio-item";
/** The starter world's Entity that carries the Item, and the starter Item's own. */
const WORLD_ENTITY_NAME = "立方体";
const ITEM_ENTITY_NAME = "アイテム";

/**
 * The Runtime JSON of Studio's own starter project.
 *
 * The world carries the official `Item` on its starter Entity, which is how a
 * world keeps an Item in the room from the start.
 *
 * An Item project has Scene settings as well, for looking at the Item while it
 * is being made. Here each one is set to something a world would notice if it
 * arrived with the Item.
 */
export function buildStarterRuntimeManifest(kind: "item" | "world"): string {
  const bundle = createPrototypeProject(kind, `World item placement ${kind}`);
  if (kind === "world") {
    const entity = bundle.scene.entities["entity-world-object"];
    if (!entity) throw new Error("The world starter has no Entity to carry the Item");
    const item = createXriftComponent("xrift.item", {
      componentId: "component-world-item",
      properties: { itemId: PLACED_ITEM_ID, placementId: PLACEMENT_ID },
    });
    if (!item) throw new Error("Item is missing from the XRift component registry");
    entity.components.push(item);
  } else {
    const authored = resolveSceneSettings(bundle.scene.settings);
    bundle.scene.settings = {
      ...authored,
      shadowMapType: "basic",
      fog: { enabled: true, color: "#ff00ff", near: 1, far: 9 },
      ambient: { enabled: true, color: "#ff0000", intensity: 4 },
      camera: { near: 0.5, far: 50, fov: 30 },
      skybox: { ...authored.skybox, enabled: true },
      postprocessing: {
        ...authored.postprocessing,
        enabled: true,
        exposure: 2,
        hdr: { ...authored.postprocessing.hdr, toneMapping: "none" },
      },
    };
  }
  const compilation = compileVisualProject({ project: bundle.project, scenes: { [bundle.scene.sceneId]: bundle.scene },
    assets: bundle.assets, prefabs: bundle.prefabs }, { outputMode: "classic-runtime" });
  if (!compilation.canStage || !compilation.runtimeManifestFile) throw new Error(JSON.stringify(compilation.diagnostics));
  return compilation.runtimeManifestFile.content;
}

/**
 * Mounts the built World shell with an Item behind its official `Item`, as
 * XRift's player does: two remotes, one set of shared libraries.
 *
 * The Item is held back until the world has settled, so what the world looks
 * like on its own is on record before the Item is let in.
 */
export async function runWorldWithPlacedItem(itemShellBase: string, placed: "studio" | "broken") {
  const m = rendering;
  const T = m.THREE;
  m.extend(T as unknown as Parameters<typeof m.extend>[0]);
  const base = `${location.origin}/xrift-runtime-shell/`;
  const World = await m.loadBuiltShellWorld(`${base}remoteEntry.js`, "./World");
  const StudioItem = await m.loadBuiltShellWorld(`${itemShellBase}remoteEntry.js`, "./Item");
  const BrokenItem = () => { throw new Error(BROKEN_ITEM_MESSAGE); };
  const renderer = new T.WebGLRenderer(); renderer.setSize(64, 64);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(60, 1, 0.1, 100); camera.position.set(0, 2, 4);
  const root = m.createRoot(document.createElement("canvas"));
  await root.configure({ gl: renderer, scene, camera, frameloop: "always",
    size: { width: 64, height: 64, top: 0, left: 0 }, events: undefined });

  // XRift draws a world inside one error boundary. Whatever reaches this one
  // is what a visitor sees as「ワールドの読み込みでエラーが発生しました」.
  const caught: string[] = [];
  class WorldBoundary extends m.React.Component<{ children?: unknown }, { failed: boolean }> {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    componentDidCatch(error: unknown) { caught.push(error instanceof Error ? error.message : String(error)); }
    render() { return this.state.failed ? null : (this.props.children as never); }
  }
  const loads: string[] = [];
  let letItemIn!: () => void;
  const itemAllowed = new Promise<void>(resolve => { letItemIn = resolve; });
  const itemLoaderImplementation = {
    load: async (id: string) => {
      loads.push(id);
      await itemAllowed;
      return { Item: placed === "studio" ? StudioItem : BrokenItem, sceneUrl: `${itemShellBase}remoteEntry.js` };
    },
  };
  const store = root.render(m.React.createElement(m.XRiftProvider, { baseUrl: base, itemLoaderImplementation,
    children: m.React.createElement(WorldBoundary, null,
      m.React.createElement(m.Physics, { paused: true, children: m.React.createElement(World) })) }));

  const names = () => {
    const found: string[] = [];
    scene.traverse(object => { if (object.name) found.push(object.name); });
    return found.sort();
  };
  // Everything a world decides for the whole room.
  const worldSettings = () => {
    const ambient: string[] = [];
    scene.traverse(object => {
      const light = object as import("three").AmbientLight;
      if (light.isAmbientLight) ambient.push(`${light.color.getHexString()}@${light.intensity}:${light.visible}`);
    });
    const fog = scene.fog as import("three").Fog | null;
    return {
      fog: fog ? `${fog.color.getHexString()} ${fog.near}-${fog.far}` : null,
      background: scene.background ? "set" : null,
      environment: scene.environment ? scene.environment.uuid : null,
      camera: [camera.near, camera.far, camera.fov],
      toneMapping: renderer.toneMapping,
      exposure: renderer.toneMappingExposure,
      outputColorSpace: renderer.outputColorSpace,
      shadowMapType: renderer.shadowMap.type,
      ambient: ambient.sort(),
      sceneObjects: names().filter(name => name.startsWith("xrift-scene-")),
      // How many callbacks have taken the frame away from the renderer.
      renderTakeovers: store.getState().internal.priority,
    };
  };
  const settle = async (ready: () => boolean) => {
    let previous = "";
    let unchanged = 0;
    for (let attempt = 0; attempt < 300; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 50));
      const current = JSON.stringify([worldSettings(), names()]);
      unchanged = current === previous && ready() ? unchanged + 1 : 0;
      previous = current;
      if (unchanged >= 10) return;
    }
    throw new Error("The scene did not settle");
  };

  await settle(() => loads.length > 0 && scene.getObjectByName(WORLD_ENTITY_NAME) !== undefined);
  const before = { settings: worldSettings(), names: names() };
  letItemIn();
  // A short wait first: nothing has changed yet at the moment the Item is let in.
  await new Promise(resolve => setTimeout(resolve, 500));
  await settle(() => placed === "broken" || scene.getObjectByName(ITEM_ENTITY_NAME) !== undefined || caught.length > 0);
  const after = { settings: worldSettings(), names: names() };

  const remaining = [...after.names];
  const missing: string[] = [];
  for (const name of before.names) {
    const index = remaining.indexOf(name);
    if (index === -1) missing.push(name); else remaining.splice(index, 1);
  }
  root.unmount();
  await new Promise(resolve => setTimeout(resolve, 50));
  renderer.dispose();
  return { caught, loads, before: before.settings, after: after.settings, added: remaining, missing };
}
