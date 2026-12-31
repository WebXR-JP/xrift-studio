import assert from "node:assert/strict";
import test from "node:test";
import { Group, Object3D, PerspectiveCamera, Vector3 } from "three";
import { syncInfiniteSky } from "../packages/xrift-studio-runtime/src/infinite-sky.ts";

test("カメラと空の親が異なり、回転と非均一スケールが重なっても球の中心と半径を保つ", () => {
  const outer = new Group();
  outer.scale.set(100, 1, 0.5);
  outer.position.set(23, -8, 9);
  const inner = new Group();
  inner.rotation.set(0.3, 0.6, 0.25);
  outer.add(inner);
  const sky = new Object3D();
  inner.add(sky);
  const rig = new Group();
  const camera = new PerspectiveCamera(60, 1, 0.1, 2000);
  camera.position.set(0, 1.6, 0);
  rig.add(camera);
  for (const radius of [1, 500]) {
    rig.position.x += 170;
    syncInfiniteSky(sky, camera, radius, 100);
    const center = camera.getWorldPosition(new Vector3());
    assert.ok(sky.getWorldPosition(new Vector3()).distanceTo(center) < 1e-8);
    for (const axis of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
      const edge = sky.localToWorld(new Vector3(...axis).multiplyScalar(radius));
      assert.ok(edge.distanceTo(center.clone().addScaledVector(new Vector3(...axis), 100)) < 1e-8);
    }
  }
});

test("near が通常の半径を超える場合も、狭い描画範囲でも正面の空がクリップされない", () => {
  for (const [near, far] of [[110, 500], [0.1, 0.18], [2, 2.01], [1, 50]]) {
    const camera = new PerspectiveCamera(60, 1, near, far);
    const sky = new Object3D();
    syncInfiniteSky(sky, camera);
    const z = sky.localToWorld(new Vector3(0, 0, -1)).project(camera).z;
    assert.ok(z > -1 && z < 1, String({ near, far, z }));
  }
});
