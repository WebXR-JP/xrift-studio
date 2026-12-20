import { useEffect, useMemo, useRef, type FC } from "react";
import { useFrame } from "@react-three/fiber";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Euler,
  Matrix3,
  Matrix4,
  NormalBlending,
  PointsMaterial,
  SRGBColorSpace,
  Vector3,
  type Points,
  type ColorRepresentation,
  type Texture,
} from "three";

export type XriftParticleRange = { min: number; max: number };

export type XriftParticleConfig = {
  maxParticles: number;
  duration: number;
  looping: boolean;
  prewarm: boolean;
  simulationSpace: "local" | "world";
  startDelay: XriftParticleRange;
  startLifetime: XriftParticleRange;
  startSpeed: XriftParticleRange;
  startSize: XriftParticleRange;
  startRotation: XriftParticleRange;
  gravity: [number, number, number];
  emission: {
    rateOverTime: number;
    bursts: Array<{
      time: number;
      count: number;
      cycles: number;
      interval: number;
    }>;
  };
  shape:
    | { type: "point" }
    | { type: "sphere"; radius: number }
    | { type: "cone"; radius: number; angle: number }
    | { type: "box"; size: [number, number, number] };
  colorOverLifetime: {
    start: [number, number, number, number];
    end: [number, number, number, number];
  };
  sizeOverLifetime: XriftParticleRange;
  velocityOverLifetime: {
    linear: [number, number, number];
    orbital: [number, number, number];
  };
  renderer: {
    mode: "billboard" | "stretched-billboard";
    blending: "normal" | "additive";
    sortMode: "none" | "distance" | "youngest" | "oldest";
    materialAssetId?: string;
    textureAssetId?: string;
    castShadow: boolean;
    receiveShadow: boolean;
  };
};

export type XriftParticleRuntimeOverrides = {
  playing?: boolean;
  stopped?: boolean;
  emissionRate?: number;
  speedMultiplier?: number;
  sizeMultiplier?: number;
  color?: string | number;
  opacity?: number;
  /** Owner-local command counter. The bridge converts it to a global revision. */
  restartRevision?: number;
};

export type XriftParticleRuntimeState = XriftParticleRuntimeOverrides & {
  revision: number;
  /**
   * Which Particle Component this bridge belongs to.
   *
   * Empty when the emitter was mounted without one. A trigger aimed at a
   * specific emitter needs it: an Entity can carry two, and the Editor's
   * picker lists them separately.
   */
  componentId: string;
};

export type XriftParticleRuntimeBridge = {
  setOwner(
    owner: object,
    order: number,
    key: string,
    overrides: XriftParticleRuntimeOverrides,
  ): void;
  removeOwner(owner: object): void;
  read(): Readonly<XriftParticleRuntimeState>;
};

export const XRIFT_PARTICLE_RUNTIME_USER_DATA_KEY =
  "xriftParticleRuntime" as const;

/**
 * Owner-ordered runtime overrides shared by Studio Play and generated output.
 * Commands receive a bridge-global revision, so two Script owners can never
 * cancel each other's restart merely because their local counters match.
 */
export function createXriftParticleRuntimeBridge(
  options: { componentId?: string } = {},
): XriftParticleRuntimeBridge {
  const owners = new Map<
    object,
    {
      order: number;
      key: string;
      overrides: XriftParticleRuntimeOverrides;
    }
  >();
  const componentId = options.componentId ?? "";
  let state: XriftParticleRuntimeState = { revision: 0, componentId };
  let restartRevision = 0;

  const recompute = () => {
    const next: XriftParticleRuntimeState = {
      revision: state.revision + 1,
      componentId,
      ...(restartRevision > 0 ? { restartRevision } : {}),
    };
    const ordered = [...owners.values()].sort(
      (left, right) =>
        left.order - right.order || left.key.localeCompare(right.key),
    );
    for (const owner of ordered) {
      const { restartRevision: _ownerCommand, ...overrides } = owner.overrides;
      Object.assign(next, overrides);
    }
    state = next;
  };

  return {
    setOwner(owner, order, key, overrides) {
      const previous = owners.get(owner);
      if (
        overrides.restartRevision !== undefined &&
        overrides.restartRevision !== previous?.overrides.restartRevision
      ) {
        restartRevision += 1;
      }
      owners.set(owner, { order, key, overrides: { ...overrides } });
      recompute();
    },
    removeOwner(owner) {
      if (!owners.delete(owner)) return;
      recompute();
    },
    read: () => state,
  };
}

type ParticleSeed = {
  a: number;
  b: number;
  c: number;
  speed: number;
  size: number;
  rotation: number;
};

export type XriftScriptParticleEmitterProps = {
  /** Particle Component this emitter renders, so a trigger can address it. */
  componentId?: string;
  config: XriftParticleConfig;
  color: ColorRepresentation;
  opacity: number;
  map?: Texture | null;
  /** Editor selection feedback; not part of the authored simulation. */
  displayOpacityScale?: number;
};

export type XriftParticleEmissionPlan = {
  rate: number;
  continuousSlotCount: number;
  burstBirthTimes: readonly number[];
  activeCount: number;
  duration: number;
  looping: boolean;
  prewarm: boolean;
};

/**
 * Builds the bounded emitter pool used by both authored and Script-controlled
 * particles. Continuous slots are recycled for the full authored duration,
 * while burst slots retain their authored timestamps.
 */
export function createXriftParticleEmissionPlan(
  config: XriftParticleConfig,
  emissionRateOverride?: number,
): XriftParticleEmissionPlan {
  const capacity = Math.max(1, Math.min(10_000, config.maxParticles));
  const rate = Math.max(
    0,
    emissionRateOverride ?? config.emission.rateOverTime,
  );
  const maximumLifetime = Math.max(
    0.01,
    config.startLifetime.min,
    config.startLifetime.max,
  );
  const continuousSlotCount =
    rate <= 0
      ? 0
      : Math.min(capacity, Math.max(1, Math.ceil(rate * maximumLifetime)));
  const burstBirthTimes =
    emissionRateOverride === undefined
      ? createBurstBirthTimes(
          config.emission.bursts,
          Math.max(0.01, config.duration),
          capacity - continuousSlotCount,
        )
      : [];
  return {
    rate,
    continuousSlotCount,
    burstBirthTimes,
    activeCount: continuousSlotCount + burstBirthTimes.length,
    duration: Math.max(0.01, config.duration),
    looping: config.looping,
    prewarm: config.prewarm,
  };
}

/**
 * Resolves the current birth represented by one reusable particle slot.
 * Returning null means the slot has not emitted yet.
 */
export function resolveXriftParticleBirthTime(
  plan: XriftParticleEmissionPlan,
  index: number,
  elapsed: number,
  startDelay: number,
): number | null {
  if (index < plan.continuousSlotCount) {
    const firstBirth = index / Math.max(plan.rate, 0.0001) + startDelay;
    const period =
      plan.continuousSlotCount / Math.max(plan.rate, 0.0001);
    const elapsedCycles = Math.floor((elapsed - firstBirth) / period);
    if (elapsedCycles < 0 && !(plan.looping && plan.prewarm)) return null;
    if (plan.looping) {
      return firstBirth + elapsedCycles * period;
    }
    const emissionEnd = startDelay + plan.duration;
    const finalCycle = Math.floor(
      (emissionEnd - 1e-9 - firstBirth) / period,
    );
    if (finalCycle < 0) return null;
    return firstBirth + Math.min(elapsedCycles, finalCycle) * period;
  }

  const burstIndex = index - plan.continuousSlotCount;
  const authoredBirth = plan.burstBirthTimes[burstIndex];
  if (authoredBirth === undefined) return null;
  const firstBirth = authoredBirth + startDelay;
  if (!plan.looping) return firstBirth;
  const elapsedCycles = Math.floor(
    (elapsed - firstBirth) / plan.duration,
  );
  if (elapsedCycles < 0 && !plan.prewarm) return null;
  return firstBirth + elapsedCycles * plan.duration;
}

export type XriftWorldSpaceParticleSlots = {
  bornAt: Float64Array;
  origins: Float32Array;
  velocities: Float32Array;
};

export function createXriftWorldSpaceParticleSlots(
  count: number,
): XriftWorldSpaceParticleSlots {
  const bornAt = new Float64Array(count);
  bornAt.fill(Number.NaN);
  return {
    bornAt,
    origins: new Float32Array(count * 3),
    velocities: new Float32Array(count * 3),
  };
}

/**
 * Captures a particle's world-space origin and initial velocity at spawn time
 * so subsequent emitter movement or rotation does not drag emitted particles.
 */
export function captureXriftWorldSpaceParticleSpawn(
  slots: XriftWorldSpaceParticleSlots,
  index: number,
  bornAt: number,
  localStart: Vector3,
  localVelocity: Vector3,
  emitterMatrixWorld: Matrix4,
  emitterBasis: Matrix3,
  scratch: Vector3,
): void {
  slots.bornAt[index] = bornAt;
  const offset = index * 3;
  scratch.copy(localStart).applyMatrix4(emitterMatrixWorld);
  slots.origins[offset] = scratch.x;
  slots.origins[offset + 1] = scratch.y;
  slots.origins[offset + 2] = scratch.z;
  scratch.copy(localVelocity).applyMatrix3(emitterBasis);
  slots.velocities[offset] = scratch.x;
  slots.velocities[offset + 1] = scratch.y;
  slots.velocities[offset + 2] = scratch.z;
}

/**
 * Evaluates a world-space particle at `age` and maps it back into the current
 * emitter's local coordinates for rendering inside the emitter's `<points>`.
 */
export function evaluateXriftWorldSpaceParticleLocalPosition(
  slots: XriftWorldSpaceParticleSlots,
  index: number,
  age: number,
  gravity: readonly [number, number, number],
  orbital: readonly [number, number, number],
  inverseEmitterMatrixWorld: Matrix4,
  orbitalRotation: Euler,
  target: Vector3,
): Vector3 {
  const offset = index * 3;
  const ox = slots.origins[offset]!;
  const oy = slots.origins[offset + 1]!;
  const oz = slots.origins[offset + 2]!;
  const vx = slots.velocities[offset]!;
  const vy = slots.velocities[offset + 1]!;
  const vz = slots.velocities[offset + 2]!;
  target.set(vx * age, vy * age, vz * age);
  if (orbital[0] !== 0 || orbital[1] !== 0 || orbital[2] !== 0) {
    orbitalRotation.set(orbital[0] * age, orbital[1] * age, orbital[2] * age);
    target.applyEuler(orbitalRotation);
  }
  const halfAgeSq = age * age * 0.5;
  target.set(
    ox + target.x + gravity[0] * halfAgeSq,
    oy + target.y + gravity[1] * halfAgeSq,
    oz + target.z + gravity[2] * halfAgeSq,
  );
  return target.applyMatrix4(inverseEmitterMatrixWorld);
}

/** Evaluates a single particle's rendered size from `startSize` and `sizeOverLifetime`. */
export function evaluateXriftParticleSize(
  config: Pick<XriftParticleConfig, "startSize" | "sizeOverLifetime">,
  sizeSeed: number,
  normalizedAge: number,
): number {
  const startSize = mix(config.startSize.min, config.startSize.max, sizeSeed);
  const lifeScale = mix(
    config.sizeOverLifetime.min,
    config.sizeOverLifetime.max,
    normalizedAge,
  );
  return Math.max(0.001, startSize * lifeScale);
}

/** Evaluates a single particle's initial sprite rotation angle in radians. */
export function evaluateXriftParticleRotation(
  config: Pick<XriftParticleConfig, "startRotation">,
  rotationSeed: number,
): number {
  return mix(config.startRotation.min, config.startRotation.max, rotationSeed);
}

export type XriftParticleSortEntry = {
  x: number;
  y: number;
  z: number;
  r: number;
  g: number;
  b: number;
  a: number;
  size: number;
  rotation: number;
  key: number;
};

/**
 * Sorts active particles into painter's order for `distance`, `youngest`, or
 * `oldest` sort modes. Later entries draw on top of earlier entries.
 */
export function sortXriftParticleEntries(
  entries: XriftParticleSortEntry[],
  sortMode: XriftParticleConfig["renderer"]["sortMode"],
): void {
  if (sortMode === "distance" || sortMode === "youngest") {
    // Farther particles (larger distance) or older particles (larger age) draw
    // first so nearer / younger particles appear on top.
    entries.sort((left, right) => right.key - left.key);
  } else if (sortMode === "oldest") {
    entries.sort((left, right) => left.key - right.key);
  }
}

/**
 * One particle implementation for Studio Play and generated World / Item.
 * Script controls are discovered through the stable userData bridge.
 */
export const XriftScriptParticleEmitter: FC<
  XriftScriptParticleEmitterProps
> = ({
  componentId,
  config,
  color,
  opacity,
  map,
  displayOpacityScale = 1,
}) => {
  const count = Math.max(1, Math.min(10_000, config.maxParticles));
  const authoredEmissionPlan = useMemo(
    () => createXriftParticleEmissionPlan(config),
    [config],
  );
  const pointsRef = useRef<Points>(null);
  const elapsedRef = useRef(0);
  const restartRevisionRef = useRef(0);
  const runtimeBridge = useMemo(
    () => createXriftParticleRuntimeBridge({ componentId: componentId ?? "" }),
    [componentId],
  );
  const runtimeUserData = useMemo(
    () => ({ [XRIFT_PARTICLE_RUNTIME_USER_DATA_KEY]: runtimeBridge }),
    [runtimeBridge],
  );
  const geometry = useMemo(() => createGeometry(count), [count]);
  const material = useMemo(() => {
    const next = new PointsMaterial({
      color,
      map: map ?? null,
      size: 1,
      sizeAttenuation: true,
      transparent: true,
      opacity: clampUnit(opacity) * clampUnit(displayOpacityScale),
      vertexColors: true,
      alphaTest: map ? 0.01 : 0,
      depthWrite: config.renderer.blending !== "additive",
      blending:
        config.renderer.blending === "additive"
          ? AdditiveBlending
          : NormalBlending,
    });
    next.customProgramCacheKey = () => "xrift-particle-points-v1";
    next.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          "uniform float size;",
          "attribute float aParticleSize;\nattribute float aParticleRotation;\nvarying float vParticleRotation;\nuniform float size;",
        )
        .replace(
          "gl_PointSize = size;",
          "gl_PointSize = size * aParticleSize;\nvParticleRotation = aParticleRotation;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "uniform vec3 diffuse;",
          "varying float vParticleRotation;\nuniform vec3 diffuse;",
        )
        .replace(
          "#include <map_particle_fragment>",
          `#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
\t#if defined( USE_POINTS_UV )
\t\tvec2 uv = vUv;
\t#else
\t\tvec2 centeredPointCoord = vec2( gl_PointCoord.x, 1.0 - gl_PointCoord.y ) - vec2( 0.5 );
\t\tfloat cosRot = cos( vParticleRotation );
\t\tfloat sinRot = sin( vParticleRotation );
\t\tvec2 rotatedPointCoord = vec2(
\t\t\tcenteredPointCoord.x * cosRot - centeredPointCoord.y * sinRot,
\t\t\tcenteredPointCoord.x * sinRot + centeredPointCoord.y * cosRot
\t\t) + vec2( 0.5 );
\t\tvec2 uv = ( uvTransform * vec3( rotatedPointCoord, 1.0 ) ).xy;
\t#endif
#endif
#ifdef USE_MAP
\tdiffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
\tdiffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`,
        );
    };
    return next;
  }, [color, config, displayOpacityScale, map, opacity]);
  const seeds = useMemo(
    () => Array.from({ length: count }, (_, index) => particleSeed(index)),
    [count],
  );
  const worldSlots = useMemo(
    () => createXriftWorldSpaceParticleSlots(count),
    [count],
  );
  const velocity = useMemo(() => new Vector3(), []);
  const start = useMemo(() => new Vector3(), []);
  const positionValue = useMemo(() => new Vector3(), []);
  const scratchVector = useMemo(() => new Vector3(), []);
  const orbitalRotation = useMemo(() => new Euler(), []);
  const currentColor = useMemo(() => new Color(), []);
  const emitterBasis = useMemo(() => new Matrix3(), []);
  const inverseEmitterMatrixWorld = useMemo(() => new Matrix4(), []);
  const cameraLocalPosition = useMemo(() => new Vector3(), []);
  const sortEntriesRef = useRef<XriftParticleSortEntry[]>([]);

  useEffect(() => {
    elapsedRef.current = 0;
    restartRevisionRef.current = 0;
    worldSlots.bornAt.fill(Number.NaN);
  }, [config, worldSlots]);

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame((state, delta) => {
    const runtime = runtimeBridge.read();
    const restartRevision = runtime.restartRevision ?? 0;
    if (restartRevisionRef.current !== restartRevision) {
      restartRevisionRef.current = restartRevision;
      elapsedRef.current = 0;
      worldSlots.bornAt.fill(Number.NaN);
    }
    material.size = Math.max(0, runtime.sizeMultiplier ?? 1);
    material.color.set(runtime.color ?? color);
    material.opacity =
      clampUnit(opacity) *
      clampUnit(displayOpacityScale) *
      clampUnit(runtime.opacity ?? 1);
    if (runtime.stopped) {
      elapsedRef.current = 0;
      worldSlots.bornAt.fill(Number.NaN);
      if (pointsRef.current) pointsRef.current.visible = false;
      clearGeometry(geometry, count);
      return;
    }
    if (runtime.playing === false) return;

    elapsedRef.current += Math.min(delta, 0.1);
    const elapsed = elapsedRef.current;
    const position = geometry.getAttribute("position") as BufferAttribute;
    const colors = geometry.getAttribute("color") as BufferAttribute;
    const sizes = geometry.getAttribute("aParticleSize") as BufferAttribute;
    const rotations = geometry.getAttribute("aParticleRotation") as BufferAttribute;
    const emissionPlan =
      runtime.emissionRate === undefined
        ? authoredEmissionPlan
        : createXriftParticleEmissionPlan(config, runtime.emissionRate);
    const speedMultiplier = Math.max(0, runtime.speedMultiplier ?? 1);
    const points = pointsRef.current;
    const sortMode = config.renderer.sortMode;
    let useWorldSpace = false;
    let hasInverseEmitterMatrix = false;
    let emitterMatrixWorld: Matrix4 | null = null;
    if ((config.simulationSpace === "world" || sortMode === "distance") && points) {
      points.updateWorldMatrix(true, false);
      if (Math.abs(points.matrixWorld.determinant()) > 1e-12) {
        emitterMatrixWorld = points.matrixWorld;
        inverseEmitterMatrixWorld.copy(emitterMatrixWorld).invert();
        hasInverseEmitterMatrix = true;
        if (config.simulationSpace === "world") {
          emitterBasis.setFromMatrix4(emitterMatrixWorld);
          useWorldSpace = true;
        }
      }
    }
    if (sortMode === "distance") {
      state.camera.getWorldPosition(cameraLocalPosition);
      if (hasInverseEmitterMatrix) {
        cameraLocalPosition.applyMatrix4(inverseEmitterMatrixWorld);
      }
    }
    const sortEntries = sortEntriesRef.current;
    sortEntries.length = 0;
    let visibleParticleCount = 0;

    for (let index = 0; index < count; index += 1) {
      if (index >= emissionPlan.activeCount) {
        worldSlots.bornAt[index] = Number.NaN;
        if (sortMode === "none") hideParticle(position, colors, sizes, rotations, index);
        continue;
      }
      const seed = seeds[index]!;
      const startDelay = mix(
        config.startDelay.min,
        config.startDelay.max,
        seed.c,
      );
      const bornAt = resolveXriftParticleBirthTime(
        emissionPlan,
        index,
        elapsed,
        startDelay,
      );
      if (bornAt === null) {
        worldSlots.bornAt[index] = Number.NaN;
        if (sortMode === "none") hideParticle(position, colors, sizes, rotations, index);
        continue;
      }
      const rawAge = elapsed - bornAt;
      const lifetime = Math.max(
        0.01,
        mix(config.startLifetime.min, config.startLifetime.max, seed.b),
      );
      if (rawAge < 0 || rawAge > lifetime) {
        worldSlots.bornAt[index] = Number.NaN;
        if (sortMode === "none") hideParticle(position, colors, sizes, rotations, index);
        continue;
      }
      const age = rawAge;
      visibleParticleCount += 1;
      const normalizedAge = Math.max(0, Math.min(1, age / lifetime));
      if (useWorldSpace && emitterMatrixWorld) {
        if (worldSlots.bornAt[index] !== bornAt) {
          const speed =
            mix(config.startSpeed.min, config.startSpeed.max, seed.speed) *
            speedMultiplier;
          initialParticle(config.shape, seed, start, velocity);
          velocity.multiplyScalar(speed);
          velocity.set(
            velocity.x + config.velocityOverLifetime.linear[0],
            velocity.y + config.velocityOverLifetime.linear[1],
            velocity.z + config.velocityOverLifetime.linear[2],
          );
          captureXriftWorldSpaceParticleSpawn(
            worldSlots,
            index,
            bornAt,
            start,
            velocity,
            emitterMatrixWorld,
            emitterBasis,
            scratchVector,
          );
        }
        evaluateXriftWorldSpaceParticleLocalPosition(
          worldSlots,
          index,
          age,
          config.gravity,
          config.velocityOverLifetime.orbital,
          inverseEmitterMatrixWorld,
          orbitalRotation,
          positionValue,
        );
      } else {
        const speed =
          mix(config.startSpeed.min, config.startSpeed.max, seed.speed) *
          speedMultiplier;
        initialParticle(config.shape, seed, start, velocity);
        velocity.multiplyScalar(speed);
        positionValue.set(
          start.x +
            (velocity.x + config.velocityOverLifetime.linear[0]) * age +
            config.gravity[0] * age * age * 0.5,
          start.y +
            (velocity.y + config.velocityOverLifetime.linear[1]) * age +
            config.gravity[1] * age * age * 0.5,
          start.z +
            (velocity.z + config.velocityOverLifetime.linear[2]) * age +
            config.gravity[2] * age * age * 0.5,
        );
        orbitalRotation.set(
          config.velocityOverLifetime.orbital[0] * age,
          config.velocityOverLifetime.orbital[1] * age,
          config.velocityOverLifetime.orbital[2] * age,
        );
        positionValue.applyEuler(orbitalRotation);
      }
      const startColor = config.colorOverLifetime.start;
      const endColor = config.colorOverLifetime.end;
      currentColor.setRGB(
        mix(startColor[0], endColor[0], normalizedAge),
        mix(startColor[1], endColor[1], normalizedAge),
        mix(startColor[2], endColor[2], normalizedAge),
        SRGBColorSpace,
      );
      const alpha = mix(startColor[3], endColor[3], normalizedAge);
      const particleSize = evaluateXriftParticleSize(
        config,
        seed.size,
        normalizedAge,
      );
      const particleRotation = evaluateXriftParticleRotation(
        config,
        seed.rotation,
      );
      if (sortMode === "none") {
        position.setXYZ(
          index,
          positionValue.x,
          positionValue.y,
          positionValue.z,
        );
        colors.setXYZW(
          index,
          currentColor.r,
          currentColor.g,
          currentColor.b,
          alpha,
        );
        sizes.setX(index, particleSize);
        rotations.setX(index, particleRotation);
      } else {
        const dx = positionValue.x - cameraLocalPosition.x;
        const dy = positionValue.y - cameraLocalPosition.y;
        const dz = positionValue.z - cameraLocalPosition.z;
        const key =
          sortMode === "distance" ? dx * dx + dy * dy + dz * dz : age;
        sortEntries.push({
          x: positionValue.x,
          y: positionValue.y,
          z: positionValue.z,
          r: currentColor.r,
          g: currentColor.g,
          b: currentColor.b,
          a: alpha,
          size: particleSize,
          rotation: particleRotation,
          key,
        });
      }
    }
    if (sortMode !== "none") {
      sortXriftParticleEntries(sortEntries, sortMode);
      for (let i = 0; i < sortEntries.length; i += 1) {
        const entry = sortEntries[i]!;
        position.setXYZ(i, entry.x, entry.y, entry.z);
        colors.setXYZW(i, entry.r, entry.g, entry.b, entry.a);
        sizes.setX(i, entry.size);
        rotations.setX(i, entry.rotation);
      }
      for (let i = sortEntries.length; i < count; i += 1) {
        hideParticle(position, colors, sizes, rotations, i);
      }
    }
    position.needsUpdate = true;
    colors.needsUpdate = true;
    sizes.needsUpdate = true;
    rotations.needsUpdate = true;
    if (pointsRef.current) {
      pointsRef.current.visible = visibleParticleCount > 0;
    }
  });

  return (
    <points
      ref={pointsRef}
      geometry={geometry}
      material={material}
      userData={runtimeUserData}
      frustumCulled={config.simulationSpace !== "world"}
      castShadow={config.renderer.castShadow}
      receiveShadow={config.renderer.receiveShadow}
    />
  );
};

function createBurstBirthTimes(
  bursts: XriftParticleConfig["emission"]["bursts"],
  duration: number,
  capacity: number,
): number[] {
  if (capacity <= 0) return [];
  const scheduled: Array<{ time: number; count: number }> = [];
  for (const burst of bursts) {
    const cycles = Math.max(1, Math.floor(burst.cycles));
    const count = Math.max(0, Math.floor(burst.count));
    for (let cycle = 0; cycle < cycles; cycle += 1) {
      const time = Math.max(0, burst.time) + cycle * Math.max(0, burst.interval);
      if (time > duration) continue;
      scheduled.push({ time, count });
    }
  }
  scheduled.sort((left, right) => left.time - right.time);
  const birthTimes: number[] = [];
  for (const burst of scheduled) {
    for (
      let particle = 0;
      particle < burst.count && birthTimes.length < capacity;
      particle += 1
    ) {
      birthTimes.push(burst.time);
    }
    if (birthTimes.length >= capacity) break;
  }
  return birthTimes;
}

function createGeometry(count: number): BufferGeometry {
  const geometry = new BufferGeometry();
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 4);
  const sizes = new Float32Array(count);
  const rotations = new Float32Array(count);
  for (let index = 0; index < count; index += 1) {
    positions[index * 3 + 1] = -10_000;
  }
  const position = new BufferAttribute(positions, 3);
  const color = new BufferAttribute(colors, 4);
  const size = new BufferAttribute(sizes, 1);
  const rotation = new BufferAttribute(rotations, 1);
  position.setUsage(DynamicDrawUsage);
  color.setUsage(DynamicDrawUsage);
  size.setUsage(DynamicDrawUsage);
  rotation.setUsage(DynamicDrawUsage);
  geometry.setAttribute("position", position);
  geometry.setAttribute("color", color);
  geometry.setAttribute("aParticleSize", size);
  geometry.setAttribute("aParticleRotation", rotation);
  return geometry;
}

function clearGeometry(geometry: BufferGeometry, count: number): void {
  const position = geometry.getAttribute("position") as BufferAttribute;
  const colors = geometry.getAttribute("color") as BufferAttribute;
  const sizes = geometry.getAttribute("aParticleSize") as BufferAttribute;
  const rotations = geometry.getAttribute("aParticleRotation") as BufferAttribute;
  for (let index = 0; index < count; index += 1) {
    hideParticle(position, colors, sizes, rotations, index);
  }
  position.needsUpdate = true;
  colors.needsUpdate = true;
  sizes.needsUpdate = true;
  rotations.needsUpdate = true;
}

function hideParticle(
  position: BufferAttribute,
  colors: BufferAttribute,
  sizes: BufferAttribute,
  rotations: BufferAttribute,
  index: number,
): void {
  position.setXYZ(index, 0, -10_000, 0);
  colors.setXYZW(index, 0, 0, 0, 0);
  sizes.setX(index, 0);
  rotations.setX(index, 0);
}

function particleSeed(index: number): ParticleSeed {
  return {
    a: hash(index * 6 + 1),
    b: hash(index * 6 + 2),
    c: hash(index * 6 + 3),
    speed: hash(index * 6 + 4),
    size: hash(index * 6 + 5),
    rotation: hash(index * 6 + 6),
  };
}

function hash(value: number): number {
  const result = Math.sin(value * 12.9898 + 78.233) * 43_758.5453;
  return result - Math.floor(result);
}

function mix(start: number, end: number, amount: number): number {
  return start + (end - start) * amount;
}

function initialParticle(
  shape: XriftParticleConfig["shape"],
  seed: ParticleSeed,
  start: Vector3,
  direction: Vector3,
): void {
  start.set(0, 0, 0);
  if (shape.type === "sphere") {
    const theta = seed.a * Math.PI * 2;
    const phi = Math.acos(seed.b * 2 - 1);
    const radius = shape.radius * Math.cbrt(seed.c);
    direction.set(
      Math.sin(phi) * Math.cos(theta),
      Math.cos(phi),
      Math.sin(phi) * Math.sin(theta),
    );
    start.copy(direction).multiplyScalar(radius);
    return;
  }
  if (shape.type === "box") {
    start.set(
      (seed.a - 0.5) * shape.size[0],
      (seed.b - 0.5) * shape.size[1],
      (seed.c - 0.5) * shape.size[2],
    );
    direction.set(0, 1, 0);
    return;
  }
  if (shape.type === "cone") {
    const theta = seed.a * Math.PI * 2;
    const radial = Math.sqrt(seed.b) * shape.radius;
    start.set(Math.cos(theta) * radial, 0, Math.sin(theta) * radial);
    const slope = Math.tan((shape.angle * Math.PI) / 180);
    direction
      .set(Math.cos(theta) * slope, 1, Math.sin(theta) * slope)
      .normalize();
    return;
  }
  direction.set(0, 1, 0);
}

function clampUnit(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}
