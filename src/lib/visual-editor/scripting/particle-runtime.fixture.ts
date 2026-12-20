import { Euler, Matrix3, Matrix4, Quaternion, Vector3 } from "three";
import {
  captureXriftWorldSpaceParticleSpawn,
  createXriftParticleEmissionPlan,
  createXriftParticleRuntimeBridge,
  createXriftWorldSpaceParticleSlots,
  evaluateXriftParticleRotation,
  evaluateXriftParticleSize,
  evaluateXriftWorldSpaceParticleLocalPosition,
  resolveXriftParticleBirthTime,
  sortXriftParticleEntries,
  type XriftParticleConfig,
  type XriftParticleSortEntry,
} from "../../../../packages/xrift-studio-runtime/src/script/particle";
import { normalizeParticleProperties } from "../particle-system";

/** Pure ownership assertions for the Particle bridge shared by Play and publish. */
export function runParticleRuntimeFixtureAssertions(): void {
  const bridge = createXriftParticleRuntimeBridge();
  const firstOwner = {};
  const secondOwner = {};

  bridge.setOwner(firstOwner, 1, "script-a", {
    color: "#ff0000",
    emissionRate: 10,
    restartRevision: 1,
  });
  const first = bridge.read();
  assert(
    first.color === "#ff0000" &&
      first.emissionRate === 10 &&
      first.restartRevision === 1,
    "first owner overrides were not applied",
  );

  bridge.setOwner(secondOwner, 2, "script-b", {
    color: "#0000ff",
    opacity: 0.5,
    restartRevision: 1,
  });
  const layered = bridge.read();
  assert(
    layered.color === "#0000ff" &&
      layered.emissionRate === 10 &&
      layered.opacity === 0.5,
    "Particle owners were not composed in Script order",
  );
  assert(
    layered.restartRevision === 2,
    "equal owner-local restart counters must become distinct global commands",
  );

  bridge.setOwner(secondOwner, 2, "script-b", {
    color: "#00ff00",
    opacity: 0.75,
    restartRevision: 1,
  });
  assert(
    bridge.read().restartRevision === 2,
    "updating non-command overrides must not issue another restart",
  );

  bridge.removeOwner(secondOwner);
  const restored = bridge.read();
  assert(
    restored.color === "#ff0000" &&
      restored.emissionRate === 10 &&
      restored.opacity === undefined,
    "removing one owner did not reveal the preceding Script overrides",
  );

  bridge.removeOwner(firstOwner);
  const reset = bridge.read();
  assert(
    reset.color === undefined &&
      reset.emissionRate === undefined &&
      reset.restartRevision === 2,
    "removing the final owner did not clear runtime state safely",
  );

  const burstOnly = createXriftParticleEmissionPlan(
    particleConfig({
      maxParticles: 8,
      duration: 2,
      looping: false,
      emission: {
        rateOverTime: 0,
        bursts: [{ time: 0.25, count: 3, cycles: 2, interval: 0.5 }],
      },
    }),
  );
  assert(
    burstOnly.continuousSlotCount === 0 &&
      burstOnly.activeCount === 6 &&
      burstOnly.burstBirthTimes.join(",") ===
        "0.25,0.25,0.25,0.75,0.75,0.75",
    "burst-only emitters must keep their authored births",
  );

  const nonLooping = createXriftParticleEmissionPlan(
    particleConfig({
      maxParticles: 10,
      duration: 5,
      looping: false,
      startLifetime: { min: 1, max: 1 },
      emission: { rateOverTime: 10, bursts: [] },
    }),
  );
  const lateBirth = resolveXriftParticleBirthTime(
    nonLooping,
    9,
    5.2,
    0,
  );
  assert(
    lateBirth !== null && Math.abs(lateBirth - 4.9) < 0.000_001,
    "non-looping continuous slots must recycle throughout duration",
  );
  assert(
    lateBirth + 1 > 5.2,
    "particles born before duration must remain alive after emission stops",
  );

  assert(
    normalizeParticleProperties({ maxParticles: 100_000 }).maxParticles ===
      10_000,
    "authoring and runtime Particle capacity must share the 10,000 limit",
  );

  // World-space particles capture their emitter transform at spawn time and
  // remain independent of later emitter translation, rotation, or scale.
  const worldSlots = createXriftWorldSpaceParticleSlots(4);
  const spawnMatrix = new Matrix4().compose(
    new Vector3(1, 2, 3),
    new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2),
    new Vector3(0.5, 0.5, 0.5),
  );
  const spawnBasis = new Matrix3().setFromMatrix4(spawnMatrix);
  captureXriftWorldSpaceParticleSpawn(
    worldSlots,
    0,
    0.25,
    new Vector3(0, 0, 0),
    new Vector3(0, 0, -4),
    spawnMatrix,
    spawnBasis,
    new Vector3(),
  );
  const movedMatrix = new Matrix4().compose(
    new Vector3(10, -4, 7),
    new Quaternion().setFromEuler(new Euler(Math.PI / 4, -Math.PI / 3, 0)),
    new Vector3(2, 2, 2),
  );
  const movedInverse = movedMatrix.clone().invert();
  const localRendered = evaluateXriftWorldSpaceParticleLocalPosition(
    worldSlots,
    0,
    0.5,
    [0, -10, 0],
    [0, 0, 0],
    movedInverse,
    new Euler(),
    new Vector3(),
  );
  const worldRendered = localRendered.clone().applyMatrix4(movedMatrix);
  // Local velocity (0, 0, -4) rotated +90 deg around Y and scaled by 0.5 -> (-2, 0, 0).
  // After age=0.5s with world gravity (0, -10, 0): (1 - 1, 2 - 1.25, 3) = (0, 0.75, 3).
  assert(
    Math.abs(worldRendered.x - 0) < 0.0001 &&
      Math.abs(worldRendered.y - 0.75) < 0.0001 &&
      Math.abs(worldRendered.z - 3) < 0.0001,
    `world-space particle followed moved emitter: got (${worldRendered.x}, ${worldRendered.y}, ${worldRendered.z})`,
  );

  // Per-particle startSize, sizeOverLifetime, and startRotation must evaluate
  // per seed and age rather than collapsing to a single material average.
  const sizeConfig = particleConfig({
    startSize: { min: 1, max: 3 },
    sizeOverLifetime: { min: 1, max: 0.2 },
    startRotation: { min: 0, max: Math.PI },
  });
  const youngLarge = evaluateXriftParticleSize(sizeConfig, 1, 0);
  const oldLarge = evaluateXriftParticleSize(sizeConfig, 1, 1);
  const youngSmall = evaluateXriftParticleSize(sizeConfig, 0, 0);
  assert(
    Math.abs(youngLarge - 3) < 0.0001 &&
      Math.abs(oldLarge - 0.6) < 0.0001 &&
      Math.abs(youngSmall - 1) < 0.0001,
    `per-particle size evaluation drifted: youngLarge=${youngLarge}, oldLarge=${oldLarge}, youngSmall=${youngSmall}`,
  );
  const rotStart = evaluateXriftParticleRotation(sizeConfig, 0);
  const rotHalf = evaluateXriftParticleRotation(sizeConfig, 0.5);
  assert(
    Math.abs(rotStart - 0) < 0.0001 &&
      Math.abs(rotHalf - Math.PI / 2) < 0.0001,
    `per-particle rotation evaluation drifted: rotStart=${rotStart}, rotHalf=${rotHalf}`,
  );

  // sortMode must order entries in painter's order (last drawn appears on top).
  const makeEntry = (key: number): XriftParticleSortEntry => ({
    x: 0,
    y: 0,
    z: 0,
    r: 1,
    g: 1,
    b: 1,
    a: 1,
    size: 1,
    rotation: 0,
    key,
  });
  const byDistance = [makeEntry(2), makeEntry(10), makeEntry(5)];
  sortXriftParticleEntries(byDistance, "distance");
  assert(
    byDistance.map((entry) => entry.key).join(",") === "10,5,2",
    "distance sortMode must draw farthest particles first",
  );
  const byYoungest = [makeEntry(0.2), makeEntry(1.5), makeEntry(0.8)];
  sortXriftParticleEntries(byYoungest, "youngest");
  assert(
    byYoungest.map((entry) => entry.key).join(",") === "1.5,0.8,0.2",
    "youngest sortMode must draw oldest first so youngest appears on top",
  );
  const byOldest = [makeEntry(0.2), makeEntry(1.5), makeEntry(0.8)];
  sortXriftParticleEntries(byOldest, "oldest");
  assert(
    byOldest.map((entry) => entry.key).join(",") === "0.2,0.8,1.5",
    "oldest sortMode must draw youngest first so oldest appears on top",
  );
}

function particleConfig(
  patch: Partial<XriftParticleConfig>,
): XriftParticleConfig {
  return {
    maxParticles: 100,
    duration: 5,
    looping: true,
    prewarm: false,
    simulationSpace: "local",
    startDelay: { min: 0, max: 0 },
    startLifetime: { min: 1, max: 1 },
    startSpeed: { min: 1, max: 1 },
    startSize: { min: 1, max: 1 },
    startRotation: { min: 0, max: 0 },
    gravity: [0, 0, 0],
    emission: { rateOverTime: 1, bursts: [] },
    shape: { type: "point" },
    colorOverLifetime: {
      start: [1, 1, 1, 1],
      end: [1, 1, 1, 0],
    },
    sizeOverLifetime: { min: 1, max: 1 },
    velocityOverLifetime: {
      linear: [0, 0, 0],
      orbital: [0, 0, 0],
    },
    renderer: {
      mode: "billboard",
      blending: "normal",
      sortMode: "none",
      castShadow: false,
      receiveShadow: false,
    },
    ...patch,
  };
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`Particle runtime fixture failed: ${message}`);
}
