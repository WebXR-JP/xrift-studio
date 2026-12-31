import {
  Vector3,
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
