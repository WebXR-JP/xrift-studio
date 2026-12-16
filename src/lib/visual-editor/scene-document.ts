import {
  getGeometryAsset,
  getGeometryMaterialSlots,
  getMaterialAsset,
  type AssetManifest,
  type MaterialSlotDefinition,
  type PrimitiveAsset,
  type PrimitiveGeometry,
} from "./asset-manifest";
import {
  getBuiltinPrimitiveCreation,
  type BuiltinPrimitiveCreationDefinition,
} from "./creation-catalog";
import { createDocumentId } from "./document-id";
import { cloneXriftComponentIdentifiers } from "./xrift-component-identity";
import { r3fManagedEntityId, remapR3fSceneAuthoring } from "./r3f-scene-source";
import type { SceneSettings } from "./scene-settings";
import {
  applyTerrainBrush,
  createTerrainGeometry,
  resampleTerrainGeometry,
  terrainHeightRange,
  TERRAIN_MATERIAL_SLOT,
  type TerrainBrushOperation,
  type TerrainGeometry,
  type TerrainGeometryOptions,
} from "./terrain";
import {
  applyTerrainGrassBrush,
  type TerrainGrassLayer,
} from "./terrain-grass";
import {
  DEFAULT_TEXT_BACKGROUND,
  type XriftTextAlign,
  type XriftTextBackground,
  type XriftTextBackgroundFit,
  type XriftTextBackgroundMode,
} from "../../../packages/xrift-studio-runtime/src/text-panel-layout";
import {
  AUTOMATIC_TEXT_FONT_ID,
  getTextFontDefinition,
  resolveTextFontWeight,
} from "../../../packages/xrift-studio-runtime/src/text-font-catalog";
import {
  DEFAULT_IMAGE_QUAD_CONFIG,
  type XriftImageQuadAlphaMode,
  type XriftImageQuadAnchorX,
  type XriftImageQuadAnchorY,
} from "../../../packages/xrift-studio-runtime/src/image-quad-layout";
import { isXriftExtrudeProfile, validateXriftExtrudeProfile, type XriftExtrudeProfile } from "../../../packages/xrift-studio-runtime/src/extrude-profile";
import {
  normalizeXriftCylinderGeometryOptions,
  resolveXriftCylinderGeometryOptions,
  validateXriftCylinderGeometryOptions,
  type XriftCylinderGeometryOptions,
} from "../../../packages/xrift-studio-runtime/src/cylinder-geometry";
export type { XriftCylinderGeometryOptions } from "../../../packages/xrift-studio-runtime/src/cylinder-geometry";

export const SCENE_DOCUMENT_SCHEMA_VERSION = "0.1.0" as const;

export type Vec3 = [number, number, number];

type ComponentBase = {
  /** Unique inside its owning entity. */
  id: string;
  enabled: boolean;
};

export type TransformComponent = ComponentBase & {
  type: "transform";
  position: Vec3;
  /** Euler angles in radians. */
  rotation: Vec3;
  scale: Vec3;
};

export type MeshComponent = ComponentBase & {
  type: "mesh";
  /** @deprecated Compatibility key for the first prototype. */
  geometryAssetId: string;
  /** Canonical geometry reference for newly-authored scene documents. */
  geometry?: MeshGeometryReference;
  /** MaterialAsset IDs keyed by primitive or glTF material slot. */
  materialBindings: MaterialBinding[];
  castShadow: boolean;
  receiveShadow: boolean;
  /** Optional local draw-distance cutoff. Omitted means scene camera.far. */
  maxDistance?: number;
  /**
   * Explicit draw order, for transparent surfaces the renderer cannot sort.
   *
   * Transparency is sorted by distance to the camera, which fails whenever two
   * surfaces overlap without one being clearly in front — a decal on glass, a
   * glow card inside a lamp. Higher draws later, so it lands on top. Zero is
   * the renderer's own ordering and is what everything uses until an author
   * has a reason not to.
   *
   * This lives on the Mesh rather than the Material because three carries it on
   * the object: two Entities sharing one Material can still need opposite
   * order.
   */
  renderOrder?: number;
  /** Static per-Entity Model pose. Timeline authoring can keyframe this later. */
  modelPose?: ModelPoseState;
  /** CylinderGeometry parameters. Only used when this mesh renders a cylinder primitive. */
  cylinder?: XriftCylinderGeometryOptions;
  /**
   * ライトベイクの対象にするかどうか。
   *
   * 対象のMeshは、ベイクのときに影を落とし、光を跳ね返し、焼いた陰影を受ける。
   * 省略は対象外。動かす予定のMeshは対象にしない。焼いた陰影は動いても元の
   * 場所に残る。
   */
  lightBake?: MeshLightBakeSettings;
};

export type MeshLightBakeSettings = {
  enabled: boolean;
  /** ライトマップの細かさの倍率。省略は1。大きくするとこのMeshだけ細かく焼く。 */
  scale?: number;
};

export const MESH_LIGHT_BAKE_SCALE_MIN = 0.1;
export const MESH_LIGHT_BAKE_SCALE_MAX = 8;

/** Meshがライトベイクの対象か。 */
export function isMeshLightBakeTarget(mesh: MeshComponent): boolean {
  return mesh.enabled && mesh.lightBake?.enabled === true;
}

export type ModelPoseState = {
  /** Bone local Euler rotation offsets from the imported rest pose, in radians. */
  bones: Record<string, Vec3>;
  /** Shape-key weights in the inclusive 0..1 range. */
  morphTargets: Record<string, number>;
  /** Per-source-node local Transform offsets authored through expanded Hierarchy nodes. */
  nodes?: Record<string, ModelNodeTransformOffset>;
};

export type ModelNodeTransformOffset = {
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
  /**
   * false hides this glTF node's subtree in every renderer.
   *
   * Lives on the pose rather than on the expanded node Entity because a
   * shared-source Model (Skin, Animation) draws all of its nodes through the
   * root Mesh: the node Entity owns no geometry, so its `enabled` flag alone
   * reaches nothing on screen. Omitted means visible.
   */
  visible?: boolean;
};

/** A 2D profile in local XY extruded along local +Z, authored like Terrain data. */
export type ExtrudeGeometryData = XriftExtrudeProfile;

export function isExtrudeGeometryData(
  value: unknown,
): value is ExtrudeGeometryData {
  return isXriftExtrudeProfile(value);
}

export type MeshGeometryReference =
  | {
      kind: "asset";
      assetId: string;
      /** Selects one glTF node while sharing the original Model source. */
      sourceNodeIndex?: number;
      /** Selects one named OBJ child while sharing the original Model source. */
      sourceNodeName?: string;
    }
  | {
      kind: "builtin-primitive";
      creationId: string;
      primitive: PrimitiveGeometry;
    }
  | {
      /** Persisted height samples authored by the Terrain tools. */
      kind: "terrain";
      terrain: TerrainGeometry;
    }
  | {
      /** Persisted 2D profile extruded along local +Z. */
      kind: "extrude";
      extrude: ExtrudeGeometryData;
    };

export type MaterialBinding = {
  slot: string;
  materialAssetId: string;
  /** Limits a Model material override to one expanded glTF node. */
  sourceNodeIndex?: number;
};

export const COLLIDER_FIT_MODES = ["manual", "auto"] as const;
export type ColliderFitMode = (typeof COLLIDER_FIT_MODES)[number];

export const COLLIDER_MESH_MODES = ["convex", "trimesh"] as const;
export type ColliderMeshMode = (typeof COLLIDER_MESH_MODES)[number];

export const RIGID_BODY_TYPES = [
  "fixed",
  "dynamic",
  "kinematicPosition",
  "kinematicVelocity",
] as const;
export type RigidBodyType = (typeof RIGID_BODY_TYPES)[number];

export const RIGID_BODY_AUTO_COLLIDERS = [
  "none",
  "ball",
  "cuboid",
  "hull",
  "trimesh",
] as const;
export type RigidBodyAutoColliders =
  (typeof RIGID_BODY_AUTO_COLLIDERS)[number];

export type RigidBodyComponent = ComponentBase & {
  type: "rigid-body";
  bodyType: RigidBodyType;
  /**
   * Rapier auto-collider generation for descendant meshes. "none" means that
   * only explicit Collider components in this body boundary are used.
   */
  autoColliders: RigidBodyAutoColliders;
  /** Surface settings applied to Rapier-generated colliders. */
  isTrigger: boolean;
  friction: number;
  restitution: number;
  gravityScale: number;
  linearDamping: number;
  angularDamping: number;
  canSleep: boolean;
  ccd: boolean;
  lockTranslations: boolean;
  lockRotations: boolean;
};

type ColliderComponentBase = ComponentBase & {
  type: "collider";
  isTrigger: boolean;
  /** Non-negative contact friction coefficient. */
  friction: number;
  /** Bounciness in the inclusive 0..1 range. */
  restitution: number;
  /** Legacy documents omit these fields and are interpreted as fixed bodies. */
  bodyType?: RigidBodyType;
  gravityScale?: number;
  linearDamping?: number;
  angularDamping?: number;
  canSleep?: boolean;
  ccd?: boolean;
  lockTranslations?: boolean;
  lockRotations?: boolean;
};

export type BoxColliderComponent = ColliderComponentBase & {
  shape: "box";
  center: Vec3;
  /** Positive local-space half sizes. */
  halfExtents: Vec3;
  fitMode: ColliderFitMode;
};

export type MeshColliderComponent = ColliderComponentBase & {
  shape: "mesh";
  /** Mesh colliders always follow the sibling Mesh geometry. */
  fitMode: "auto";
  meshMode: ColliderMeshMode;
  /**
   * Colliderにだけ使う、軽量化済みのジオメトリ。
   *
   * Colliderに描画の細かさは要らない。地面一枚が78,166三角形あっても、
   * 歩行面なら1割で足りる。ここが入っていると、描画はそのままでColliderだけ
   * この Model へ差し替わる。省略すると従来どおり描画Meshのジオメトリを使う。
   */
  collisionModelAssetId?: string;
};

export type ColliderComponent =
  | BoxColliderComponent
  | MeshColliderComponent;

export const LIGHT_TYPES = [
  "ambient",
  "directional",
  "hemisphere",
  "point",
  "spot",
  "rectArea",
] as const;
export type LightType = (typeof LIGHT_TYPES)[number];

export type LightComponent = ComponentBase & {
  type: "light";
  lightType: LightType;
  color: string;
  intensity: number;
  castShadow: boolean;
  targetPosition?: [number, number, number];
  mapAssetId?: string;
  shadowIntensity?: number;
  shadowStyle?: "hard" | "soft";
  shadowMapSize?: number;
  shadowMapWidth?: number;
  shadowMapHeight?: number;
  shadowRadius?: number;
  shadowBias?: number;
  shadowNormalBias?: number;
  shadowBlurSamples?: number;
  shadowAutoUpdate?: boolean;
  shadowCameraNear?: number;
  shadowCameraFar?: number;
  shadowCameraLeft?: number;
  shadowCameraRight?: number;
  shadowCameraTop?: number;
  shadowCameraBottom?: number;
  shadowFocus?: number;
  shadowAspect?: number;
  groundColor?: string;
  distance?: number;
  decay?: number;
  angle?: number;
  penumbra?: number;
  width?: number;
  height?: number;
  /**
   * ライトベイクでの扱い。省略は "realtime"。
   *
   * - realtime: これまでどおり描画時に照らす。ベイクは跳ね返った光だけを焼く。
   * - baked: 直接光と影まで焼く。ライトマップがある間、このライトは描画時に
   *   消える。ベイクの対象でないMeshやアバターには届かなくなる。
   */
  bakeMode?: LightBakeMode;
};

export const LIGHT_BAKE_MODES = ["realtime", "baked"] as const;
export type LightBakeMode = (typeof LIGHT_BAKE_MODES)[number];

export type LightPatch = Partial<
  Pick<
    LightComponent,
    | "enabled"
    | "bakeMode"
    | "lightType"
    | "color"
    | "intensity"
    | "castShadow"
    | "targetPosition"
    | "mapAssetId"
    | "shadowIntensity"
    | "shadowStyle"
    | "shadowMapSize"
    | "shadowMapWidth"
    | "shadowMapHeight"
    | "shadowRadius"
    | "shadowBias"
    | "shadowNormalBias"
    | "shadowBlurSamples"
    | "shadowAutoUpdate"
    | "shadowCameraNear"
    | "shadowCameraFar"
    | "shadowCameraLeft"
    | "shadowCameraRight"
    | "shadowCameraTop"
    | "shadowCameraBottom"
    | "shadowFocus"
    | "shadowAspect"
    | "groundColor"
    | "distance"
    | "decay"
    | "angle"
    | "penumbra"
    | "width"
    | "height"
  >
>;

/**
 * Background plate drawn behind a Text component.
 *
 * The shape is shared with the runtime so the compiler can hand the authored
 * value straight to the manifest without a translation step that could drift.
 */
export type TextBackground = XriftTextBackground;
export type TextBackgroundMode = XriftTextBackgroundMode;
export type TextBackgroundFit = XriftTextBackgroundFit;

export { DEFAULT_TEXT_BACKGROUND };

export type TextComponent = ComponentBase & {
  type: "text";
  text: string;
  color: string;
  fontSize: number;
  maxWidth?: number;
  anchorX: "left" | "center" | "right";
  anchorY: "top" | "middle" | "bottom";
  outlineWidth: number;
  outlineColor: string;
  /** Catalog id from text-font-catalog. Absent keeps the automatic font. */
  fontId?: string;
  fontWeight?: number;
  /**
   * Font Asset the author imported, used instead of the catalog when set.
   *
   * The Asset owns the file; `fontId` stays as it was, so clearing the Asset
   * reference falls back to the catalog choice rather than to nothing.
   */
  fontAssetId?: string;
  textAlign?: XriftTextAlign;
  /** Multiple of `fontSize`. Absent uses the font's own metrics. */
  lineHeight?: number;
  letterSpacing?: number;
  background?: TextBackground;
};

/** Background fields may be patched individually; the rest is merged. */
export type TextBackgroundPatch = Partial<TextBackground>;

export type TextPatch = Partial<
  Pick<
    TextComponent,
    | "enabled"
    | "text"
    | "color"
    | "fontSize"
    | "maxWidth"
    | "anchorX"
    | "anchorY"
    | "outlineWidth"
    | "outlineColor"
    | "fontId"
    | "fontWeight"
    | "fontAssetId"
    | "textAlign"
    | "lineHeight"
    | "letterSpacing"
  >
> & { background?: TextBackgroundPatch };

export type ImageAlphaMode = XriftImageQuadAlphaMode;
export type ImageAnchorX = XriftImageQuadAnchorX;
export type ImageAnchorY = XriftImageQuadAnchorY;

export { DEFAULT_IMAGE_QUAD_CONFIG };

/**
 * A picture on a flat quad.
 *
 * A gallery wall, a poster or a clock face is one image at one size. The
 * shape is shared with the runtime so the compiler hands the authored value
 * straight to the manifest.
 */
export type ImageComponent = ComponentBase & {
  type: "image";
  /** Texture Asset drawn on the quad. Absent until the author picks one. */
  textureAssetId?: string;
  /** Width in local units. */
  width: number;
  /** Absent keeps the picture's own aspect ratio from its pixel size. */
  height?: number;
  anchorX: ImageAnchorX;
  anchorY: ImageAnchorY;
  /** Tint multiplied over the picture. White keeps it as-is. */
  color: string;
  opacity: number;
  alphaMode: ImageAlphaMode;
  doubleSided: boolean;
  /** Lit by the Scene's lights instead of drawn as-is. */
  lit: boolean;
};

/**
 * `height: null` puts the picture back on its own aspect ratio; the field is
 * otherwise merged like every other.
 */
export type ImagePatch = Partial<
  Pick<
    ImageComponent,
    | "enabled"
    | "textureAssetId"
    | "width"
    | "anchorX"
    | "anchorY"
    | "color"
    | "opacity"
    | "alphaMode"
    | "doubleSided"
    | "lit"
  >
> & { height?: number | null };

export type SpawnPointComponent = ComponentBase & {
  type: "spawn-point";
  target: "player" | "item-preview";
};

export type ParticleEmitterComponent = ComponentBase & {
  type: "particle-emitter";
  particleAssetId: string;
};

export type AudioSourceComponent = ComponentBase & {
  type: "audio-source";
  /** Imported Audio Asset. Empty or undefined for unconfigured/legacy data. */
  audioAssetId?: string;
  /** @deprecated Direct URLs are retained only so older documents can load. */
  sourceUrl?: string;
  volume: number;
  loop: boolean;
  autoplay: boolean;
  spatial: boolean;
  refDistance: number;
  rolloffFactor: number;
  maxDistance: number;
};

export type AudioSourcePatch = Partial<
  Pick<
    AudioSourceComponent,
    | "enabled"
    | "audioAssetId"
    | "volume"
    | "loop"
    | "autoplay"
    | "spatial"
    | "refDistance"
    | "rolloffFactor"
    | "maxDistance"
  >
>;

/**
 * Removed in v1. Kept only so a document saved before it can be read.
 *
 * It played one clip, and a Model whose motion is split across dozens of them
 * had no way to say "all of these". Playback moved into the graph, where a clip
 * is an `animation/start` node beside the waits and conditions it runs with.
 * Nothing authors, renders or publishes this any more: opening a project
 * converts every one of these into a graph and removes it. Do not add it to a
 * new code path — the only code that should still name this type is the
 * conversion in `animation-component-migration.ts`.
 *
 * @deprecated
 */
export type AnimationComponent = ComponentBase & {
  type: "animation";
  autoplay: boolean;
  loop: boolean;
  /** Clip name to play. Undefined keeps the Model's first clip. */
  clipName?: string;
  /** Playback rate multiplier. Undefined behaves as 1. */
  speed?: number;
};

export type AnimationPatch = Partial<
  Pick<AnimationComponent, "enabled" | "autoplay" | "loop" | "clipName" | "speed">
>;

export const ANIMATION_SPEED_MIN = 0.01;
export const ANIMATION_SPEED_MAX = 10;
export const DEFAULT_ANIMATION_SPEED = 1;

/** Resolves the playback rate, falling back to 1 for legacy documents. */
export function animationPlaybackSpeed(
  animation: Pick<AnimationComponent, "speed">,
): number {
  const { speed } = animation;
  if (typeof speed !== "number" || !Number.isFinite(speed)) {
    return DEFAULT_ANIMATION_SPEED;
  }
  return Math.min(Math.max(speed, ANIMATION_SPEED_MIN), ANIMATION_SPEED_MAX);
}

/**
 * Resolves which clip of a Model the Animation plays.
 * Returns -1 when the Model has no clip, or when the selected name is gone,
 * so callers can report the mismatch instead of silently playing another clip.
 */
export function resolveAnimationClipIndex(
  animation: Pick<AnimationComponent, "clipName">,
  clipNames: readonly string[],
): number {
  if (clipNames.length === 0) return -1;
  if (animation.clipName === undefined) return 0;
  return clipNames.indexOf(animation.clipName);
}

/** Explicit per-Entity wind authoring. Mesh names are never inspected. */
export type VegetationWindComponent = ComponentBase & {
  type: "vegetation-wind";
  /** Horizontal sway amplitude in local units. */
  windStrength: number;
  /** Oscillation speed in cycles per second-ish units. */
  windSpeed: number;
  /** Additional irregular gust amplitude. */
  gustStrength: number;
};

export type VegetationWindPatch = Partial<
  Pick<
    VegetationWindComponent,
    "enabled" | "windStrength" | "windSpeed" | "gustStrength"
  >
>;

export const DEFAULT_VEGETATION_WIND = {
  enabled: true,
  windStrength: 0.08,
  windSpeed: 0.8,
  gustStrength: 0.35,
} as const;

export type PrefabInstanceComponent = ComponentBase & {
  type: "prefab-instance";
  prefabAssetId: string;
  /** Entity ID inside the source PrefabDocument represented by this instance. */
  sourceEntityId: string;
};

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonObject | JsonValue[];
export type JsonObject = { [key: string]: JsonValue };

export type ComponentAuthoringMetadata = {
  /** Stable catalog recipe used to create this component. */
  source: "builtin-prefab";
  recipeId: string;
  /** Built-in XRift recipes remain replaceable by deleting the Entity itself. */
  readOnly: true;
  /**
   * Functional recipe inputs which remain editable in the Inspector.
   * Component identity, lifecycle, transform props and every unlisted field
   * stay protected by `readOnly`.
   */
  editablePropertyNames?: string[];
};

/** Contract version of the Script authoring API. Validated on load. */
export const SCRIPT_CONTRACT_VERSION = "1.0.0" as const;

export const SCRIPT_RUN_MODES = ["play", "play-and-edit"] as const;
export type ScriptRunMode = (typeof SCRIPT_RUN_MODES)[number];

/**
 * Attaches a Script Asset to an Entity.
 *
 * Mirrors the Particle split: the reusable definition lives in the Asset and
 * only the reference plus Entity-specific values live here. `properties` is
 * plain JSON by contract; executable code is never stored in a document.
 * See docs/SCRIPTING.md.
 */
export type ScriptComponent = ComponentBase & {
  type: "script";
  scriptAssetId: string;
  contractVersion: typeof SCRIPT_CONTRACT_VERSION;
  /** Values for the properties the script declares. Never code. */
  properties: JsonObject;
  assetReferences: string[];
  entityReferences: string[];
  runIn: ScriptRunMode;
};

/**
 * Runs an Interactivity Graph when this Entity is interacted with.
 *
 * The graph itself is a reusable Interactivity Asset, so this Component holds
 * only the reference and the Entities the graph writes to — the same split
 * Script and Particle use. The interaction source is the Entity's own official
 * `Interactable`; a trigger without one never fires, which the Inspector says
 * rather than leaving the author to discover it in Play.
 */
export type InteractionTriggerComponent = ComponentBase & {
  type: "interaction-trigger";
  interactivityAssetId: string;
  /** Entity IDs the graph's actions write to. Never code. */
  entityReferences: string[];
  /**
   * Asset IDs the graph's actions can point a property at — a sky image a
   * viewer's「風景を変える」button switches to, say.
   *
   * Derived from the graph exactly like `entityReferences`, and for the same
   * reason: it is what tells the compiler to publish an Asset nothing in the
   * Scene document mentions.
   */
  assetReferences: string[];
};

/** Typed boundary for XRift-specific component schemas registered later. */
export type XRiftComponent = ComponentBase & {
  type: "xrift-component";
  schemaId: string;
  schemaVersion: string;
  properties: JsonObject;
  assetReferences: string[];
  entityReferences: string[];
  /** Editor-only provenance. The compiler deliberately ignores this field. */
  authoring?: ComponentAuthoringMetadata;
};

/** Core scene components kept compatible with the initial editor prototype. */
export interface SceneComponentSchemaRegistry {
  transform: TransformComponent;
  mesh: MeshComponent;
  "rigid-body": RigidBodyComponent;
  collider: ColliderComponent;
  light: LightComponent;
  text: TextComponent;
  image: ImageComponent;
  animation: AnimationComponent;
  "vegetation-wind": VegetationWindComponent;
  "audio-source": AudioSourceComponent;
  "spawn-point": SpawnPointComponent;
}

/** Declaration-merge boundary for future editor/runtime component schemas. */
export interface SceneComponentExtensionSchemaRegistry {
  "particle-emitter": ParticleEmitterComponent;
  "prefab-instance": PrefabInstanceComponent;
  "xrift-component": XRiftComponent;
  script: ScriptComponent;
  "interaction-trigger": InteractionTriggerComponent;
}

export type CoreSceneComponent =
  SceneComponentSchemaRegistry[keyof SceneComponentSchemaRegistry];

export type RegisteredSceneComponent =
  | CoreSceneComponent
  | SceneComponentExtensionSchemaRegistry[keyof SceneComponentExtensionSchemaRegistry];

/**
 * Compatibility alias used by the first editor prototype. New code can use
 * RegisteredSceneComponent when it needs to make the registry boundary clear.
 */
export type SceneComponent = RegisteredSceneComponent;

export type SceneEntity = {
  id: string;
  name: string;
  parentId: string | null;
  children: string[];
  enabled: boolean;
  components: RegisteredSceneComponent[];
  /** Editor-only link for a node exposed from one shared skinned/animated Model. */
  modelNode?: ModelNodeAuthoringMetadata;
  /** Persisted code source and baselines used for reversible R3F revisions. */
  codeAuthoring?: import("./r3f-scene-source").R3fSceneAuthoring;
};

export type ModelNodeAuthoringMetadata = {
  modelEntityId: string;
  modelAssetId: string;
  sourceNodeIndex: number;
  nodeType: "node" | "mesh" | "skinned-mesh" | "bone";
  sourceMaterialIndices: number[];
  restPosition: Vec3;
  restRotation: Vec3;
  restScale: Vec3;
  /** Root-node transforms are displayed after applying the Model import scale. */
  rootImportScale?: number;
  /** The displayed root includes the VRM 0.x scene's Y=PI orientation. */
  rootVrm0Rotation?: true;
};

export type SceneDocument = {
  schemaVersion: typeof SCENE_DOCUMENT_SCHEMA_VERSION;
  sceneId: string;
  name: string;
  /** Optional only to remain compatible with documents saved before scene settings. */
  settings?: SceneSettings;
  rootEntityIds: string[];
  entities: Record<string, SceneEntity>;
};

function cloneVec3(value: Vec3): Vec3 {
  return [value[0], value[1], value[2]];
}

function vectorsEqual(left: Vec3, right: Vec3): boolean {
  return left[0] === right[0] && left[1] === right[1] && left[2] === right[2];
}

function isFiniteVec3(value: unknown): value is Vec3 {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every(
      (entry) => typeof entry === "number" && Number.isFinite(entry),
    )
  );
}

function isValidScale(value: Vec3): boolean {
  return isFiniteVec3(value) && value.every((entry) => Math.abs(entry) >= 0.0001);
}

function isPositiveVec3(value: Vec3): boolean {
  return isFiniteVec3(value) && value.every((entry) => entry > 0);
}

function isValidFriction(value: number): boolean {
  return Number.isFinite(value) && value >= 0;
}

function isValidRestitution(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= 1;
}

function isLightType(value: string): value is LightType {
  return (LIGHT_TYPES as readonly string[]).includes(value);
}

function isColliderFitMode(value: string): value is ColliderFitMode {
  return (COLLIDER_FIT_MODES as readonly string[]).includes(value);
}

function isColliderMeshMode(value: string): value is ColliderMeshMode {
  return (COLLIDER_MESH_MODES as readonly string[]).includes(value);
}

function isRigidBodyType(value: string): value is RigidBodyType {
  return (RIGID_BODY_TYPES as readonly string[]).includes(value);
}

function isRigidBodyAutoColliders(
  value: string,
): value is RigidBodyAutoColliders {
  return (RIGID_BODY_AUTO_COLLIDERS as readonly string[]).includes(value);
}

function normalizeRigidBodyOptions(
  options: RigidBodyOptions,
): Required<
  Pick<
    ColliderComponentBase,
    | "bodyType"
    | "gravityScale"
    | "linearDamping"
    | "angularDamping"
    | "canSleep"
    | "ccd"
    | "lockTranslations"
    | "lockRotations"
  >
> {
  return {
    bodyType:
      options.bodyType && isRigidBodyType(options.bodyType)
        ? options.bodyType
        : "fixed",
    gravityScale:
      options.gravityScale !== undefined &&
      Number.isFinite(options.gravityScale) &&
      Math.abs(options.gravityScale) <= 100
        ? options.gravityScale
        : 1,
    linearDamping:
      options.linearDamping !== undefined &&
      Number.isFinite(options.linearDamping) &&
      options.linearDamping >= 0
        ? options.linearDamping
        : 0,
    angularDamping:
      options.angularDamping !== undefined &&
      Number.isFinite(options.angularDamping) &&
      options.angularDamping >= 0
        ? options.angularDamping
        : 0,
    canSleep: options.canSleep ?? true,
    ccd: options.ccd ?? false,
    lockTranslations: options.lockTranslations ?? false,
    lockRotations: options.lockRotations ?? false,
  };
}

export type RigidBodyOptions = {
  enabled?: boolean;
  bodyType?: RigidBodyType;
  autoColliders?: RigidBodyAutoColliders;
  isTrigger?: boolean;
  friction?: number;
  restitution?: number;
  gravityScale?: number;
  linearDamping?: number;
  angularDamping?: number;
  canSleep?: boolean;
  ccd?: boolean;
  lockTranslations?: boolean;
  lockRotations?: boolean;
};

export type RigidBodyPatch = RigidBodyOptions;

export function createRigidBodyComponent(
  id: string,
  options: RigidBodyOptions = {},
): RigidBodyComponent {
  return {
    id,
    type: "rigid-body",
    enabled: typeof options.enabled === "boolean" ? options.enabled : true,
    autoColliders:
      options.autoColliders &&
      isRigidBodyAutoColliders(options.autoColliders)
        ? options.autoColliders
        : "none",
    isTrigger:
      typeof options.isTrigger === "boolean" ? options.isTrigger : false,
    friction:
      options.friction !== undefined && isValidFriction(options.friction)
        ? options.friction
        : 0.5,
    restitution:
      options.restitution !== undefined &&
      isValidRestitution(options.restitution)
        ? options.restitution
        : 0,
    ...normalizeRigidBodyOptions(options),
  };
}

/**
 * Upgrades the first Classic importer representation where a parent
 * `<RigidBody>` was stored as a default-size Box Collider at local origin.
 * The conservative signature avoids changing ordinary authored colliders.
 */
export function migrateLegacyParentRigidBodies(
  scene: SceneDocument,
): SceneDocument {
  let changed = false;
  const entities = Object.fromEntries(
    Object.entries(scene.entities).map(([entityId, entity]) => {
      if (
        entity.children.length === 0 ||
        entity.components.some((component) => component.type === "rigid-body")
      ) {
        return [entityId, entity];
      }
      const colliders = entity.components.filter(
        (component): component is ColliderComponent =>
          component.type === "collider",
      );
      const carrier = colliders.length === 1 ? colliders[0] : undefined;
      const hasLocalContent = entity.components.some((component) =>
        [
          "mesh",
          "light",
          "text",
          "image",
          "audio-source",
          "particle-emitter",
          "spawn-point",
          "xrift-component",
        ].includes(component.type),
      );
      if (
        !carrier ||
        carrier.shape !== "box" ||
        carrier.fitMode !== "manual" ||
        hasLocalContent ||
        !vectorsEqual(carrier.center, [0, 0, 0]) ||
        !vectorsEqual(carrier.halfExtents, [0.5, 0.5, 0.5])
      ) {
        return [entityId, entity];
      }
      const hasImporterSignature =
        /rigid\s*body/i.test(entity.name) ||
        (carrier.bodyType ?? "fixed") !== "fixed" ||
        (carrier.gravityScale ?? 1) !== 1 ||
        (carrier.linearDamping ?? 0) !== 0 ||
        (carrier.angularDamping ?? 0) !== 0 ||
        (carrier.canSleep ?? true) !== true ||
        (carrier.ccd ?? false) !== false ||
        (carrier.lockTranslations ?? false) !== false ||
        (carrier.lockRotations ?? false) !== false ||
        carrier.isTrigger ||
        carrier.friction !== 0.5 ||
        carrier.restitution !== 0;
      if (!hasImporterSignature) return [entityId, entity];

      const usedIds = new Set(entity.components.map((component) => component.id));
      let rigidBodyId = `${carrier.id}-rigid-body`;
      let suffix = 2;
      while (usedIds.has(rigidBodyId)) {
        rigidBodyId = `${carrier.id}-rigid-body-${suffix}`;
        suffix += 1;
      }
      changed = true;
      return [
        entityId,
        {
          ...entity,
          components: [
            ...entity.components.filter(
              (component) => component.id !== carrier.id,
            ),
            createRigidBodyComponent(rigidBodyId, {
              bodyType: carrier.bodyType ?? "fixed",
              autoColliders: "cuboid",
              isTrigger: carrier.isTrigger,
              friction: carrier.friction,
              restitution: carrier.restitution,
              gravityScale: carrier.gravityScale ?? 1,
              linearDamping: carrier.linearDamping ?? 0,
              angularDamping: carrier.angularDamping ?? 0,
              canSleep: carrier.canSleep ?? true,
              ccd: carrier.ccd ?? false,
              lockTranslations: carrier.lockTranslations ?? false,
              lockRotations: carrier.lockRotations ?? false,
            }),
          ],
        },
      ];
    }),
  );
  return changed ? { ...scene, entities } : scene;
}

export function createTransformComponent(
  id: string,
  position: Vec3 = [0, 0, 0],
  rotation: Vec3 = [0, 0, 0],
  scale: Vec3 = [1, 1, 1],
): TransformComponent {
  return {
    id,
    type: "transform",
    enabled: true,
    position: isFiniteVec3(position) ? cloneVec3(position) : [0, 0, 0],
    rotation: isFiniteVec3(rotation) ? cloneVec3(rotation) : [0, 0, 0],
    scale: isValidScale(scale) ? cloneVec3(scale) : [1, 1, 1],
  };
}

export function createParticleEmitterComponent(
  id: string,
  particleAssetId: string,
): ParticleEmitterComponent | null {
  const normalizedId = id.trim();
  const normalizedAssetId = particleAssetId.trim();
  if (!normalizedId || !normalizedAssetId) return null;
  return {
    id: normalizedId,
    type: "particle-emitter",
    enabled: true,
    particleAssetId: normalizedAssetId,
  };
}

export function createScriptComponent(
  id: string,
  scriptAssetId: string,
): ScriptComponent | null {
  const normalizedId = id.trim();
  const normalizedAssetId = scriptAssetId.trim();
  if (!normalizedId || !normalizedAssetId) return null;
  return {
    id: normalizedId,
    type: "script",
    enabled: true,
    scriptAssetId: normalizedAssetId,
    contractVersion: SCRIPT_CONTRACT_VERSION,
    properties: {},
    assetReferences: [],
    entityReferences: [],
    runIn: "play",
  };
}

export function createInteractionTriggerComponent(
  id: string,
  interactivityAssetId: string,
): InteractionTriggerComponent | null {
  const normalizedId = id.trim();
  const normalizedAssetId = interactivityAssetId.trim();
  if (!normalizedId || !normalizedAssetId) return null;
  return {
    id: normalizedId,
    type: "interaction-trigger",
    enabled: true,
    interactivityAssetId: normalizedAssetId,
    entityReferences: [],
    assetReferences: [],
  };
}

/**
 * Creates an Audio Source.
 *
 * `spatial: false` is not a lesser positional source — it is the whole of what
 * background music needs: one volume everywhere, no distance falloff. So a
 * global source also starts looping and playing on its own, because a BGM the
 * author has to trigger is not what they came for.
 */
export function createAudioSourceComponent(
  id: string,
  audioAssetId = "",
  spatial = true,
): AudioSourceComponent | null {
  const normalizedId = id.trim();
  if (!normalizedId) return null;
  return {
    id: normalizedId,
    type: "audio-source",
    enabled: true,
    audioAssetId: audioAssetId.trim(),
    volume: 1,
    loop: !spatial,
    autoplay: !spatial,
    spatial,
    refDistance: 1,
    rolloffFactor: 1,
    maxDistance: 10000,
  };
}

/**
 * @deprecated Removed in v1; only the conversion and its fixtures build one.
 */
export function createAnimationComponent(id: string): AnimationComponent | null {
  const normalizedId = id.trim();
  if (!normalizedId) return null;
  return {
    id: normalizedId,
    type: "animation",
    enabled: true,
    autoplay: true,
    loop: true,
  };
}

export function createVegetationWindComponent(
  id: string,
  input: Partial<Omit<VegetationWindComponent, "id" | "type">> = {},
): VegetationWindComponent | null {
  const normalizedId = id.trim();
  if (!normalizedId) return null;
  const nonNegative = (value: unknown, fallback: number) =>
    typeof value === "number" && Number.isFinite(value) && value >= 0
      ? value
      : fallback;
  return {
    id: normalizedId,
    type: "vegetation-wind",
    enabled:
      typeof input.enabled === "boolean"
        ? input.enabled
        : DEFAULT_VEGETATION_WIND.enabled,
    windStrength: nonNegative(
      input.windStrength,
      DEFAULT_VEGETATION_WIND.windStrength,
    ),
    windSpeed: nonNegative(input.windSpeed, DEFAULT_VEGETATION_WIND.windSpeed),
    gustStrength: nonNegative(
      input.gustStrength,
      DEFAULT_VEGETATION_WIND.gustStrength,
    ),
  };
}

export function createTextComponent(
  id: string,
  input: Partial<Omit<TextComponent, "id" | "type">> = {},
): TextComponent | null {
  const normalizedId = id.trim();
  if (!normalizedId) return null;
  const fontSize =
    typeof input.fontSize === "number" && Number.isFinite(input.fontSize)
      ? Math.max(0.001, input.fontSize)
      : 0.2;
  const maxWidth =
    typeof input.maxWidth === "number" &&
    Number.isFinite(input.maxWidth) &&
    input.maxWidth > 0
      ? input.maxWidth
      : undefined;
  const font = getTextFontDefinition(input.fontId);
  const fontWeight = font
    ? resolveTextFontWeight(font, input.fontWeight)
    : typeof input.fontWeight === "number" && Number.isFinite(input.fontWeight)
      ? input.fontWeight
      : undefined;
  return {
    id: normalizedId,
    type: "text",
    enabled: input.enabled ?? true,
    text: typeof input.text === "string" ? input.text : "Text",
    color: typeof input.color === "string" ? input.color : "#ffffff",
    fontSize,
    ...(maxWidth !== undefined ? { maxWidth } : {}),
    anchorX:
      input.anchorX === "left" || input.anchorX === "right"
        ? input.anchorX
        : "center",
    anchorY:
      input.anchorY === "top" || input.anchorY === "bottom"
        ? input.anchorY
        : "middle",
    outlineWidth:
      typeof input.outlineWidth === "number" &&
      Number.isFinite(input.outlineWidth)
        ? Math.max(0, input.outlineWidth)
        : 0,
    outlineColor:
      typeof input.outlineColor === "string"
        ? input.outlineColor
        : "#000000",
    ...(font ? { fontId: font.id } : {}),
    ...(typeof input.fontAssetId === "string" && input.fontAssetId.trim()
      ? { fontAssetId: input.fontAssetId.trim() }
      : {}),
    ...(fontWeight !== undefined ? { fontWeight } : {}),
    ...(input.textAlign !== undefined ? { textAlign: input.textAlign } : {}),
    ...(typeof input.lineHeight === "number" &&
    Number.isFinite(input.lineHeight) &&
    input.lineHeight > 0
      ? { lineHeight: input.lineHeight }
      : {}),
    ...(typeof input.letterSpacing === "number" &&
    Number.isFinite(input.letterSpacing)
      ? { letterSpacing: input.letterSpacing }
      : {}),
    ...(input.background
      ? { background: normalizeTextBackground(input.background) }
      : {}),
  };
}

/**
 * Named starting points offered by the Create menu.
 *
 * A wall label and an exhibit caption are the two shapes a gallery-style world
 * needs constantly, and both are the same component with different defaults.
 */
export type TextComponentPreset = "plain" | "panel" | "caption";

export function textComponentPresetInput(
  preset: TextComponentPreset | undefined,
): Partial<Omit<TextComponent, "id" | "type">> {
  if (preset === "panel") {
    return {
      text: "見出し",
      color: "#ffffff",
      fontSize: 0.28,
      maxWidth: 3,
      fontId: "noto-sans-jp",
      fontWeight: 700,
      textAlign: "center",
      background: {
        ...DEFAULT_TEXT_BACKGROUND,
        mode: "color",
        color: "#111827",
        opacity: 0.92,
        paddingX: 0.18,
        paddingY: 0.12,
        borderRadius: 0.08,
      },
    };
  }
  if (preset === "caption") {
    return {
      text: "作品名\n作者名, 制作年\n技法・素材",
      color: "#1f2937",
      fontSize: 0.06,
      maxWidth: 0.9,
      fontId: "noto-sans-jp",
      textAlign: "left",
      anchorX: "left",
      lineHeight: 1.5,
      background: {
        ...DEFAULT_TEXT_BACKGROUND,
        mode: "color",
        color: "#f8fafc",
        opacity: 1,
        paddingX: 0.05,
        paddingY: 0.04,
        borderRadius: 0.025,
      },
    };
  }
  return {};
}

/** Clamps a background to values the renderers can draw without guessing. */
export function normalizeTextBackground(
  input: Partial<TextBackground>,
): TextBackground {
  const mode: TextBackgroundMode =
    input.mode === "color" || input.mode === "texture" ? input.mode : "none";
  const textureAssetId =
    typeof input.textureAssetId === "string" && input.textureAssetId.trim()
      ? input.textureAssetId.trim()
      : undefined;
  return {
    mode,
    color:
      typeof input.color === "string" && input.color.trim()
        ? input.color
        : DEFAULT_TEXT_BACKGROUND.color,
    opacity: clampTextUnit(input.opacity, DEFAULT_TEXT_BACKGROUND.opacity),
    ...(textureAssetId ? { textureAssetId } : {}),
    paddingX: nonNegativeOr(input.paddingX, DEFAULT_TEXT_BACKGROUND.paddingX),
    paddingY: nonNegativeOr(input.paddingY, DEFAULT_TEXT_BACKGROUND.paddingY),
    ...(input.borderRadius === undefined ? {} : { borderRadius: nonNegativeOr(input.borderRadius, 0) }),
    fit: input.fit === "fixed" ? "fixed" : "text",
    width: positiveOr(input.width, DEFAULT_TEXT_BACKGROUND.width),
    height: positiveOr(input.height, DEFAULT_TEXT_BACKGROUND.height),
    offset: nonNegativeOr(input.offset, DEFAULT_TEXT_BACKGROUND.offset),
    doubleSided: input.doubleSided === true,
  };
}

function isValidTextBackgroundPatch(patch: TextBackgroundPatch): boolean {
  if (patch.mode !== undefined && !["none", "color", "texture"].includes(patch.mode)) {
    return false;
  }
  if (patch.fit !== undefined && !["text", "fixed"].includes(patch.fit)) return false;
  if (
    patch.color !== undefined &&
    (typeof patch.color !== "string" || !patch.color.trim())
  ) {
    return false;
  }
  if (
    patch.textureAssetId !== undefined &&
    typeof patch.textureAssetId !== "string"
  ) {
    return false;
  }
  if (
    patch.opacity !== undefined &&
    (!Number.isFinite(patch.opacity) || patch.opacity < 0 || patch.opacity > 1)
  ) {
    return false;
  }
  for (const value of [patch.paddingX, patch.paddingY, patch.offset, patch.borderRadius]) {
    if (value !== undefined && (!Number.isFinite(value) || value < 0)) return false;
  }
  for (const value of [patch.width, patch.height]) {
    if (value !== undefined && (!Number.isFinite(value) || value <= 0)) return false;
  }
  if (patch.doubleSided !== undefined && typeof patch.doubleSided !== "boolean") {
    return false;
  }
  return true;
}

/** Compares including the nested background, which a key-wise scan would miss. */
function textComponentsDiffer(left: TextComponent, right: TextComponent): boolean {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  for (const key of keys) {
    if (key === "background") continue;
    if (
      left[key as keyof TextComponent] !== right[key as keyof TextComponent]
    ) {
      return true;
    }
  }
  return JSON.stringify(left.background ?? null) !== JSON.stringify(right.background ?? null);
}

function clampTextUnit(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

function positiveOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : fallback;
}

function nonNegativeOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : fallback;
}

export function createMeshComponent(
  id: string,
  geometryAssetId: string,
  materialBindings: MaterialBinding[],
  options: {
    castShadow?: boolean;
    receiveShadow?: boolean;
    maxDistance?: number;
    sourceNodeIndex?: number;
    sourceNodeName?: string;
  } = {},
): MeshComponent {
  return {
    id,
    type: "mesh",
    enabled: true,
    geometryAssetId,
    geometry: {
      kind: "asset",
      assetId: geometryAssetId,
      ...(options.sourceNodeIndex !== undefined
        ? { sourceNodeIndex: options.sourceNodeIndex }
        : {}),
      ...(options.sourceNodeName?.trim()
        ? { sourceNodeName: options.sourceNodeName.trim() }
        : {}),
    },
    materialBindings: normalizeMaterialBindings(materialBindings),
    castShadow: options.castShadow ?? true,
    receiveShadow: options.receiveShadow ?? true,
    ...(options.maxDistance === undefined
      ? {}
      : { maxDistance: options.maxDistance }),
  };
}

export function createBuiltinPrimitiveMeshComponent(
  id: string,
  definition: BuiltinPrimitiveCreationDefinition,
  materialBindings: MaterialBinding[],
): MeshComponent {
  return {
    id,
    type: "mesh",
    enabled: true,
    // Kept readable by the first prototype while canonical readers use geometry.
    geometryAssetId: definition.creationId,
    geometry: {
      kind: "builtin-primitive",
      creationId: definition.creationId,
      primitive: definition.primitive,
    },
    materialBindings: normalizeMaterialBindings(materialBindings),
    castShadow: definition.castShadow,
    receiveShadow: definition.receiveShadow,
  };
}

/** Creates a height-sampled mesh which is stored entirely in the Scene document. */
export function createTerrainMeshComponent(
  id: string,
  materialAssetId: string,
  options: TerrainGeometryOptions = {},
): MeshComponent {
  return {
    id,
    type: "mesh",
    enabled: true,
    // Terrain is authored data, not an Asset Library geometry. Keep this
    // compatibility field readable for older callers which have no terrain arm.
    geometryAssetId: "terrain",
    geometry: {
      kind: "terrain",
      terrain: createTerrainGeometry(options),
    },
    materialBindings: [{ slot: TERRAIN_MATERIAL_SLOT, materialAssetId }],
    castShadow: true,
    receiveShadow: true,
  };
}

/** Creates an extruded-profile mesh stored entirely in the Scene document. */
export function createExtrudeMeshComponent(
  id: string,
  materialAssetId: string,
  extrude: ExtrudeGeometryData,
  options: { castShadow?: boolean; receiveShadow?: boolean } = {},
): MeshComponent {
  const error = validateXriftExtrudeProfile(extrude);
  if (error) throw new Error(error);
  return {
    id,
    type: "mesh",
    enabled: true,
    // Extrude is authored data, not an Asset Library geometry, like Terrain.
    geometryAssetId: "extrude",
    geometry: {
      kind: "extrude",
      extrude: {
        points: extrude.points.map(
          (point): [number, number] => [point[0], point[1]],
        ),
        depth: extrude.depth,
      },
    },
    materialBindings: [{ slot: "default", materialAssetId }],
    castShadow: options.castShadow ?? true,
    receiveShadow: options.receiveShadow ?? true,
  };
}

export function getExtrudeGeometry(
  mesh: MeshComponent,
): ExtrudeGeometryData | undefined {
  return mesh.geometry?.kind === "extrude" ? mesh.geometry.extrude : undefined;
}

export function getTerrainGeometry(
  mesh: MeshComponent,
): TerrainGeometry | undefined {
  return mesh.geometry?.kind === "terrain" ? mesh.geometry.terrain : undefined;
}

/** Applies one terrain brush stamp through the same Scene replacement boundary as Inspector edits. */
/** A Scene View stroke: sculpt the heights or paint one grass layer's mask. */
type TerrainGrassSceneBrushShape = {
  center: [number, number];
  radius: number;
  strength: number;
  grassLayerId?: string;
};

// Two single-literal arms rather than one with a union kind: the else branch
// of a discriminant check can only remove a constituent whose kind is exactly
// the compared literal, so a shared union kind would never narrow away.
export type TerrainSceneBrushOperation =
  | TerrainBrushOperation
  | (TerrainGrassSceneBrushShape & { kind: "grass-paint" })
  | (TerrainGrassSceneBrushShape & { kind: "grass-erase" });

export function applyTerrainBrushToScene(
  scene: SceneDocument,
  entityId: string,
  operation: TerrainSceneBrushOperation,
  componentId?: string,
): SceneDocument {
  const entity = scene.entities[entityId];
  const mesh = entity ? getMesh(entity, componentId) : undefined;
  const terrain = mesh ? getTerrainGeometry(mesh) : undefined;
  if (!mesh || !terrain) return scene;
  if (operation.kind === "grass-paint" || operation.kind === "grass-erase") {
    const grassOperation = operation;
    const layers = terrain.grass ?? [];
    const index = layers.findIndex(
      (layer) => layer.id === grassOperation.grassLayerId,
    );
    if (index < 0) return scene;
    const nextLayer = applyTerrainGrassBrush(terrain, layers[index], {
      mode: grassOperation.kind === "grass-paint" ? "paint" : "erase",
      center: grassOperation.center,
      radius: grassOperation.radius,
      strength: grassOperation.strength,
    });
    if (nextLayer === layers[index]) return scene;
    const grass = layers.map((layer, at) => (at === index ? nextLayer : layer));
    return replaceMesh(scene, entityId, mesh.id, {
      ...mesh,
      geometry: { kind: "terrain", terrain: { ...terrain, grass } },
    });
  }
  const nextTerrain = applyTerrainBrush(terrain, operation);
  if (nextTerrain === terrain || terrainHeightsEqual(terrain, nextTerrain)) {
    return scene;
  }
  return replaceMesh(scene, entityId, mesh.id, {
    ...mesh,
    geometry: { kind: "terrain", terrain: nextTerrain },
  });
}

/** Replaces a Terrain's grass layers through the normal Scene boundary. */
export function setTerrainGrassLayersInScene(
  scene: SceneDocument,
  entityId: string,
  grass: readonly TerrainGrassLayer[],
  componentId?: string,
): SceneDocument {
  const entity = scene.entities[entityId];
  const mesh = entity ? getMesh(entity, componentId) : undefined;
  const terrain = mesh ? getTerrainGeometry(mesh) : undefined;
  if (!mesh || !terrain) return scene;
  const nextTerrain =
    grass.length > 0
      ? { ...terrain, grass: [...grass] }
      : (({ grass: _dropped, ...rest }) => rest)(terrain);
  return replaceMesh(scene, entityId, mesh.id, {
    ...mesh,
    geometry: { kind: "terrain", terrain: nextTerrain },
  });
}

/** Resizes or resamples an authored Terrain through the normal Scene boundary. */
export function resampleTerrainInScene(
  scene: SceneDocument,
  entityId: string,
  options: Pick<TerrainGeometryOptions, "width" | "depth" | "resolution">,
  componentId?: string,
): SceneDocument {
  const entity = scene.entities[entityId];
  const mesh = entity ? getMesh(entity, componentId) : undefined;
  const terrain = mesh ? getTerrainGeometry(mesh) : undefined;
  if (!mesh || !terrain) return scene;
  const nextTerrain = resampleTerrainGeometry(terrain, options);
  if (nextTerrain === terrain || terrainHeightsEqual(terrain, nextTerrain)) {
    return scene;
  }
  return replaceMesh(scene, entityId, mesh.id, {
    ...mesh,
    geometry: { kind: "terrain", terrain: nextTerrain },
  });
}

export type ColliderSurfaceOptions = {
  enabled?: boolean;
  isTrigger?: boolean;
  friction?: number;
  restitution?: number;
  bodyType?: RigidBodyType;
  gravityScale?: number;
  linearDamping?: number;
  angularDamping?: number;
  canSleep?: boolean;
  ccd?: boolean;
  lockTranslations?: boolean;
  lockRotations?: boolean;
};

export type BoxColliderOptions = ColliderSurfaceOptions & {
  center?: Vec3;
  halfExtents?: Vec3;
  fitMode?: ColliderFitMode;
};

export type MeshColliderOptions = ColliderSurfaceOptions & {
  meshMode?: ColliderMeshMode;
};

export function createBoxColliderComponent(
  id: string,
  options: BoxColliderOptions = {},
): BoxColliderComponent {
  return {
    id,
    type: "collider",
    enabled: typeof options.enabled === "boolean" ? options.enabled : true,
    shape: "box",
    center: options.center && isFiniteVec3(options.center)
      ? cloneVec3(options.center)
      : [0, 0, 0],
    halfExtents:
      options.halfExtents && isPositiveVec3(options.halfExtents)
        ? cloneVec3(options.halfExtents)
        : [0.5, 0.5, 0.5],
    fitMode:
      options.fitMode && isColliderFitMode(options.fitMode)
        ? options.fitMode
        : "manual",
    isTrigger:
      typeof options.isTrigger === "boolean" ? options.isTrigger : false,
    friction:
      options.friction !== undefined && isValidFriction(options.friction)
        ? options.friction
        : 0.5,
    restitution:
      options.restitution !== undefined &&
      isValidRestitution(options.restitution)
        ? options.restitution
        : 0,
    ...normalizeRigidBodyOptions(options),
  };
}

export function createMeshColliderComponent(
  id: string,
  options: MeshColliderOptions = {},
): MeshColliderComponent {
  return {
    id,
    type: "collider",
    enabled: typeof options.enabled === "boolean" ? options.enabled : true,
    shape: "mesh",
    fitMode: "auto",
    meshMode:
      options.meshMode && isColliderMeshMode(options.meshMode)
        ? options.meshMode
        : "trimesh",
    isTrigger:
      typeof options.isTrigger === "boolean" ? options.isTrigger : false,
    friction:
      options.friction !== undefined && isValidFriction(options.friction)
        ? options.friction
        : 0.5,
    restitution:
      options.restitution !== undefined &&
      isValidRestitution(options.restitution)
        ? options.restitution
        : 0,
    ...normalizeRigidBodyOptions(options),
  };
}

export function getPrimaryMaterialAssetId(
  mesh: MeshComponent,
): string | undefined {
  return (
    mesh.materialBindings.find((binding) => binding.slot === "default")
      ?.materialAssetId ?? mesh.materialBindings[0]?.materialAssetId
  );
}

export function getTransform(
  entity: SceneEntity,
  componentId?: string,
): TransformComponent | undefined;
export function getTransform(
  scene: SceneDocument,
  entityId: string,
  componentId?: string,
): TransformComponent | undefined;
export function getTransform(
  entityOrScene: SceneEntity | SceneDocument,
  entityIdOrComponentId?: string,
  componentId?: string,
): TransformComponent | undefined {
  const isScene = "entities" in entityOrScene;
  const entity = isScene
    ? entityIdOrComponentId === undefined
      ? undefined
      : entityOrScene.entities[entityIdOrComponentId]
    : entityOrScene;
  const targetComponentId = isScene ? componentId : entityIdOrComponentId;

  return entity?.components.find(
    (candidate): candidate is TransformComponent =>
      candidate.type === "transform" &&
      (targetComponentId === undefined || candidate.id === targetComponentId),
  );
}

export function getMesh(
  entity: SceneEntity,
  componentId?: string,
): MeshComponent | undefined;
export function getMesh(
  scene: SceneDocument,
  entityId: string,
  componentId?: string,
): MeshComponent | undefined;
export function getMesh(
  entityOrScene: SceneEntity | SceneDocument,
  entityIdOrComponentId?: string,
  componentId?: string,
): MeshComponent | undefined {
  const isScene = "entities" in entityOrScene;
  const entity = isScene
    ? entityIdOrComponentId === undefined
      ? undefined
      : entityOrScene.entities[entityIdOrComponentId]
    : entityOrScene;
  const targetComponentId = isScene ? componentId : entityIdOrComponentId;

  return entity?.components.find(
    (candidate): candidate is MeshComponent =>
      candidate.type === "mesh" &&
      (targetComponentId === undefined || candidate.id === targetComponentId),
  );
}

export function getCollider(
  entity: SceneEntity,
  componentId?: string,
): ColliderComponent | undefined;
export function getCollider(
  scene: SceneDocument,
  entityId: string,
  componentId?: string,
): ColliderComponent | undefined;
export function getCollider(
  entityOrScene: SceneEntity | SceneDocument,
  entityIdOrComponentId?: string,
  componentId?: string,
): ColliderComponent | undefined {
  const isScene = "entities" in entityOrScene;
  const entity = isScene
    ? entityIdOrComponentId === undefined
      ? undefined
      : entityOrScene.entities[entityIdOrComponentId]
    : entityOrScene;
  const targetComponentId = isScene ? componentId : entityIdOrComponentId;

  return entity?.components.find(
    (candidate): candidate is ColliderComponent =>
      candidate.type === "collider" &&
      (targetComponentId === undefined || candidate.id === targetComponentId),
  );
}

export function getRigidBody(
  entity: SceneEntity,
  componentId?: string,
): RigidBodyComponent | undefined;
export function getRigidBody(
  scene: SceneDocument,
  entityId: string,
  componentId?: string,
): RigidBodyComponent | undefined;
export function getRigidBody(
  entityOrScene: SceneEntity | SceneDocument,
  entityIdOrComponentId?: string,
  componentId?: string,
): RigidBodyComponent | undefined {
  const isScene = "entities" in entityOrScene;
  const entity = isScene
    ? entityIdOrComponentId === undefined
      ? undefined
      : entityOrScene.entities[entityIdOrComponentId]
    : entityOrScene;
  const targetComponentId = isScene ? componentId : entityIdOrComponentId;

  return entity?.components.find(
    (candidate): candidate is RigidBodyComponent =>
      candidate.type === "rigid-body" &&
      (targetComponentId === undefined || candidate.id === targetComponentId),
  );
}

export type ColliderAutoFitBounds = {
  center: Vec3;
  halfExtents: Vec3;
};

const MIN_COLLIDER_HALF_EXTENT = 0.0001;

/** Resolves local bounds without baking the Entity Transform into the Collider. */
export function getColliderAutoFitBounds(
  mesh: MeshComponent,
  assets: AssetManifest,
): ColliderAutoFitBounds | null {
  if (mesh.geometry?.kind === "extrude") {
    if (!isExtrudeGeometryData(mesh.geometry.extrude)) return null;
    const { points, depth } = mesh.geometry.extrude;
    const xs = points.map((point) => point[0]);
    const ys = points.map((point) => point[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    return {
      center: [(minX + maxX) / 2, (minY + maxY) / 2, depth / 2],
      halfExtents: [
        Math.max((maxX - minX) / 2, MIN_COLLIDER_HALF_EXTENT),
        Math.max((maxY - minY) / 2, MIN_COLLIDER_HALF_EXTENT),
        Math.max(depth / 2, MIN_COLLIDER_HALF_EXTENT),
      ],
    };
  }
  if (mesh.geometry?.kind === "terrain") {
    const range = terrainHeightRange(mesh.geometry.terrain);
    return {
      center: [0, (range.min + range.max) / 2, 0],
      halfExtents: [
        mesh.geometry.terrain.width / 2,
        Math.max((range.max - range.min) / 2, MIN_COLLIDER_HALF_EXTENT),
        mesh.geometry.terrain.depth / 2,
      ],
    };
  }
  if (mesh.geometry?.kind === "builtin-primitive") {
    return getPrimitiveColliderBounds(mesh.geometry.primitive, mesh.cylinder);
  }

  const assetId =
    mesh.geometry?.kind === "asset"
      ? mesh.geometry.assetId
      : mesh.geometryAssetId;
  const geometry = getGeometryAsset(assets, assetId);
  if (geometry?.kind === "primitive") {
    return getPrimitiveColliderBounds(geometry.primitive, mesh.cylinder);
  }
  if (geometry?.kind === "model" && geometry.importMetadata) {
    const scale = geometry.importSettings.scale;
    if (!Number.isFinite(scale) || Math.abs(scale) < MIN_COLLIDER_HALF_EXTENT) {
      return null;
    }
    return colliderBoundsFromMinMax(
      geometry.importMetadata.bounds.min,
      geometry.importMetadata.bounds.max,
      scale,
    );
  }

  const legacyBuiltin = getBuiltinPrimitiveCreation(mesh.geometryAssetId);
  return legacyBuiltin
    ? getPrimitiveColliderBounds(legacyBuiltin.primitive, mesh.cylinder)
    : null;
}

export function fitBoxColliderToMesh(
  collider: BoxColliderComponent,
  mesh: MeshComponent,
  assets: AssetManifest,
): BoxColliderComponent {
  const bounds = getColliderAutoFitBounds(mesh, assets);
  if (!bounds) return collider;
  return {
    ...collider,
    center: cloneVec3(bounds.center),
    halfExtents: cloneVec3(bounds.halfExtents),
    fitMode: "auto",
  };
}

/**
 * Fits a box collider to raw local bounds, for shapes that have no Mesh
 * Component of their own — an expanded shared-Model node, whose extent comes
 * from its glTF node metadata. Bounds are taken as-is: the Entity chain
 * already carries any import scale.
 */
export function fitBoxColliderToLocalBounds(
  collider: BoxColliderComponent,
  min: Vec3,
  max: Vec3,
): BoxColliderComponent {
  const bounds = colliderBoundsFromMinMax(min, max, 1);
  if (!bounds) return collider;
  return {
    ...collider,
    center: cloneVec3(bounds.center),
    halfExtents: cloneVec3(bounds.halfExtents),
    fitMode: "auto",
  };
}

export function autoFitBoxCollider(
  scene: SceneDocument,
  assets: AssetManifest,
  entityId: string,
  componentId?: string,
): SceneDocument {
  const entity = scene.entities[entityId];
  const collider = entity
    ? componentId !== undefined
      ? getCollider(entity, componentId)
      : entity.components.find(
          (component): component is BoxColliderComponent =>
            component.type === "collider" && component.shape === "box",
        )
    : undefined;
  const mesh = entity ? getMesh(entity) : undefined;
  if (!entity || !collider || collider.shape !== "box" || !mesh) return scene;
  const fitted = fitBoxColliderToMesh(collider, mesh, assets);
  if (collidersEqual(collider, fitted)) return scene;
  return replaceCollider(scene, entityId, collider.id, fitted);
}

export type ColliderPatch = {
  /** Colliderだけを差し替える軽量Model。nullで描画Meshのジオメトリへ戻す。 */
  collisionModelAssetId?: string | null;
  enabled?: boolean;
  isTrigger?: boolean;
  friction?: number;
  restitution?: number;
  center?: Vec3;
  halfExtents?: Vec3;
  fitMode?: ColliderFitMode;
  meshMode?: ColliderMeshMode;
  bodyType?: RigidBodyType;
  gravityScale?: number;
  linearDamping?: number;
  angularDamping?: number;
  canSleep?: boolean;
  ccd?: boolean;
  lockTranslations?: boolean;
  lockRotations?: boolean;
};

/** Applies a parent Rigid Body edit atomically. */
export function updateRigidBodyComponent(
  scene: SceneDocument,
  entityId: string,
  patch: RigidBodyPatch,
  componentId?: string,
): SceneDocument {
  const entity = scene.entities[entityId];
  const current = entity ? getRigidBody(entity, componentId) : undefined;
  if (!entity || !current) return scene;
  if (patch.enabled !== undefined && typeof patch.enabled !== "boolean") {
    return scene;
  }
  if (patch.bodyType !== undefined && !isRigidBodyType(patch.bodyType)) {
    return scene;
  }
  if (
    patch.autoColliders !== undefined &&
    !isRigidBodyAutoColliders(patch.autoColliders)
  ) {
    return scene;
  }
  if (patch.isTrigger !== undefined && typeof patch.isTrigger !== "boolean") {
    return scene;
  }
  if (patch.friction !== undefined && !isValidFriction(patch.friction)) {
    return scene;
  }
  if (
    patch.restitution !== undefined &&
    !isValidRestitution(patch.restitution)
  ) {
    return scene;
  }
  if (
    patch.gravityScale !== undefined &&
    (!Number.isFinite(patch.gravityScale) || Math.abs(patch.gravityScale) > 100)
  ) {
    return scene;
  }
  for (const damping of [patch.linearDamping, patch.angularDamping]) {
    if (damping !== undefined && (!Number.isFinite(damping) || damping < 0)) {
      return scene;
    }
  }
  for (const value of [
    patch.canSleep,
    patch.ccd,
    patch.lockTranslations,
    patch.lockRotations,
  ]) {
    if (value !== undefined && typeof value !== "boolean") return scene;
  }

  const next: RigidBodyComponent = {
    ...current,
    ...patch,
  };
  if (
    !Object.keys(patch).some(
      (key) =>
        next[key as keyof RigidBodyComponent] !==
        current[key as keyof RigidBodyComponent],
    )
  ) {
    return scene;
  }
  return {
    ...scene,
    entities: {
      ...scene.entities,
      [entityId]: {
        ...entity,
        components: entity.components.map((component) =>
          component.id === current.id ? next : component,
        ),
      },
    },
  };
}

/** Applies a Collider edit atomically; an invalid field rejects the whole patch. */
export function updateColliderComponent(
  scene: SceneDocument,
  entityId: string,
  patch: ColliderPatch,
  componentId?: string,
): SceneDocument {
  const entity = scene.entities[entityId];
  const current = entity ? getCollider(entity, componentId) : undefined;
  if (!entity || !current) return scene;
  if (patch.enabled !== undefined && typeof patch.enabled !== "boolean") {
    return scene;
  }
  if (patch.isTrigger !== undefined && typeof patch.isTrigger !== "boolean") {
    return scene;
  }
  if (patch.bodyType !== undefined && !isRigidBodyType(patch.bodyType)) {
    return scene;
  }
  if (
    patch.gravityScale !== undefined &&
    (!Number.isFinite(patch.gravityScale) || Math.abs(patch.gravityScale) > 100)
  ) {
    return scene;
  }
  if (
    patch.linearDamping !== undefined &&
    (!Number.isFinite(patch.linearDamping) || patch.linearDamping < 0)
  ) {
    return scene;
  }
  if (
    patch.angularDamping !== undefined &&
    (!Number.isFinite(patch.angularDamping) || patch.angularDamping < 0)
  ) {
    return scene;
  }
  for (const value of [
    patch.canSleep,
    patch.ccd,
    patch.lockTranslations,
    patch.lockRotations,
  ]) {
    if (value !== undefined && typeof value !== "boolean") return scene;
  }
  if (patch.friction !== undefined && !isValidFriction(patch.friction)) {
    return scene;
  }
  if (
    patch.restitution !== undefined &&
    !isValidRestitution(patch.restitution)
  ) {
    return scene;
  }
  if (
    patch.fitMode !== undefined &&
    !isColliderFitMode(patch.fitMode)
  ) {
    return scene;
  }
  if (
    patch.meshMode !== undefined &&
    !isColliderMeshMode(patch.meshMode)
  ) {
    return scene;
  }

  const surface = {
    enabled: patch.enabled ?? current.enabled,
    isTrigger: patch.isTrigger ?? current.isTrigger,
    friction: patch.friction ?? current.friction,
    restitution: patch.restitution ?? current.restitution,
    bodyType: patch.bodyType ?? current.bodyType ?? "fixed",
    gravityScale: patch.gravityScale ?? current.gravityScale ?? 1,
    linearDamping: patch.linearDamping ?? current.linearDamping ?? 0,
    angularDamping: patch.angularDamping ?? current.angularDamping ?? 0,
    canSleep: patch.canSleep ?? current.canSleep ?? true,
    ccd: patch.ccd ?? current.ccd ?? false,
    lockTranslations:
      patch.lockTranslations ?? current.lockTranslations ?? false,
    lockRotations: patch.lockRotations ?? current.lockRotations ?? false,
  };
  let next: ColliderComponent;
  if (current.shape === "box") {
    if (patch.meshMode !== undefined) return scene;
    // 別ジオメトリを当てられるのはMesh Colliderだけ。Boxは寸法が本体。
    if (patch.collisionModelAssetId !== undefined) return scene;
    if (patch.center !== undefined && !isFiniteVec3(patch.center)) return scene;
    if (
      patch.halfExtents !== undefined &&
      !isPositiveVec3(patch.halfExtents)
    ) {
      return scene;
    }
    next = {
      ...current,
      ...surface,
      center:
        patch.center !== undefined
          ? cloneVec3(patch.center)
          : cloneVec3(current.center),
      halfExtents:
        patch.halfExtents !== undefined
          ? cloneVec3(patch.halfExtents)
          : cloneVec3(current.halfExtents),
      fitMode: patch.fitMode ?? current.fitMode,
    };
  } else {
    if (
      patch.center !== undefined ||
      patch.halfExtents !== undefined ||
      (patch.fitMode !== undefined && patch.fitMode !== "auto")
    ) {
      return scene;
    }
    const collisionModelAssetId =
      patch.collisionModelAssetId === undefined
        ? current.collisionModelAssetId
        : (patch.collisionModelAssetId ?? undefined);
    next = {
      ...current,
      ...surface,
      meshMode: patch.meshMode ?? current.meshMode,
      ...(collisionModelAssetId
        ? { collisionModelAssetId }
        : { collisionModelAssetId: undefined }),
    };
    if (!collisionModelAssetId) delete next.collisionModelAssetId;
  }
  if (collidersEqual(current, next)) return scene;
  return replaceCollider(scene, entityId, current.id, next);
}

/** Applies a light edit atomically; an invalid field rejects the whole patch. */
export function updateLightComponent(
  scene: SceneDocument,
  entityId: string,
  patch: LightPatch,
  componentId?: string,
): SceneDocument {
  const entity = scene.entities[entityId];
  const current = entity?.components.find(
    (component): component is LightComponent =>
      component.type === "light" &&
      (componentId === undefined || component.id === componentId),
  );
  if (!entity || !current) return scene;
  if (patch.enabled !== undefined && typeof patch.enabled !== "boolean") return scene;
  if (patch.bakeMode !== undefined && !LIGHT_BAKE_MODES.includes(patch.bakeMode)) return scene;
  if (patch.lightType !== undefined && !isLightType(patch.lightType)) return scene;
  if (
    patch.color !== undefined &&
    (typeof patch.color !== "string" || patch.color.trim().length === 0)
  ) {
    return scene;
  }
  if (
    patch.groundColor !== undefined &&
    (typeof patch.groundColor !== "string" || patch.groundColor.trim().length === 0)
  ) {
    return scene;
  }
  if (
    patch.intensity !== undefined &&
    (!Number.isFinite(patch.intensity) || patch.intensity < 0)
  ) {
    return scene;
  }
  if (patch.castShadow !== undefined && typeof patch.castShadow !== "boolean") return scene;
  if (patch.targetPosition !== undefined && (!Array.isArray(patch.targetPosition) || patch.targetPosition.length !== 3 || !patch.targetPosition.every(Number.isFinite) || patch.targetPosition.every((value) => value === 0))) return scene;
  if (patch.mapAssetId !== undefined && typeof patch.mapAssetId !== "string") return scene;
  if (patch.shadowIntensity !== undefined && (!Number.isFinite(patch.shadowIntensity) || patch.shadowIntensity < 0 || patch.shadowIntensity > 1)) return scene;
  if (patch.shadowStyle !== undefined && patch.shadowStyle !== "hard" && patch.shadowStyle !== "soft") return scene;
  if (patch.shadowMapSize !== undefined && ![256, 512, 1024, 2048, 4096].includes(patch.shadowMapSize)) return scene;
  if (patch.shadowMapWidth !== undefined && ![256, 512, 1024, 2048, 4096].includes(patch.shadowMapWidth)) return scene;
  if (patch.shadowMapHeight !== undefined && ![256, 512, 1024, 2048, 4096].includes(patch.shadowMapHeight)) return scene;
  if (patch.shadowRadius !== undefined && (!Number.isFinite(patch.shadowRadius) || patch.shadowRadius < 0)) return scene;
  if (patch.shadowBias !== undefined && (!Number.isFinite(patch.shadowBias) || Math.abs(patch.shadowBias) > 0.1)) return scene;
  if (patch.shadowNormalBias !== undefined && (!Number.isFinite(patch.shadowNormalBias) || patch.shadowNormalBias < 0 || patch.shadowNormalBias > 10)) return scene;
  if (patch.shadowBlurSamples !== undefined && (!Number.isInteger(patch.shadowBlurSamples) || patch.shadowBlurSamples < 1 || patch.shadowBlurSamples > 32)) return scene;
  if (patch.shadowAutoUpdate !== undefined && typeof patch.shadowAutoUpdate !== "boolean") return scene;
  if (patch.shadowCameraNear !== undefined && (!Number.isFinite(patch.shadowCameraNear) || patch.shadowCameraNear <= 0)) return scene;
  if (patch.shadowCameraFar !== undefined && (!Number.isFinite(patch.shadowCameraFar) || patch.shadowCameraFar <= 0)) return scene;
  for (const value of [patch.shadowCameraLeft, patch.shadowCameraRight, patch.shadowCameraTop, patch.shadowCameraBottom]) {
    if (value !== undefined && !Number.isFinite(value)) return scene;
  }
  if (patch.shadowFocus !== undefined && (!Number.isFinite(patch.shadowFocus) || patch.shadowFocus < 0 || patch.shadowFocus > 1)) return scene;
  if (patch.shadowAspect !== undefined && (!Number.isFinite(patch.shadowAspect) || patch.shadowAspect <= 0)) return scene;
  const directionalShadow = patch.lightType === "directional" || (patch.lightType === undefined && current.lightType === "directional");
  if ((patch.shadowCameraNear ?? current.shadowCameraNear ?? (directionalShadow ? 1 : 0.5)) >= (patch.shadowCameraFar ?? current.shadowCameraFar ?? (directionalShadow ? 400 : 500))) return scene;
  if (directionalShadow && (patch.shadowCameraLeft ?? current.shadowCameraLeft ?? -120) >= (patch.shadowCameraRight ?? current.shadowCameraRight ?? 120)) return scene;
  if (directionalShadow && (patch.shadowCameraBottom ?? current.shadowCameraBottom ?? -120) >= (patch.shadowCameraTop ?? current.shadowCameraTop ?? 120)) return scene;
  if (
    patch.distance !== undefined &&
    (!Number.isFinite(patch.distance) || patch.distance < 0)
  ) {
    return scene;
  }
  if (
    patch.decay !== undefined &&
    (!Number.isFinite(patch.decay) || patch.decay < 0)
  ) {
    return scene;
  }
  if (
    patch.angle !== undefined &&
    (!Number.isFinite(patch.angle) || patch.angle <= 0 || patch.angle > Math.PI / 2)
  ) {
    return scene;
  }
  if (
    patch.penumbra !== undefined &&
    (!Number.isFinite(patch.penumbra) || patch.penumbra < 0 || patch.penumbra > 1)
  ) {
    return scene;
  }
  if (
    (patch.width !== undefined &&
      (!Number.isFinite(patch.width) || patch.width <= 0)) ||
    (patch.height !== undefined &&
      (!Number.isFinite(patch.height) || patch.height <= 0))
  ) {
    return scene;
  }

  const next: LightComponent = {
    ...current,
    ...patch,
  };
  const changed = Object.keys(patch).some(
    (key) => next[key as keyof LightComponent] !== current[key as keyof LightComponent],
  );
  if (!changed) return scene;
  return {
    ...scene,
    entities: {
      ...scene.entities,
      [entityId]: {
        ...entity,
        components: entity.components.map((component) =>
          component.id === current.id ? next : component,
        ),
      },
    },
  };
}

/** Applies editable SDF Text properties atomically. */
export function updateTextComponent(
  scene: SceneDocument,
  entityId: string,
  patch: TextPatch,
  componentId?: string,
): SceneDocument {
  const entity = scene.entities[entityId];
  const current = entity?.components.find(
    (component): component is TextComponent =>
      component.type === "text" &&
      (componentId === undefined || component.id === componentId),
  );
  if (!entity || !current) return scene;
  if (patch.enabled !== undefined && typeof patch.enabled !== "boolean") return scene;
  if (
    patch.text !== undefined &&
    (typeof patch.text !== "string" || patch.text.length > 10_000)
  ) {
    return scene;
  }
  for (const color of [patch.color, patch.outlineColor]) {
    if (color !== undefined && (typeof color !== "string" || !color.trim())) {
      return scene;
    }
  }
  if (
    patch.fontSize !== undefined &&
    (!Number.isFinite(patch.fontSize) || patch.fontSize <= 0)
  ) {
    return scene;
  }
  if (
    patch.maxWidth !== undefined &&
    (!Number.isFinite(patch.maxWidth) || patch.maxWidth <= 0)
  ) {
    return scene;
  }
  if (
    patch.outlineWidth !== undefined &&
    (!Number.isFinite(patch.outlineWidth) || patch.outlineWidth < 0)
  ) {
    return scene;
  }
  if (
    patch.anchorX !== undefined &&
    !["left", "center", "right"].includes(patch.anchorX)
  ) {
    return scene;
  }
  if (
    patch.anchorY !== undefined &&
    !["top", "middle", "bottom"].includes(patch.anchorY)
  ) {
    return scene;
  }
  if (
    patch.textAlign !== undefined &&
    !["left", "center", "right", "justify"].includes(patch.textAlign)
  ) {
    return scene;
  }
  if (
    patch.lineHeight !== undefined &&
    (!Number.isFinite(patch.lineHeight) || patch.lineHeight <= 0)
  ) {
    return scene;
  }
  if (
    patch.letterSpacing !== undefined &&
    !Number.isFinite(patch.letterSpacing)
  ) {
    return scene;
  }
  // An unknown font id would resolve to no file at all, so the Text would
  // silently fall back rather than showing the lettering that was asked for.
  if (
    patch.fontId !== undefined &&
    patch.fontId !== AUTOMATIC_TEXT_FONT_ID &&
    !getTextFontDefinition(patch.fontId)
  ) {
    return scene;
  }
  if (
    patch.fontWeight !== undefined &&
    (!Number.isInteger(patch.fontWeight) ||
      patch.fontWeight < 100 ||
      patch.fontWeight > 900)
  ) {
    return scene;
  }
  const { background: backgroundPatch, ...scalarPatch } = patch;
  if (backgroundPatch && !isValidTextBackgroundPatch(backgroundPatch)) return scene;
  if (
    scalarPatch.fontAssetId !== undefined &&
    scalarPatch.fontAssetId !== "" &&
    typeof scalarPatch.fontAssetId !== "string"
  ) {
    return scene;
  }
  const mergedFontId = scalarPatch.fontId ?? current.fontId;
  const next: TextComponent = {
    ...current,
    ...scalarPatch,
    ...(backgroundPatch
      ? {
          background: normalizeTextBackground({
            ...(current.background ?? DEFAULT_TEXT_BACKGROUND),
            ...backgroundPatch,
          }),
        }
      : {}),
  };
  // An empty id is how the Inspector says "back to the catalog font"; storing
  // it would leave two spellings of the same document state.
  if (scalarPatch.fontAssetId === "") delete next.fontAssetId;
  // The automatic font is the absence of a choice, not a font id: storing the
  // sentinel would leave two spellings of the same document state.
  if (scalarPatch.fontId === AUTOMATIC_TEXT_FONT_ID) delete next.fontId;
  // The chosen family may not publish the requested weight; snapping here keeps
  // the document in step with the file the renderers will actually request.
  if (scalarPatch.fontId !== undefined || scalarPatch.fontWeight !== undefined) {
    const font = getTextFontDefinition(next.fontId ?? mergedFontId);
    if (font) next.fontWeight = resolveTextFontWeight(font, next.fontWeight);
  }
  if (!textComponentsDiffer(current, next)) return scene;
  return {
    ...scene,
    entities: {
      ...scene.entities,
      [entityId]: {
        ...entity,
        components: entity.components.map((component) =>
          component.id === current.id ? next : component,
        ),
      },
    },
  };
}

export function createImageComponent(
  id: string,
  input: Partial<Omit<ImageComponent, "id" | "type">> = {},
): ImageComponent | null {
  const normalizedId = id.trim();
  if (!normalizedId) return null;
  const textureAssetId =
    typeof input.textureAssetId === "string" && input.textureAssetId.trim()
      ? input.textureAssetId.trim()
      : undefined;
  return {
    id: normalizedId,
    type: "image",
    enabled: input.enabled ?? true,
    ...(textureAssetId ? { textureAssetId } : {}),
    width: positiveOr(input.width, DEFAULT_IMAGE_QUAD_CONFIG.width),
    ...(typeof input.height === "number" &&
    Number.isFinite(input.height) &&
    input.height > 0
      ? { height: input.height }
      : {}),
    anchorX:
      input.anchorX === "left" || input.anchorX === "right"
        ? input.anchorX
        : "center",
    anchorY:
      input.anchorY === "top" || input.anchorY === "bottom"
        ? input.anchorY
        : "middle",
    color:
      typeof input.color === "string" && input.color.trim()
        ? input.color
        : DEFAULT_IMAGE_QUAD_CONFIG.color,
    opacity: clampTextUnit(input.opacity, DEFAULT_IMAGE_QUAD_CONFIG.opacity),
    alphaMode: input.alphaMode === "blend" ? "blend" : "cutout",
    doubleSided: input.doubleSided === true,
    lit: input.lit === true,
  };
}

/** Applies an Image edit atomically; an invalid field rejects the patch. */
export function updateImageComponent(
  scene: SceneDocument,
  entityId: string,
  patch: ImagePatch,
  componentId?: string,
): SceneDocument {
  const entity = scene.entities[entityId];
  const current = entity?.components.find(
    (component): component is ImageComponent =>
      component.type === "image" &&
      (componentId === undefined || component.id === componentId),
  );
  if (!entity || !current) return scene;
  if (patch.enabled !== undefined && typeof patch.enabled !== "boolean") return scene;
  if (
    patch.textureAssetId !== undefined &&
    typeof patch.textureAssetId !== "string"
  ) {
    return scene;
  }
  if (
    patch.width !== undefined &&
    (!Number.isFinite(patch.width) || patch.width <= 0)
  ) {
    return scene;
  }
  if (
    patch.height !== undefined &&
    patch.height !== null &&
    (!Number.isFinite(patch.height) || patch.height <= 0)
  ) {
    return scene;
  }
  if (
    patch.anchorX !== undefined &&
    !["left", "center", "right"].includes(patch.anchorX)
  ) {
    return scene;
  }
  if (
    patch.anchorY !== undefined &&
    !["top", "middle", "bottom"].includes(patch.anchorY)
  ) {
    return scene;
  }
  if (
    patch.color !== undefined &&
    (typeof patch.color !== "string" || !patch.color.trim())
  ) {
    return scene;
  }
  if (
    patch.opacity !== undefined &&
    (!Number.isFinite(patch.opacity) || patch.opacity < 0 || patch.opacity > 1)
  ) {
    return scene;
  }
  if (
    patch.alphaMode !== undefined &&
    !["cutout", "blend"].includes(patch.alphaMode)
  ) {
    return scene;
  }
  for (const flag of [patch.doubleSided, patch.lit]) {
    if (flag !== undefined && typeof flag !== "boolean") return scene;
  }
  const { height: heightPatch, textureAssetId: texturePatch, ...rest } = patch;
  const next: ImageComponent = { ...current, ...rest };
  // An empty id is how the Inspector says「画像を外す」; storing it would leave
  // two spellings of the same document state.
  if (texturePatch !== undefined) {
    const trimmed = texturePatch.trim();
    if (trimmed) next.textureAssetId = trimmed;
    else delete next.textureAssetId;
  }
  // `null` means「画像の縦横比に合わせる」, which is the absence of a height
  // rather than a height of nothing.
  if (heightPatch === null) delete next.height;
  else if (heightPatch !== undefined) next.height = heightPatch;
  const keys = new Set([...Object.keys(current), ...Object.keys(next)]);
  let changed = false;
  for (const key of keys) {
    if (
      current[key as keyof ImageComponent] !== next[key as keyof ImageComponent]
    ) {
      changed = true;
      break;
    }
  }
  if (!changed) return scene;
  return {
    ...scene,
    entities: {
      ...scene.entities,
      [entityId]: {
        ...entity,
        components: entity.components.map((component) =>
          component.id === current.id ? next : component,
        ),
      },
    },
  };
}

/** Applies an Audio Source edit atomically; an invalid field rejects the patch. */
export function updateAudioSourceComponent(
  scene: SceneDocument,
  entityId: string,
  patch: AudioSourcePatch,
  componentId?: string,
): SceneDocument {
  const entity = scene.entities[entityId];
  const current = entity?.components.find(
    (component): component is AudioSourceComponent =>
      component.type === "audio-source" &&
      (componentId === undefined || component.id === componentId),
  );
  if (!entity || !current) return scene;
  if (patch.enabled !== undefined && typeof patch.enabled !== "boolean") return scene;
  if (
    patch.audioAssetId !== undefined &&
    (typeof patch.audioAssetId !== "string" ||
      patch.audioAssetId.trim().length > 256)
  ) {
    return scene;
  }
  if (
    patch.volume !== undefined &&
    (!Number.isFinite(patch.volume) || patch.volume < 0 || patch.volume > 1)
  ) {
    return scene;
  }
  if (patch.loop !== undefined && typeof patch.loop !== "boolean") return scene;
  if (patch.autoplay !== undefined && typeof patch.autoplay !== "boolean") return scene;
  if (patch.spatial !== undefined && typeof patch.spatial !== "boolean") return scene;
  if (
    patch.refDistance !== undefined &&
    (!Number.isFinite(patch.refDistance) || patch.refDistance <= 0)
  ) {
    return scene;
  }
  if (
    patch.rolloffFactor !== undefined &&
    (!Number.isFinite(patch.rolloffFactor) || patch.rolloffFactor < 0)
  ) {
    return scene;
  }
  if (
    patch.maxDistance !== undefined &&
    (!Number.isFinite(patch.maxDistance) || patch.maxDistance <= 0)
  ) {
    return scene;
  }

  const refDistance = patch.refDistance ?? current.refDistance;
  const maxDistance = patch.maxDistance ?? current.maxDistance;
  if (maxDistance < refDistance) return scene;
  const next: AudioSourceComponent = {
    ...current,
    ...patch,
    audioAssetId:
      patch.audioAssetId !== undefined
        ? patch.audioAssetId.trim()
        : current.audioAssetId ?? "",
    refDistance,
    maxDistance,
  };
  const changed = Object.keys(patch).some(
    (key) =>
      next[key as keyof AudioSourceComponent] !==
      current[key as keyof AudioSourceComponent],
  );
  if (!changed) return scene;
  return {
    ...scene,
    entities: {
      ...scene.entities,
      [entityId]: {
        ...entity,
        components: entity.components.map((component) =>
          component.id === current.id ? next : component,
        ),
      },
    },
  };
}

/** Applies an Animation playback edit atomically. */
export type InteractionTriggerPatch = Partial<
  Pick<InteractionTriggerComponent, "enabled" | "interactivityAssetId" | "entityReferences">
>;

/**
 * Updates an Interaction Trigger Component.
 *
 * `entityReferences` mirrors the Script Component's: the Entities the graph
 * writes to are recorded on the Component so a Prefab copy or an Entity id
 * remap can follow them, and so the compiler can see them without reading the
 * graph.
 */
export function updateInteractionTriggerComponent(
  scene: SceneDocument,
  entityId: string,
  componentId: string,
  patch: InteractionTriggerPatch,
): SceneDocument {
  const entity = scene.entities[entityId];
  const current = entity?.components.find(
    (component): component is InteractionTriggerComponent =>
      component.type === "interaction-trigger" && component.id === componentId,
  );
  if (!entity || !current) return scene;
  if (patch.enabled !== undefined && typeof patch.enabled !== "boolean") return scene;
  if (
    patch.interactivityAssetId !== undefined &&
    (typeof patch.interactivityAssetId !== "string" ||
      !patch.interactivityAssetId.trim())
  ) {
    return scene;
  }
  if (
    patch.entityReferences !== undefined &&
    (!Array.isArray(patch.entityReferences) ||
      patch.entityReferences.some((value) => typeof value !== "string" || !value))
  ) {
    return scene;
  }
  const next: InteractionTriggerComponent = {
    ...current,
    ...patch,
    ...(patch.interactivityAssetId !== undefined
      ? { interactivityAssetId: patch.interactivityAssetId.trim() }
      : {}),
    ...(patch.entityReferences !== undefined
      ? { entityReferences: [...new Set(patch.entityReferences)] }
      : {}),
  };
  if (
    next.enabled === current.enabled &&
    next.interactivityAssetId === current.interactivityAssetId &&
    next.entityReferences.join("\u0000") ===
      current.entityReferences.join("\u0000")
  ) {
    return scene;
  }
  return {
    ...scene,
    entities: {
      ...scene.entities,
      [entityId]: {
        ...entity,
        components: entity.components.map((component) =>
          component.id === componentId ? next : component,
        ),
      },
    },
  };
}

/** Applies an explicit Entity-scoped vegetation wind edit atomically. */
export function updateVegetationWindComponent(
  scene: SceneDocument,
  entityId: string,
  patch: VegetationWindPatch,
  componentId?: string,
): SceneDocument {
  const entity = scene.entities[entityId];
  const current = entity?.components.find(
    (component): component is VegetationWindComponent =>
      component.type === "vegetation-wind" &&
      (componentId === undefined || component.id === componentId),
  );
  if (!entity || !current) return scene;
  if (patch.enabled !== undefined && typeof patch.enabled !== "boolean") {
    return scene;
  }
  for (const value of [
    patch.windStrength,
    patch.windSpeed,
    patch.gustStrength,
  ]) {
    if (value !== undefined && (!Number.isFinite(value) || value < 0)) {
      return scene;
    }
  }
  const next: VegetationWindComponent = { ...current, ...patch };
  const changed = Object.keys(patch).some(
    (key) =>
      next[key as keyof VegetationWindComponent] !==
      current[key as keyof VegetationWindComponent],
  );
  if (!changed) return scene;
  return {
    ...scene,
    entities: {
      ...scene.entities,
      [entityId]: {
        ...entity,
        components: entity.components.map((component) =>
          component.id === current.id ? next : component,
        ),
      },
    },
  };
}

function getPrimitiveColliderBounds(
  primitive: PrimitiveGeometry,
  cylinder?: XriftCylinderGeometryOptions,
): ColliderAutoFitBounds {
  if (primitive === "plane") {
    return { center: [0, 0, 0], halfExtents: [0.5, 0.5, 0.01] };
  }
  if (primitive === "cylinder" && cylinder) {
    const resolved = resolveXriftCylinderGeometryOptions(cylinder);
    const maxRadius = Math.max(resolved.radiusTop, resolved.radiusBottom);
    return {
      center: [0, 0, 0],
      halfExtents: [
        Math.max(maxRadius, MIN_COLLIDER_HALF_EXTENT),
        Math.max(resolved.height / 2, MIN_COLLIDER_HALF_EXTENT),
        Math.max(maxRadius, MIN_COLLIDER_HALF_EXTENT),
      ],
    };
  }
  return { center: [0, 0, 0], halfExtents: [0.5, 0.5, 0.5] };
}

function colliderBoundsFromMinMax(
  min: Vec3,
  max: Vec3,
  scale: number,
): ColliderAutoFitBounds | null {
  if (!isFiniteVec3(min) || !isFiniteVec3(max)) return null;
  const scaledMin: Vec3 = [min[0] * scale, min[1] * scale, min[2] * scale];
  const scaledMax: Vec3 = [max[0] * scale, max[1] * scale, max[2] * scale];
  const low: Vec3 = [
    Math.min(scaledMin[0], scaledMax[0]),
    Math.min(scaledMin[1], scaledMax[1]),
    Math.min(scaledMin[2], scaledMax[2]),
  ];
  const high: Vec3 = [
    Math.max(scaledMin[0], scaledMax[0]),
    Math.max(scaledMin[1], scaledMax[1]),
    Math.max(scaledMin[2], scaledMax[2]),
  ];
  return {
    center: [
      (low[0] + high[0]) / 2,
      (low[1] + high[1]) / 2,
      (low[2] + high[2]) / 2,
    ],
    halfExtents: [
      Math.max((high[0] - low[0]) / 2, MIN_COLLIDER_HALF_EXTENT),
      Math.max((high[1] - low[1]) / 2, MIN_COLLIDER_HALF_EXTENT),
      Math.max((high[2] - low[2]) / 2, MIN_COLLIDER_HALF_EXTENT),
    ],
  };
}

export function getMeshMaterialSlots(
  mesh: MeshComponent,
  assets: AssetManifest,
): MaterialSlotDefinition[] {
  if (mesh.geometry?.kind === "terrain") {
    return [{ slot: TERRAIN_MATERIAL_SLOT, name: "Terrain" }];
  }
  if (mesh.geometry?.kind === "extrude") {
    return [{ slot: "default", name: "Default" }];
  }
  if (mesh.geometry?.kind === "builtin-primitive") {
    return (
      getBuiltinPrimitiveCreation(mesh.geometry.creationId)?.materialSlots.map(
        (slot) => ({ ...slot }),
      ) ?? []
    );
  }

  const assetId =
    mesh.geometry?.kind === "asset"
      ? mesh.geometry.assetId
      : mesh.geometryAssetId;
  const geometry = getGeometryAsset(assets, assetId);
  if (geometry) {
    const slots = getGeometryMaterialSlots(geometry);
    const sourceNodeIndex =
      mesh.geometry?.kind === "asset"
        ? mesh.geometry.sourceNodeIndex
        : undefined;
    const node =
      geometry.kind === "model" && sourceNodeIndex !== undefined
        ? (geometry.importMetadata?.openBrush?.nodes?.length
            ? geometry.importMetadata.openBrush.nodes
            : geometry.importMetadata?.nodes
          )?.find(
            (candidate) => candidate.sourceNodeIndex === sourceNodeIndex,
          )
        : undefined;
    if (node) {
      const sourceIndices = new Set(node.sourceMaterialIndices);
      return slots.filter(
        (slot) =>
          slot.sourceMaterialIndex !== undefined &&
          sourceIndices.has(slot.sourceMaterialIndex),
      );
    }
    return slots;
  }

  return (
    getBuiltinPrimitiveCreation(mesh.geometryAssetId)?.materialSlots.map(
      (slot) => ({ ...slot }),
    ) ?? []
  );
}

export function setMeshMaterialBinding(
  scene: SceneDocument,
  assets: AssetManifest,
  entityId: string,
  slot: string,
  materialAssetId: string | null,
  componentId?: string,
  sourceNodeIndex?: number,
): SceneDocument {
  const entity = scene.entities[entityId];
  const mesh = entity ? getMesh(entity, componentId) : undefined;
  const normalizedSlot = slot.trim();
  if (!entity || !mesh || normalizedSlot.length === 0) return scene;

  const availableSlots = getMeshMaterialSlots(mesh, assets);
  if (!availableSlots.some((candidate) => candidate.slot === normalizedSlot)) {
    return scene;
  }
  if (materialAssetId !== null && !getMaterialAsset(assets, materialAssetId)) {
    return scene;
  }

  const nextBindings = mesh.materialBindings.filter(
    (binding) =>
      binding.slot !== normalizedSlot ||
      binding.sourceNodeIndex !== sourceNodeIndex,
  );
  if (materialAssetId !== null) {
    nextBindings.push({
      slot: normalizedSlot,
      materialAssetId,
      ...(sourceNodeIndex === undefined ? {} : { sourceNodeIndex }),
    });
  }
  const normalized = orderMaterialBindings(
    normalizeMaterialBindings(nextBindings),
    availableSlots,
  );
  if (materialBindingsEqual(normalized, mesh.materialBindings)) return scene;
  return replaceMesh(scene, entityId, mesh.id, {
    ...mesh,
    materialBindings: normalized,
  });
}

export type MeshShadowPatch = {
  castShadow?: boolean;
  receiveShadow?: boolean;
};

export const MESH_MAX_DISTANCE_MIN = 0.1;
export const MESH_MAX_DISTANCE_MAX = 1_000_000;

export type MeshVisibilityPatch = {
  /** `null` clears the authored cutoff and restores scene camera.far behavior. */
  maxDistance?: number | null;
  /** `null` clears the authored order and restores the renderer's own sorting. */
  renderOrder?: number | null;
};

/** Beyond this the value stops being an ordering and becomes a guess. */
export const MESH_RENDER_ORDER_LIMIT = 1000;

export function updateMeshShadowSettings(
  scene: SceneDocument,
  entityId: string,
  patch: MeshShadowPatch,
  componentId?: string,
): SceneDocument {
  const entity = scene.entities[entityId];
  const mesh = entity ? getMesh(entity, componentId) : undefined;
  if (!entity || !mesh) return scene;

  const castShadow =
    typeof patch.castShadow === "boolean"
      ? patch.castShadow
      : mesh.castShadow;
  const receiveShadow =
    typeof patch.receiveShadow === "boolean"
      ? patch.receiveShadow
      : mesh.receiveShadow;
  if (
    castShadow === mesh.castShadow &&
    receiveShadow === mesh.receiveShadow
  ) {
    return scene;
  }
  return replaceMesh(scene, entityId, mesh.id, {
    ...mesh,
    castShadow,
    receiveShadow,
  });
}

export type MeshLightBakePatch = {
  enabled?: boolean;
  /** `null` は倍率の指定を外して1へ戻す。 */
  scale?: number | null;
};

/** Meshをライトベイクの対象にする、または外す。細かさの倍率もここで変える。 */
export function updateMeshLightBakeSettings(
  scene: SceneDocument,
  entityId: string,
  patch: MeshLightBakePatch,
  componentId?: string,
): SceneDocument {
  const entity = scene.entities[entityId];
  const mesh = entity ? getMesh(entity, componentId) : undefined;
  if (!entity || !mesh) return scene;
  if (patch.enabled !== undefined && typeof patch.enabled !== "boolean") return scene;
  if (
    patch.scale !== undefined &&
    patch.scale !== null &&
    (!Number.isFinite(patch.scale) ||
      patch.scale < MESH_LIGHT_BAKE_SCALE_MIN ||
      patch.scale > MESH_LIGHT_BAKE_SCALE_MAX)
  ) {
    return scene;
  }
  const enabled = patch.enabled ?? mesh.lightBake?.enabled ?? false;
  const scale = patch.scale === undefined ? mesh.lightBake?.scale : (patch.scale ?? undefined);
  const normalizedScale = scale === 1 ? undefined : scale;
  if (
    enabled === (mesh.lightBake?.enabled ?? false) &&
    normalizedScale === mesh.lightBake?.scale
  ) {
    return scene;
  }
  const next: MeshComponent = { ...mesh };
  if (!enabled && normalizedScale === undefined) {
    // 対象外で倍率も既定なら、項目ごと持たない。保存した文書を既定の形に保つ。
    delete next.lightBake;
  } else {
    next.lightBake = {
      enabled,
      ...(normalizedScale !== undefined ? { scale: normalizedScale } : {}),
    };
  }
  return replaceMesh(scene, entityId, mesh.id, next);
}

export function updateMeshVisibilitySettings(
  scene: SceneDocument,
  entityId: string,
  patch: MeshVisibilityPatch,
  componentId?: string,
): SceneDocument {
  const entity = scene.entities[entityId];
  const mesh = entity ? getMesh(entity, componentId) : undefined;
  if (!entity || !mesh) return scene;
  if (patch.maxDistance === undefined && patch.renderOrder === undefined) {
    return scene;
  }
  if (
    patch.maxDistance !== undefined &&
    patch.maxDistance !== null &&
    (!Number.isFinite(patch.maxDistance) ||
      patch.maxDistance < MESH_MAX_DISTANCE_MIN ||
      patch.maxDistance > MESH_MAX_DISTANCE_MAX)
  ) {
    return scene;
  }
  if (
    patch.renderOrder !== undefined &&
    patch.renderOrder !== null &&
    (!Number.isSafeInteger(patch.renderOrder) ||
      Math.abs(patch.renderOrder) > MESH_RENDER_ORDER_LIMIT)
  ) {
    return scene;
  }
  const next = { ...mesh };
  if (patch.maxDistance === null) {
    delete next.maxDistance;
  } else if (patch.maxDistance !== undefined) {
    next.maxDistance = patch.maxDistance;
  }
  // Zero is the renderer's own ordering, so storing it would be a value that
  // means "no value". Clearing keeps the document free of inert keys.
  if (patch.renderOrder === null || patch.renderOrder === 0) {
    delete next.renderOrder;
  } else if (patch.renderOrder !== undefined) {
    next.renderOrder = patch.renderOrder;
  }
  if (
    next.maxDistance === mesh.maxDistance &&
    next.renderOrder === mesh.renderOrder
  ) {
    return scene;
  }
  return replaceMesh(scene, entityId, mesh.id, next);
}

export function getMeshPrimitiveKind(
  mesh: MeshComponent,
  assets: AssetManifest,
): PrimitiveGeometry | undefined {
  if (mesh.geometry?.kind === "builtin-primitive") {
    return mesh.geometry.primitive;
  }
  if (mesh.geometry?.kind === "terrain" || mesh.geometry?.kind === "extrude") {
    return undefined;
  }
  const assetId =
    mesh.geometry?.kind === "asset" ? mesh.geometry.assetId : mesh.geometryAssetId;
  const asset = getGeometryAsset(assets, assetId);
  if (asset?.kind === "primitive") return asset.primitive;
  return getBuiltinPrimitiveCreation(assetId)?.primitive;
}

export function updateMeshCylinderSettings(
  scene: SceneDocument,
  assets: AssetManifest,
  entityId: string,
  patch: XriftCylinderGeometryOptions | null,
  componentId?: string,
): SceneDocument {
  const entity = scene.entities[entityId];
  const mesh = entity ? getMesh(entity, componentId) : undefined;
  if (!entity || !mesh) return scene;
  if (getMeshPrimitiveKind(mesh, assets) !== "cylinder") return scene;

  let nextCylinder: XriftCylinderGeometryOptions | undefined;
  if (patch === null) {
    nextCylinder = undefined;
  } else {
    const merged: XriftCylinderGeometryOptions = {
      ...mesh.cylinder,
      ...patch,
    };
    if (validateXriftCylinderGeometryOptions(merged) !== null) {
      return scene;
    }
    nextCylinder = normalizeXriftCylinderGeometryOptions(merged);
  }
  if (JSON.stringify(nextCylinder) === JSON.stringify(mesh.cylinder)) {
    return scene;
  }
  const next: MeshComponent = { ...mesh };
  if (nextCylinder === undefined) {
    delete next.cylinder;
  } else {
    next.cylinder = nextCylinder;
  }
  return replaceMesh(scene, entityId, mesh.id, next);
}

export function updateMeshGeometryAsset(
  scene: SceneDocument,
  assets: AssetManifest,
  entityId: string,
  geometryAssetId: string,
  componentId?: string,
): SceneDocument {
  const entity = scene.entities[entityId];
  const mesh = entity ? getMesh(entity, componentId) : undefined;
  const geometry = getGeometryAsset(assets, geometryAssetId);
  if (!entity || !mesh || !geometry) return scene;

  const slots = getGeometryMaterialSlots(geometry);
  const materialBindings = slots.flatMap((slot) => {
    const current = mesh.materialBindings.find(
      (binding) => binding.slot === slot.slot,
    );
    const materialAssetId =
      current?.materialAssetId ?? slot.defaultMaterialAssetId;
    return materialAssetId && getMaterialAsset(assets, materialAssetId)
      ? [{ slot: slot.slot, materialAssetId }]
      : [];
  });
  const next: MeshComponent = {
    ...mesh,
    geometryAssetId,
    geometry: { kind: "asset", assetId: geometryAssetId },
    materialBindings,
    modelPose: undefined,
  };
  if (geometry.kind !== "primitive" || geometry.primitive !== "cylinder") {
    delete next.cylinder;
  }
  return replaceMesh(scene, entityId, mesh.id, next);
}

export type TransformPatch = Partial<
  Pick<TransformComponent, "position" | "rotation" | "scale">
>;

export function updateEntityTransform(
  scene: SceneDocument,
  entityId: string,
  patch: TransformPatch,
  componentId?: string,
): SceneDocument {
  const entity = scene.entities[entityId];
  if (!entity) return scene;

  const current = getTransform(entity, componentId);
  if (!current) return scene;

  const position =
    patch.position && isFiniteVec3(patch.position)
      ? cloneVec3(patch.position)
      : cloneVec3(current.position);
  const rotation =
    patch.rotation && isFiniteVec3(patch.rotation)
      ? cloneVec3(patch.rotation)
      : cloneVec3(current.rotation);
  const scale =
    patch.scale && isValidScale(patch.scale)
      ? cloneVec3(patch.scale)
      : cloneVec3(current.scale);

  if (
    vectorsEqual(position, current.position) &&
    vectorsEqual(rotation, current.rotation) &&
    vectorsEqual(scale, current.scale)
  ) {
    return scene;
  }

  const components = entity.components.map((candidate) =>
    candidate.id === current.id && candidate.type === "transform"
      ? { ...candidate, position, rotation, scale }
      : candidate,
  );

  return {
    ...scene,
    entities: {
      ...scene.entities,
      [entityId]: { ...entity, components },
    },
  };
}

export type AddBuiltinAssetEntityResult = {
  scene: SceneDocument;
  entityId: string;
};

function getBuiltinPrimitive(
  assets: AssetManifest,
  geometryAssetId: string,
): PrimitiveAsset | undefined {
  const asset = assets.assets[geometryAssetId];
  return asset?.kind === "primitive" && asset.source.kind === "builtin"
    ? asset
    : undefined;
}

function defaultTransformForPrimitive(asset: PrimitiveAsset): {
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
} {
  if (asset.primitive === "plane") {
    return {
      position: [0, 0, 0],
      rotation: [-Math.PI / 2, 0, 0],
      scale: [6, 6, 1],
    };
  }

  return {
    position: [0, 0.5, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
  };
}

export function addBuiltinAssetEntity(
  scene: SceneDocument,
  assets: AssetManifest,
  geometryAssetId: string,
  position?: Vec3,
): AddBuiltinAssetEntityResult | null {
  const geometry = getBuiltinPrimitive(assets, geometryAssetId);
  if (!geometry) return null;

  const material = assets.assets[geometry.defaultMaterialAssetId];
  if (material?.kind !== "material") return null;

  const defaults = defaultTransformForPrimitive(geometry);
  const validPosition =
    position && isFiniteVec3(position) ? position : defaults.position;
  const entityId = createDocumentId("entity");
  const mesh = createMeshComponent(
    createDocumentId("component-mesh"),
    geometry.id,
    [{ slot: "default", materialAssetId: material.id }],
    { castShadow: geometry.primitive !== "plane" },
  );
  const collider = fitBoxColliderToMesh(
    createBoxColliderComponent(createDocumentId("component-collider")),
    mesh,
    assets,
  );
  const entity: SceneEntity = {
    id: entityId,
    name: geometry.name,
    parentId: null,
    children: [],
    enabled: true,
    components: [
      createTransformComponent(
        createDocumentId("component-transform"),
        validPosition,
        defaults.rotation,
        defaults.scale,
      ),
      mesh,
      collider,
    ],
  };

  return {
    entityId,
    scene: {
      ...scene,
      rootEntityIds: [...scene.rootEntityIds, entityId],
      entities: { ...scene.entities, [entityId]: entity },
    },
  };
}

export function addBuiltinPrimitiveEntity(
  scene: SceneDocument,
  assets: AssetManifest,
  creationId: string,
  materialAssetId: string,
  position?: Vec3,
): AddBuiltinAssetEntityResult | null {
  const definition = getBuiltinPrimitiveCreation(creationId);
  const material = getMaterialAsset(assets, materialAssetId);
  if (!definition || !material) return null;

  const transform = definition.defaultTransform;
  const entityId = createDocumentId("entity");
  const mesh = createBuiltinPrimitiveMeshComponent(
    createDocumentId("component-mesh"),
    definition,
    [{ slot: "default", materialAssetId: material.id }],
  );
  const collider = definition.addCollider
    ? fitBoxColliderToMesh(
        createBoxColliderComponent(createDocumentId("component-collider")),
        mesh,
        assets,
      )
    : null;
  const entity: SceneEntity = {
    id: entityId,
    name: definition.name,
    parentId: null,
    children: [],
    enabled: true,
    components: [
      createTransformComponent(
        createDocumentId("component-transform"),
        position && isFiniteVec3(position) ? position : transform.position,
        transform.rotation,
        transform.scale,
      ),
      mesh,
      ...(collider ? [collider] : []),
    ],
  };

  return {
    entityId,
    scene: {
      ...scene,
      rootEntityIds: [...scene.rootEntityIds, entityId],
      entities: { ...scene.entities, [entityId]: entity },
    },
  };
}

export type TerrainEntityOptions = TerrainGeometryOptions & {
  name?: string;
  position?: Vec3;
};

/** Adds a static Terrain with a matching Trimesh Collider. */
export function addTerrainEntity(
  scene: SceneDocument,
  assets: AssetManifest,
  materialAssetId: string,
  options: TerrainEntityOptions = {},
): AddBuiltinAssetEntityResult | null {
  const material = getMaterialAsset(assets, materialAssetId);
  if (!material) return null;
  const entityId = createDocumentId("entity");
  const mesh = createTerrainMeshComponent(
    createDocumentId("component-terrain"),
    material.id,
    options,
  );
  const entity: SceneEntity = {
    id: entityId,
    name: options.name?.trim() || "地形",
    parentId: null,
    children: [],
    enabled: true,
    components: [
      createTransformComponent(
        createDocumentId("component-transform"),
        options.position && isFiniteVec3(options.position)
          ? options.position
          : [0, 0, 0],
      ),
      mesh,
      createMeshColliderComponent(createDocumentId("component-collider"), {
        meshMode: "trimesh",
      }),
    ],
  };
  return {
    entityId,
    scene: {
      ...scene,
      rootEntityIds: [...scene.rootEntityIds, entityId],
      entities: { ...scene.entities, [entityId]: entity },
    },
  };
}

function terrainHeightsEqual(
  current: TerrainGeometry,
  next: TerrainGeometry,
): boolean {
  return (
    current.width === next.width &&
    current.depth === next.depth &&
    current.resolution === next.resolution &&
    current.heights.length === next.heights.length &&
    current.heights.every((height, index) => height === next.heights[index]) &&
    terrainHolesEqual(current.holes, next.holes)
  );
}

function terrainHolesEqual(
  current: readonly boolean[] | undefined,
  next: readonly boolean[] | undefined,
): boolean {
  const currentHoles = current ?? [];
  const nextHoles = next ?? [];
  return (
    currentHoles.length === nextHoles.length &&
    currentHoles.every((hole, index) => hole === nextHoles[index])
  );
}

export function renameEntity(
  scene: SceneDocument,
  entityId: string,
  name: string,
): SceneDocument {
  const entity = scene.entities[entityId];
  const normalizedName = name.trim();
  if (!entity || normalizedName.length === 0 || normalizedName === entity.name) {
    return scene;
  }

  return {
    ...scene,
    entities: {
      ...scene.entities,
      [entityId]: { ...entity, name: normalizedName },
    },
  };
}

export type DocumentIdGenerator = (
  kind: "entity" | "component",
  sourceId: string,
) => string;

export type ClonedEntityHierarchy = {
  rootEntityIds: string[];
  entities: Record<string, SceneEntity>;
  entityIdMap: Record<string, string>;
  componentIdMap: Record<string, string>;
};

export function cloneEntityHierarchy(
  scene: SceneDocument,
  sourceRootEntityIds: string[],
  generateId: DocumentIdGenerator,
): ClonedEntityHierarchy | null {
  const sourceIds = collectHierarchyEntityIds(scene, sourceRootEntityIds);
  if (sourceIds.length === 0) return null;

  const entityIdMap: Record<string, string> = {};
  const componentIdMap: Record<string, string> = {};
  const usedIds = new Set<string>();
  for (const sourceId of sourceIds) {
    const nextId = generateId("entity", sourceId).trim();
    if (!nextId || usedIds.has(nextId) || scene.entities[nextId]) return null;
    entityIdMap[sourceId] = nextId;
    usedIds.add(nextId);
  }

  // Code revisions address generated nodes by root + stable source key. A
  // copied root must own a separate namespace before references are cloned.
  for (const sourceId of sourceIds) {
    const authoring = scene.entities[sourceId]?.codeAuthoring;
    if (!authoring) continue;
    for (const [key, node] of Object.entries(authoring.nodes)) {
      const previousId = entityIdMap[node.entityId];
      if (!previousId || node.entityId === sourceId) continue;
      const nextId = r3fManagedEntityId(entityIdMap[sourceId], key);
      usedIds.delete(previousId);
      if (usedIds.has(nextId) || scene.entities[nextId]) return null;
      entityIdMap[node.entityId] = nextId;
      usedIds.add(nextId);
    }
  }

  const entities: Record<string, SceneEntity> = {};
  for (const sourceId of sourceIds) {
    const source = scene.entities[sourceId];
    const entityId = entityIdMap[sourceId];
    const componentIds = new Set<string>();
    const components: RegisteredSceneComponent[] = [];
    for (const component of source.components) {
      const nextId = generateId("component", component.id).trim();
      if (!nextId || componentIds.has(nextId)) return null;
      componentIds.add(nextId);
      componentIdMap[`${sourceId}/${component.id}`] = nextId;
      components.push(cloneSceneComponent(component, nextId, entityId, entityIdMap));
    }
    entities[entityId] = {
      ...source,
      id: entityId,
      parentId: source.parentId ? (entityIdMap[source.parentId] ?? null) : null,
      children: source.children.flatMap((childId) =>
        entityIdMap[childId] ? [entityIdMap[childId]] : [],
      ),
      components,
      ...(source.modelNode
        ? {
            modelNode: {
              ...source.modelNode,
              modelEntityId:
                entityIdMap[source.modelNode.modelEntityId] ??
                source.modelNode.modelEntityId,
              sourceMaterialIndices: [
                ...source.modelNode.sourceMaterialIndices,
              ],
              restPosition: cloneVec3(source.modelNode.restPosition),
              restRotation: cloneVec3(source.modelNode.restRotation),
              restScale: cloneVec3(source.modelNode.restScale),
            },
          }
        : {}),
    };
  }

  // All component IDs now exist, including references to later siblings.
  for (const sourceId of sourceIds) {
    const authoring = scene.entities[sourceId]?.codeAuthoring;
    if (authoring) entities[entityIdMap[sourceId]].codeAuthoring = remapR3fSceneAuthoring(
      authoring, entityIdMap[sourceId], new Map(Object.entries(entityIdMap)), new Map(Object.entries(componentIdMap)),
    );
  }

  return {
    rootEntityIds: sourceRootEntityIds.flatMap((id) =>
      entityIdMap[id] ? [entityIdMap[id]] : [],
    ),
    entities,
    entityIdMap,
    componentIdMap,
  };
}

export function duplicateEntityHierarchy(
  scene: SceneDocument,
  sourceRootEntityIds: string[],
  generateId: DocumentIdGenerator,
  parentId: string | null = null,
): { scene: SceneDocument; clone: ClonedEntityHierarchy } | null {
  if (parentId !== null && !scene.entities[parentId]) return null;
  const clone = cloneEntityHierarchy(scene, sourceRootEntityIds, generateId);
  if (!clone) return null;

  const rootSet = new Set(clone.rootEntityIds);
  const clonedEntities = Object.fromEntries(
    Object.entries(clone.entities).map(([id, entity]) => [
      id,
      rootSet.has(id) ? { ...entity, parentId } : entity,
    ]),
  );
  const entities = { ...scene.entities, ...clonedEntities };
  if (parentId !== null) {
    const parent = entities[parentId];
    entities[parentId] = {
      ...parent,
      children: [...parent.children, ...clone.rootEntityIds],
    };
  }

  return {
    clone: { ...clone, entities: clonedEntities },
    scene: {
      ...scene,
      rootEntityIds:
        parentId === null
          ? [...scene.rootEntityIds, ...clone.rootEntityIds]
          : scene.rootEntityIds,
      entities,
    },
  };
}

function collectHierarchyEntityIds(
  scene: SceneDocument,
  sourceRootEntityIds: string[],
): string[] {
  const collected: string[] = [];
  const visited = new Set<string>();
  const visit = (entityId: string) => {
    if (visited.has(entityId)) return;
    const entity = scene.entities[entityId];
    if (!entity) return;
    visited.add(entityId);
    collected.push(entityId);
    entity.children.forEach(visit);
  };
  sourceRootEntityIds.forEach(visit);
  return collected;
}

function cloneSceneComponent(
  component: RegisteredSceneComponent,
  id: string,
  entityId: string,
  entityIdMap: Readonly<Record<string, string>>,
): RegisteredSceneComponent {
  if (component.type === "transform") {
    return {
      ...component,
      id,
      position: cloneVec3(component.position),
      rotation: cloneVec3(component.rotation),
      scale: cloneVec3(component.scale),
    };
  }
  if (component.type === "mesh") {
    return {
      ...component,
      id,
      ...(component.geometry ? { geometry: component.geometry.kind === "extrude"
        ? { kind: "extrude" as const, extrude: { depth: component.geometry.extrude.depth, points: component.geometry.extrude.points.map(([x, y]): [number, number] => [x, y]) } }
        : { ...component.geometry } } : {}),
      materialBindings: component.materialBindings.map((binding) => ({
        ...binding,
      })),
      // 複製したMeshも同じくベイクの対象にする。次のベイクで一緒に焼かれる。
      ...(component.lightBake ? { lightBake: { ...component.lightBake } } : {}),
      ...(component.cylinder ? { cylinder: { ...component.cylinder } } : {}),
      ...(component.modelPose
        ? {
            modelPose: {
              bones: Object.fromEntries(
                Object.entries(component.modelPose.bones).map(([key, value]) => [
                  key,
                  cloneVec3(value),
                ]),
              ),
              morphTargets: { ...component.modelPose.morphTargets },
              ...(component.modelPose.nodes
                ? {
                    nodes: Object.fromEntries(
                      Object.entries(component.modelPose.nodes).map(
                        ([key, value]) => [
                          key,
                          {
                            position: cloneVec3(value.position),
                            rotation: cloneVec3(value.rotation),
                            scale: cloneVec3(value.scale),
                            ...(value.visible === false
                              ? { visible: false }
                              : {}),
                          },
                        ],
                      ),
                    ),
                  }
                : {}),
            },
          }
        : {}),
    };
  }
  if (component.type === "collider") {
    return component.shape === "box"
      ? {
          ...component,
          id,
          center: cloneVec3(component.center),
          halfExtents: cloneVec3(component.halfExtents),
        }
      : { ...component, id };
  }
  if (component.type === "xrift-component") {
    return {
      ...component,
      id,
      properties: cloneJsonObject(cloneXriftComponentIdentifiers(component, entityId, id)),
      assetReferences: [...component.assetReferences],
      entityReferences: component.entityReferences.map(
        (entityId) => entityIdMap[entityId] ?? entityId,
      ),
      ...(component.authoring
        ? {
            authoring: {
              ...component.authoring,
              ...(component.authoring.editablePropertyNames
                ? {
                    editablePropertyNames: [
                      ...component.authoring.editablePropertyNames,
                    ],
                  }
                : {}),
            },
          }
        : {}),
    };
  }
  if (component.type === "text") {
    return {
      ...component,
      id,
      ...(component.background ? { background: { ...component.background } } : {}),
    };
  }
  if (component.type === "script") {
    return {
      ...component,
      id,
      properties: cloneJsonObject(component.properties),
      assetReferences: [...component.assetReferences],
      entityReferences: component.entityReferences.map(
        (entityId) => entityIdMap[entityId] ?? entityId,
      ),
    };
  }
  if (component.type === "interaction-trigger") {
    return {
      ...component,
      id,
      entityReferences: component.entityReferences.map(
        (entityId) => entityIdMap[entityId] ?? entityId,
      ),
      assetReferences: [...(component.assetReferences ?? [])],
    };
  }
  return { ...component, id };
}

function cloneJsonObject(value: JsonObject): JsonObject {
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, cloneJsonValue(entry)]),
  );
}

function cloneJsonValue(value: JsonValue): JsonValue {
  if (Array.isArray(value)) return value.map(cloneJsonValue);
  if (typeof value === "object" && value !== null) return cloneJsonObject(value);
  return value;
}

function replaceMesh(
  scene: SceneDocument,
  entityId: string,
  componentId: string,
  mesh: MeshComponent,
): SceneDocument {
  const entity = scene.entities[entityId];
  if (!entity) return scene;
  return {
    ...scene,
    entities: {
      ...scene.entities,
      [entityId]: {
        ...entity,
        components: entity.components.map((component) =>
          component.type === "mesh" && component.id === componentId
            ? mesh
            : component,
        ),
      },
    },
  };
}

function replaceCollider(
  scene: SceneDocument,
  entityId: string,
  componentId: string,
  collider: ColliderComponent,
): SceneDocument {
  const entity = scene.entities[entityId];
  if (!entity) return scene;
  return {
    ...scene,
    entities: {
      ...scene.entities,
      [entityId]: {
        ...entity,
        components: entity.components.map((component) =>
          component.type === "collider" && component.id === componentId
            ? collider
            : component,
        ),
      },
    },
  };
}

function collidersEqual(
  left: ColliderComponent,
  right: ColliderComponent,
): boolean {
  if (
    left.shape !== right.shape ||
    left.enabled !== right.enabled ||
    left.isTrigger !== right.isTrigger ||
    left.friction !== right.friction ||
    left.restitution !== right.restitution ||
    (left.bodyType ?? "fixed") !== (right.bodyType ?? "fixed") ||
    (left.gravityScale ?? 1) !== (right.gravityScale ?? 1) ||
    (left.linearDamping ?? 0) !== (right.linearDamping ?? 0) ||
    (left.angularDamping ?? 0) !== (right.angularDamping ?? 0) ||
    (left.canSleep ?? true) !== (right.canSleep ?? true) ||
    (left.ccd ?? false) !== (right.ccd ?? false) ||
    (left.lockTranslations ?? false) !==
      (right.lockTranslations ?? false) ||
    (left.lockRotations ?? false) !== (right.lockRotations ?? false) ||
    left.fitMode !== right.fitMode
  ) {
    return false;
  }
  return left.shape === "box" && right.shape === "box"
    ? vectorsEqual(left.center, right.center) &&
        vectorsEqual(left.halfExtents, right.halfExtents)
    : left.shape === "mesh" &&
        right.shape === "mesh" &&
        left.meshMode === right.meshMode &&
        // 差し替え先が変わればまったく別のColliderになる。ここを見落とすと
        // 「変化なし」と判断されて、書き込みが黙って捨てられる。
        left.collisionModelAssetId === right.collisionModelAssetId;
}

function normalizeMaterialBindings(
  bindings: MaterialBinding[],
): MaterialBinding[] {
  const bySlot = new Map<string, MaterialBinding>();
  for (const binding of bindings) {
    const slot = binding.slot.trim();
    const materialAssetId = binding.materialAssetId.trim();
    if (!slot || !materialAssetId) continue;
    const sourceNodeIndex =
      typeof binding.sourceNodeIndex === "number" &&
      Number.isInteger(binding.sourceNodeIndex) &&
      binding.sourceNodeIndex >= 0
        ? binding.sourceNodeIndex
        : undefined;
    bySlot.set(`${sourceNodeIndex ?? "global"}:${slot}`, {
      slot,
      materialAssetId,
      ...(sourceNodeIndex === undefined ? {} : { sourceNodeIndex }),
    });
  }
  return [...bySlot.values()];
}

function orderMaterialBindings(
  bindings: MaterialBinding[],
  slots: MaterialSlotDefinition[],
): MaterialBinding[] {
  const slotOrder = new Map(slots.map((slot, index) => [slot.slot, index]));
  return [...bindings].sort(
    (left, right) =>
      (slotOrder.get(left.slot) ?? Number.MAX_SAFE_INTEGER) -
        (slotOrder.get(right.slot) ?? Number.MAX_SAFE_INTEGER) ||
      (left.sourceNodeIndex ?? -1) - (right.sourceNodeIndex ?? -1),
  );
}

function materialBindingsEqual(
  left: MaterialBinding[],
  right: MaterialBinding[],
): boolean {
  return (
    left.length === right.length &&
    left.every(
      (binding, index) =>
        binding.slot === right[index]?.slot &&
        binding.materialAssetId === right[index]?.materialAssetId &&
        binding.sourceNodeIndex === right[index]?.sourceNodeIndex,
    )
  );
}
