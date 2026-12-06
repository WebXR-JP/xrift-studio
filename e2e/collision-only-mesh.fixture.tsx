import React, { Suspense, useEffect } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { Physics, useRapier } from "@react-three/rapier";
import { XRiftProvider } from "@xrift/world-components";
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { commitAssetImportPlan, createAssetImportPlan, type AssetImportWritePayload } from "../src/lib/visual-editor/asset-import";
import type { AssetManifest } from "../src/lib/visual-editor/asset-manifest";
import { serializeVisualProjectDocuments } from "../src/lib/visual-editor/persistence";
import { createStarterVisualProject } from "../src/lib/visual-editor/starter-templates";
import { tauri } from "../src/lib/tauri";
import { loadBuiltShellWorld } from "./vrm-mtoon-render.fixture";

const directory = "/node_modules/.cache/xrift-studio/collision-only-mesh/";
const MARKER = "xriftCollisionOnlyMesh";
/** The fixture Model's one mesh node. The Entity placed for the node takes this name. */
export const IMPORTED_NODE_NAME = "モデルの足場";

function dataUrlOf(payload: AssetImportWritePayload): Promise<string> {
  if (payload.encoding === "data-url") return Promise.resolve(payload.dataUrl);
  const bytes = new Uint8Array(payload.bytes.byteLength);
  bytes.set(payload.bytes);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(new Blob([bytes.buffer], { type: "model/gltf-binary" }));
  });
}

/**
 * A GLB of one box-shaped mesh node, taken through the import an author's own
 * file goes through. `files` stands in for the project folder on disk.
 */
export async function importBoxModel(manifest: AssetManifest, size: [number, number, number], files: Map<string, string>) {
  // Unlit, so that a Model drawn by mistake shows its colour without a light.
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ color: "#3b82f6" }));
  mesh.name = IMPORTED_NODE_NAME;
  try {
    const bytes = await new GLTFExporter().parseAsync(mesh, { binary: true }) as ArrayBuffer;
    const plan = await createAssetImportPlan({ fileName: "imported-platform.glb", bytes, existingManifest: manifest });
    if (!plan.canCommit || !plan.asset) throw new Error(JSON.stringify(plan.diagnostics));
    const assets = await commitAssetImportPlan(manifest, plan, async request => {
      for (const write of request.writes) files.set(write.relativePath, await dataUrlOf(write.payload));
    });
    const asset = assets.assets[plan.asset.id];
    // The Model file as the import stored it, which is the file a publication copies.
    const stored = asset?.kind === "model" && asset.source.kind === "project" ? files.get(asset.source.relativePath) : undefined;
    if (!stored) throw new Error("The import did not store the Model file");
    return { assets, modelAssetId: asset!.id, stored };
  } finally {
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
}

/**
 * An empty world whose Assets already hold the imported fixture Model, saved
 * where the editor under test keeps its projects. Reads of the project folder
 * are answered from the files the import wrote.
 */
export async function prepareImportedModelProject() {
  const files = new Map<string, string>();
  const bundle = createStarterVisualProject("world", "blank", "invisible-wall");
  const imported = await importBoxModel(bundle.assets, [2, 0.2, 2], files);
  const read = tauri.readProjectFileDataUrl;
  tauri.readProjectFileDataUrl = async (projectPath, relativePath) => files.get(relativePath) ?? read(projectPath, relativePath);
  const project = await tauri.createVisualProject(
    (await tauri.runtimePaths()).projectsRoot,
    "invisible-wall",
    serializeVisualProjectDocuments({ project: bundle.project, scenes: { [bundle.scene.sceneId]: bundle.scene }, assets: imported.assets, prefabs: bundle.prefabs }),
  );
  return { projectPath: project.path, modelAssetId: imported.modelAssetId };
}

function shown(object: THREE.Object3D): boolean {
  for (let current: THREE.Object3D | null = object; current; current = current.parent) if (!current.visible) return false;
  return true;
}

export type LiveEntityReport = {
  /** World height of each mesh of the Entity itself that the view really draws. */
  drawn: number[];
  /**
   * Of those, the ones drawn as a wireframe and the ones drawn as a filled
   * surface. The selection outline is made of lines and is neither.
   */
  wireframes: number;
  surfaces: number;
  /** Shapes the Entity keeps mounted only for its Mesh Collider, drawn or not. */
  kept: number;
};

/** What every mounted view of the editor, the Scene View and the Play window, holds for these Entities. */
export function liveEntityReports(entityIds: string[]): Record<string, LiveEntityReport>[] {
  const position = new THREE.Vector3();
  const reports: Record<string, LiveEntityReport>[] = [];
  for (const root of _roots.values()) {
    const report: Record<string, LiveEntityReport> = {};
    root.store.getState().scene.traverse(object => {
      const entityId = object.userData.renderedEntityId as string | undefined;
      if (!entityId || !entityIds.includes(entityId)) return;
      const entry: LiveEntityReport = report[entityId] ??= { drawn: [], wireframes: 0, surfaces: 0, kept: 0 };
      const visit = (child: THREE.Object3D) => {
        // An Entity below this one reports for itself.
        if (child !== object && child.userData.renderedEntityId) return;
        if (child.userData[MARKER] === true) entry.kept++;
        const mesh = child as THREE.Mesh;
        const material = mesh.isMesh && shown(mesh)
          ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).find(candidate => candidate.visible) as (THREE.MeshBasicMaterial & { isLineMaterial?: boolean }) | undefined
          : undefined;
        if (material) {
          entry.drawn.push(mesh.getWorldPosition(position).y);
          if (material.wireframe === true) entry.wireframes++;
          else if (material.isLineMaterial !== true) entry.surfaces++;
        }
        for (const next of child.children) visit(next);
      };
      visit(object);
    });
    if (Object.keys(report).length > 0) reports.push(report);
  }
  return reports;
}

export type PublishedWallReport = {
  mode: "jsx" | "shell";
  colliders: number;
  /** Per column: whether something solid is there, and how many pixels were drawn there. */
  columns: Record<string, { solid: boolean; top: number | null; pixels: number }>;
  /** Objects kept only for a Mesh Collider, and how many of them would be drawn. */
  shapes: { kept: number; drawn: number };
  error: number;
};

/**
 * Mounts the published world, as generated code or through the built runtime
 * shell, and reports for each column of the fixture Scene whether Rapier holds
 * a shape there and whether anything was drawn there.
 */
export async function measurePublishedWalls(mode: "jsx" | "shell", columns: Record<string, number>, expectedColliders: number): Promise<PublishedWallReport> {
  extend(THREE as unknown as Parameters<typeof extend>[0]);
  // Forty pixels to the metre, with a metre to spare beside the outermost columns.
  const span = 2 * (Math.max(...Object.values(columns).map(Math.abs)) + 1);
  const width = span * 40, height = 100;
  // The generated World reads its files from the folder it was written to; the built shell from its own.
  const baseUrl = mode === "jsx" ? `${location.origin}${directory}public/` : `${location.origin}/xrift-runtime-shell/`;
  const renderer = new THREE.WebGLRenderer({ antialias: false });
  renderer.setSize(width, height);
  const scene = new THREE.Scene();
  // `manual` keeps React Three Fiber from resizing this frustum to the canvas, one world unit per pixel.
  const camera = Object.assign(new THREE.OrthographicCamera(-span / 2, span / 2, 2, -0.5, 0.1, 50), { manual: true });
  camera.position.set(0, 0, 10);
  const target = new THREE.WebGLRenderTarget(width, height);
  const root = createRoot(document.createElement("canvas"));
  let physics: ReturnType<typeof useRapier> | undefined;
  function Probe() { const value = useRapier(); useEffect(() => { physics = value; }, [value]); return null; }
  try {
    await root.configure({ gl: renderer, scene, camera, frameloop: "never", size: { width, height, top: 0, left: 0 }, events: undefined });
    const World = mode === "jsx"
      ? (await import(/* @vite-ignore */ `${directory}src/World.tsx`)).World
      : await loadBuiltShellWorld(`${location.origin}/xrift-runtime-shell/remoteEntry.js`);
    root.render(<Suspense fallback={null}><XRiftProvider baseUrl={baseUrl}>
      <Physics paused>{React.createElement(World)}<Probe /></Physics>
    </XRiftProvider></Suspense>);
    const count = () => physics?.world.colliders.len() ?? 0;
    for (let attempt = 0; attempt < 300 && count() < expectedColliders; attempt++) await new Promise(resolve => setTimeout(resolve, 20));
    // A shape that should not exist would arrive in the same commits as the ones that should.
    await new Promise(resolve => setTimeout(resolve, 400));
    if (!physics) throw new Error(`${mode} did not start Rapier`);
    const { world, rapier } = physics;
    scene.background = new THREE.Color("#000000"); scene.fog = null;
    renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
    scene.updateMatrixWorld(true); camera.updateMatrixWorld(true);
    renderer.setRenderTarget(target); renderer.render(scene, camera);
    const bytes = new Uint8Array(width * height * 4);
    renderer.readRenderTargetPixels(target, 0, 0, width, height, bytes);
    const report: PublishedWallReport["columns"] = {};
    for (const [name, x] of Object.entries(columns)) {
      let top: number | null = null;
      world.forEachCollider(collider => {
        const distance = collider.castRay(new rapier.Ray({ x, y: 5, z: 0 }, { x: 0, y: -1, z: 0 }), 100, true);
        if (distance >= 0) top = Math.max(top ?? -Infinity, 5 - distance);
      });
      let pixels = 0;
      const from = Math.round((x - 0.7 + span / 2) / span * width), to = Math.round((x + 0.7 + span / 2) / span * width);
      for (let row = 0; row < height; row++) for (let column = from; column < to; column++) {
        const offset = (row * width + column) * 4;
        if (bytes[offset]! > 20 || bytes[offset + 1]! > 20 || bytes[offset + 2]! > 20) pixels++;
      }
      report[name] = { solid: top !== null, top: top === null ? null : Math.round(top * 1000) / 1000, pixels };
    }
    // The runtime shell also holds each kept shape as a copy for Rapier, with materials that draw nothing.
    const shapes = { kept: 0, drawn: 0 };
    scene.traverse(object => {
      if (object.userData[MARKER] !== true) return;
      shapes.kept++;
      let drawn = false;
      object.traverse(part => {
        const mesh = part as THREE.Mesh;
        if (!mesh.isMesh || !shown(mesh)) return;
        if ((Array.isArray(mesh.material) ? mesh.material : [mesh.material]).some(material => material.visible)) drawn = true;
      });
      if (drawn) shapes.drawn++;
    });
    return { mode, colliders: count(), columns: report, shapes, error: renderer.getContext().getError() };
  } finally {
    root.unmount();
    await new Promise(resolve => setTimeout(resolve, 40));
    target.dispose(); renderer.dispose();
  }
}
