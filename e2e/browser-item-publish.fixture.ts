import { createBrowserProject, saveBrowserVisualProject, writeBrowserTextFile } from "../src/lib/browser-project-storage";
import { createPrototypeProject, BUILTIN_ASSET_IDS } from "../src/lib/visual-editor/prototype-project";
import { serializeVisualProjectDocuments } from "../src/lib/visual-editor/persistence";
import { createDefaultCustomShader } from "../src/lib/visual-editor/custom-shader-contract";
import { createInteractionTriggerComponent, createScriptComponent } from "../src/lib/visual-editor/scene-document";
import { SCRIPT_ASSET_CONTRACT_VERSION } from "../src/lib/visual-editor/asset-manifest";
import * as rendering from "./vrm-mtoon-render.fixture";
import { GRABBABLE_USER_DATA_KEY } from "@xrift/world-components";
import { createDevGrabStore } from "@xrift/world-components/dist/components/DevEnvironment/components/GrabSystem/store";

/** Independent IndexedDB project using the same persistence codec as the editor. */
export async function seedBrowserItem(mode: "shader" | "script" | "unconvertible" | "warning") {
  const bundle = createPrototypeProject("item", `Item ${mode}公開検証`);
  if (mode === "shader") {
    const material = bundle.assets.assets[BUILTIN_ASSET_IDS.material.violet];
    if (material?.kind !== "material") throw new Error("Item fixture Material missing");
    material.shader = { ...createDefaultCustomShader(), animatedTimeUniform: undefined,
      fragmentShader: "void main() { gl_FragColor = vec4(0.9, 0.12, 0.03, 1.0); }", uniforms: {} };
  } else if (mode === "unconvertible" || mode === "warning") {
    const object = bundle.scene.entities["entity-item-object"]!;
    // A trigger whose Node Graph was deleted, which Asset deletion used to
    // allow. It runs nothing in Play either, so it is a warning, not a stop.
    object.components.push(
      createInteractionTriggerComponent("component-item-orphan-trigger", "asset-item-deleted-graph")!);
    if (mode === "unconvertible") {
      // A material gone from the manifest still stops the upload.
      const mesh = object.components.find((component) => component.type === "mesh");
      if (mesh?.type !== "mesh") throw new Error("Item fixture Mesh missing");
      mesh.materialBindings = mesh.materialBindings.map((binding) =>
        ({ ...binding, materialAssetId: "asset-item-deleted-material" }));
    }
  } else {
    const assetId = "asset-item-script-fixture";
    bundle.assets.assets[assetId] = { id: assetId, name: "Item Script", kind: "script", status: "ready",
      contractVersion: SCRIPT_ASSET_CONTRACT_VERSION, language: "ts", source: { kind: "project", relativePath: "scripts/item.ts" } };
    bundle.scene.entities["entity-item-object"]!.components.push(createScriptComponent("component-item-script-fixture", assetId)!);
  }
  const projectPath = await createBrowserProject();
  await saveBrowserVisualProject(projectPath, serializeVisualProjectDocuments({ project: bundle.project,
    scenes: { [bundle.scene.sceneId]: bundle.scene }, assets: bundle.assets, prefabs: bundle.prefabs }));
  if (mode === "script") await writeBrowserTextFile(projectPath, "scripts/item.ts", ITEM_SCRIPT_SOURCE);
  return bundle.project.metadata.name;
}

/** Turns its Entity, so a published Item shows whether the Script really runs. */
const ITEM_SCRIPT_SOURCE = `import { defineScript, prop } from "xrift:script";
import { Vector3 } from "three";

export default defineScript({
  name: "Item Script",
  props: { speed: prop.number({ default: 1.5 }) },
  start(ctx) {
    const axis = new Vector3(0, 1, 0);
    ctx.object3d.userData.xriftBrowserScript = { entityId: ctx.entity.id, speed: ctx.props.speed };
    return { update(dt: number) { ctx.object3d.rotateOnAxis(axis, ctx.props.speed * dt); } };
  },
});
`;

/** Mounts the uploaded ./Item through its own shell and reports what its Script did. */
export async function runPublishedItemScript(base: string) {
  const m = rendering;
  const T = m.THREE;
  // A Script host mounts more than the Item's meshes (its own Object3D, the
  // screen fade a Script can drive), so register all of THREE as XRift's
  // Canvas does.
  m.extend(Object.fromEntries(Object.entries(T).filter(([, value]) => typeof value === "function")) as
    Parameters<typeof m.extend>[0]);
  const Item = await m.loadBuiltShellWorld(`${base}remoteEntry.js`, "./Item");
  const renderer = new T.WebGLRenderer(); renderer.setSize(64, 64);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 0, 3);
  const root = m.createRoot(document.createElement("canvas"));
  // Frames advance on their own here: the Script's update() is what is tested.
  await root.configure({ gl: renderer, scene, camera, frameloop: "always",
    size: { width: 64, height: 64, top: 0, left: 0 }, events: undefined });
  const grabs = createDevGrabStore();
  root.render(m.React.createElement(m.XRiftProvider, {
    baseUrl: base, grabbableImplementation: grabs.contextValue, children: m.React.createElement(Item),
  }));
  const find = () => {
    let found: import("three").Object3D | undefined;
    scene.traverse(object => { if (!found && object.userData.xriftBrowserScript) found = object; });
    return found;
  };
  let target = find();
  for (let attempt = 0; attempt < 200 && !target; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 50));
    target = find();
  }
  if (!target) throw new Error("The published Item's Script never started");
  const before = target.quaternion.clone();
  await new Promise(resolve => setTimeout(resolve, 600));
  const report = {
    ...(target.userData.xriftBrowserScript as { entityId: string; speed: number }),
    angle: before.angleTo(target.quaternion),
  };
  root.unmount(); renderer.dispose();
  return report;
}

/** Render the actual uploaded ./Item federation module and compare its pixels to the shared loader. */
export async function renderPublishedItem(base: string) {
  const m = rendering;
  const T = m.THREE;
  m.extend({ Mesh: T.Mesh, Group: T.Group, AmbientLight: T.AmbientLight, DirectionalLight: T.DirectionalLight });
  const manifest = await fetch(`${base}xrift-runtime.json`).then(response => response.json());
  const Item = await m.loadBuiltShellWorld(`${base}remoteEntry.js`, "./Item");
  const renderer = new T.WebGLRenderer(); renderer.setSize(96, 96);
  const target = new T.WebGLRenderTarget(96, 96);
  const scene = new T.Scene(); scene.background = new T.Color(0, 0, 0);
  const camera = new T.OrthographicCamera(-0.7, 0.7, 0.7, -0.7, 0.1, 10);
  Object.assign(camera, { manual: true });
  camera.position.set(0, 0, 3); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(true);
  const root = m.createRoot(document.createElement("canvas"));
  await root.configure({ gl: renderer, scene, camera, frameloop: "never", flat: true, linear: true,
    size: { width: 96, height: 96, top: 0, left: 0 }, events: undefined });
  const grabs = createDevGrabStore();
  root.render(m.React.createElement(m.XRiftProvider, {
    baseUrl: base, grabbableImplementation: grabs.contextValue, children: m.React.createElement(Item),
  }));
  let surface: import("three").Mesh | undefined;
  for (let attempt = 0; attempt < 120; attempt++) {
    scene.traverse(object => {
      const mesh = object as import("three").Mesh;
      if (mesh.isMesh && (mesh.material as import("three").ShaderMaterial)?.isShaderMaterial) surface = mesh;
    });
    if (registeredGrabId()) break;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  if (!surface) throw new Error("Built Item shell did not render the authored ShaderMaterial");
  function registeredGrabId() {
    for (let node: import("three").Object3D | null = surface ?? null; node; node = node.parent) {
      const id = node.userData[GRABBABLE_USER_DATA_KEY];
      if (typeof id === "string" && grabs.getEntry(id)) return id;
    }
  }
  const grabId = registeredGrabId();
  if (!grabId) throw new Error("The published mesh must be a child of a registered Grabbable");
  const source = await new m.XriftThreeLoader({ assetBaseUrl: base }).parse(manifest);
  const control = new T.Scene(); control.add(source.root);
  for (const sample of [scene, control]) {
    sample.traverse(object => { if (object.name === "xrift-scene-skybox") object.visible = false; });
    sample.background = new T.Color(0, 0, 0); sample.updateMatrixWorld(true);
  }
  renderer.outputColorSpace = T.LinearSRGBColorSpace; renderer.toneMapping = T.NoToneMapping; renderer.setRenderTarget(target);
  const pixels = (sample: import("three").Scene) => {
    renderer.render(sample, camera); const values = new Uint8Array(96 * 96 * 4);
    renderer.readRenderTargetPixels(target, 0, 0, 96, 96, values); return [...values];
  };
  const report = { actual: pixels(scene), expected: pixels(control), shader: (surface.material as import("three").ShaderMaterial).fragmentShader,
    position: surface.getWorldPosition(new T.Vector3()).toArray(),
    castShadow: surface.castShadow, receiveShadow: surface.receiveShadow };
  grabs.grab(grabId, camera.position);
  const heldPosition = { x: 1, y: 2, z: 3 };
  grabs.getEntry(grabId)!.setHeldPose(heldPosition, new T.Quaternion(), 1);
  grabs.updateHeldPosition(heldPosition);
  const heldMeshPosition = surface.getWorldPosition(new T.Vector3()).toArray();
  grabs.release();
  root.unmount(); m.disposeXriftLoadResult(source); target.dispose(); renderer.dispose();
  return { ...report, heldMeshPosition };
}
