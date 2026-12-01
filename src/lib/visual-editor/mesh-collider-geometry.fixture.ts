import { bakeXriftColliderGeometry, collectXriftMeshColliderShapes, findXriftColliderBody, observeXriftColliderChildren } from "../../../packages/xrift-studio-runtime/src/mesh-collider-geometry.js";
import { Box3, BufferGeometry, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Sphere, Vector3, type Object3D } from "three";

/** Pure buffer/accessor and child-event contract tests; not a renderer simulation. */
export function runMeshColliderGeometryFixtureAssertions() {
  let assertions = 0;
  const assert = (condition: unknown, name: string) => { assertions++; if (!condition) throw new Error(`Mesh collider geometry: ${name}`); };
  const identity = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
  const position = (values: number[], stride = 3, offset = 0) => ({ count: values.length / stride, getX: (i: number) => values[i*stride+offset]!, getY: (i: number) => values[i*stride+offset+1]!, getZ: (i: number) => values[i*stride+offset+2]! });
  const index = (values: number[]) => ({ count: values.length, getX: (i: number) => values[i]! });
  const xyz = [0,0,0, 0,0,2, 2,0,0];
  const raw = [9,0,0,0,8, 9,0,0,2,8, 9,2,0,0,8];
  const snapshot = raw.join();
  const interleaved = bakeXriftColliderGeometry(position(raw, 5, 1), index([0,1,2]), identity)!;
  assert([...interleaved.vertices].join() === xyz.join(), "interleaved coordinates do not copy stride padding");
  assert(raw.join() === snapshot, "cached model buffer remains unchanged");
  const transformed = bakeXriftColliderGeometry(position(xyz), null, [2,0,0,0, 0,3,0,0, 0,0,4,0, 10,5,-7,1])!;
  assert([...transformed.vertices].join() === [10,5,-7,10,5,1,14,5,-7].join(), "translate and nonuniform scale applied exactly once");
  const rotated = bakeXriftColliderGeometry(position(xyz), null, [0,1,0,0, -1,0,0,0, 0,0,1,0, 0,0,0,1])!;
  assert([...rotated.vertices].join() === [0,0,0,0,0,2,0,2,0].join(), "nested rotation baked in coordinates");
  const mirrored = bakeXriftColliderGeometry(position(xyz), index([0,1,2]), [-1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1], true)!;
  assert([...mirrored.indices].join() === "0,2,1" && mirrored.vertices[6] === -2, "negative scale reverses winding without losing mirrored vertices");
  const nonindexed = bakeXriftColliderGeometry(position([...xyz, ...xyz]), null, identity)!;
  assert(nonindexed.indices.length === 6, "nonindexed triangles receive Uint32 indices");
  assert(bakeXriftColliderGeometry(position([0,0,0,1,0,0]), null, identity) === null, "no phantom shape from fewer than 3 vertices");
  assert(bakeXriftColliderGeometry(position([0,0,0,1,0,0,2,0,0]), null, identity) === null, "degenerate triangles omitted");
  const rejects = (callback: () => unknown, name: string) => { let failed = false; try { callback(); } catch { failed = true; } assert(failed, name); };
  rejects(() => bakeXriftColliderGeometry(position([NaN,0,0,0,0,1,1,0,0]), null, identity), "reject nonfinite source vertex");
  rejects(() => bakeXriftColliderGeometry(position(xyz), index([0,1,100]), identity), "reject out-of-bounds index");
  rejects(() => bakeXriftColliderGeometry(position(xyz), index([0,1,1.5]), identity), "reject fractional index");
  rejects(() => bakeXriftColliderGeometry(position(xyz), index([0,1]), identity), "reject incomplete triangle");
  rejects(() => bakeXriftColliderGeometry(position(xyz), null, [...identity.slice(0,15), NaN]), "reject invalid transform");
  const many = new Array<number>(65_538*3).fill(0); many[65_536*3+2] = 1; many[65_537*3] = 1;
  const big = bakeXriftColliderGeometry(position(many), index([0,65_536,65_537]), identity)!;
  assert(big.indices[2] === 65_537, "large glTF vertex indices are not truncated to Uint16");

  // A coordinate that is zero in the model leaves a rotated transform chain as
  // about 1e-32. Rapier 0.19 stops the whole world on three triangles whose
  // centres differ by that little, so the noise is written as the zero it is.
  const noisy = bakeXriftColliderGeometry(position([0,1.3e-32,0, 0,-1.1e-32,2, 2,1.2e-32,0]), null, identity)!;
  assert([1, 4, 7].every((at) => Object.is(noisy.vertices[at], 0)), "transform noise on a flat mesh is written as positive zero");
  assert([...noisy.vertices].join() === xyz.join(), "transform noise is removed without moving real coordinates");
  const tilted = bakeXriftColliderGeometry(position(xyz), null, [1,1.2e-16,0,0, 0,1,0,0, 0,-1.1e-16,1,0, 0,0,0,1])!;
  assert([...tilted.vertices].join() === xyz.join(), "rounding error in the transform does not tilt a flat mesh");
  const detailed = bakeXriftColliderGeometry(position([0,0,0, 0,1e-6,2, 2,0,0]), null, identity)!;
  assert(detailed.vertices[4] === Math.fround(1e-6), "a micrometre of real height on a metre-sized mesh is kept");
  const distant = bakeXriftColliderGeometry(position(xyz), null, [1,0,0,0, 0,1,0,0, 0,0,1,0, 1000,1e-7,-1000,1])!;
  assert(distant.vertices[1] === 0 && distant.vertices[0] === 1000, "an offset below the float resolution of the mesh's own coordinates is written as zero");
  assert(bakeXriftColliderGeometry(position([0,0,0, 0,0,1e-20, 1e-20,0,0]), null, identity, false, 1e-6) === null, "a mesh its body would shrink below what Rapier can separate makes no shape");
  assert(bakeXriftColliderGeometry(position([0,0,0, 0,0,1e-20, 1e-20,0,0]), null, identity) !== null, "the same mesh on an unscaled body is still a shape");
  for (const scale of [0, -1, NaN, Infinity]) {
    assert([...bakeXriftColliderGeometry(position(xyz), null, identity, false, scale)!.vertices].join() === xyz.join(), `an unusable body scale (${scale}) is read as 1`);
  }

  // A terrain's grass is a render-only InstancedMesh inside the ground Mesh.
  // Without its exclusion marker the collector makes one Rapier collider for
  // every blade, even though the ground needs just one trimesh.
  const terrainRoot = new Group();
  const groundGeometry = new PlaneGeometry(100, 100, 112, 112); // 113 x 113 height samples
  const ground = new Mesh(groundGeometry, new MeshBasicMaterial());
  terrainRoot.add(ground);
  const bladeGeometry = new PlaneGeometry(0.1, 0.3);
  const grass = new InstancedMesh(bladeGeometry, new MeshBasicMaterial(), 64);
  const instanceMatrix = new Matrix4();
  for (let blade = 0; blade < grass.count; blade += 1) {
    grass.setMatrixAt(blade, instanceMatrix.makeTranslation(blade % 8, 0, Math.floor(blade / 8)));
  }
  ground.add(grass);
  assert(collectXriftMeshColliderShapes(terrainRoot).length === 65, "without exclusion, each grass instance becomes a collider");
  grass.userData.xriftColliderExclude = true;
  const terrainShapes = collectXriftMeshColliderShapes(terrainRoot);
  assert(terrainShapes.length === 1, "grass instances are excluded from the terrain collider");
  assert(terrainShapes[0]!.geometry.indices.length === 112 * 112 * 6, "ground triangles remain in the terrain collider");
  groundGeometry.dispose();
  bladeGeometry.dispose();
  (ground.material as MeshBasicMaterial).dispose();
  (grass.material as MeshBasicMaterial).dispose();

  // The placement that stopped a published world: a quad drawn with a front
  // and a back face, on a body turned half a circle the way the rotate gizmo
  // writes it. sin(π) is 1.2e-16 in floating point, and the product of two
  // such factors lands on the quad's flat coordinate.
  const turned = new Group();
  turned.userData.xriftRigidBodyBoundary = true;
  turned.position.set(11.519485966697257, 0.01651567275495136, -8.76330241519636);
  turned.rotation.set(-Math.PI, 1.2246467991473532e-16, -Math.PI);
  turned.scale.setScalar(1.9999999999999998);
  const turnedSource = new Group();
  turned.add(turnedSource);
  const slatGeometry = new BufferGeometry();
  slatGeometry.setAttribute("position", new Float32BufferAttribute([-1,0,-1, 1,0,-1, 1,0,1, -1,0,1], 3));
  slatGeometry.setIndex([0,1,2, 0,2,3, 0,2,1, 0,3,2]);
  const slat = new Mesh(slatGeometry, new MeshBasicMaterial());
  turnedSource.add(slat);
  const flatAfter = (label: string) => {
    const [shape] = collectXriftMeshColliderShapes(turnedSource, turned);
    const heights = [...shape!.geometry.vertices].filter((_, at) => at % 3 === 1);
    assert(heights.every((height) => Object.is(height, 0)), `${label}: the flat coordinate reaches Rapier as exact zero`);
    assert([...shape!.geometry.vertices].every((value) => value === 0 || Math.abs(Math.abs(value) - 1) < 1e-6), `${label}: the quad keeps its corners`);
    assert(shape!.geometry.indices.length === 12, `${label}: both faces are kept`);
  };
  flatAfter("as placed");
  // react-three-rapier writes the body's pose back from the physics world each
  // frame; the next registration reads that rounded pose.
  turned.updateMatrixWorld(true);
  turned.matrixWorld.decompose(turned.position, turned.quaternion, turned.scale);
  flatAfter("after the pose is written back");
  // The hull question is asked with the vertices react-three-rapier will
  // register, so each shape carries the scale it multiplies them by.
  const [turnedShape] = collectXriftMeshColliderShapes(turnedSource, turned);
  assert(turnedShape!.scale.every((value) => Math.abs(value - 2) < 1e-9), "a shape carries its body's world scale");
  turned.scale.set(-2, 3, 0.5);
  const [mirroredShape] = collectXriftMeshColliderShapes(turnedSource, turned);
  assert(mirroredShape!.scale.map((value) => Math.round(value * 1000) / 1000).join() === "-2,3,0.5", "a mirrored body's scale keeps its sign and each axis, as Object3D.getWorldScale reports it");
  turned.scale.setScalar(2);

  // Text keeps its own bounds and reports a radius of -1 until it has been laid out.
  class SelfMeasuredGeometry extends BufferGeometry {
    override computeBoundingBox() {}
    override computeBoundingSphere() {}
  }
  const unmeasured = new SelfMeasuredGeometry();
  unmeasured.setAttribute("position", new Float32BufferAttribute(xyz, 3));
  unmeasured.boundingBox = new Box3();
  unmeasured.boundingSphere = new Sphere();
  const unmeasuredRoot = new Group();
  unmeasuredRoot.add(new Mesh(unmeasured, new MeshBasicMaterial()));
  const [unmeasuredShape] = collectXriftMeshColliderShapes(unmeasuredRoot);
  assert(unmeasuredShape!.radius === 0 && unmeasuredShape!.halfExtents.join() === "0,0,0", "bounds that are not measured yet give a ball and box of no size, not a negative one");
  // A box, ball or pose that is not a number is accepted by Rapier and stops
  // the world's physics step a few frames later.
  class BrokenBoundsGeometry extends BufferGeometry {
    override computeBoundingBox() { this.boundingBox = new Box3(new Vector3(NaN, 0, 0), new Vector3(1, 1, 1)); }
  }
  const broken = new BrokenBoundsGeometry();
  broken.setAttribute("position", new Float32BufferAttribute(xyz, 3));
  const brokenRoot = new Group();
  brokenRoot.add(new Mesh(broken, new MeshBasicMaterial()));
  rejects(() => collectXriftMeshColliderShapes(brokenRoot), "reject a shape whose bounds are not numbers");
  for (const geometry of [slatGeometry, unmeasured, broken]) geometry.dispose();

  // Deliberately only the Object3D event protocol is represented here. No fake
  // physics or WebGL is used to claim an end-to-end result.
  class Events {
    userData: Record<string, unknown> = {};
    children: Events[] = [];
    parent: Events | null = null;
    listeners = new Map<string, Set<(event: { child: Events }) => void>>();
    addEventListener(type: string, fn: (event: { child: Events }) => void) { if (!this.listeners.has(type)) this.listeners.set(type, new Set()); this.listeners.get(type)!.add(fn); }
    removeEventListener(type: string, fn: (event: { child: Events }) => void) { this.listeners.get(type)?.delete(fn); }
    add(child: Events) { child.parent = this; this.children.push(child); for (const fn of this.listeners.get("childadded") ?? []) fn({ child }); }
    remove(child: Events) { child.parent = null; this.children = this.children.filter((item) => item !== child); for (const fn of this.listeners.get("childremoved") ?? []) fn({ child }); }
  }
  const root = new Events(), model = new Events(); let changes = 0;
  const stop = observeXriftColliderChildren(root as unknown as Object3D, () => { changes++; });
  root.add(model); assert(changes === 1, "late-loaded model schedules generation");
  const mesh = new Events(); model.add(mesh); assert(changes === 2, "late subtree is observed recursively");
  model.remove(mesh); assert(changes === 3, "replacement/removal rebuilds shape");
  mesh.add(new Events()); assert(changes === 3, "removed subtree listeners cleaned up");
  const body = new Events(); body.userData.xriftRigidBodyBoundary = true;
  root.add(body); const afterBody = changes; body.add(new Events());
  assert(changes === afterBody, "nested independent body is not recursively observed");
  const placeholder = new Events(); placeholder.userData.xriftColliderExclude = true;
  root.add(placeholder); const afterPlaceholder = changes; placeholder.add(new Events());
  assert(changes === afterPlaceholder, "loading placeholders and render-only copies are excluded");
  const bodyChild = new Events(); body.add(bodyChild);
  assert(findXriftColliderBody(bodyChild as unknown as Object3D) === (body as unknown as Object3D), "shape portal uses nearest rigid-body coordinates");
  assert(findXriftColliderBody(root as unknown as Object3D) === null, "unowned source has no invented body");
  stop(); root.add(new Events()); model.add(new Events()); assert(changes === afterPlaceholder, "unmount detaches all listeners");
  stop(); assert([...root.listeners.values()].every((entries) => entries.size === 0), "cleanup is idempotent");
  return { assertions };
}
