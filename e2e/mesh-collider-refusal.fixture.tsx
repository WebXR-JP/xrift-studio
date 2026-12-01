import { Component, Suspense, useEffect, type ReactNode } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { Physics, RigidBody, useRapier } from "@react-three/rapier";
import * as THREE from "three";
import { XRiftStudioMeshColliders, XriftColliderLoadContext } from "../packages/xrift-studio-runtime/src/mesh-colliders";
import type { XriftColliderLoadState, XriftColliderLoadTracker } from "../packages/xrift-studio-runtime/src/mesh-collider-status";

extend(THREE as unknown as Parameters<typeof extend>[0]);

export type MeshColliderRefusalScenario = "refused-hull" | "registration-error" | "engine-trap";
export type MeshColliderRefusalReport = {
  /** Whether this Rapier still refuses the needle; the scenario means nothing once it does not. */
  engineRefusesNeedle: boolean;
  /** What reached the boundary around the whole world, where XRift's own boundary stands. */
  worldFailure: { name: string; message: string } | null;
  worldMounted: boolean;
  shapes: string[];
  floorIsSolid: boolean;
  prop: XriftColliderLoadState[];
  floor: XriftColliderLoadState[];
};

/** The three points of a triangle a micrometre wide: a mesh, but not something a hull can be built from. */
const NEEDLE = [0, 0, 0, 1, 0, 0, 0.5, 0, 1e-6];

/** Stands where XRift's boundary around a published world stands. */
class WorldBoundary extends Component<{ children: ReactNode; onFailure(error: unknown): void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { this.props.onFailure(error); }
  render() { return this.state.failed ? null : this.props.children; }
}

/**
 * Registers a prop and a floor through the Mesh Collider every path shares:
 * the editor's Play, the runtime shell and the published world code.
 */
export async function registerMeshColliders(scenario: MeshColliderRefusalScenario): Promise<MeshColliderRefusalReport> {
  const renderer = new THREE.WebGLRenderer({ antialias: false });
  renderer.setSize(16, 16);
  const scene = new THREE.Scene();
  const root = createRoot(document.createElement("canvas"));
  const states = { prop: [] as XriftColliderLoadState[], floor: [] as XriftColliderLoadState[] };
  const tracker = (name: keyof typeof states): XriftColliderLoadTracker => ({
    register: () => ({ update: (state) => { states[name].push(state); }, dispose: () => {} }),
  });
  let physics: ReturnType<typeof useRapier> | undefined;
  function Probe() { const value = useRapier(); useEffect(() => { physics = value; }, [value]); return null; }
  let worldFailure: MeshColliderRefusalReport["worldFailure"] = null;
  const settle = async (done: () => boolean) => {
    for (let attempt = 0; attempt < 200 && !done(); attempt++) await new Promise(resolve => setTimeout(resolve, 20));
  };
  const needle = new THREE.BufferGeometry();
  needle.setAttribute("position", new THREE.Float32BufferAttribute(NEEDLE, 3));
  const crate = new THREE.BoxGeometry(1, 1, 1);
  const floor = new THREE.PlaneGeometry(10, 10).rotateX(-Math.PI / 2);
  let restore = () => {};
  try {
    await root.configure({ gl: renderer, scene, frameloop: "never", size: { width: 16, height: 16, top: 0, left: 0 }, events: undefined });
    root.render(<Suspense fallback={null}><Physics paused><Probe /></Physics></Suspense>);
    await settle(() => physics !== undefined);
    if (!physics) throw new Error("Rapier did not start");
    const { world, rapier } = physics;
    if (scenario !== "refused-hull") {
      // What react-three-rapier meets when it registers a shape. A real trap would leave this
      // page's engine unusable for the report below, so the same error is raised in its place.
      const createCollider = world.createCollider;
      world.createCollider = function (this: typeof world, desc, parent) {
        if (scenario === "engine-trap" && desc.shape.type === rapier.ShapeType.TriMesh) throw new WebAssembly.RuntimeError("unreachable");
        if (scenario === "registration-error" && desc.shape.type === rapier.ShapeType.ConvexPolyhedron) throw new Error("refused at registration");
        return createCollider.call(this, desc, parent);
      };
      restore = () => { world.createCollider = createCollider; };
    }
    root.render(<Suspense fallback={null}><Physics paused>
      <WorldBoundary onFailure={(error) => {
        worldFailure = error instanceof Error ? { name: error.name, message: error.message } : { name: "unknown", message: String(error) };
      }}>
        <group name="world">
          <XriftColliderLoadContext.Provider value={tracker("prop")}>
            <RigidBody type="dynamic" colliders={false} userData={{ xriftRigidBodyBoundary: true }}>
              <XRiftStudioMeshColliders type="hull">
                {scenario === "registration-error" ? null : <mesh name="needle" geometry={needle} />}
                <mesh name="crate" geometry={crate} position={[3, 0, 0]} />
              </XRiftStudioMeshColliders>
            </RigidBody>
          </XriftColliderLoadContext.Provider>
          <XriftColliderLoadContext.Provider value={tracker("floor")}>
            <RigidBody type="fixed" colliders={false} userData={{ xriftRigidBodyBoundary: true }}>
              <XRiftStudioMeshColliders type="trimesh">
                <mesh name="floor" geometry={floor} position={[0, -1, 0]} />
              </XRiftStudioMeshColliders>
            </RigidBody>
          </XriftColliderLoadContext.Provider>
        </group>
      </WorldBoundary>
      <Probe />
    </Physics></Suspense>);
    const last = (name: keyof typeof states) => states[name].at(-1)?.status;
    await settle(() => worldFailure !== null || (last("prop") !== undefined && last("prop") !== "loading" && last("floor") !== undefined && last("floor") !== "loading"));
    // The report that says why arrives one commit after the Collider is found missing.
    await new Promise(resolve => setTimeout(resolve, 120));
    const shapes: string[] = [];
    let floorIsSolid = false;
    world.forEachCollider((collider) => {
      const type = collider.shapeType();
      shapes.push(type === rapier.ShapeType.TriMesh ? "trimesh" : type === rapier.ShapeType.ConvexPolyhedron ? "hull" : String(type));
      if (type === rapier.ShapeType.TriMesh) floorIsSolid = collider.castRay(new rapier.Ray({ x: 0, y: 5, z: 0 }, { x: 0, y: -1, z: 0 }), 100, true) >= 0;
    });
    restore();
    restore = () => {};
    let engineRefusesNeedle = false;
    try { world.removeCollider(world.createCollider(rapier.ColliderDesc.convexHull(new Float32Array(NEEDLE))!), false); }
    catch { engineRefusesNeedle = true; }
    return {
      engineRefusesNeedle, worldFailure, worldMounted: scene.getObjectByName("world") !== undefined,
      shapes: shapes.sort(), floorIsSolid, prop: states.prop, floor: states.floor,
    };
  } finally {
    restore();
    root.unmount();
    await new Promise(resolve => setTimeout(resolve, 40));
    for (const geometry of [needle, crate, floor]) geometry.dispose();
    renderer.dispose();
  }
}
