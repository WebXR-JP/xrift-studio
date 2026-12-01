import { createPortal } from "@react-three/fiber";
import { Component, createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BallCollider, ConvexHullCollider, CuboidCollider, TrimeshCollider, useRapier, type RapierCollider } from "@react-three/rapier";
import type { Group, Object3D } from "three";
import type { XriftColliderLoadRegistration, XriftColliderLoadState, XriftColliderLoadTracker } from "./mesh-collider-status.js";
import { collectXriftMeshColliderShapes, findXriftColliderBody, observeXriftColliderChildren, type XriftMeshColliderShape, type XriftMeshColliderType } from "./mesh-collider-geometry.js";

export const XriftColliderLoadContext = createContext<XriftColliderLoadTracker | null>(null);

export type XriftMeshCollidersProps = {
  type: XriftMeshColliderType;
  children: ReactNode;
  sensor?: boolean;
  friction?: number;
  restitution?: number;
};
type XriftColliderProjection = { shapes: readonly XriftMeshColliderShape[]; body: Object3D | null; revision: number };

/** After a trap Rapier cannot be called again. A shape it only refuses leaves it as it was. */
function isXriftEngineTrap(error: unknown): boolean {
  return typeof WebAssembly !== "undefined" && error instanceof WebAssembly.RuntimeError;
}

type XriftMeshColliderBoundaryProps = { children: ReactNode; onRefused(error: unknown): void };
type XriftMeshColliderBoundaryState = { refused: unknown };

/**
 * One shape that cannot be registered must not take the world it stands in with it.
 *
 * react-three-rapier registers a shape from an effect and throws there when
 * Rapier does not accept it. A published world has no boundary of its own
 * below XRift's, so the visitor lost the whole world to one prop's Collider.
 * The shape is left out and reported. Nothing is registered in its place: a
 * box where the author asked for a hull would be a different world from the
 * one in the editor.
 *
 * A trap is not a refusal. Passing it on shows the failure instead of a world
 * that looks loaded and cannot be walked.
 */
class XriftMeshColliderBoundary extends Component<XriftMeshColliderBoundaryProps, XriftMeshColliderBoundaryState> {
  state: XriftMeshColliderBoundaryState = { refused: undefined };
  private reported = false;

  static getDerivedStateFromError(error: unknown): XriftMeshColliderBoundaryState {
    return { refused: error ?? new Error("Mesh Collider") };
  }

  componentDidCatch(error: unknown): void {
    // react-three-rapier retries the registration from each of its effects, so the same error arrives several times.
    if (this.reported || isXriftEngineTrap(error)) return;
    this.reported = true;
    this.props.onRefused(error);
  }

  render(): ReactNode {
    const { refused } = this.state;
    if (refused === undefined) return this.props.children;
    if (isXriftEngineTrap(refused)) throw refused;
    return null;
  }
}

const XRIFT_HULL_REFUSED = "Convex Hull（凸包）を作れないメッシュがあります。線のように細いメッシュにはBox Colliderを使ってください";

/** Child effects have created the actual Rapier shapes before this reports ready. */
function XriftCommittedMeshColliders({ projection, type, surface, report }: {
  projection: XriftColliderProjection;
  type: XriftMeshColliderType;
  surface: Pick<XriftMeshCollidersProps, "sensor" | "friction" | "restitution">;
  report(revision: number, state: XriftColliderLoadState): void;
}) {
  const { world, rapier } = useRapier();
  const handles = useRef(new Map<string, RapierCollider>());
  // Rapier cannot build a convex hull from points that lie along a line. It is
  // asked here, with the vertices react-three-rapier will hand it, because the
  // answer otherwise arrives as an error thrown from an effect, and React Three
  // Fiber reports even a caught error to the page as an unhandled one.
  const refusedHulls = useMemo(() => {
    const refused = new Set<string>();
    if (type !== "hull") return refused;
    for (const shape of projection.shapes) {
      const points = Float32Array.from(shape.geometry.vertices, (value, at) => value * shape.scale[at % 3]!);
      const hull = rapier.ColliderDesc.convexHull(points)?.shape.intoRaw();
      if (hull) hull.free();
      else refused.add(shape.key);
    }
    return refused;
  }, [projection, rapier, type]);
  // The verifier is keyed by generation; old handles cannot satisfy a new load.
  useEffect(() => {
    if (refusedHulls.size > 0) {
      report(projection.revision, { status: "error", message: XRIFT_HULL_REFUSED });
      console.error("Mesh Colliderを物理空間に登録できませんでした:", XRIFT_HULL_REFUSED);
      return;
    }
    const valid = projection.shapes.every((shape) => {
      const collider = handles.current.get(shape.key);
      return collider !== undefined && world.getCollider(collider.handle) != null;
    });
    report(projection.revision, valid
      ? { status: "ready" }
      : { status: "error", message: "Mesh Colliderを物理空間に登録できませんでした" });
  }, [projection, refusedHulls, report, world]);
  // For what the question above did not foresee. It arrives after the verifier has found the handle missing, and says why.
  const refuse = useCallback((error: unknown) => {
    const reason = error instanceof Error ? error.message : String(error);
    report(projection.revision, { status: "error", message: `Mesh Colliderを物理空間に登録できませんでした: ${reason}` });
    console.error("Mesh Colliderを物理空間に登録できませんでした:", error);
  }, [projection.revision, report]);
  return <>{projection.shapes.map((shape) => {
    if (refusedHulls.has(shape.key)) return null;
    const key = `${projection.revision}:${type}:${shape.key}`;
    const ref = (collider: RapierCollider | null) => {
      if (collider) handles.current.set(shape.key, collider);
      else handles.current.delete(shape.key);
    };
    return (
      <XriftMeshColliderBoundary key={key} onRefused={refuse}>
        {type === "cuboid" ? <CuboidCollider ref={ref} args={shape.halfExtents} position={shape.position} quaternion={shape.quaternion} {...surface} />
          : type === "ball" ? <BallCollider ref={ref} args={[shape.radius]} position={shape.ballPosition} {...surface} />
          : type === "hull" ? <ConvexHullCollider ref={ref} args={[shape.geometry.vertices]} {...surface} />
          : <TrimeshCollider ref={ref} args={[shape.geometry.vertices, shape.geometry.indices]} {...surface} />}
      </XriftMeshColliderBoundary>
    );
  })}</>;
}

/** Follow late model loads without remounting their scripts or rigid bodies. */
export function XRiftStudioMeshColliders({ type, children, ...surface }: XriftMeshCollidersProps) {
  const source = useRef<Group>(null);
  const tracker = useContext(XriftColliderLoadContext);
  const registration = useRef<XriftColliderLoadRegistration | null>(null);
  const revision = useRef(0);
  const [projection, setProjection] = useState<XriftColliderProjection>({ shapes: [], body: null, revision: 0 });
  useLayoutEffect(() => {
    const resource = tracker?.register() ?? null;
    registration.current = resource;
    return () => { resource?.dispose(); registration.current = null; };
  }, [tracker]);
  const report = useCallback((forRevision: number, state: XriftColliderLoadState) => {
    if (forRevision === revision.current) registration.current?.update(state);
  }, []);
  useLayoutEffect(() => {
    const root = source.current;
    if (!root) return;
    let active = true;
    let queued = false;
    const refresh = () => {
      if (!active) return;
      const nextRevision = ++revision.current;
      registration.current?.update({ status: "loading" });
      try {
        const body = findXriftColliderBody(root);
        setProjection({ body, shapes: collectXriftMeshColliderShapes(root, body ?? root), revision: nextRevision });
      } catch (error) {
        // Never mark this failed generation ready through an empty projection.
        const message = error instanceof Error ? error.message : String(error);
        setProjection({ shapes: [], body: null, revision: -nextRevision });
        registration.current?.update({ status: "error", message });
        console.error("Mesh Colliderを生成できませんでした:", error);
      }
    };
    const schedule = () => {
      if (queued) return;
      queued = true;
      // Block startup immediately, not only after the queued React update.
      registration.current?.update({ status: "loading" });
      queueMicrotask(() => { queued = false; refresh(); });
    };
    const stop = observeXriftColliderChildren(root, schedule);
    refresh();
    return () => { active = false; revision.current += 1; stop(); };
  }, [children, type, tracker]);
  const colliders = projection.revision > 0
    ? <XriftCommittedMeshColliders key={projection.revision} projection={projection} type={type} surface={surface} report={report} />
    : null;
  return (
    <group userData={{ r3RapierType: "MeshCollider" }}>
      <group ref={source}>{children}</group>
      {projection.body ? createPortal(colliders, projection.body) : colliders}
    </group>
  );
}
