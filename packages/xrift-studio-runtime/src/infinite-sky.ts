// Also embedded in generated worlds. Keep this module self-contained.
export function syncInfiniteSky(
  mesh: import("three").Object3D,
  camera: import("three").Camera,
  geometryRadius = 1,
  desiredRadius = 100,
): void {
  const { near, far } = camera as import("three").PerspectiveCamera;
  let radius = desiredRadius;
  if (Number.isFinite(near) && near > 0 && far > near) {
    const span = far - near;
    const upper = Number.isFinite(far) ? far - span * 0.05 : Infinity;
    // Give oblique rays room at the near plane, even for distant cameras.
    radius = Math.min(upper, Math.max(near * 2, Math.min(desiredRadius, far * 0.5)));
  }
  camera.getWorldPosition(mesh.position);
  mesh.scale.setScalar(radius / geometryRadius);
  mesh.matrixAutoUpdate = false;
  if (mesh.parent) {
    // Keep the full inverse linear transform, including shear from rotated,
    // non-uniform ancestors. Decomposing it into TRS would distort the sky.
    mesh.parent.worldToLocal(mesh.position);
    mesh.matrix.copy(mesh.parent.matrixWorld).invert().scale(mesh.scale);
  } else {
    mesh.matrix.makeScale(mesh.scale.x, mesh.scale.y, mesh.scale.z);
  }
  mesh.matrix.setPosition(mesh.position);
  mesh.matrixWorldNeedsUpdate = true;
}
