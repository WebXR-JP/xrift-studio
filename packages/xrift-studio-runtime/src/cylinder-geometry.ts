export type XriftCylinderGeometryOptions = {
  /** Radius of the cylinder at the top. Default is 0.5. */
  radiusTop?: number;
  /** Radius of the cylinder at the bottom. Default is 0.5. */
  radiusBottom?: number;
  /** Height of the cylinder. Default is 1. */
  height?: number;
  /** Number of segmented faces around the circumference. Default is 32. */
  radialSegments?: number;
  /** Number of rows of faces along the height. Default is 1. */
  heightSegments?: number;
  /** Whether the base of the cylinder is open or capped. Default is false. */
  openEnded?: boolean;
  /** Start angle for first segment, in radians. Default is 0. */
  thetaStart?: number;
  /** Central angle of the circular sector, in radians. Default is Math.PI * 2. */
  thetaLength?: number;
};

export type ResolvedXriftCylinderGeometryOptions = {
  radiusTop: number;
  radiusBottom: number;
  height: number;
  radialSegments: number;
  heightSegments: number;
  openEnded: boolean;
  thetaStart: number;
  thetaLength: number;
};

export type XriftCylinderGeometryArgs = [
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments: number,
  heightSegments: number,
  openEnded: boolean,
  thetaStart: number,
  thetaLength: number,
];

export const XRIFT_CYLINDER_RADIUS_MIN = 0;
export const XRIFT_CYLINDER_RADIUS_MAX = 1000;
export const XRIFT_CYLINDER_HEIGHT_MIN = 0.001;
export const XRIFT_CYLINDER_HEIGHT_MAX = 1000;
export const XRIFT_CYLINDER_RADIAL_SEGMENTS_MIN = 3;
export const XRIFT_CYLINDER_RADIAL_SEGMENTS_MAX = 256;
export const XRIFT_CYLINDER_HEIGHT_SEGMENTS_MIN = 1;
export const XRIFT_CYLINDER_HEIGHT_SEGMENTS_MAX = 128;
export const XRIFT_CYLINDER_THETA_LENGTH_MIN = 1e-3;
export const XRIFT_CYLINDER_THETA_LENGTH_MAX = Math.PI * 2;

export const DEFAULT_XRIFT_CYLINDER_GEOMETRY: ResolvedXriftCylinderGeometryOptions = {
  radiusTop: 0.5,
  radiusBottom: 0.5,
  height: 1,
  radialSegments: 32,
  heightSegments: 1,
  openEnded: false,
  thetaStart: 0,
  thetaLength: Math.PI * 2,
};

const EPSILON = 1e-6;

function isNearlyEqual(a: number, b: number): boolean {
  return Math.abs(a - b) <= EPSILON;
}

export function validateXriftCylinderGeometryOptions(value: unknown): string | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return "Cylinderの形状設定はオブジェクトで指定してください";
  }
  const candidate = value as Record<string, unknown>;
  const radiusTop =
    candidate.radiusTop === undefined
      ? DEFAULT_XRIFT_CYLINDER_GEOMETRY.radiusTop
      : candidate.radiusTop;
  const radiusBottom =
    candidate.radiusBottom === undefined
      ? DEFAULT_XRIFT_CYLINDER_GEOMETRY.radiusBottom
      : candidate.radiusBottom;
  if (
    typeof radiusTop !== "number" ||
    !Number.isFinite(radiusTop) ||
    radiusTop < XRIFT_CYLINDER_RADIUS_MIN ||
    radiusTop > XRIFT_CYLINDER_RADIUS_MAX
  ) {
    return `radiusTopは${XRIFT_CYLINDER_RADIUS_MIN}以上${XRIFT_CYLINDER_RADIUS_MAX}以下の数値で指定してください`;
  }
  if (
    typeof radiusBottom !== "number" ||
    !Number.isFinite(radiusBottom) ||
    radiusBottom < XRIFT_CYLINDER_RADIUS_MIN ||
    radiusBottom > XRIFT_CYLINDER_RADIUS_MAX
  ) {
    return `radiusBottomは${XRIFT_CYLINDER_RADIUS_MIN}以上${XRIFT_CYLINDER_RADIUS_MAX}以下の数値で指定してください`;
  }
  if (radiusTop <= 0 && radiusBottom <= 0) {
    return "radiusTopとradiusBottomのどちらかは0より大きい値にしてください";
  }
  if (candidate.height !== undefined) {
    if (
      typeof candidate.height !== "number" ||
      !Number.isFinite(candidate.height) ||
      candidate.height < XRIFT_CYLINDER_HEIGHT_MIN ||
      candidate.height > XRIFT_CYLINDER_HEIGHT_MAX
    ) {
      return `heightは${XRIFT_CYLINDER_HEIGHT_MIN}以上${XRIFT_CYLINDER_HEIGHT_MAX}以下の数値で指定してください`;
    }
  }
  if (candidate.radialSegments !== undefined) {
    if (
      typeof candidate.radialSegments !== "number" ||
      !Number.isInteger(candidate.radialSegments) ||
      candidate.radialSegments < XRIFT_CYLINDER_RADIAL_SEGMENTS_MIN ||
      candidate.radialSegments > XRIFT_CYLINDER_RADIAL_SEGMENTS_MAX
    ) {
      return `radialSegmentsは${XRIFT_CYLINDER_RADIAL_SEGMENTS_MIN}以上${XRIFT_CYLINDER_RADIAL_SEGMENTS_MAX}以下の整数で指定してください`;
    }
  }
  if (candidate.heightSegments !== undefined) {
    if (
      typeof candidate.heightSegments !== "number" ||
      !Number.isInteger(candidate.heightSegments) ||
      candidate.heightSegments < XRIFT_CYLINDER_HEIGHT_SEGMENTS_MIN ||
      candidate.heightSegments > XRIFT_CYLINDER_HEIGHT_SEGMENTS_MAX
    ) {
      return `heightSegmentsは${XRIFT_CYLINDER_HEIGHT_SEGMENTS_MIN}以上${XRIFT_CYLINDER_HEIGHT_SEGMENTS_MAX}以下の整数で指定してください`;
    }
  }
  if (candidate.openEnded !== undefined && typeof candidate.openEnded !== "boolean") {
    return "openEndedは真偽値で指定してください";
  }
  if (candidate.thetaStart !== undefined) {
    if (typeof candidate.thetaStart !== "number" || !Number.isFinite(candidate.thetaStart)) {
      return "thetaStartは有限な数値で指定してください";
    }
  }
  if (candidate.thetaLength !== undefined) {
    if (
      typeof candidate.thetaLength !== "number" ||
      !Number.isFinite(candidate.thetaLength) ||
      candidate.thetaLength < XRIFT_CYLINDER_THETA_LENGTH_MIN ||
      candidate.thetaLength > XRIFT_CYLINDER_THETA_LENGTH_MAX + EPSILON
    ) {
      return "thetaLengthは0より大きく2π以下の数値で指定してください";
    }
  }
  return null;
}

export function isXriftCylinderGeometryOptions(
  value: unknown,
): value is XriftCylinderGeometryOptions {
  return validateXriftCylinderGeometryOptions(value) === null;
}

export function resolveXriftCylinderGeometryOptions(
  options?: XriftCylinderGeometryOptions,
): ResolvedXriftCylinderGeometryOptions {
  if (!options) return { ...DEFAULT_XRIFT_CYLINDER_GEOMETRY };
  const radiusTop =
    typeof options.radiusTop === "number" && Number.isFinite(options.radiusTop)
      ? Math.min(Math.max(options.radiusTop, XRIFT_CYLINDER_RADIUS_MIN), XRIFT_CYLINDER_RADIUS_MAX)
      : DEFAULT_XRIFT_CYLINDER_GEOMETRY.radiusTop;
  const radiusBottom =
    typeof options.radiusBottom === "number" && Number.isFinite(options.radiusBottom)
      ? Math.min(Math.max(options.radiusBottom, XRIFT_CYLINDER_RADIUS_MIN), XRIFT_CYLINDER_RADIUS_MAX)
      : DEFAULT_XRIFT_CYLINDER_GEOMETRY.radiusBottom;
  const safeRadiusTop =
    radiusTop <= 0 && radiusBottom <= 0
      ? DEFAULT_XRIFT_CYLINDER_GEOMETRY.radiusTop
      : radiusTop;
  const safeRadiusBottom =
    radiusTop <= 0 && radiusBottom <= 0
      ? DEFAULT_XRIFT_CYLINDER_GEOMETRY.radiusBottom
      : radiusBottom;
  const height =
    typeof options.height === "number" && Number.isFinite(options.height)
      ? Math.min(Math.max(options.height, XRIFT_CYLINDER_HEIGHT_MIN), XRIFT_CYLINDER_HEIGHT_MAX)
      : DEFAULT_XRIFT_CYLINDER_GEOMETRY.height;
  const radialSegments =
    typeof options.radialSegments === "number" && Number.isFinite(options.radialSegments)
      ? Math.min(
          Math.max(Math.round(options.radialSegments), XRIFT_CYLINDER_RADIAL_SEGMENTS_MIN),
          XRIFT_CYLINDER_RADIAL_SEGMENTS_MAX,
        )
      : DEFAULT_XRIFT_CYLINDER_GEOMETRY.radialSegments;
  const heightSegments =
    typeof options.heightSegments === "number" && Number.isFinite(options.heightSegments)
      ? Math.min(
          Math.max(Math.round(options.heightSegments), XRIFT_CYLINDER_HEIGHT_SEGMENTS_MIN),
          XRIFT_CYLINDER_HEIGHT_SEGMENTS_MAX,
        )
      : DEFAULT_XRIFT_CYLINDER_GEOMETRY.heightSegments;
  const openEnded =
    typeof options.openEnded === "boolean"
      ? options.openEnded
      : DEFAULT_XRIFT_CYLINDER_GEOMETRY.openEnded;
  const thetaStart =
    typeof options.thetaStart === "number" && Number.isFinite(options.thetaStart)
      ? options.thetaStart
      : DEFAULT_XRIFT_CYLINDER_GEOMETRY.thetaStart;
  const thetaLength =
    typeof options.thetaLength === "number" && Number.isFinite(options.thetaLength)
      ? Math.min(
          Math.max(options.thetaLength, XRIFT_CYLINDER_THETA_LENGTH_MIN),
          XRIFT_CYLINDER_THETA_LENGTH_MAX,
        )
      : DEFAULT_XRIFT_CYLINDER_GEOMETRY.thetaLength;
  return {
    radiusTop: safeRadiusTop,
    radiusBottom: safeRadiusBottom,
    height,
    radialSegments,
    heightSegments,
    openEnded,
    thetaStart,
    thetaLength,
  };
}

/** Strips default values so scenes stay free of inert keys when all settings match defaults. */
export function normalizeXriftCylinderGeometryOptions(
  options?: XriftCylinderGeometryOptions,
): XriftCylinderGeometryOptions | undefined {
  if (!options) return undefined;
  const resolved = resolveXriftCylinderGeometryOptions(options);
  const normalized: XriftCylinderGeometryOptions = {};
  if (!isNearlyEqual(resolved.radiusTop, DEFAULT_XRIFT_CYLINDER_GEOMETRY.radiusTop)) {
    normalized.radiusTop = resolved.radiusTop;
  }
  if (!isNearlyEqual(resolved.radiusBottom, DEFAULT_XRIFT_CYLINDER_GEOMETRY.radiusBottom)) {
    normalized.radiusBottom = resolved.radiusBottom;
  }
  if (!isNearlyEqual(resolved.height, DEFAULT_XRIFT_CYLINDER_GEOMETRY.height)) {
    normalized.height = resolved.height;
  }
  if (resolved.radialSegments !== DEFAULT_XRIFT_CYLINDER_GEOMETRY.radialSegments) {
    normalized.radialSegments = resolved.radialSegments;
  }
  if (resolved.heightSegments !== DEFAULT_XRIFT_CYLINDER_GEOMETRY.heightSegments) {
    normalized.heightSegments = resolved.heightSegments;
  }
  if (resolved.openEnded !== DEFAULT_XRIFT_CYLINDER_GEOMETRY.openEnded) {
    normalized.openEnded = resolved.openEnded;
  }
  if (!isNearlyEqual(resolved.thetaStart, DEFAULT_XRIFT_CYLINDER_GEOMETRY.thetaStart)) {
    normalized.thetaStart = resolved.thetaStart;
  }
  if (!isNearlyEqual(resolved.thetaLength, DEFAULT_XRIFT_CYLINDER_GEOMETRY.thetaLength)) {
    normalized.thetaLength = resolved.thetaLength;
  }
  return Object.keys(normalized).length > 0 ? normalized : undefined;
}

export function resolveXriftCylinderGeometryArgs(
  options?: XriftCylinderGeometryOptions,
): XriftCylinderGeometryArgs {
  const resolved = resolveXriftCylinderGeometryOptions(options);
  return [
    resolved.radiusTop,
    resolved.radiusBottom,
    resolved.height,
    resolved.radialSegments,
    resolved.heightSegments,
    resolved.openEnded,
    resolved.thetaStart,
    resolved.thetaLength,
  ];
}
