import {
  PerspectiveCamera,
  Vector3,
  type Camera,
  type Object3D,
  type ShaderMaterial,
} from "three";
import type { XriftClassicShader } from "./classic-shader-contract.js";

/** Default world radius for unit-sphere infinite sky meshes. */
export const XRIFT_INFINITE_SKY_RADIUS = 100;

export type XriftSkyboxProjection = "infinite" | "box" | "dome";

export type XriftSkyboxDrivenUniformSettings = {
  projection: XriftSkyboxProjection;
  center: readonly [number, number, number];
  rotationDegrees: number;
  exposure: number;
};

/**
 * Centers an infinite sky mesh on the camera's world position.
 *
 * Copying `camera.position` directly fails whenever the camera sits inside a
 * player rig (local position stays near the origin) or the sky mesh sits under
 * an offset World group: once the camera leaves the BackSide sphere, the sky
 * is culled away.
 */
export function syncInfiniteSkyMeshPosition(
  mesh: Object3D,
  camera: Camera,
  cameraWorldPosition: Vector3,
  localPosition: Vector3,
): void {
  camera.getWorldPosition(cameraWorldPosition);
  if (!mesh.parent) {
    mesh.position.copy(cameraWorldPosition);
    return;
  }
  mesh.parent.updateWorldMatrix(true, false);
  mesh.parent.worldToLocal(localPosition.copy(cameraWorldPosition));
  mesh.position.copy(localPosition);
}

/**
 * Keeps a unit-radius infinite sky sphere inside the camera's frustum range
 * and compensates for non-unit scaling on an enclosing World group.
 */
export function fitInfiniteSkyMeshScale(
  mesh: Object3D,
  camera: Camera,
  parentScale: Vector3,
  desiredWorldRadius = XRIFT_INFINITE_SKY_RADIUS,
  geometryRadius = 1,
): void {
  let worldRadius = desiredWorldRadius;
  if (
    camera instanceof PerspectiveCamera &&
    Number.isFinite(camera.far) &&
    camera.far > 0
  ) {
    const nearFloor =
      Number.isFinite(camera.near) && camera.near > 0 ? camera.near * 2 : 0.2;
    const farCeiling = camera.far * 0.9;
    worldRadius = Math.min(
      desiredWorldRadius,
      Math.min(farCeiling, Math.max(nearFloor, camera.far * 0.5)),
    );
  }
  let divisor = geometryRadius > 0 ? geometryRadius : 1;
  if (mesh.parent) {
    mesh.parent.getWorldScale(parentScale);
    const maxAxis = Math.max(
      Math.abs(parentScale.x),
      Math.abs(parentScale.y),
      Math.abs(parentScale.z),
    );
    if (Number.isFinite(maxAxis) && maxAxis > 0.0001) {
      divisor *= maxAxis;
    }
  }
  mesh.scale.setScalar(worldRadius / divisor);
}

/**
 * Applies the shared Scene Settings sky framing uniforms (`uCenter`,
 * `uRotation`, `uExposure`) to a Sky Shader material when declared.
 */
export function applySkyShaderDrivenUniforms(
  material: ShaderMaterial,
  skybox: XriftSkyboxDrivenUniformSettings,
): void {
  const center =
    skybox.projection === "infinite" ? ([0, 0, 0] as const) : skybox.center;
  const centerUniform = material.uniforms.uCenter;
  if (centerUniform) {
    if (centerUniform.value instanceof Vector3) {
      centerUniform.value.set(center[0], center[1], center[2]);
    } else {
      centerUniform.value = new Vector3(center[0], center[1], center[2]);
    }
  }
  const rotationUniform = material.uniforms.uRotation;
  if (rotationUniform) {
    rotationUniform.value = (skybox.rotationDegrees * Math.PI) / 180;
  }
  const exposureUniform = material.uniforms.uExposure;
  if (exposureUniform) {
    exposureUniform.value = skybox.exposure;
  }
}

/** Runtime manifest guard for a Material Asset usable as a Sky Shader. */
export function isRenderableClassicSkyShader(
  value: unknown,
): value is XriftClassicShader {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    candidate.kind === "classic-r3f" &&
    typeof candidate.vertexShader === "string" &&
    typeof candidate.fragmentShader === "string" &&
    typeof candidate.uniforms === "object" &&
    candidate.uniforms !== null &&
    !Array.isArray(candidate.uniforms)
  );
}
