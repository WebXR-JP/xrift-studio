import { CUSTOM_VEHICLE_RECIPE, instantiateCustomVehicle } from "./scripting/custom-vehicle-recipe";
import { EXTENDED_GIMMICK_RECIPES } from "./scene-recipe-gimmicks";
import { HOUSE_RECIPES } from "./scene-recipe-house";
import { SUNSET_WINDOW_RECIPES } from "./scene-recipe-sunset-window";
import { EXTENDED_MATERIAL_RECIPES, enrichCatalogRecipe } from "./material-showcase-recipes";
import {
  ensureBuiltinAudioAsset,
  ensureCatalogMaterialTextures,
  ensureBuiltinModelAsset,
} from "./asset-import-persistence";
import { BUILTIN_ASSET_IDS } from "./builtin-asset-ids";
import { catalogMaterialTextureSource } from "./catalog-material-dependencies";
import { FOLIAGE_BROADLEAF_MATERIAL_ASSET_ID } from "./foliage-shader-catalog";
import { getBuiltinRecipeAudio } from "./builtin-recipe-audio";
import { getBuiltinRecipeModel } from "./builtin-recipe-models";
import {
  createXriftComponent,
  XRIFT_COMPONENT_SCHEMA_IDS,
} from "./component-registry";
import { BUILTIN_PRIMITIVE_CREATION_IDS, getBuiltinPrimitiveCreation } from "./creation-catalog";
import { createDocumentId } from "./document-id";
import { tintToLinearRgb } from "./glow-material-catalog";
import { syncInteractionTriggerReferences } from "./interaction-trigger-targets";
import {
  addDefaultInteractivityAsset,
  configureInteractivityTriggerAction,
  createDefaultKhrInteractivityExtension,
  getXriftInteractionProperty,
  setInteractivityTriggerActionDuration,
  setInteractivityTriggerActionText,
  setInteractivityTriggerActionValue,
  XRIFT_INTERACTION_OPERATIONS,
  XRIFT_INTERACTION_PLAYER_ENTITY_ID,
  XRIFT_INTERACTION_SCENE_ENTITY_ID,
  xriftInteractionEnumIndex,
  type KhrInteractivityExtension,
  type KhrInteractivityGraph,
  type KhrInteractivityJsonValue,
  type XriftInteractionPropertyDescriptor,
  type XriftInteractionTargetKind,
} from "./interactivity-graph";
import {
  appendInteractivityOperation,
  connectInteractivityFlow,
  setInteractivityLiteralValue,
} from "./interactivity-recipes";
import {
  addDefaultParticleAsset,
  getParticleAuthoringPreset,
  type ParticlePropertiesPatch,
} from "./particle-system";
import {
  materialShowcaseAssetId,
  materialShowcaseBaselineAssetId,
} from "./material-showcase-catalog";
import { ensureBuiltinMaterialAsset } from "./prototype-project";
import {
  createAudioSourceComponent,
  createBuiltinPrimitiveMeshComponent,
  createInteractionTriggerComponent,
  createMeshComponent,
  createMeshColliderComponent,
  createParticleEmitterComponent,
  createTextComponent,
  createTransformComponent,
  type LightComponent,
  type SceneComponent,
  type SceneDocument,
  type SceneEntity,
  type Vec3,
} from "./scene-document";
import type { AssetManifest } from "./asset-manifest";
import type { VisualProjectKind } from "./project-document";

/**
 * Scene recipes: one Entity subtree assembled from parts that already exist.
 *
 * A campfire is a fire, a smoke, a warm light and a ring of stones. Every one
 * of those is already in the editor, and an author who knows that still has to
 * make two Particle Assets, add a Light, place eight stones and line them all
 * up before anything looks like a campfire. That assembly is the whole cost,
 * and it is the same assembly every time — so it belongs here rather than in
 * each author's first hour.
 *
 * These are not a new runtime. What lands is ordinary Entities with ordinary
 * Components, so every part stays selectable, movable and deletable, and the
 * compiler needs to know nothing about recipes.
 */

export type SceneRecipePart =
  | {
      kind: "primitive";
      name: string;
      creationId: string;
      materialAssetId: string;
      position: Vec3;
      rotation: Vec3;
      scale: Vec3;
      /** Makes this part pressable, which is what an `interact` graph needs. */
      interactable?: { label: string };
      audio?: SceneRecipeAudio;
      /**
       * Lands hidden, for the half of a reveal that is not supposed to be
       * there yet. The Entity is in the Scene and editable; only `enabled` is
       * off, which is exactly what the graph writes.
       */
      startsDisabled?: boolean;
    }
  | {
      /**
       * A bundled GLB (BUILTIN_RECIPE_MODELS). Its embedded materials remain
       * intact unless a sample explicitly overrides its material slots.
       */
      kind: "model";
      name: string;
      modelId: string;
      /** Override all slots of a sample GLB with an ordinary editable Material. */
      materialAssetId?: string;
      /**
       * Limits `materialAssetId` to the slots whose glTF material has one of
       * these names; the other slots keep the GLB's own. A flickering lamp
       * changes its lens and keeps its painted steel.
       */
      materialSlotNames?: readonly string[];
      /**
       * `false` for a part whose shader draws it away from where the file has
       * it (a flock in the sky, a beam of light): its shadow would be cast from
       * the file's shape, where nothing is seen.
       */
      castShadow?: false;
      position: Vec3;
      rotation: Vec3;
      scale: Vec3;
      /**
       * Adds a Mesh Collider to this part. Only for models an avatar has to
       * stand on or inside -- a room's own floor and walls are the collision
       * surface, and telling the author to add one by hand would leave them
       * falling through the floor on the first Play.
       */
      collider?: "trimesh";
      interactable?: { label: string };
      audio?: SceneRecipeAudio;
      startsDisabled?: boolean;
    }
  | {
      kind: "particle";
      name: string;
      /** Preset from PARTICLE_AUTHORING_PRESETS this part starts from. */
      presetId: string;
      /** Applied over the preset, for values this recipe needs different. */
      overrides?: ParticlePropertiesPatch;
      position: Vec3;
    }
  | {
      kind: "light";
      name: string;
      position: Vec3;
      light: Omit<LightComponent, "id" | "type" | "enabled">;
      /**
       * Lands switched off, for a set whose whole point is switching it on.
       * The Light Component is still there and still selectable -- `enabled`
       * is exactly what the graph writes.
       */
      startsOff?: boolean;
    }
  | {
      /** A sound with nothing to look at: room tone, a loop under a machine. */
      kind: "audio";
      name: string;
      position: Vec3;
      audio: SceneRecipeAudio;
    }
  | {
      /** A sign. What a set has to say to the person standing in front of it. */
      kind: "text";
      name: string;
      position: Vec3;
      rotation: Vec3;
      text: string;
      fontSize: number;
      color?: string;
      maxWidth?: number;
    };

/** The variants the shorthand builders below return, named so a set can add
 * `interactable` or `audio` to one without the spread widening to the union. */
export type SceneRecipePrimitivePart = Extract<SceneRecipePart, { kind: "primitive" }>;
export type SceneRecipeLightPart = Extract<SceneRecipePart, { kind: "light" }>;
export type SceneRecipeTextPart = Extract<SceneRecipePart, { kind: "text" }>;

/**
 * An Audio Source on one of the set's parts.
 *
 * `audioId` names a bundled sound (`builtin-recipe-audio.ts`) rather than an
 * Asset the author has to find first: a set that lands with an empty Audio
 * Source teaches nothing, because the first Play is silent and the author has
 * no way to tell an unconfigured source from a broken one.
 */
export type SceneRecipeAudio = {
  audioId: string;
  /** False for a sound a graph starts. True for room tone. */
  autoplay: boolean;
  loop: boolean;
  volume: number;
  /** True places the sound in the world; false is one volume everywhere. */
  spatial: boolean;
  /** Metres the sound stays at full volume. Spatial sources only. */
  refDistance?: number;
  /** Metres past which it is inaudible. Spatial sources only. */
  maxDistance?: number;
};

/** Which Entity one action of a set's graph writes to. */
export type SceneRecipeActionTarget =
  | { scope: "part"; part: string }
  | { scope: "player" }
  | { scope: "scene" };

/**
 * One property write in a set's graph, in the same terms the node editor uses.
 *
 * Declarative rather than a build callback so the same rows can be shown in the
 * shelf before placing (「押すと何が起きるか」) and asserted in the fixture --
 * and so a set can never describe an effect its graph does not produce.
 */
export type SceneRecipeAction = {
  target: SceneRecipeActionTarget;
  targetKind: XriftInteractionTargetKind;
  property: string;
  /**
   * What to write: a bool, a number, an enum option's value, `#rrggbb` for a
   * colour, or three numbers for a position, rotation or scale. Omitted keeps
   * the property's own default, and is required for `mode: "toggle"`.
   */
  value?: boolean | number | string | readonly number[];
  /** Seconds to ramp over. Enum, Asset and string properties ignore it. */
  duration?: number;
  mode?: "set" | "toggle";
  /**
   * Which socket of the previous node continues into this one. `"done"` waits
   * for that node's timed change to finish; `"out"` runs alongside it.
   */
  after?: "out" | "done";
  /** Seconds to wait before this action, as a `flow/setDelay` in between. */
  delay?: number;
};

/**
 * A graph the set brings with it, already pointed at the set's own parts.
 *
 * Wiring one of these by hand is four pickers and a literal per action, and it
 * is the step where an author who has never opened the node editor stops. The
 * set does it once; what lands is an ordinary Interactivity Asset and an
 * ordinary Interaction Trigger, so the next thing the author does is edit it.
 */
export type SceneRecipeBehaviour = {
  /** Part name that carries the Interaction Trigger. */
  host: string;
  graphName: string;
  /** `interact` also adds the official Interactable the trigger needs. */
  start: "interact" | "sceneStart";
  /** Shown on the shelf card, in the author's words. */
  summary: string;
  /** Hover text on the Interactable. Interact-started behaviours only. */
  interactionText?: string;
  actions: readonly SceneRecipeAction[];
};

/**
 * What a set teaches, for the sets that exist to teach something.
 *
 * The tutorial sets are not a separate feature: they are ordinary sets whose
 * contents happen to be a working example of one mechanism. The steps are what
 * turns a placed example into a lesson — where to press, what to open, and
 * which value to change to make it yours.
 */
export type SceneRecipeLesson = {
  /** One line: what the author will be able to do afterwards. */
  goal: string;
  steps: readonly string[];
};

/**
 * What an author is looking for when they open the shelf.
 *
 * Grouped by the job, not by which Component the set happens to use: someone
 * lighting a path wants 火と灯り whether that turns out to be a lamp post or a
 * brazier.
 */
export type SceneRecipeCategory =
  | "light"
  | "nature"
  | "weather"
  | "water"
  | "structure"
  | "furniture"
  | "effect"
  | "material"
  | "tutorial";

export const SCENE_RECIPE_CATEGORY_LABELS: Readonly<
  Record<SceneRecipeCategory, string>
> = {
  light: "火と灯り",
  nature: "自然",
  weather: "天気",
  water: "水",
  structure: "建物",
  furniture: "家具",
  effect: "演出",
  material: "マテリアル見本",
  tutorial: "しかけ・チュートリアル",
};

export type SceneRecipe = {
  /** A configured model hierarchy with behavior Scripts. */
  assembly?: "vehicle";
  id: string;
  name: string;
  description: string;
  category: SceneRecipeCategory;
  /** Search/filter labels; technical names deliberately remain recognizable. */
  group?: string;
  tags?: readonly string[];
  comparisonLabels?: readonly [string, string];
  projectKinds: readonly VisualProjectKind[];
  /** Said before placing: what the author still has to do themselves. */
  note: string;
  /**
   * Where the catalog card's camera stands, for sets that need one.
   *
   * Framing derived from the parts puts the camera outside the set's bounds.
   * That is right for everything you look at, and wrong for a room you stand
   * inside: from outside, a studio is a closed grey box with a ceiling on top.
   */
  preview?: {
    cameraPosition: Vec3;
    lookAtY: number;
    /**
     * The card's own ground plane. A room brings its own floor, and the two
     * at the same height z-fight.
     */
    ground?: boolean;
    /**
     * The card's background, for a set that is seen against the sky: black
     * crows on the card's night blue would not show.
     */
    background?: string;
    /**
     * Lights the card with the studio environment the material cards use.
     * Bare metal shows what it reflects: a steel lattice under the card's two
     * plain lights is a dark line on a dark card.
     */
    environment?: boolean;
  };
  parts: readonly SceneRecipePart[];
  /** Graphs wired to those parts, placed with them. */
  behaviours?: readonly SceneRecipeBehaviour[];
  /** Present on the sets that are also a lesson. */
  lesson?: SceneRecipeLesson;
};

export const SCENE_RECIPE_IDS = {
  campfire: "scene-recipe.campfire",
  streetLight: "scene-recipe.street-light",
  torch: "scene-recipe.torch",
  fountain: "scene-recipe.fountain",
  fireflyBush: "scene-recipe.firefly-bush",
  bench: "scene-recipe.bench",
  lanterns: "scene-recipe.lanterns",
  stoneLantern: "scene-recipe.stone-lantern",
  brazier: "scene-recipe.brazier",
  candelabra: "scene-recipe.candelabra",
  tree: "scene-recipe.tree",
  bamboo: "scene-recipe.bamboo",
  rocks: "scene-recipe.rocks",
  stump: "scene-recipe.stump",
  firewood: "scene-recipe.firewood",
  snowman: "scene-recipe.snowman",
  hotSpring: "scene-recipe.hot-spring",
  snowfall: "scene-recipe.snowfall",
  rainfall: "scene-recipe.rainfall",
  petalfall: "scene-recipe.petalfall",
  groundFog: "scene-recipe.ground-fog",
  magicCircle: "scene-recipe.magic-circle",
  warpPillar: "scene-recipe.warp-pillar",
  column: "scene-recipe.column",
  archGate: "scene-recipe.arch-gate",
  stairs: "scene-recipe.stairs",
  wall: "scene-recipe.wall",
  tableSet: "scene-recipe.table-set",
  well: "scene-recipe.well",
  pier: "scene-recipe.pier",
  door: "scene-recipe.door",
  window: "scene-recipe.window",
  floorPanel: "scene-recipe.floor-panel",
  wallPanel: "scene-recipe.wall-panel",
  recordingStudio: "scene-recipe.recording-studio",
  soundButton: "scene-recipe.sound-button",
  lightSwitch: "scene-recipe.light-switch",
  ambientSpeaker: "scene-recipe.ambient-speaker",
  slidingDoor: "scene-recipe.sliding-door",
  confettiButton: "scene-recipe.confetti-button",
  teleportPad: "scene-recipe.teleport-pad",
  lightColorPanel: "scene-recipe.light-color-panel",
  dayNightPanel: "scene-recipe.day-night-panel",
  qualitySwitch: "scene-recipe.quality-switch",
  hiddenDoorSwitch: "scene-recipe.hidden-door-switch",
  signTextButtons: "scene-recipe.sign-text-buttons",
  materialClearcoat: "scene-recipe.material-clearcoat",
  materialAnisotropy: "scene-recipe.material-anisotropy",
  materialTransmission: "scene-recipe.material-transmission",
  materialVolume: "scene-recipe.material-volume",
  materialDispersion: "scene-recipe.material-dispersion",
  materialIridescence: "scene-recipe.material-iridescence",
  materialSheen: "scene-recipe.material-sheen",
  materialSpecular: "scene-recipe.material-specular",
  materialEmissiveStrength: "scene-recipe.material-emissive-strength",
  materialIor: "scene-recipe.material-ior",
  materialUnlit: "scene-recipe.material-unlit",
  foliageBroadleaf: "scene-recipe.foliage-broadleaf",
  foliageBroadleafLight: "scene-recipe.foliage-broadleaf-light",
  foliageGardenTree: "scene-recipe.foliage-garden-tree",
  foliageGardenTreeLight: "scene-recipe.foliage-garden-tree-light",
  foliageShrub: "scene-recipe.foliage-shrub",
  foliageShrubLight: "scene-recipe.foliage-shrub-light",
} as const;

/**
 * Blocks placed evenly around a circle, each turned and sized a little
 * differently.
 *
 * A ring of identical boxes at identical angles reads as a machine part. The
 * variation is what makes eight blocks read as stones, so it is computed from
 * the index rather than left to the caller to type out.
 */
/** Authored diameter (meters, scale 1) of each hand-modeled rock GLB, so a
 * caller's box-sized `size` param still maps to a real-world size. */
const ROCK_MODEL_DIAMETER: Record<string, number> = { rockA: 0.84, rockB: 0.72 };
const ROCK_MODEL_IDS = Object.keys(ROCK_MODEL_DIAMETER);

function stoneRing(
  count: number,
  radius: number,
  size: readonly [number, number, number],
): SceneRecipePart[] {
  return Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2;
    const wobble = ((index * 37) % 11) / 11 - 0.5;
    const height = size[1] * (1 + wobble * 0.35);
    const modelId = ROCK_MODEL_IDS[index % ROCK_MODEL_IDS.length];
    const base = ROCK_MODEL_DIAMETER[modelId];
    return {
      kind: "model" as const,
      name: `石 ${index + 1}`,
      modelId,
      position: [
        roundTo(Math.cos(angle) * radius),
        0,
        roundTo(Math.sin(angle) * radius),
      ] as Vec3,
      rotation: [0, roundTo(angle + wobble * 2), 0] as Vec3,
      scale: [
        roundTo((size[0] * (1 + wobble * 0.3)) / base),
        roundTo(height / base),
        roundTo((size[2] * (1 - wobble * 0.25)) / base),
      ] as Vec3,
    };
  });
}

function roundTo(value: number): number {
  return Math.round(value * 1000) / 1000;
}

const M = BUILTIN_ASSET_IDS.material;
const C = BUILTIN_PRIMITIVE_CREATION_IDS;

/**
 * Shorthands for the parts a recipe is written from.
 *
 * Thirty sets written out longhand would be thousands of lines in which a
 * wrong axis is invisible. Named helpers keep each set short enough to read as
 * a description of the object.
 */
function shape(
  creationId: string,
  name: string,
  materialAssetId: string,
  position: Vec3,
  scale: Vec3,
  rotation: Vec3 = [0, 0, 0],
): SceneRecipePrimitivePart {
  return {
    kind: "primitive",
    name,
    creationId,
    materialAssetId,
    position,
    rotation,
    scale,
  };
}

const box = (
  name: string,
  material: string,
  position: Vec3,
  scale: Vec3,
  rotation: Vec3 = [0, 0, 0],
) => shape(C.box, name, material, position, scale, rotation);

const cyl = (
  name: string,
  material: string,
  position: Vec3,
  scale: Vec3,
  rotation: Vec3 = [0, 0, 0],
) => shape(C.cylinder, name, material, position, scale, rotation);

/** A firewood log, authored lying along +X from its own end -- `rotationY`
 * turns it to face a little differently so a pile does not read as clones. */
const logPart = (
  name: string,
  position: Vec3,
  rotationY: number,
  scale: Vec3,
): SceneRecipePart => ({
  kind: "model",
  name,
  modelId: "log",
  position,
  rotation: [0, rotationY, 0],
  scale,
});

const rockPart = (
  name: string,
  modelId: string,
  position: Vec3,
  scale: Vec3,
  rotation: Vec3 = [0, 0, 0],
): SceneRecipePart => ({ kind: "model", name, modelId, position, rotation, scale });

function lamp(
  name: string,
  position: Vec3,
  color: string,
  intensity: number,
  distance: number,
): SceneRecipeLightPart {
  return {
    kind: "light",
    name,
    position,
    light: {
      lightType: "point",
      color,
      intensity,
      distance,
      decay: 2,
      castShadow: false,
    },
  };
}

/**
 * The push button the tutorial sets are built on.
 *
 * It is one object made of three: a dark plinth, a lit rim, and the cap that
 * is actually pressable. A single cylinder would be enough to carry an
 * Interactable, and it reads as a coin on the floor — the rim is what says
 * "this is a control", and it is the piece an author sees glow the moment
 * their graph runs. This is the most reused part of the shelf, so it is a
 * module rather than four lines copied into each set.
 *
 * `position` is the point on the ground the button stands on. The cap is
 * returned last so its part name is the one a behaviour hosts on.
 */
function pushButton(input: {
  /** Cap part name. The plinth and rim derive theirs from it. */
  name: string;
  /** Ground point, not the cap's centre. */
  position: Vec3;
  material: string;
  /** Hover text on the Interactable. */
  label: string;
  /** Bundled sound the press plays, from `builtin-recipe-audio.ts`. */
  audioId?: string;
  /** 1 is a 0.62m plinth; 0.6 suits a button on a console. */
  size?: number;
}): SceneRecipePart[] {
  const size = input.size ?? 1;
  const [x, y, z] = input.position;
  const at = (height: number): Vec3 => [x, roundTo(y + height * size), z];
  const wide = (width: number, height: number): Vec3 => [
    roundTo(width * size),
    roundTo(height * size),
    roundTo(width * size),
  ];
  return [
    cyl(`${input.name}の台`, M.charcoal, at(0.05), wide(0.62, 0.1)),
    // Sits proud of the cap's own diameter, so the lit ring is visible from
    // standing height rather than only from directly above.
    cyl(`${input.name}の縁`, M.glow, at(0.12), wide(0.5, 0.04)),
    {
      ...cyl(input.name, input.material, at(0.17), wide(0.42, 0.1)),
      interactable: { label: input.label },
      ...(input.audioId
        ? {
            audio: {
              audioId: input.audioId,
              autoplay: false,
              loop: false,
              volume: 0.95,
              spatial: true,
              refDistance: 2,
              maxDistance: 28,
            },
          }
        : {}),
    },
  ];
}

/**
 * What a press should feel like: the cap goes down, lights up, and comes back.
 *
 * A button whose only feedback is the sound it triggers reads as broken on a
 * muted headset, and a button that stays pressed reads as stuck. The return is
 * wired from `done`, so it starts when the travel finishes rather than racing
 * it — which is also the first thing an author has to understand to build a
 * sequence of their own.
 */
function pressFeedback(
  buttonName: string,
  /** Same ground point the button was placed at. */
  position: Vec3,
  tint: string,
  size = 1,
): SceneRecipeAction[] {
  const [x, y, z] = position;
  const resting: Vec3 = [x, roundTo(y + 0.17 * size), z];
  const pressed: Vec3 = [x, roundTo(y + 0.135 * size), z];
  const button = { scope: "part", part: buttonName } as const;
  return [
    {
      target: button,
      targetKind: "material",
      property: "emissive",
      value: tint,
      duration: 0.06,
    },
    {
      target: button,
      targetKind: "transform",
      property: "position",
      value: pressed,
      duration: 0.07,
    },
    {
      target: button,
      targetKind: "transform",
      property: "position",
      value: resting,
      duration: 0.16,
      after: "done",
    },
    {
      target: button,
      targetKind: "material",
      property: "emissive",
      value: "#000000",
      duration: 0.3,
    },
  ];
}

/** The Audio Source action every button press starts with. */
const playSound = (part: string): SceneRecipeAction => ({
  target: { scope: "part", part },
  targetKind: "audio-source",
  property: "playback",
  value: "play",
});

/** A sign, centred above whatever it labels. */
function sign(
  name: string,
  position: Vec3,
  text: string,
  fontSize = 0.11,
): SceneRecipeTextPart {
  return {
    kind: "text",
    name,
    position,
    rotation: [0, 0, 0],
    text,
    fontSize,
    color: "#e2e8f0",
  };
}

function emit(
  name: string,
  presetId: string,
  position: Vec3,
  overrides?: ParticlePropertiesPatch,
): SceneRecipePart {
  return { kind: "particle", name, presetId, position, ...(overrides ? { overrides } : {}) };
}

/** Evenly spaced bamboo culms, each nudged so a row is not a fence of clones.
 * `height` is the reference height the bambooStalk GLB was modeled at. */
function scatterBamboo(
  count: number,
  namePrefix: string,
  radius: number,
  height: number,
): SceneRecipePart[] {
  const modelHeight = 3.2;
  return Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2 + index * 0.7;
    const wobble = ((index * 53) % 13) / 13 - 0.5;
    const tall = (height * (1 + wobble * 0.3)) / modelHeight;
    return {
      kind: "model" as const,
      name: `${namePrefix} ${index + 1}`,
      modelId: "bambooStalk",
      position: [
        roundTo(Math.cos(angle) * radius * (0.6 + Math.abs(wobble))),
        0,
        roundTo(Math.sin(angle) * radius * (0.6 + Math.abs(wobble))),
      ] as Vec3,
      rotation: [roundTo(wobble * 0.06), roundTo(angle), roundTo(wobble * 0.05)] as Vec3,
      scale: [roundTo(tall), roundTo(tall), roundTo(tall)] as Vec3,
    };
  });
}

const CAMPFIRE: SceneRecipe = {
  id: SCENE_RECIPE_IDS.campfire,
  name: "焚き火",
  description: "石の炉、焦げた薪、赤く光る炭、炎、薄い煙、暖色のライトをまとめて配置できます。",
  category: "light",
  projectKinds: ["world", "item"],
  note: "音は含みません。焚き火の音を鳴らすには、MP3を音声素材として取り込み、この焚き火へ音源を追加してください。",
  parts: [
    {
      kind: "model",
      name: "石の炉と薪",
      modelId: "campfireBase",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
    {
      kind: "particle",
      name: "炎",
      presetId: "fire",
      position: [0, 0.18, 0],
      overrides: {
        maxParticles: 96,
        startLifetime: { min: 0.5, max: 0.95 },
        startSize: { min: 0.08, max: 0.22 },
        emission: { rateOverTime: 32, bursts: [] },
        shape: { type: "cone", radius: 0.17, angle: 12 },
      },
    },
    {
      kind: "particle",
      name: "煙",
      presetId: "smoke",
      // The plain 煙 preset is sized for a chimney. A campfire's smoke starts
      // inside the stone ring, so it has to be narrower and thinner or it
      // swallows the flame it is supposed to sit above.
      overrides: {
        maxParticles: 32,
        startSize: { min: 0.15, max: 0.30 },
        startLifetime: { min: 1.2, max: 2.4 },
        emission: { rateOverTime: 4, bursts: [] },
        shape: { type: "cone", radius: 0.16, angle: 18 },
        colorOverLifetime: {
          start: [0.72, 0.74, 0.78, 0.34],
          end: [0.24, 0.26, 0.32, 0],
        },
      },
      position: [0, 0.45, 0],
    },
    {
      kind: "particle",
      name: "火の粉",
      presetId: "spark",
      position: [0, 0.2, 0],
      overrides: {
        maxParticles: 24,
        startLifetime: { min: 0.4, max: 0.8 },
        startSpeed: { min: 0.25, max: 0.6 },
        startSize: { min: 0.008, max: 0.018 },
        gravity: [0, 0.2, 0],
        emission: { rateOverTime: 5, bursts: [] },
        shape: { type: "cone", radius: 0.12, angle: 14 },
      },
    },
    {
      kind: "light",
      name: "灯り",
      position: [0, 0.55, 0],
      light: {
        lightType: "point",
        color: "#ff9b4d",
        // Bright and short-range: a campfire lights what is around it without
        // becoming the scene's key light.
        intensity: 2.4,
        distance: 6,
        decay: 2,
        castShadow: false,
      },
    },
  ],
};

const STREET_LIGHT: SceneRecipe = {
  id: SCENE_RECIPE_IDS.streetLight,
  name: "街灯",
  description: "支柱、笠、光る球、照射範囲を設定したライトをまとめた街灯です。",
  category: "light",
  projectKinds: ["world", "item"],
  note: "球の光をにじませるには、シーン設定のPost ProcessingとBloomを有効にします。無効でもライトは点きます。",
  parts: [
    {
      kind: "model",
      name: "支柱と笠",
      modelId: "streetLight",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
    {
      kind: "light",
      name: "灯り",
      position: [0, 2.88, 0],
      light: {
        // Reaches a path rather than a room: far enough to walk under, short
        // enough that two of them do not wash the scene out.
        lightType: "point",
        color: "#ffe6b8",
        intensity: 3,
        distance: 12,
        decay: 2,
        castShadow: false,
      },
    },
  ],
};

const TORCH: SceneRecipe = {
  id: SCENE_RECIPE_IDS.torch,
  name: "松明",
  description: "細い柄に小さな炎と火の粉を付けた松明です。暖色のライトで手元を照らします。",
  category: "light",
  projectKinds: ["world", "item"],
  note: "壁に付ける場合は、追加後に位置・回転・大きさのRotationで傾けてください。炎は柄の先に固定されているので一緒に傾きます。",
  parts: [
    {
      kind: "model",
      name: "柄",
      modelId: "torch",
      position: [0, 0.6, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
    {
      kind: "particle",
      name: "炎",
      presetId: "fire",
      // A torch flame is a fraction of a campfire's: the same preset at full
      // size swallows the stick it sits on.
      overrides: {
        maxParticles: 140,
        startSize: { min: 0.06, max: 0.16 },
        startLifetime: { min: 0.4, max: 0.8 },
        emission: { rateOverTime: 26, bursts: [] },
        shape: { type: "cone", radius: 0.06, angle: 12 },
      },
      position: [0, 1.24, 0],
    },
    {
      kind: "particle",
      name: "火の粉",
      presetId: "spark",
      overrides: {
        maxParticles: 60,
        startSpeed: { min: 0.5, max: 1.3 },
        emission: { rateOverTime: 12, bursts: [] },
        gravity: [0, -1.6, 0],
      },
      position: [0, 1.28, 0],
    },
    {
      kind: "light",
      name: "灯り",
      position: [0, 1.34, 0],
      light: {
        lightType: "point",
        color: "#ff9b4d",
        intensity: 1.6,
        distance: 5,
        decay: 2,
        castShadow: false,
      },
    },
  ],
};

const FOUNTAIN: SceneRecipe = {
  id: SCENE_RECIPE_IDS.fountain,
  name: "噴水",
  description: "2段の石造噴水です。受け皿、水面、流れ落ちる水、中央の飛沫を含みます。",
  category: "water",
  projectKinds: ["world", "item"],
  note: "水面と水筋は静的なGLBで、中央の飛沫だけが動きます。水音とColliderは含みません。",
  parts: [
    {
      kind: "model",
      name: "石造噴水と水面",
      modelId: "fountain",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
    {
      kind: "particle",
      name: "中央の飛沫",
      presetId: "fountain",
      position: [0, 1.05, 0],
      overrides: {
        maxParticles: 80,
        startLifetime: { min: 0.62, max: 0.78 },
        startSpeed: { min: 1.15, max: 1.4 },
        startSize: { min: 0.012, max: 0.025 },
        gravity: [0, -3.8, 0],
        emission: { rateOverTime: 32, bursts: [] },
        shape: { type: "cone", radius: 0.016, angle: 10 },
      },
    },
  ],
};

const FIREFLY_BUSH: SceneRecipe = {
  id: SCENE_RECIPE_IDS.fireflyBush,
  name: "蛍の茂み",
  description: "低い茂みと、その上を漂う蛍をまとめて配置できます。",
  category: "nature",
  projectKinds: ["world", "item"],
  note: "蛍は暗いほど見えます。昼の空のままだとほとんど見えないので、夜空のプリセットか暗めのライトと合わせてください。",
  parts: [
    {
      kind: "model",
      name: "茂み",
      modelId: "bush",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
    {
      kind: "particle",
      name: "蛍",
      presetId: "firefly",
      // Held to the bush rather than the preset's wide sphere, so the set
      // reads as one object that can be moved as one object.
      overrides: {
        maxParticles: 60,
        emission: { rateOverTime: 9, bursts: [] },
        shape: { type: "sphere", radius: 1.1 },
      },
      position: [0, 0.7, 0],
    },
    {
      kind: "light",
      name: "灯り",
      position: [0, 0.6, 0],
      light: {
        // Just enough to say the bush is where the light comes from.
        lightType: "point",
        color: "#b6ff7a",
        intensity: 0.5,
        distance: 4,
        decay: 2,
        castShadow: false,
      },
    },
  ],
};

const BENCH: SceneRecipe = {
  id: SCENE_RECIPE_IDS.bench,
  name: "ベンチ",
  description: "幅1.6mの公園ベンチです。木の座面と背もたれ、脚をつなぐ横木を含みます。",
  category: "furniture",
  projectKinds: ["world", "item"],
  note: "座る機能は付いていません。見た目の家具として置けます。人が上を歩けないようにするならColliderを追加してください。",
  parts: [
    {
      kind: "model",
      name: "ベンチ本体",
      modelId: "bench",
      position: [0, 0.44, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
  ],
};

const LANTERNS: SceneRecipe = {
  id: SCENE_RECIPE_IDS.lanterns,
  name: "提灯",
  description: "横木から3つの提灯を下げた飾りです。下を照らすライトを1灯含みます。",
  category: "light",
  projectKinds: ["world", "item"],
  note: "Bloomを有効にすると提灯の光がにじみます。ライトは中央に1灯配置しています。",
  parts: [
    {
      kind: "primitive",
      name: "横木",
      creationId: BUILTIN_PRIMITIVE_CREATION_IDS.box,
      materialAssetId: BUILTIN_ASSET_IDS.material.slate,
      position: [0, 2.4, 0],
      rotation: [0, 0, 0],
      scale: [2.6, 0.05, 0.05],
    },
    ...[-0.9, 0, 0.9].map(
      (x, index) =>
        ({
          kind: "model",
          name: `提灯 ${index + 1}`,
          modelId: "lantern",
          position: [x, 1.9, 0] as Vec3,
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
        }) satisfies SceneRecipePart,
    ),
    {
      kind: "light",
      name: "灯り",
      position: [0, 2.1, 0],
      light: {
        // One light for three lanterns. Three point lights here would triple
        // the cost for a difference nobody standing underneath can see.
        lightType: "point",
        color: "#ffd9a0",
        intensity: 1.4,
        distance: 7,
        decay: 2,
        castShadow: false,
      },
    },
  ],
};


const STONE_LANTERN: SceneRecipe = {
  id: SCENE_RECIPE_IDS.stoneLantern,
  name: "石灯籠",
  description: "台座、支柱、灯りを入れる囲い、笠を重ねた石灯籠です。",
  category: "light",
  projectKinds: ["world", "item"],
  note: "火袋の光はBloomが有効なときに強く見えます。無効でもライトは点きます。",
  parts: [
    {
      kind: "model",
      name: "本体",
      modelId: "stoneLantern",
      position: [0, 0.08, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
    lamp("灯り", [0, 1.1, 0], "#ffd9a0", 1.4, 6),
  ],
};

const BRAZIER: SceneRecipe = {
  id: SCENE_RECIPE_IDS.brazier,
  name: "かがり火",
  description: "三脚の鉢で燃える火。焚き火より高い位置を照らします。",
  category: "light",
  projectKinds: ["world", "item"],
  note: "音は含みません。鉢と脚にColliderは入っていないので、通り抜けを止めるなら追加してください。",
  parts: [
    {
      kind: "model",
      name: "鉢と脚",
      modelId: "brazier",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1.6, 1, 1.6],
    },
    emit("炎", "fire", [0, 0.76, 0], {
      maxParticles: 220,
      startSize: { min: 0.1, max: 0.24 },
      emission: { rateOverTime: 36, bursts: [] },
      shape: { type: "cone", radius: 0.2, angle: 14 },
    }),
    emit("煙", "smoke", [0, 1.1, 0], {
      maxParticles: 70,
      startSize: { min: 0.16, max: 0.34 },
      emission: { rateOverTime: 5, bursts: [] },
      shape: { type: "cone", radius: 0.14, angle: 16 },
    }),
    lamp("灯り", [0, 0.9, 0], "#ff9b4d", 2, 7),
  ],
};

const CANDELABRA: SceneRecipe = {
  id: SCENE_RECIPE_IDS.candelabra,
  name: "燭台",
  description: "3本のろうそくと小さな炎。机の上に置く大きさです。",
  category: "light",
  projectKinds: ["world", "item"],
  note: "机に置く場合は、位置・回転・大きさで机の高さまで上げてください。原点は台の底です。",
  parts: [
    {
      kind: "model",
      name: "台と燭",
      modelId: "candelabra",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
    emit("炎", "fire", [0, 0.55, 0], {
      maxParticles: 60,
      startSize: { min: 0.03, max: 0.07 },
      startLifetime: { min: 0.3, max: 0.6 },
      emission: { rateOverTime: 18, bursts: [] },
      shape: { type: "box", size: [0.28, 0.02, 0.02] },
    }),
    lamp("灯り", [0, 0.58, 0], "#ffcf8a", 0.7, 3),
  ],
};

const TREE: SceneRecipe = {
  id: SCENE_RECIPE_IDS.tree,
  name: "木",
  description: "高さ約3mの木です。根元から枝先に向かって細くなる幹と枝、1枚ずつ形を作った葉を含みます。",
  category: "nature",
  projectKinds: ["world", "item"],
  note: "森にするときはこのセットを複製し、位置・回転・大きさで大きさと向きを変えてください。同じ木が並ぶと不自然に見えます。",
  parts: [
    {
      kind: "model",
      name: "本体",
      modelId: "tree",
      position: [0, 0.86, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
  ],
};

/**
 * A tree whose leaves answer the Scene's wind.
 *
 * The model carries no picture of its own: bark and leaves come from the
 * foliage Material, which every one of these trees shares. Retinting it in the
 * Inspector therefore recolours the whole wood at once, and two copies of one
 * model still differ, because the shader takes a random from where each stands.
 */
function swayingTree(
  id: string,
  name: string,
  description: string,
  modelId: string,
): SceneRecipe {
  return {
    id,
    name,
    description,
    category: "nature",
    tags: ["木", "葉", "風", "シェーダー", "tree", "foliage", "wind"],
    projectKinds: ["world", "item"],
    preview: treePreview(modelId),
    note: "葉と枝はシーン設定の風で揺れます。風を止めると動きも止まります。森にするときは複製して、位置・回転・大きさを変えてください。置いた場所ごとに色と揺れの間合いが変わります。",
    parts: [
      {
        kind: "model",
        name: "本体",
        modelId,
        materialAssetId: FOLIAGE_BROADLEAF_MATERIAL_ASSET_ID,
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      },
    ],
  };
}

/**
 * A tree is shown from where a person would stand to look at it. The card's
 * usual camera sits above its subject, which for a tree is a view of the top
 * of the crown, and it keeps a distance that leaves a tall tree small.
 */
function treePreview(modelId: string): NonNullable<SceneRecipe["preview"]> {
  const bounds = getBuiltinRecipeModel(modelId)?.bounds;
  if (!bounds) throw new Error(`Unknown tree model: ${modelId}`);
  const height = bounds.max[1];
  const width = Math.max(bounds.max[0] - bounds.min[0], bounds.max[2] - bounds.min[2]);
  // Far enough for the card to hold the height and the width with a margin.
  const distance = Math.max(height * 1.5, width * 1.25);
  const eye = Math.max(1.5, height * 0.65);
  return {
    cameraPosition: [round2(distance * 0.566), round2(eye), round2(distance * 0.824)],
    lookAtY: round2(height * 0.5),
  };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

const FOLIAGE_BROADLEAF = swayingTree(
  SCENE_RECIPE_IDS.foliageBroadleaf,
  "広葉樹（風にそよぐ）",
  "高さ約10mの広葉樹です。高い幹から太い枝が斜めに伸び、葉の束が風にそよぎます。",
  "foliageBroadleaf",
);

const FOLIAGE_BROADLEAF_LIGHT = swayingTree(
  SCENE_RECIPE_IDS.foliageBroadleafLight,
  "広葉樹（風にそよぐ・軽量版）",
  "「広葉樹（風にそよぐ）」の軽量版です。葉の枚数を約半分に、幹と枝の作りも簡単にしてあります。森のようにたくさん並べるときや、離れて見る場所に向きます。",
  "foliageBroadleafLight",
);

const FOLIAGE_GARDEN_TREE = swayingTree(
  SCENE_RECIPE_IDS.foliageGardenTree,
  "庭木（風にそよぐ）",
  "高さ約5mの、低く横に広がる木です。枝ぶりが見えるので、庭や広場の主役に向きます。",
  "foliageGardenTree",
);

const FOLIAGE_GARDEN_TREE_LIGHT = swayingTree(
  SCENE_RECIPE_IDS.foliageGardenTreeLight,
  "庭木（風にそよぐ・軽量版）",
  "「庭木（風にそよぐ）」の軽量版です。葉の枚数を約半分に、幹と枝の作りも簡単にしてあります。何本も並べるときや、離れて見る場所に向きます。",
  "foliageGardenTreeLight",
);

const FOLIAGE_SHRUB = swayingTree(
  SCENE_RECIPE_IDS.foliageShrub,
  "低木（風にそよぐ）",
  "高さ約1.7mの、こんもりした茂みです。木の根元や道の脇に置くと、地面とのつながりが自然になります。",
  "foliageShrub",
);

const FOLIAGE_SHRUB_LIGHT = swayingTree(
  SCENE_RECIPE_IDS.foliageShrubLight,
  "低木（風にそよぐ・軽量版）",
  "「低木（風にそよぐ）」の軽量版です。葉の枚数を約半分にしてあります。生け垣のようにたくさん並べるときに向きます。",
  "foliageShrubLight",
);

const BAMBOO: SceneRecipe = {
  id: SCENE_RECIPE_IDS.bamboo,
  name: "竹林",
  description: "高さの異なる7本の竹です。狭い場所の目隠しにも使えます。",
  category: "nature",
  projectKinds: ["world", "item"],
  note: "Colliderは含みません。通り抜けさせたくない場合は幹ごとに追加してください。",
  parts: scatterBamboo(7, "竹", 1.1, 3.6),
};

const ROCKS: SceneRecipe = {
  id: SCENE_RECIPE_IDS.rocks,
  name: "岩場",
  description: "大きさの異なる6つの岩です。地形の切れ目を隠すのにも使えます。",
  category: "nature",
  projectKinds: ["world", "item"],
  note: "地面へめり込ませる前提の配置です。位置・回転・大きさで少し沈めると据わりが良くなります。",
  parts: [
    rockPart("岩1", "rockA", [0, 0, 0], [1.071, 0.81, 0.952], [0.06, 0.4, 0.04]),
    rockPart("岩2", "rockB", [0.75, 0, 0.4], [0.833, 0.611, 0.764], [0, -0.7, 0.05]),
    rockPart("岩3", "rockA", [-0.6, 0, 0.35], [0.595, 0.429, 0.548], [0, 0, 0]),
    rockPart("岩4", "rockB", [-0.35, 0, -0.7], [0.611, 0.444, 0.556], [0.04, 1.1, 0]),
    rockPart("岩5", "rockA", [0.5, 0, -0.6], [0.405, 0.31, 0.381], [0, 0, 0]),
    rockPart("岩6", "rockB", [1.1, 0, -0.15], [0.417, 0.278, 0.389], [0, 0.5, 0.06]),
  ],
};

const STUMP: SceneRecipe = {
  id: SCENE_RECIPE_IDS.stump,
  name: "切り株",
  description: "年輪の見える切り株と、根元のきのこをまとめて配置できます。",
  category: "nature",
  projectKinds: ["world", "item"],
  note: "座れる機能は付いていません。見た目の小物として置けます。",
  parts: [
    {
      kind: "model",
      name: "切り株",
      modelId: "stump",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
  ],
};

const FIREWOOD: SceneRecipe = {
  id: SCENE_RECIPE_IDS.firewood,
  name: "薪の山",
  description: "横に寝かせた薪の山です。焚き火の隣などに配置できます。",
  category: "nature",
  projectKinds: ["world", "item"],
  note: "薪はモデルパーツです。向きを変えるときは親の位置・回転・大きさを回すと束のまま動きます。",
  parts: [
    logPart("薪1", [-0.42, 0, 0.16], 0.05, [1, 1, 1]),
    logPart("薪2", [-0.4, 0, -0.1], -0.08, [0.95, 0.95, 0.95]),
    logPart("薪3", [-0.38, 0, 0.42], 0.15, [0.85, 0.9, 0.9]),
    logPart("薪4", [-0.4, 0.09, 0.03], 0.02, [0.97, 0.95, 0.95]),
    logPart("薪5", [-0.38, 0.17, 0.1], -0.05, [0.8, 0.85, 0.85]),
  ],
};

const SNOWMAN: SceneRecipe = {
  id: SCENE_RECIPE_IDS.snowman,
  name: "雪だるま",
  description: "2つの雪玉に目と鼻を付けた雪だるまです。冬の広場の目印などに使えます。",
  category: "effect",
  projectKinds: ["world", "item"],
  note: "顔は前(+Z)を向いています。向きを変えるときは親の位置・回転・大きさを回してください。",
  parts: [
    {
      kind: "model",
      name: "雪だるま",
      modelId: "snowman",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [2, 2, 2],
    },
  ],
};

const HOT_SPRING: SceneRecipe = {
  id: SCENE_RECIPE_IDS.hotSpring,
  name: "露天風呂",
  description: "石で囲った湯船と、立ちのぼる湯気をまとめて配置できます。",
  category: "water",
  projectKinds: ["world", "item"],
  note: "湯は青いマテリアルの面です。波を立てるには、「アセットストア」のWater Shaderを湯のマテリアルへ割り当ててください。",
  parts: [
    ...stoneRing(10, 1.25, [0.34, 0.26, 0.3]),
    cyl("湯", M.blue, [0, 0.12, 0], [1.1, 0.22, 1.1]),
    emit("湯気", "steam", [0, 0.3, 0], {
      maxParticles: 140,
      emission: { rateOverTime: 16, bursts: [] },
      shape: { type: "box", size: [1.6, 0.05, 1.6] },
    }),
  ],
};

const SNOWFALL: SceneRecipe = {
  id: SCENE_RECIPE_IDS.snowfall,
  name: "雪を降らせる",
  description: "上空から広い範囲へ降る雪。",
  category: "weather",
  projectKinds: ["world", "item"],
  note: "降る範囲はパーティクルのShapeで決まります。広げるには素材設定で箱の大きさを変えてください。ワールド全体に降らせるには複数置きます。",
  parts: [emit("雪", "snow", [0, 3, 0])],
};

const RAINFALL: SceneRecipe = {
  id: SCENE_RECIPE_IDS.rainfall,
  name: "雨を降らせる",
  description: "上空からまっすぐ落ちる雨。",
  category: "weather",
  projectKinds: ["world", "item"],
  note: "降る範囲はパーティクルのShapeで決まります。地面で跳ねる表現は含みません。",
  parts: [emit("雨", "rain", [0, 3.5, 0])],
};

const PETALFALL: SceneRecipe = {
  id: SCENE_RECIPE_IDS.petalfall,
  name: "桜吹雪",
  description: "風に流れて落ちる花びら。",
  category: "weather",
  projectKinds: ["world", "item"],
  note: "花びらは木から出ているわけではありません。木の上へ置くと自然に見えます。",
  parts: [emit("花びら", "sakura", [0, 3, 0])],
};

const GROUND_FOG: SceneRecipe = {
  id: SCENE_RECIPE_IDS.groundFog,
  name: "立ちこめる霧",
  description: "地面すれすれを漂う霧。",
  category: "weather",
  projectKinds: ["world", "item"],
  note: "シーン設定のフォグとは別物です。こちらは置いた場所だけに溜まります。両方使うと濃くなりすぎることがあります。",
  parts: [
    emit("霧", "smoke", [0, 0.35, 0], {
      maxParticles: 120,
      startSize: { min: 1.2, max: 2.6 },
      startSpeed: { min: 0.02, max: 0.08 },
      startLifetime: { min: 6, max: 11 },
      gravity: [0, 0.01, 0],
      emission: { rateOverTime: 5, bursts: [] },
      shape: { type: "box", size: [6, 0.1, 6] },
      colorOverLifetime: {
        start: [0.8, 0.83, 0.88, 0.16],
        end: [0.7, 0.74, 0.8, 0],
      },
      sizeOverLifetime: { min: 1, max: 1.5 },
    }),
  ],
};

const MAGIC_CIRCLE: SceneRecipe = {
  id: SCENE_RECIPE_IDS.magicCircle,
  name: "魔法陣",
  description: "床に描いた円と、そこから立ちのぼる光の粒。",
  category: "effect",
  projectKinds: ["world", "item"],
  note: "床の模様はマテリアルの色だけです。文様を入れるにはテクスチャを割り当ててください。",
  parts: [
    {
      kind: "model",
      name: "陣",
      modelId: "magicCircle",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [2, 2, 2],
    },
    emit("光の粒", "magic", [0, 0.5, 0], {
      shape: { type: "sphere", radius: 0.75 },
    }),
    lamp("灯り", [0, 0.6, 0], "#a78bfa", 1.6, 6),
  ],
};

const WARP_PILLAR: SceneRecipe = {
  id: SCENE_RECIPE_IDS.warpPillar,
  name: "ワープの柱",
  description: "光の柱と上昇する粒を配置できます。移動先の目印などに使えます。",
  category: "effect",
  projectKinds: ["world", "item"],
  note: "見た目だけのセットです。実際に移動させるには、XRift公式ComponentのPortalを重ねて置いてください。",
  parts: [
    {
      kind: "model",
      name: "台と柱",
      modelId: "warpPillar",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1.8, 1, 1.8],
    },
    emit("粒", "magic", [0, 1.4, 0], {
      shape: { type: "cone", radius: 0.3, angle: 6 },
      startLifetime: { min: 1.6, max: 2.6 },
      velocityOverLifetime: { linear: [0, 1.2, 0], orbital: [0, 1.6, 0] },
    }),
    lamp("灯り", [0, 1.6, 0], "#7dd3fc", 2.2, 8),
  ],
};

const COLUMN: SceneRecipe = {
  id: SCENE_RECIPE_IDS.column,
  name: "石柱",
  description: "高さ3.2mの柱です。台座、柱本体、上部の飾りを含みます。",
  category: "structure",
  projectKinds: ["world", "item"],
  note: "Colliderは含みません。ぶつかるようにするには柱身へBox Colliderを追加してください。",
  parts: [
    {
      kind: "model",
      name: "柱",
      modelId: "pillar",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
  ],
};

const ARCH_GATE: SceneRecipe = {
  id: SCENE_RECIPE_IDS.archGate,
  name: "アーチ門",
  description: "2本の柱と梁を組んだ門です。人がくぐれる幅があります。",
  category: "structure",
  projectKinds: ["world", "item"],
  note: "内側の幅は約2.2mです。くぐれるようにするには、柱にだけColliderを足してください。",
  parts: [
    {
      kind: "model",
      name: "左柱",
      modelId: "pillar",
      position: [-1.2, 0, 0],
      rotation: [0, 0, 0],
      scale: [0.93, 0.93, 0.93],
    },
    {
      kind: "model",
      name: "右柱",
      modelId: "pillar",
      position: [1.2, 0, 0],
      rotation: [0, 0, 0],
      scale: [0.93, 0.93, 0.93],
    },
    box("梁", M.slate, [0, 3.05, 0], [2.9, 0.3, 0.42]),
  ],
};

const STAIRS: SceneRecipe = {
  id: SCENE_RECIPE_IDS.stairs,
  name: "階段",
  description: "5段の階段です。1段の高さは18cmで、上って移動できます。",
  category: "structure",
  projectKinds: ["world"],
  note: "Colliderは含みません。上れるようにするには段ごとにBox Colliderを追加してください。",
  parts: [
    {
      kind: "model",
      name: "階段",
      modelId: "stairs",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
  ],
};

const WALL: SceneRecipe = {
  id: SCENE_RECIPE_IDS.wall,
  name: "塀",
  description: "柱で区切った5mの塀。並べて敷地を囲えます。",
  category: "structure",
  projectKinds: ["world"],
  note: "Colliderは含みません。通り抜けを止めるには塀の面へBox Colliderを追加してください。",
  parts: [
    {
      kind: "model",
      name: "塀",
      modelId: "wall",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
  ],
};

const TABLE_SET: SceneRecipe = {
  id: SCENE_RECIPE_IDS.tableSet,
  name: "テーブルと椅子",
  description: "4本脚のテーブルと2脚の丸椅子をまとめて配置できます。",
  category: "furniture",
  projectKinds: ["world", "item"],
  note: "座る機能は付いていません。物を置くならテーブル天板の高さは0.74mです。",
  parts: [
    {
      kind: "model",
      name: "テーブル",
      modelId: "table",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
    {
      kind: "model",
      name: "椅子1",
      modelId: "stool",
      position: [0, 0, 0.85],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
    {
      kind: "model",
      name: "椅子2",
      modelId: "stool",
      position: [0, 0, -0.85],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
  ],
};

const WELL: SceneRecipe = {
  id: SCENE_RECIPE_IDS.well,
  name: "井戸",
  description: "石囲い、屋根、水面を含む井戸です。広場の中心などに配置できます。",
  category: "structure",
  projectKinds: ["world", "item"],
  note: "石積みの内側に静的な水面があります。Colliderは含みません。落ちないようにするには石囲いへColliderを追加してください。",
  parts: [
    {
      kind: "model",
      name: "石囲いと水面",
      modelId: "wellBasin",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
    {
      kind: "model",
      name: "柱と屋根",
      modelId: "wellFrame",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
  ],
};

const PIER: SceneRecipe = {
  id: SCENE_RECIPE_IDS.pier,
  name: "桟橋",
  description: "水面へ張り出す板と杭を組んだ桟橋です。水辺の入口などに配置できます。",
  category: "structure",
  projectKinds: ["world"],
  note: "Colliderは含みません。上を歩けるようにするには板へBox Colliderを追加してください。",
  parts: [
    {
      kind: "model",
      name: "桟橋",
      modelId: "pier",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
  ],
};

const DOOR: SceneRecipe = {
  id: SCENE_RECIPE_IDS.door,
  name: "ドア",
  description: "幅0.9mのドアです。枠とノブを含みます。壁の開口部に配置してください。",
  category: "structure",
  projectKinds: ["world"],
  note: "外観のみのドアで、開閉機能とColliderは含みません。通り抜けを防ぐにはBox Colliderを追加してください。",
  parts: [
    {
      kind: "model",
      name: "ドア",
      modelId: "door",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
  ],
};

const WINDOW: SceneRecipe = {
  id: SCENE_RECIPE_IDS.window,
  name: "窓",
  description: "木枠とガラス、水切りのある窓。幅0.9m、壁にはめ込んで使います。",
  category: "structure",
  projectKinds: ["world"],
  note: "Colliderは含みません。ガラスは見た目だけで、開閉はできません。",
  parts: [
    {
      kind: "model",
      name: "窓",
      modelId: "window",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
  ],
};

const FLOOR_PANEL: SceneRecipe = {
  id: SCENE_RECIPE_IDS.floorPanel,
  name: "床パネル",
  description: "2m四方の床板タイル。並べて部屋の床に敷けます。",
  category: "structure",
  projectKinds: ["world"],
  note: "原点は床板の上面にあります。既存の地面と原点の高さを合わせると、段差なく配置できます。隣に並べるときは2mずつずらしてください。",
  parts: [
    {
      kind: "model",
      name: "床パネル",
      modelId: "floorPanel",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
  ],
};

const WALL_PANEL: SceneRecipe = {
  id: SCENE_RECIPE_IDS.wallPanel,
  name: "壁パネル",
  description: "幅2m、高さ2.4mの幅木付き壁パネルです。並べて部屋の壁を作れます。",
  category: "structure",
  projectKinds: ["world"],
  note: "Colliderは含みません。通り抜けを止めるには壁へBox Colliderを追加してください。並べるときは幅2mぶん横にずらすと隙間なく続きます。",
  parts: [
    {
      kind: "model",
      name: "壁パネル",
      modelId: "wallPanel",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
  ],
};

const RECORDING_STUDIO: SceneRecipe = {
  id: SCENE_RECIPE_IDS.recordingStudio,
  name: "収録スタジオ",
  description:
    "小さなFMラジオ局の収録ブース。3.6 x 2.8mの一室に机、椅子、マイク、ON AIRサインまで入っています。",
  category: "structure",
  projectKinds: ["world"],
  preview: { cameraPosition: [-1.8, 2.15, 1.42], lookAtY: 0.85, ground: false },
  note: "床と壁をまとめた3Dモデルです。原点は床の中心にあります。既存の地面と同じ高さに配置してください。地面と床が重なると表示がちらつくため、部屋の下の地面は削除するか下げてください。Mesh Colliderを含むので、そのまま中を歩けます。",
  parts: [
    {
      kind: "model",
      name: "収録スタジオ",
      modelId: "recordingStudio",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      collider: "trimesh",
    },
  ],
};
/**
 * The sets that are also the tutorial.
 *
 * Everything above this line is scenery: an author places it and it looks like
 * something. These land as working mechanisms — a press that makes a sound, a
 * switch that turns a Light on, a door that opens and closes itself, a panel
 * that changes the light of the whole room — because that is the part of
 * Studio that cannot be learned by looking at it. Each carries a `lesson`, and
 * each is built only from Components the Inspector can already edit, so the
 * first change the author makes is to the set they just placed.
 *
 * They are also the shelf's most reused shapes. The button is a module
 * (`pushButton`) with its own press feel (`pressFeedback`), so every set here
 * presses the same way and a fix to that feel reaches all of them.
 */

const BUTTON_TINT = "#f97316";

const SOUND_BUTTON: SceneRecipe = {
  id: SCENE_RECIPE_IDS.soundButton,
  name: "音の出るボタン",
  description:
    "押すと沈んで光り、音が鳴って戻るボタンです。操作の受け付け、音源、Node Graphの組み合わせを確認できます。",
  category: "tutorial",
  projectKinds: ["world", "item"],
  note: "Playを開始し、ボタンにカーソルを合わせてクリックしてください。ボタンに設定した音源が鳴ります。「音源」の素材を差し替えると、好きな音を使えます。",
  lesson: {
    goal: "押したら何かが起きる、をひと通り自分で作れるようになります",
    steps: [
      "動作確認を開始し、ボタンを見てクリックします。音が鳴り、ボタンが沈んで光り、元へ戻ります。",
      "動作確認を停止し、Hierarchyで「ボタン」を選びます。Interactable、Audio Source、Interaction Triggerの3つが載っています。",
      "Interaction TriggerのNode Graphを開いてください。「On Interact」から、音・光る・沈む・戻る、の順につながっています。",
      "沈んで戻る2つは、位置を書くアクションです。戻る側だけ「Done」からつないでいるので、沈み切ってから戻ります。",
      "音源の素材を、自分で読み込みした音に差し替えます。グラフはそのままで音だけ変わります。",
    ],
  },
  behaviours: [
    {
      host: "ボタン",
      graphName: "押すと音が鳴る",
      start: "interact",
      summary: "押す → 音を鳴らし、ボタンが沈んで光り、元へ戻る",
      interactionText: "押す",
      actions: [
        playSound("ボタン"),
        ...pressFeedback("ボタン", [0, 0, 0], BUTTON_TINT),
      ],
    },
  ],
  parts: [
    ...pushButton({
      name: "ボタン",
      position: [0, 0, 0],
      material: M.orange,
      label: "押す",
      audioId: "pressChime",
    }),
    sign("案内", [0, 0.62, 0], "押すと音が鳴ります"),
  ],
};

const LIGHT_SWITCH: SceneRecipe = {
  id: SCENE_RECIPE_IDS.lightSwitch,
  name: "灯りのスイッチ",
  description:
    "ボタンを押すと、離れたランプの点灯と消灯が切り替わります。操作したボタンから別のEntityを変更する例です。",
  category: "tutorial",
  projectKinds: ["world", "item"],
  note: "ランプは消灯した状態で配置されます。Playを開始してボタンを押すと点灯します。色や強さは「灯り」Entityのライト設定で変更してください。",
  lesson: {
    goal: "押したEntityとは別のEntityを、グラフから動かせるようになります",
    steps: [
      "動作確認を開始してボタンを押します。カチッと鳴って灯りが点き、もう一度押すと消えます。",
      "動作確認を停止し、「スイッチ」のInteraction TriggerのNode Graphを開いてください。点灯のアクションだけ対象が「灯り」になっています。",
      "対象のEntityを別のものに変えると、同じスイッチで別の灯りを点けられます。シーンに灯りを増やして試してください。",
      "「点灯」は「切り替える」なので値を持ちません。ON/OFFを決め打ちしたいときは「設定する」に変えます。",
      "「灯り」Entityのライトで、色と強さを変えて動作確認し直します。",
    ],
  },
  behaviours: [
    {
      host: "スイッチ",
      graphName: "押すと灯りが切り替わる",
      start: "interact",
      summary: "押す → カチッと鳴らし、「灯り」のライトの点灯を切り替える",
      interactionText: "スイッチを押す",
      actions: [
        playSound("スイッチ"),
        {
          target: { scope: "part", part: "灯り" },
          targetKind: "light",
          property: "enabled",
          mode: "toggle",
        },
        ...pressFeedback("スイッチ", [0, 0, 0], "#e2e8f0"),
      ],
    },
  ],
  parts: [
    ...pushButton({
      name: "スイッチ",
      position: [0, 0, 0],
      material: M.white,
      label: "スイッチを押す",
      audioId: "softClick",
    }),
    sign("案内", [0, 0.62, 0], "押すと灯りが点きます"),
    cyl("ランプの柱", M.charcoal, [1.05, 0.9, 0], [0.09, 1.8, 0.09]),
    cyl("ランプの台", M.charcoal, [1.05, 0.04, 0], [0.42, 0.08, 0.42]),
    shape(C.cone, "ランプの笠", M.slate, [1.05, 1.94, 0], [0.44, 0.3, 0.44], [Math.PI, 0, 0]),
    shape(C.sphere, "電球", M.white, [1.05, 1.82, 0], [0.16, 0.16, 0.16]),
    { ...lamp("灯り", [1.05, 1.8, 0], "#ffd9a0", 8, 11), startsOff: true },
  ],
};

const AMBIENT_SPEAKER: SceneRecipe = {
  id: SCENE_RECIPE_IDS.ambientSpeaker,
  name: "環境音のスピーカー",
  description:
    "4秒の音声をつなぎ目なく繰り返すスピーカーです。近づくほど大きく聞こえ、一定の距離を超えると聞こえなくなるように設定されています。",
  category: "tutorial",
  projectKinds: ["world", "item"],
  note: "動作確認を開始した時点から鳴り続けます。ブラウザの仕様で、最初のクリックまで音が出ないことがあります。無音のまま置きたいときは、音源のAutoplayをオフにしてください。",
  lesson: {
    goal: "空間に置く音の、聞こえる範囲を自分で決められるようになります",
    steps: [
      "動作確認を開始して、スピーカーに近づいたり離れたりします。音量が距離で変わります。",
      "Playを停止し、「環境音」Entityの音源設定を開いてください。Ref distanceは設定した音量で聞こえる距離、Max distanceは聞こえなくなる距離です。",
      "Max distanceを小さくして動作確認し直すと、すぐ聞こえなくなります。部屋ごとに違う音を置くときの調整です。",
      "Spatialをオフにすると、どこにいても同じ音量で鳴ります。BGMはこちらです。",
      "素材を読み込みした自分の音に差し替えます。ループさせる音は、始まりと終わりがつながっているものを選んでください。",
    ],
  },
  parts: [
    box("スピーカー本体", M.charcoal, [0, 0.52, 0], [0.5, 0.86, 0.42]),
    box("脚", M.slate, [0, 0.05, 0], [0.44, 0.1, 0.36]),
    cyl("コーン", M.slate, [0, 0.68, 0.22], [0.26, 0.04, 0.26], [Math.PI / 2, 0, 0]),
    cyl("コーンの中心", M.charcoal, [0, 0.68, 0.24], [0.09, 0.04, 0.09], [Math.PI / 2, 0, 0]),
    cyl("低音のコーン", M.slate, [0, 0.32, 0.22], [0.18, 0.04, 0.18], [Math.PI / 2, 0, 0]),
    {
      kind: "audio",
      name: "環境音",
      position: [0, 0.9, 0],
      audio: {
        audioId: "ambientHum",
        autoplay: true,
        loop: true,
        volume: 0.7,
        spatial: true,
        refDistance: 2,
        maxDistance: 22,
      },
    },
    sign("案内", [0, 1.2, 0], "近づくと聞こえます", 0.1),
  ],
};

const SLIDING_DOOR: SceneRecipe = {
  id: SCENE_RECIPE_IDS.slidingDoor,
  name: "自動で閉まる扉",
  description:
    "押すと1秒かけて開き、2.5秒待って、また閉じます。時間をかけた変化と、変化が終わってからの続きを、1つのグラフで見せます。",
  category: "tutorial",
  projectKinds: ["world", "item"],
  note: "扉は横へスライドするだけで、Colliderは含みません。通り抜けさせたくない壁として使うときは、扉と枠にMesh Colliderを足してください。",
  lesson: {
    goal: "「動かす」「待つ」「戻す」を1本のグラフでつなげられるようになります",
    steps: [
      "動作確認を開始して扉を押します。音とともに開き、少し待って閉まります。",
      "動作確認を停止し、「扉」のInteraction TriggerのNode Graphを開いてください。上から、音・開く・待つ・閉じる、の順に並んでいます。",
      "「開く」のアクションの「Duration (s)」を3秒にすると、3秒かけて開きます。位置の値を変えれば開く幅が変わります。",
      "待ち時間のノードの秒数を変えると、開いたままの長さが変わります。",
      "「開く」の「Done」を「待つ」につないでいます。扉の移動が終わってから待機時間を数え始める設定です。",
    ],
  },
  behaviours: [
    {
      host: "扉",
      graphName: "押すと開いて閉じる",
      start: "interact",
      summary: "押す → 音を鳴らして1秒で開き、2.5秒待って1秒で閉じる",
      interactionText: "扉を開ける",
      actions: [
        playSound("扉"),
        {
          target: { scope: "part", part: "扉" },
          targetKind: "transform",
          property: "position",
          value: [0.92, 1.05, 0.14],
          duration: 1,
        },
        {
          ...playSound("扉"),
          after: "done",
          delay: 2.5,
        },
        {
          target: { scope: "part", part: "扉" },
          targetKind: "transform",
          property: "position",
          value: [0, 1.05, 0.14],
          duration: 1,
        },
      ],
    },
  ],
  parts: [
    box("枠左", M.slate, [-0.62, 1.1, 0], [0.14, 2.2, 0.18]),
    box("枠右", M.slate, [1.16, 1.1, 0], [0.14, 2.2, 0.18]),
    box("枠上", M.slate, [0.27, 2.24, 0], [1.92, 0.16, 0.18]),
    {
      // The door hangs in front of the frame rather than inside it: sliding it
      // sideways in the frame's own plane would push it through the right post.
      ...box("扉", M.wood, [0, 1.05, 0.14], [1, 2.1, 0.08]),
      interactable: { label: "扉を開ける" },
      audio: {
        audioId: "doorSlide",
        autoplay: false,
        loop: false,
        volume: 0.9,
        spatial: true,
        refDistance: 2,
        maxDistance: 26,
      },
    },
    box("取っ手", M.charcoal, [0.36, 1.05, 0.2], [0.05, 0.34, 0.05]),
    sign("案内", [0, 2.55, 0], "押すと開きます", 0.12),
  ],
};

const CONFETTI_BUTTON: SceneRecipe = {
  id: SCENE_RECIPE_IDS.confettiButton,
  name: "紙吹雪のボタン",
  description:
    "押すたびに紙吹雪が吹き上がります。粒は開始時に止めておき、押したときだけ出し直す、という2本のグラフの組み合わせです。",
  category: "tutorial",
  projectKinds: ["world", "item"],
  note: "紙吹雪はパーティクルとして追加されます。色・量・広がりは素材の設定で変えられます。1回の量を増やすなら、パーティクルの寿命と放出量を上げてください。",
  lesson: {
    goal: "押したときだけ出るエフェクトの作り方が分かります",
    steps: [
      "動作確認を開始してボタンを押します。押すたびに紙吹雪が出ます。",
      "Playを停止し、「紙吹雪」Entityを選んでください。Interaction Triggerを1つ含み、「On Start」に放出をオフにする設定になっています。",
      "これが、置いた瞬間に出てしまうエフェクトを止めておく方法です。ボタン側のグラフは「出し直す」を書いています。",
      "「出し直す」は、押すたびに最初から出し直すという意味です。押しっぱなしにしたいときは「放出」をONにするアクションへ変えます。",
      "素材のパーティクルを開いて、色と量を自分の演出に合わせます。",
    ],
  },
  behaviours: [
    {
      host: "紙吹雪",
      graphName: "開始時に止めておく",
      start: "sceneStart",
      summary: "開始 → 紙吹雪の放出を止める（押すまで出さない）",
      actions: [
        {
          target: { scope: "part", part: "紙吹雪" },
          targetKind: "particle",
          property: "emitting",
          value: false,
        },
      ],
    },
    {
      host: "ボタン",
      graphName: "押すと紙吹雪が出る",
      start: "interact",
      summary: "押す → 音を鳴らし、紙吹雪を最初から出し直す",
      interactionText: "紙吹雪を出す",
      actions: [
        playSound("ボタン"),
        {
          target: { scope: "part", part: "紙吹雪" },
          targetKind: "particle",
          property: "restart",
          value: true,
        },
        ...pressFeedback("ボタン", [0, 0, 0], "#38bdf8"),
      ],
    },
  ],
  parts: [
    ...pushButton({
      name: "ボタン",
      position: [0, 0, 0],
      material: M.violet,
      label: "紙吹雪を出す",
      audioId: "pressChime",
    }),
    emit("紙吹雪", "confetti", [0, 0.3, 0], {
      duration: 1.4,
      looping: false,
      maxParticles: 240,
      startSpeed: { min: 3, max: 6 },
      emission: { rateOverTime: 160, bursts: [] },
      shape: { type: "cone", radius: 0.16, angle: 34 },
    }),
    sign("案内", [0, 0.62, 0], "押すと紙吹雪が出ます"),
  ],
};

const TELEPORT_PAD: SceneRecipe = {
  id: SCENE_RECIPE_IDS.teleportPad,
  name: "テレポート台",
  description:
    "押すと画面が白くなり、決めた座標へ移動して、また明るくなります。移動と暗転を1本につないだ、行き来のある世界の基本形です。",
  category: "tutorial",
  projectKinds: ["world", "item"],
  note: "移動先の初期値はワールドの原点です。「テレポート」の値を目的地の座標に変えてください。移動と画面の変化は、ボタンを押した人にだけ反映されます。",
  lesson: {
    goal: "押した人だけを動かす移動と、暗転の作り方が分かります",
    steps: [
      "動作確認を開始して台を押します。画面が一瞬白くなり、移動して戻ります。",
      "動作確認を停止し、「テレポート台」のグラフを開きます。フェード→移動→フェード戻し、の順です。",
      "「テレポート」の値を、飛ばしたい座標に変えます。足が着く位置を指定します。",
      "フェードの色を変えると、暗転にも白飛ばしにもできます。",
      "移動もフェードも押した人だけに効きます。ほかの人の画面は変わりません。",
    ],
  },
  behaviours: [
    {
      host: "転送盤",
      graphName: "押すと移動する",
      start: "interact",
      summary: "押す → 0.25秒で画面を白くし、移動して、0.45秒で戻す",
      interactionText: "移動する",
      actions: [
        playSound("転送盤"),
        {
          target: { scope: "scene" },
          targetKind: "scene",
          property: "fadeColor",
          value: "#ffffff",
        },
        {
          target: { scope: "scene" },
          targetKind: "scene",
          property: "fade",
          value: 1,
          duration: 0.25,
        },
        {
          target: { scope: "player" },
          targetKind: "player",
          property: "teleport",
          value: [0, 0, 0],
          after: "done",
        },
        {
          target: { scope: "scene" },
          targetKind: "scene",
          property: "fade",
          value: 0,
          duration: 0.45,
        },
      ],
    },
  ],
  parts: [
    cyl("台の座", M.charcoal, [0, 0.05, 0], [1.6, 0.1, 1.6]),
    cyl("光の輪", M.glow, [0, 0.11, 0], [1.42, 0.03, 1.42]),
    {
      ...cyl("転送盤", M.violet, [0, 0.14, 0], [1.3, 0.06, 1.3]),
      interactable: { label: "移動する" },
      audio: {
        audioId: "doorSlide",
        autoplay: false,
        loop: false,
        volume: 0.8,
        spatial: true,
        refDistance: 2,
        maxDistance: 26,
      },
    },
    sign("案内", [0, 1.05, 0], "押すと移動します", 0.13),
  ],
};

const LIGHT_COLOR_PANEL: SceneRecipe = {
  id: SCENE_RECIPE_IDS.lightColorPanel,
  name: "色を変えるライトパネル",
  description:
    "3つのボタンが、同じランプの色をそれぞれの色に変えます。1つのセットに3本のグラフが入った、いちばん分かりやすい形です。",
  category: "tutorial",
  projectKinds: ["world", "item"],
  note: "色はライトの色です。押した人だけでなく全員に見えます。ボタンを増やすときは、どれか1つのInteraction Triggerを複製し、色の値だけ変えてください。",
  lesson: {
    goal: "同じ対象を、複数のボタンから別々に変えられるようになります",
    steps: [
      "動作確認を開始して3つのボタンを順に押します。ランプの色が変わります。",
      "動作確認を停止し、どれか1つのボタンのグラフを開きます。中身は「色を設定する」1つだけです。",
      "色の値を変えて、自分の色にします。3つとも同じ形なので、迷うところがありません。",
      "「Duration (s)」を1秒にすると、1秒かけて色が変わります。",
      "4つ目の色が欲しくなったら、ボタンEntityを複製し、Interaction Triggerが参照するNode Graphを複製したものへ差し替えます。",
    ],
  },
  behaviours: [
    {
      host: "青のボタン",
      graphName: "青にする",
      start: "interact",
      summary: "青を押す → ランプの色を青にする",
      interactionText: "青にする",
      actions: [
        playSound("青のボタン"),
        {
          target: { scope: "part", part: "ランプの灯り" },
          targetKind: "light",
          property: "color",
          value: "#4f7dff",
          duration: 0.4,
        },
        ...pressFeedback("青のボタン", [-0.5, 0.62, 0], "#4f7dff", 0.55),
      ],
    },
    {
      host: "緑のボタン",
      graphName: "緑にする",
      start: "interact",
      summary: "緑を押す → ランプの色を緑にする",
      interactionText: "緑にする",
      actions: [
        playSound("緑のボタン"),
        {
          target: { scope: "part", part: "ランプの灯り" },
          targetKind: "light",
          property: "color",
          value: "#3fd07a",
          duration: 0.4,
        },
        ...pressFeedback("緑のボタン", [0, 0.62, 0], "#3fd07a", 0.55),
      ],
    },
    {
      host: "橙のボタン",
      graphName: "橙にする",
      start: "interact",
      summary: "橙を押す → ランプの色を橙にする",
      interactionText: "橙にする",
      actions: [
        playSound("橙のボタン"),
        {
          target: { scope: "part", part: "ランプの灯り" },
          targetKind: "light",
          property: "color",
          value: "#ff9b4d",
          duration: 0.4,
        },
        ...pressFeedback("橙のボタン", [0.5, 0.62, 0], "#ff9b4d", 0.55),
      ],
    },
  ],
  parts: [
    box("操作台", M.slate, [0, 0.31, 0], [1.5, 0.62, 0.5]),
    box("操作台の脚", M.charcoal, [0, 0.03, 0], [1.3, 0.06, 0.44]),
    ...pushButton({
      name: "青のボタン",
      position: [-0.5, 0.62, 0],
      material: M.blue,
      label: "青にする",
      audioId: "softClick",
      size: 0.55,
    }),
    ...pushButton({
      name: "緑のボタン",
      position: [0, 0.62, 0],
      material: M.green,
      label: "緑にする",
      audioId: "softClick",
      size: 0.55,
    }),
    ...pushButton({
      name: "橙のボタン",
      position: [0.5, 0.62, 0],
      material: M.orange,
      label: "橙にする",
      audioId: "softClick",
      size: 0.55,
    }),
    cyl("ランプの柱", M.charcoal, [0, 1.1, -0.9], [0.08, 2.2, 0.08]),
    shape(C.cone, "ランプの笠", M.slate, [0, 2.3, -0.9], [0.5, 0.32, 0.5], [Math.PI, 0, 0]),
    shape(C.sphere, "電球", M.white, [0, 2.16, -0.9], [0.18, 0.18, 0.18]),
    lamp("ランプの灯り", [0, 2.12, -0.9], "#ffffff", 14, 16),
    sign("案内", [0, 0.95, 0.3], "押すと灯りの色が変わります", 0.1),
  ],
};

const DAY_NIGHT_PANEL: SceneRecipe = {
  id: SCENE_RECIPE_IDS.dayNightPanel,
  name: "昼と夜のパネル",
  description:
    "2つのボタンが、シーンの明るさと環境光を2秒かけて切り替えます。ワールド全体の見え方をグラフから変える例です。",
  category: "tutorial",
  projectKinds: ["world", "item"],
  note: "変わるのは押した人の画面だけで、ほかのビューアーには影響しません。動作確認を止めるとシーンの設定へ戻ります。",
  lesson: {
    goal: "ワールド全体の見え方を、押した人の画面だけで変えられるようになります",
    steps: [
      "動作確認を開始して「夜」を押します。2秒かけて暗くなります。「昼」で戻ります。",
      "Playを停止し、「夜のボタン」のグラフを開いてください。変更対象はシーンに設定されています。",
      "露出と環境光の強さを、それぞれ好みの値に変えます。「Duration (s)」で変化の速さが決まります。",
      "シーンへの書き込みは押した人だけに効きます。重い端末の人が自分でPost Processingを切れるのも同じ仕組みです。",
      "フォグや空の明るさも同じ対象から書けます。夕方や霧の朝を足してみてください。",
    ],
  },
  behaviours: [
    {
      host: "夜のボタン",
      graphName: "夜にする",
      start: "interact",
      summary: "夜を押す → 露出と環境光を2秒かけて落とす",
      interactionText: "夜にする",
      actions: [
        playSound("夜のボタン"),
        {
          target: { scope: "scene" },
          targetKind: "scene",
          property: "exposure",
          value: 0.4,
          duration: 2,
        },
        {
          target: { scope: "scene" },
          targetKind: "scene",
          property: "ambientIntensity",
          value: 0.2,
          duration: 2,
        },
        ...pressFeedback("夜のボタン", [-0.32, 0.62, 0], "#4f7dff", 0.55),
      ],
    },
    {
      host: "昼のボタン",
      graphName: "昼に戻す",
      start: "interact",
      summary: "昼を押す → 露出と環境光を2秒かけて戻す",
      interactionText: "昼に戻す",
      actions: [
        playSound("昼のボタン"),
        {
          target: { scope: "scene" },
          targetKind: "scene",
          property: "exposure",
          value: 1,
          duration: 2,
        },
        {
          target: { scope: "scene" },
          targetKind: "scene",
          property: "ambientIntensity",
          value: 1,
          duration: 2,
        },
        ...pressFeedback("昼のボタン", [0.32, 0.62, 0], "#ffd9a0", 0.55),
      ],
    },
  ],
  parts: [
    box("操作台", M.slate, [0, 0.31, 0], [1.1, 0.62, 0.46]),
    box("操作台の脚", M.charcoal, [0, 0.03, 0], [0.94, 0.06, 0.4]),
    ...pushButton({
      name: "夜のボタン",
      position: [-0.32, 0.62, 0],
      material: M.violet,
      label: "夜にする",
      audioId: "softClick",
      size: 0.55,
    }),
    ...pushButton({
      name: "昼のボタン",
      position: [0.32, 0.62, 0],
      material: M.sand,
      label: "昼に戻す",
      audioId: "softClick",
      size: 0.55,
    }),
    sign("案内", [0, 0.95, 0.28], "昼と夜を切り替えます", 0.1),
  ],
};

const QUALITY_SWITCH: SceneRecipe = {
  id: SCENE_RECIPE_IDS.qualitySwitch,
  name: "画質のスイッチ",
  description:
    "ボタンを押すと、その人の画面でPost Processingがオフになり、描画負荷が下がります。参加者が自分の端末に合わせて画質を選べます。",
  category: "tutorial",
  projectKinds: ["world", "item"],
  note: "切り替わるのは押した人の画面だけです。入口の近くに置くと、重くて入れなかった人が自分で軽くできます。",
  lesson: {
    goal: "見る人が自分の端末に合わせて負荷を下げられる仕掛けを作れます",
    steps: [
      "動作確認を開始してスイッチを押します。Post Processingが切れ、もう一度押すと戻ります。",
      "動作確認を停止し、グラフを開きます。対象はシーンの「Post Processing」で、「切り替える」1つだけです。",
      "SSAOやBloomだけを無効にする場合は、アクションを追加し、対象のプロパティを選びます。",
      "シーンへの書き込みは押した人にしか効かないので、ほかの人はきれいなままです。",
      "入口やスポーン地点の近くへ動かして、重い端末の人が最初に見つけられる場所に置きます。",
    ],
  },
  behaviours: [
    {
      host: "画質スイッチ",
      graphName: "押すと軽くする",
      start: "interact",
      summary: "押す → 押した人の画面のPost Processingを切り替える",
      interactionText: "画質を切り替える",
      actions: [
        playSound("画質スイッチ"),
        {
          target: { scope: "scene" },
          targetKind: "scene",
          property: "postprocessing",
          mode: "toggle",
        },
        ...pressFeedback("画質スイッチ", [0, 0, 0], "#e2e8f0"),
      ],
    },
  ],
  parts: [
    ...pushButton({
      name: "画質スイッチ",
      position: [0, 0, 0],
      material: M.slate,
      label: "画質を切り替える",
      audioId: "softClick",
    }),
    sign("案内", [0, 0.72, 0], "重いときは押してください\n画質を下げます", 0.1),
  ],
};

const HIDDEN_DOOR_SWITCH: SceneRecipe = {
  id: SCENE_RECIPE_IDS.hiddenDoorSwitch,
  name: "隠し扉のスイッチ",
  description:
    "押すと、見えていなかった箱が現れます。最初から置いてあるけれど消してあるものを、グラフから出す仕掛けです。",
  category: "tutorial",
  projectKinds: ["world", "item"],
  note: "非表示のEntityは、Hierarchyで表示オフの状態になっています。位置や内部の設定はそのまま編集できます。",
  lesson: {
    goal: "隠しておいたものを、押したときに出せるようになります",
    steps: [
      "動作確認を開始してスイッチを押します。台の上に宝箱が現れ、もう一度押すと消えます。",
      "動作確認を停止し、Hierarchyで「宝箱」を選びます。表示がOFFになっていますが、シーンにはあります。",
      "グラフのアクションは「表示」の切り替えです。箱と蓋は別のEntityなので、アクションも2つ並んでいます。",
      "「表示」を切ってもColliderは残ります。通れないままにしたいときはこれで十分です。",
      "宝箱の中身を自分の3Dモデルに差し替えます。隠す仕掛けはそのまま使えます。",
    ],
  },
  behaviours: [
    {
      host: "隠しスイッチ",
      graphName: "押すと現れる",
      start: "interact",
      summary: "押す → 隠してある宝箱と蓋の表示を切り替える",
      interactionText: "スイッチを押す",
      actions: [
        playSound("隠しスイッチ"),
        {
          target: { scope: "part", part: "宝箱" },
          targetKind: "entity",
          property: "enabled",
          mode: "toggle",
        },
        {
          // The lid is its own Entity, so it needs its own action: a set that
          // showed the box and left the lid behind would look like a bug in
          // the mechanism the author just placed.
          target: { scope: "part", part: "宝箱の蓋" },
          targetKind: "entity",
          property: "enabled",
          mode: "toggle",
        },
        ...pressFeedback("隠しスイッチ", [0, 0, 0], "#ffd9a0"),
      ],
    },
  ],
  parts: [
    ...pushButton({
      name: "隠しスイッチ",
      position: [0, 0, 0],
      material: M.wood,
      label: "スイッチを押す",
      audioId: "softClick",
    }),
    sign("案内", [0, 0.62, 0], "押すと何かが現れます"),
    box("飾り台", M.slate, [1.4, 0.2, 0], [0.9, 0.4, 0.9]),
    { ...box("宝箱", M.wood, [1.4, 0.58, 0], [0.64, 0.36, 0.44]), startsDisabled: true },
    { ...box("宝箱の蓋", M.orange, [1.4, 0.78, 0], [0.66, 0.06, 0.46]), startsDisabled: true },
  ],
};

const SIGN_TEXT_BUTTONS: SceneRecipe = {
  id: SCENE_RECIPE_IDS.signTextButtons,
  name: "文字が変わる看板",
  description:
    "2つのボタンが、看板の文字を書き換えます。案内や注意書きを、その場で切り替えられるようにする形です。",
  category: "tutorial",
  projectKinds: ["world", "item"],
  note: "文字は書き換えるだけなので、時間をかけた変化はできません。書体や大きさはテキストの設定で変えられます。",
  lesson: {
    goal: "看板の文言を、押したときに差し替えられるようになります",
    steps: [
      "動作確認を開始して2つのボタンを押します。看板の文字が入れ替わります。",
      "動作確認を停止し、どちらかのグラフを開きます。アクションに文字そのものが書かれています。",
      "文字を自分の案内に書き換えます。改行も入れられます。",
      "文字は補間できないので「Duration (s)」はありません。切り替えたいときは表示のON/OFFと組み合わせます。",
      "看板のテキストで、色・大きさ・折り返し幅を整えます。",
    ],
  },
  behaviours: [
    {
      host: "案内のボタン",
      graphName: "案内を出す",
      start: "interact",
      summary: "左を押す → 看板を「いらっしゃいませ」にする",
      interactionText: "案内にする",
      actions: [
        playSound("案内のボタン"),
        {
          target: { scope: "part", part: "看板" },
          targetKind: "text",
          property: "text",
          value: "いらっしゃいませ",
        },
        ...pressFeedback("案内のボタン", [-0.32, 0.62, 0], "#3fd07a", 0.55),
      ],
    },
    {
      host: "注意のボタン",
      graphName: "注意を出す",
      start: "interact",
      summary: "右を押す → 看板を「準備中です」にする",
      interactionText: "注意にする",
      actions: [
        playSound("注意のボタン"),
        {
          target: { scope: "part", part: "看板" },
          targetKind: "text",
          property: "text",
          value: "準備中です",
        },
        ...pressFeedback("注意のボタン", [0.32, 0.62, 0], "#f97316", 0.55),
      ],
    },
  ],
  parts: [
    box("操作台", M.slate, [0, 0.31, 0], [1.1, 0.62, 0.46]),
    box("操作台の脚", M.charcoal, [0, 0.03, 0], [0.94, 0.06, 0.4]),
    ...pushButton({
      name: "案内のボタン",
      position: [-0.32, 0.62, 0],
      material: M.green,
      label: "案内にする",
      audioId: "softClick",
      size: 0.55,
    }),
    ...pushButton({
      name: "注意のボタン",
      position: [0.32, 0.62, 0],
      material: M.orange,
      label: "注意にする",
      audioId: "softClick",
      size: 0.55,
    }),
    box("看板の板", M.charcoal, [0, 1.75, -0.5], [1.6, 0.7, 0.08]),
    cyl("看板の柱", M.charcoal, [0, 0.9, -0.5], [0.09, 1.8, 0.09]),
    sign("看板", [0, 1.75, -0.44], "ここに文字が出ます", 0.16),
  ],
};

/**
 * 見本台の共通部分。
 *
 * A glTF material extension is only legible next to its own absence: clearcoat
 * on a red sphere is a red sphere until the sphere without it is standing next
 * to it. Every 見本 in this section is therefore the same stand -- a bench, a
 * backdrop, labels and two lights -- with the objects swapped, so the only
 * thing that differs between left and right is the extension.
 */
const SHOWCASE = materialShowcaseAssetId;
const SHOWCASE_PLAIN = materialShowcaseBaselineAssetId;

/** 左が拡張あり、右が拡張なし。中央は3つ並べる見本だけが使う。 */
const SHOWCASE_LEFT = -0.75;
const SHOWCASE_CENTER = 0;
const SHOWCASE_RIGHT = 0.75;
/** 台の天板。見本はこの高さの上に載る。 */
const SHOWCASE_TOP = 0.1;
/** 札の高さ。背景板の上端より上にあるので、暗い背景に明るい字が乗る。 */
const SHOWCASE_LABEL_Y = 1.3;

function showcaseFrame(input: {
  leftLabel: string;
  centerLabel?: string;
  rightLabel?: string;
  /**
   * Coloured bars on the backdrop, one directly behind each place on the
   * bench.
   *
   * A transmissive Material bends whatever is behind it, and a flat panel
   * bends into more of itself. The bars are what turns refraction, thickness
   * attenuation and dispersion from present into visible, so every glass 見本
   * asks for them and every opaque one does not.
   */
  stripes?: boolean;
}): SceneRecipePart[] {
  return [
    box("台", M.charcoal, [0, 0.05, 0], [2.4, 0.1, 0.62]),
    box("背景板", M.slate, [0, 0.62, -0.28], [2.4, 1.05, 0.06]),
    ...(input.stripes
      ? [
          // Horizontal, so every place on the bench has the same thing behind
          // it. Vertical bars in three colours made the left and right halves
          // refract different backgrounds, which is the one thing a comparison
          // stand must not do.
          box("背景の帯1", M.blue, [0, 0.28, -0.24], [2.2, 0.14, 0.03]),
          box("背景の帯2", M.orange, [0, 0.5, -0.24], [2.2, 0.14, 0.03]),
          box("背景の帯3", M.green, [0, 0.72, -0.24], [2.2, 0.14, 0.03]),
        ]
      : []),
    sign("左のラベル", [SHOWCASE_LEFT, SHOWCASE_LABEL_Y, -0.1], input.leftLabel, 0.085),
    ...(input.centerLabel
      ? [sign("中央のラベル", [SHOWCASE_CENTER, SHOWCASE_LABEL_Y, -0.1], input.centerLabel, 0.085)]
      : []),
    ...(input.rightLabel
      ? [sign("右のラベル", [SHOWCASE_RIGHT, SHOWCASE_LABEL_Y, -0.1], input.rightLabel, 0.085)]
      : []),
    // Both lights stand on the stand's centre line, because the 見本 is a
    // comparison: a lamp closer to one half would light the two objects from
    // different angles and show a difference the extension did not cause.
    // Two of them because a highlight-driven extension -- clearcoat,
    // anisotropy, sheen -- has nothing to show under flat ambient light, and
    // a metal with a single lamp and no environment is a black shape with one
    // dot on it.
    lamp("正面のライト", [0, 1.1, 2.1], "#ffffff", 9, 10),
    lamp("上のライト", [0, 1.9, 0.2], "#dbe4ff", 6, 10),
  ];
}

/**
 * 見本台を正面から見る位置。
 *
 * Framing derived from the parts would step back far enough to hold the two
 * lamps, which stand well outside the stand and are the one thing on it
 * nobody needs to look at.
 */
const SHOWCASE_PREVIEW = {
  cameraPosition: [0.55, 1.35, 3.2] as Vec3,
  lookAtY: 0.55,
};

/** 台の上に球を1つ。塗装とガラスの見本が共通して使う形。 */
const showcaseBall = (
  name: string,
  material: string,
  x: number,
  diameter = 0.4,
): SceneRecipePrimitivePart =>
  shape(
    C.sphere,
    name,
    material,
    [x, SHOWCASE_TOP + diameter / 2, 0],
    [diameter, diameter, diameter],
  );

const MATERIAL_CLEARCOAT: SceneRecipe = {
  id: SCENE_RECIPE_IDS.materialClearcoat,
  name: "クリアコートの見本",
  description:
    "同じ赤いメタリック塗装を、透明な上塗りあり・なしで並べた見本台。車の塗装やピアノ塗装の作り方。",
  category: "material",
  projectKinds: ["world", "item"],
  preview: SHOWCASE_PREVIEW,
  note: "見本用のライトを2灯含みます。ワールドの照明を設定したら削除してください。SkyboxでIBLを有効にすると、金属の塗装に映り込みが加わります。強さはマテリアルのClearcoatで調整できます。",
  parts: [
    ...showcaseFrame({
      leftLabel: "クリアコートあり",
      rightLabel: "クリアコートなし",
    }),
    showcaseBall("塗装あり", SHOWCASE("car-paint"), SHOWCASE_LEFT),
    showcaseBall("塗装なし", SHOWCASE_PLAIN("car-paint"), SHOWCASE_RIGHT),
  ],
};

const MATERIAL_ANISOTROPY: SceneRecipe = {
  id: SCENE_RECIPE_IDS.materialAnisotropy,
  name: "異方性の見本",
  description:
    "ヘアライン仕上げのステンレスボトル。金属の反射を一方向へ引き伸ばす異方性あり・なし。",
  category: "material",
  projectKinds: ["world", "item"],
  preview: SHOWCASE_PREVIEW,
  note: "異方性の向きはUVに沿います。円柱では周方向に反射が伸びるため、鍋やボトルの表面に使えます。板に使うときはAnisotropyのRotationで向きを合わせてください。SkyboxでIBLを有効にすると、金属表面に映り込みが加わります。",
  parts: [
    ...showcaseFrame({
      leftLabel: "異方性あり",
      rightLabel: "異方性なし",
    }),
    cyl("ボトルあり", SHOWCASE("brushed-metal"), [SHOWCASE_LEFT, 0.32, 0], [0.2, 0.44, 0.2]),
    cyl("ふたあり", SHOWCASE("brushed-metal"), [SHOWCASE_LEFT, 0.57, 0], [0.14, 0.06, 0.14]),
    cyl("ボトルなし", SHOWCASE_PLAIN("brushed-metal"), [SHOWCASE_RIGHT, 0.32, 0], [0.2, 0.44, 0.2]),
    cyl("ふたなし", SHOWCASE_PLAIN("brushed-metal"), [SHOWCASE_RIGHT, 0.57, 0], [0.14, 0.06, 0.14]),
  ],
};

const MATERIAL_TRANSMISSION: SceneRecipe = {
  id: SCENE_RECIPE_IDS.materialTransmission,
  name: "透過の見本",
  description:
    "ガラスのコップ2つ。向こう側が透けて歪む透過あり・なし。窓、コップ、ショーケースに使えます。",
  category: "material",
  projectKinds: ["world", "item"],
  preview: SHOWCASE_PREVIEW,
  note: "TransmissionはAlpha ModeをOPAQUEに保ったまま、背景を屈折させる設定です。このコップはVolumeを使わない薄い壁の設定で、歪みを抑えています。厚みのあるガラスにするにはVolumeのThicknessを設定してください。背景の帯で屈折を確認できます。",
  parts: [
    ...showcaseFrame({
      leftLabel: "透過あり",
      rightLabel: "透過なし",
      stripes: true,
    }),
    cyl("コップあり", SHOWCASE("clear-glass"), [SHOWCASE_LEFT, 0.28, 0], [0.2, 0.36, 0.2]),
    cyl("コップなし", SHOWCASE_PLAIN("clear-glass"), [SHOWCASE_RIGHT, 0.28, 0], [0.2, 0.36, 0.2]),
  ],
};

const MATERIAL_VOLUME: SceneRecipe = {
  id: SCENE_RECIPE_IDS.materialVolume,
  name: "厚みと減衰の見本",
  description:
    "緑のガラス瓶2本。厚いところほど色が濃くなる減衰あり・なし。瓶、氷、宝石の中身に使えます。",
  category: "material",
  projectKinds: ["world", "item"],
  preview: SHOWCASE_PREVIEW,
  note: "ガラスの色にはVolumeのAttenuation ColorとAttenuation Distanceを使っています。距離を短くすると色が濃くなります。",
  parts: [
    ...showcaseFrame({
      leftLabel: "厚みあり",
      rightLabel: "厚みなし",
      stripes: true,
    }),
    cyl("瓶の胴あり", SHOWCASE("bottle-glass"), [SHOWCASE_LEFT, 0.27, 0], [0.2, 0.34, 0.2]),
    shape(C.cone, "瓶の肩あり", SHOWCASE("bottle-glass"), [SHOWCASE_LEFT, 0.5, 0], [0.2, 0.14, 0.2]),
    cyl("瓶の首あり", SHOWCASE("bottle-glass"), [SHOWCASE_LEFT, 0.63, 0], [0.07, 0.14, 0.07]),
    cyl("瓶の胴なし", SHOWCASE_PLAIN("bottle-glass"), [SHOWCASE_RIGHT, 0.27, 0], [0.2, 0.34, 0.2]),
    shape(C.cone, "瓶の肩なし", SHOWCASE_PLAIN("bottle-glass"), [SHOWCASE_RIGHT, 0.5, 0], [0.2, 0.14, 0.2]),
    cyl("瓶の首なし", SHOWCASE_PLAIN("bottle-glass"), [SHOWCASE_RIGHT, 0.63, 0], [0.07, 0.14, 0.07]),
  ],
};

const MATERIAL_DISPERSION: SceneRecipe = {
  id: SCENE_RECIPE_IDS.materialDispersion,
  name: "分散の見本",
  description:
    "台座に載せた水晶球2つ。透過した光が色に分かれる分散あり・なし。宝石やプリズムに使えます。",
  category: "material",
  projectKinds: ["world", "item"],
  preview: SHOWCASE_PREVIEW,
  note: "分散はTransmissionとVolumeが両方有効な場合に適用されます。片方を外すと、値を設定していても表示に反映されません。透過と同様に、球が画面を占めるほど描画負荷が高くなります。",
  parts: [
    ...showcaseFrame({
      leftLabel: "分散あり",
      rightLabel: "分散なし",
      stripes: true,
    }),
    cyl("台座あり", M.charcoal, [SHOWCASE_LEFT, 0.125, 0], [0.2, 0.05, 0.2]),
    cyl("台座なし", M.charcoal, [SHOWCASE_RIGHT, 0.125, 0], [0.2, 0.05, 0.2]),
    shape(C.sphere, "水晶あり", SHOWCASE("crystal"), [SHOWCASE_LEFT, 0.39, 0], [0.48, 0.48, 0.48]),
    shape(C.sphere, "水晶なし", SHOWCASE_PLAIN("crystal"), [SHOWCASE_RIGHT, 0.39, 0], [0.48, 0.48, 0.48]),
  ],
};

const MATERIAL_IRIDESCENCE: SceneRecipe = {
  id: SCENE_RECIPE_IDS.materialIridescence,
  name: "虹色（薄膜）の見本",
  description:
    "玉虫塗装の球2つと、シャボン玉。薄い膜が見る角度で色を変える表現の、あり・なし。",
  category: "material",
  projectKinds: ["world", "item"],
  preview: SHOWCASE_PREVIEW,
  note: "薄膜の厚みをnmで指定します。厚みの範囲を広げると色の変化が大きくなり、狭めると均一な色に近づきます。反射に色が付くため、丸い面と強いライトで変化を確認しやすくなります。シャボン玉や玉虫塗装にも使えます。",
  parts: [
    ...showcaseFrame({
      leftLabel: "虹色あり",
      centerLabel: "シャボン玉",
      rightLabel: "虹色なし",
      stripes: true,
    }),
    // A curved opaque surface, because iridescence colours the specular
    // reflection: on a flat panel there is one highlight to tint, on a sphere
    // the whole sweep from front to rim shifts through the film's colours.
    showcaseBall("玉虫塗装あり", SHOWCASE("beetle-paint"), SHOWCASE_LEFT, 0.42),
    showcaseBall("玉虫塗装なし", SHOWCASE_PLAIN("beetle-paint"), SHOWCASE_RIGHT, 0.42),
    shape(C.sphere, "シャボン玉", SHOWCASE("soap-bubble"), [SHOWCASE_CENTER, 0.48, 0], [0.4, 0.4, 0.4]),
  ],
};

const MATERIAL_SHEEN: SceneRecipe = {
  id: SCENE_RECIPE_IDS.materialSheen,
  name: "布の光沢の見本",
  description:
    "ベルベットのクッションで、布の光沢の有無を比較します。縁が柔らかく明るくなる効果を確認できます。",
  category: "material",
  projectKinds: ["world", "item"],
  preview: SHOWCASE_PREVIEW,
  note: "Sheenは輪郭側に光沢を足します。Roughnessを下げると布の質感が弱くなるため、0.8前後の粗い面と組み合わせてください。",
  parts: [
    ...showcaseFrame({
      leftLabel: "Sheenあり",
      rightLabel: "Sheenなし",
    }),
    box("クッションあり", SHOWCASE("velvet"), [SHOWCASE_LEFT, 0.18, 0], [0.46, 0.16, 0.36]),
    box("クッションなし", SHOWCASE_PLAIN("velvet"), [SHOWCASE_RIGHT, 0.18, 0], [0.46, 0.16, 0.36]),
  ],
};

const MATERIAL_SPECULAR: SceneRecipe = {
  id: SCENE_RECIPE_IDS.materialSpecular,
  name: "鏡面反射の見本",
  description:
    "黒いレンズ鏡筒2つと、金コーティングの球。金属にせずに映り込みの強さと色を変える表現。",
  category: "material",
  projectKinds: ["world", "item"],
  preview: SHOWCASE_PREVIEW,
  note: "金属以外の面も、初期設定では約4%の光を反射します。Specularを下げると光沢を抑えられます。反射に色を付けると、金属以外の面にも色付きの映り込みを加えられます。",
  parts: [
    ...showcaseFrame({
      leftLabel: "Specular 0.08",
      centerLabel: "色付き",
      rightLabel: "Specular 1.0",
    }),
    // Round, not boxes. A flat face reflects a point light only when the
    // mirror direction happens to line up, so two black boxes show no
    // highlight at all and the pair reads as identical. A barrel always
    // catches a band somewhere along it.
    cyl("レンズ鏡筒あり", SHOWCASE("matte-coat"), [SHOWCASE_LEFT, 0.29, 0], [0.26, 0.38, 0.26]),
    cyl("レンズ鏡筒なし", SHOWCASE_PLAIN("matte-coat"), [SHOWCASE_RIGHT, 0.29, 0], [0.26, 0.38, 0.26]),
    showcaseBall("金コーティングの球", SHOWCASE("gold-coat"), SHOWCASE_CENTER, 0.28),
  ],
};

const MATERIAL_EMISSIVE_STRENGTH: SceneRecipe = {
  id: SCENE_RECIPE_IDS.materialEmissiveStrength,
  name: "発光の強さの見本",
  description:
    "同じ色のネオン管2本。発光の強さだけが違います。看板、標識、装飾のライン照明に使えます。",
  category: "material",
  projectKinds: ["world", "item"],
  preview: SHOWCASE_PREVIEW,
  note: "Emissive Strengthで発光の強さを変えます。光のにじみはBloomのThreshold・Strength・Radiusで調整します。管自体は周囲を照らさないため、必要な場所にライトも置いてください。",
  parts: [
    ...showcaseFrame({
      leftLabel: "強度8",
      rightLabel: "強度1（既定）",
    }),
    cyl("ネオン管あり", SHOWCASE("neon-tube"), [SHOWCASE_LEFT, 0.35, 0], [0.05, 0.5, 0.05]),
    cyl("ネオン管なし", SHOWCASE_PLAIN("neon-tube"), [SHOWCASE_RIGHT, 0.35, 0], [0.05, 0.5, 0.05]),
  ],
};

const MATERIAL_IOR: SceneRecipe = {
  id: SCENE_RECIPE_IDS.materialIor,
  name: "屈折率の見本",
  description:
    "同じ形のガラス球3つ。屈折率だけが違います。水、窓ガラス、宝石の描き分けに使えます。",
  category: "material",
  projectKinds: ["world", "item"],
  preview: SHOWCASE_PREVIEW,
  note: "屈折率は物質ごとにほぼ決まっています。水1.33、ガラス1.5、ダイヤモンド2.42。迷ったら1.5のままで構いません。",
  parts: [
    ...showcaseFrame({
      leftLabel: "水1.33",
      centerLabel: "ガラス1.5",
      rightLabel: "ダイヤ2.42",
      stripes: true,
    }),
    showcaseBall("球水", SHOWCASE("water-ior"), SHOWCASE_LEFT, 0.38),
    showcaseBall("球ガラス", SHOWCASE("glass-ior"), SHOWCASE_CENTER, 0.38),
    showcaseBall("球ダイヤモンド", SHOWCASE("diamond-ior"), SHOWCASE_RIGHT, 0.38),
  ],
};

const MATERIAL_UNLIT: SceneRecipe = {
  id: SCENE_RECIPE_IDS.materialUnlit,
  name: "Unlitの見本",
  description:
    "同じ色の板2枚。片方はライティングを受けません。案内板、UI、遠景の書き割りに使えます。",
  category: "material",
  projectKinds: ["world", "item"],
  preview: SHOWCASE_PREVIEW,
  note: "Unlitは照明による陰影を付けずに描画します。ほかのマテリアル拡張とは併用できません。影や陰影の計算を省くため、描画負荷を抑えられます。",
  parts: [
    ...showcaseFrame({
      leftLabel: "Unlit",
      rightLabel: "ライティングあり",
    }),
    // Turned away from the camera on purpose. Face-on, a flat panel under
    // even light and an unlit panel are nearly the same grey; at an angle the
    // lit one shades from face to edge and the unlit one does not shade at
    // all, which is the whole of what the extension does.
    box("看板Unlit", SHOWCASE("unlit-sign"), [SHOWCASE_LEFT, 0.32, 0], [0.56, 0.44, 0.08], [0, 0.5, 0]),
    box("看板ライティングあり", SHOWCASE_PLAIN("unlit-sign"), [SHOWCASE_RIGHT, 0.32, 0], [0.56, 0.44, 0.08], [0, 0.5, 0]),
  ],
};

export const SCENE_RECIPES: readonly SceneRecipe[] = [
  CAMPFIRE,
  TORCH,
  BRAZIER,
  LANTERNS,
  STREET_LIGHT,
  STONE_LANTERN,
  CANDELABRA,
  TREE,
  FOLIAGE_BROADLEAF,
  FOLIAGE_BROADLEAF_LIGHT,
  FOLIAGE_GARDEN_TREE,
  FOLIAGE_GARDEN_TREE_LIGHT,
  FOLIAGE_SHRUB,
  FOLIAGE_SHRUB_LIGHT,
  BAMBOO,
  ROCKS,
  STUMP,
  FIREWOOD,
  FIREFLY_BUSH,
  SNOWFALL,
  RAINFALL,
  PETALFALL,
  GROUND_FOG,
  FOUNTAIN,
  HOT_SPRING,
  COLUMN,
  ARCH_GATE,
  STAIRS,
  WALL,
  WELL,
  PIER,
  DOOR,
  WINDOW,
  FLOOR_PANEL,
  WALL_PANEL,
  RECORDING_STUDIO,
  BENCH,
  TABLE_SET,
  ...HOUSE_RECIPES,
  ...SUNSET_WINDOW_RECIPES,
  MAGIC_CIRCLE,
  WARP_PILLAR,
  SNOWMAN,
  SOUND_BUTTON,
  LIGHT_SWITCH,
  CONFETTI_BUTTON,
  SLIDING_DOOR,
  HIDDEN_DOOR_SWITCH,
  TELEPORT_PAD,
  LIGHT_COLOR_PANEL,
  DAY_NIGHT_PANEL,
  SIGN_TEXT_BUTTONS,
  AMBIENT_SPEAKER,
  QUALITY_SWITCH,
  MATERIAL_CLEARCOAT,
  MATERIAL_ANISOTROPY,
  MATERIAL_TRANSMISSION,
  MATERIAL_VOLUME,
  MATERIAL_DISPERSION,
  MATERIAL_IRIDESCENCE,
  MATERIAL_SHEEN,
  MATERIAL_SPECULAR,
  MATERIAL_EMISSIVE_STRENGTH,
  MATERIAL_IOR,
  MATERIAL_UNLIT,
  ...EXTENDED_MATERIAL_RECIPES,
  ...EXTENDED_GIMMICK_RECIPES,
  CUSTOM_VEHICLE_RECIPE,
].map(enrichCatalogRecipe);

export function getSceneRecipe(recipeId: string): SceneRecipe | undefined {
  return SCENE_RECIPES.find((recipe) => recipe.id === recipeId);
}

export type SceneRecipeShelf = "models" | "materials" | "gimmicks";

export function getSceneRecipeShelf(recipe: SceneRecipe): SceneRecipeShelf {
  if (recipe.category === "material") return "materials";
  if (recipe.assembly || recipe.category === "tutorial" || recipe.behaviours?.length) return "gimmicks";
  return "models";
}

export function getSceneRecipesForProjectKind(
  projectKind: VisualProjectKind,
  shelf?: SceneRecipeShelf,
): readonly SceneRecipe[] {
  return SCENE_RECIPES.filter((recipe) =>
    recipe.projectKinds.includes(projectKind) && (!shelf || getSceneRecipeShelf(recipe) === shelf),
  );
}

export type SceneRecipeInstantiation = {
  scene: SceneDocument;
  assets: AssetManifest;
  rootEntityId: string;
  /**
   * Document Assets this placement added — Particle and Interactivity — for
   * the message and for tests. Bundled Models and sounds are not here: those
   * are files committed to disk and shared by content hash, so a second set
   * that uses the same sound adds nothing.
   */
  createdAssetIds: readonly string[];
};

/**
 * Builds the recipe's subtree into `scene`, creating the Particle Assets it
 * needs along the way.
 *
 * Returns the new scene and assets together so the caller commits both as one
 * history entry: undoing a campfire nobody wanted should not leave its two
 * Particle Assets behind in the library.
 */
export async function instantiateSceneRecipe(
  scene: SceneDocument,
  assets: AssetManifest,
  recipeId: string,
  projectKind: VisualProjectKind,
  projectPath: string,
  position: Vec3 = [0, 0, 0],
): Promise<SceneRecipeInstantiation | null> {
  const recipe = getSceneRecipe(recipeId);
  if (!recipe || !recipe.projectKinds.includes(projectKind)) return null;

  if (recipe.assembly === "vehicle") return instantiateCustomVehicle(scene, assets, projectPath, position);

  let nextAssets = assets;
  const createdAssetIds: string[] = [];
  const rootEntityId = createDocumentId("entity");
  const children: SceneEntity[] = [];
  /**
   * Where each part landed, so a behaviour can point an action at another part
   * of the same set. A graph targets an Entity id and, for the Components that
   * can occur more than once on one Entity, a Component id — neither of which
   * exists until the part is built, which is why the wiring runs after this
   * loop rather than inside it.
   */
  const placed = new Map<string, SceneRecipePlacedPart>();

  for (const part of recipe.parts) {
    const entityId = createDocumentId("entity");
    const hasTransform =
      part.kind === "primitive" || part.kind === "model" || part.kind === "text";
    const components: SceneComponent[] = [
      createTransformComponent(
        createDocumentId("component-transform"),
        part.position,
        hasTransform ? part.rotation : [0, 0, 0],
        part.kind === "primitive" || part.kind === "model"
          ? part.scale
          : [1, 1, 1],
      ),
    ];
    const componentIds: Partial<Record<XriftInteractionTargetKind, string>> = {};

    // The same material dependency path is used for primitives and GLB overrides.
    if ((part.kind === "primitive" || part.kind === "model") && part.materialAssetId) {
      nextAssets = ensureBuiltinMaterialAsset(nextAssets, part.materialAssetId);
      const material = nextAssets.assets[part.materialAssetId];
      if (material?.kind !== "material") return null;
      // A Custom Shader Material names its pictures in its uniforms.
      const withTextures = await ensureCatalogMaterialTextures(projectPath, nextAssets, catalogMaterialTextureSource(material));
      if (!withTextures) return null;
      nextAssets = withTextures;
    }

    if (part.kind === "primitive") {
      const definition = getBuiltinPrimitiveCreation(part.creationId);
      if (!definition) return null;
      nextAssets = ensureBuiltinMaterialAsset(nextAssets, part.materialAssetId);
      if (nextAssets.assets[part.materialAssetId]?.kind !== "material") {
        return null;
      }
      components.push(
        createBuiltinPrimitiveMeshComponent(
          createDocumentId("component-mesh"),
          definition,
          [{ slot: "default", materialAssetId: part.materialAssetId }],
        ),
      );
    } else if (part.kind === "model") {
      const definition = getBuiltinRecipeModel(part.modelId);
      if (!definition) return null;
      const withModel = await ensureBuiltinModelAsset(
        projectPath,
        nextAssets,
        definition,
      );
      if (!withModel || withModel.assets[definition.assetId]?.kind !== "model") {
        return null;
      }
      nextAssets = withModel;
      const importedModel = withModel.assets[definition.assetId];
      if (importedModel.kind !== "model") return null;
      const overrideMaterialId = part.materialAssetId;
      const slotNames = part.materialSlotNames;
      components.push(
        createMeshComponent(createDocumentId("component-mesh"), definition.assetId,
          overrideMaterialId ? importedModel.materialSlots
            .filter((slot) => !slotNames || slotNames.includes(slot.name))
            .map((slot) => ({
              slot: slot.slot, materialAssetId: overrideMaterialId,
            })) : [],
          part.castShadow === false ? { castShadow: false, receiveShadow: false } : {}),
      );
      if (part.collider === "trimesh") {
        components.push(
          createMeshColliderComponent(createDocumentId("component-collider"), {
            meshMode: "trimesh",
          }),
        );
      }
    } else if (part.kind === "particle") {
      const preset = getParticleAuthoringPreset(part.presetId);
      if (!preset) return null;
      const assetId = createDocumentId("particle");
      const added = addDefaultParticleAsset(nextAssets, {
        id: assetId,
        name: uniqueAssetName(nextAssets, `${recipe.name}の${part.name}`),
        folderId: null,
        properties: { ...preset.properties, ...(part.overrides ?? {}) },
      });
      if (!added.added) return null;
      nextAssets = added.manifest;
      createdAssetIds.push(assetId);
      const emitter = createParticleEmitterComponent(
        createDocumentId("component-particle-emitter"),
        assetId,
      );
      if (!emitter) return null;
      componentIds.particle = emitter.id;
      components.push(emitter);
    } else if (part.kind === "light") {
      const lightComponentId = createDocumentId("component-light");
      componentIds.light = lightComponentId;
      components.push({
        id: lightComponentId,
        type: "light",
        enabled: !part.startsOff,
        ...part.light,
      });
    } else if (part.kind === "text") {
      const text = createTextComponent(createDocumentId("component-text"), {
        text: part.text,
        fontSize: part.fontSize,
        ...(part.color === undefined ? {} : { color: part.color }),
        ...(part.maxWidth === undefined ? {} : { maxWidth: part.maxWidth }),
      });
      if (!text) return null;
      componentIds.text = text.id;
      components.push(text);
    }

    const audio =
      part.kind === "audio"
        ? part.audio
        : part.kind === "primitive" || part.kind === "model"
          ? part.audio
          : undefined;
    if (audio) {
      const definition = getBuiltinRecipeAudio(audio.audioId);
      if (!definition) return null;
      const withAudio = await ensureBuiltinAudioAsset(
        projectPath,
        nextAssets,
        definition,
      );
      if (!withAudio || withAudio.assets[definition.assetId]?.kind !== "audio") {
        return null;
      }
      nextAssets = withAudio;
      const source = createAudioSourceComponent(
        createDocumentId("component-audio-source"),
        definition.assetId,
        audio.spatial,
      );
      if (!source) return null;
      componentIds["audio-source"] = source.id;
      components.push({
        ...source,
        volume: audio.volume,
        loop: audio.loop,
        autoplay: audio.autoplay,
        ...(audio.refDistance === undefined
          ? {}
          : { refDistance: audio.refDistance }),
        ...(audio.maxDistance === undefined
          ? {}
          : { maxDistance: audio.maxDistance }),
      });
    }

    if (part.kind === "primitive" || part.kind === "model") {
      if (part.interactable) {
        // The graph hears `onInteract` from the official Interactable, and the
        // compiler blocks a trigger without one. Its id has to be unique in the
        // published world, so it is derived from the Entity's own id.
        const interactable = createXriftComponent(
          XRIFT_COMPONENT_SCHEMA_IDS.interactable,
          {
            componentId: createDocumentId("component-xrift"),
            properties: {
              id: entityId,
              interactionText: part.interactable.label,
            },
          },
        );
        if (!interactable) return null;
        components.push(interactable);
      }
    }

    placed.set(part.name, { entityId, componentIds });

    children.push({
      id: entityId,
      name: part.name,
      parentId: rootEntityId,
      children: [],
      enabled:
        (part.kind === "primitive" || part.kind === "model") && part.startsDisabled
          ? false
          : true,
      components,
    });
  }

  for (const behaviour of recipe.behaviours ?? []) {
    const host = placed.get(behaviour.host);
    const hostEntity = host
      ? children.find((child) => child.id === host.entityId)
      : undefined;
    if (!host || !hostEntity) return null;

    const extension = createSceneRecipeBehaviourExtension(behaviour, placed);
    if (!extension) return null;

    const assetId = createDocumentId("interactivity");
    const added = addDefaultInteractivityAsset(nextAssets, {
      id: assetId,
      name: uniqueAssetName(nextAssets, `${recipe.name}の${behaviour.graphName}`),
      folderId: null,
      extension,
    });
    if (!added.added) return null;
    nextAssets = added.manifest;
    createdAssetIds.push(assetId);

    const trigger = createInteractionTriggerComponent(
      createDocumentId("component-interaction-trigger"),
      assetId,
    );
    if (!trigger) return null;
    hostEntity.components.push(trigger);
  }

  const root: SceneEntity = {
    id: rootEntityId,
    name: uniqueEntityName(scene, recipe.name),
    parentId: null,
    children: children.map((child) => child.id),
    enabled: true,
    components: [
      createTransformComponent(
        createDocumentId("component-transform"),
        position,
      ),
    ],
  };

  const entities = { ...scene.entities, [rootEntityId]: root };
  for (const child of children) entities[child.id] = child;

  const nextScene: SceneDocument = {
    ...scene,
    rootEntityIds: [...scene.rootEntityIds, rootEntityId],
    entities,
  };

  return {
    // `entityReferences` is derived, never authored: the same sync every graph
    // write goes through is what records the Entities these behaviours depend
    // on, so a set placed here publishes exactly like one wired by hand.
    scene: recipe.behaviours?.length
      ? syncInteractionTriggerReferences(nextScene, nextAssets)
      : nextScene,
    assets: nextAssets,
    rootEntityId,
    createdAssetIds,
  };
}

/** Where one part of a set landed, for the graphs that write to it. */
export type SceneRecipePlacedPart = {
  entityId: string;
  componentIds: Partial<Record<XriftInteractionTargetKind, string>>;
};

/**
 * Builds one behaviour into an Interactivity Asset's extension.
 *
 * Exported so the fixture suite can prove every shipped behaviour produces a
 * graph the runtime actually runs, without a project on disk: the wiring is
 * where a set's promise is either kept or quietly broken, and the placement
 * path around it needs files.
 */
export function createSceneRecipeBehaviourExtension(
  behaviour: SceneRecipeBehaviour,
  placed: ReadonlyMap<string, SceneRecipePlacedPart>,
): KhrInteractivityExtension | null {
  const extension = createDefaultKhrInteractivityExtension();
  const graph = extension.graphs[0] as KhrInteractivityGraph;
  graph.name = behaviour.graphName;
  graph.nodes = [];
  graph.declarations = [];
  graph.types = [];
  return buildRecipeBehaviourGraph(graph, behaviour, placed) ? extension : null;
}

/**
 * Wires one behaviour into an empty graph.
 *
 * The actions are a straight line by construction: each one continues from the
 * previous node's `out` — or from its `done`, which is what "after it has
 * finished moving" means — with an optional wait spliced in between. Branching
 * is deliberately not expressible here, because a set that lands as a chain is
 * a chain the author can read top to bottom on their first look at the node
 * editor.
 */
function buildRecipeBehaviourGraph(
  graph: KhrInteractivityGraph,
  behaviour: SceneRecipeBehaviour,
  placed: ReadonlyMap<string, SceneRecipePlacedPart>,
): boolean {
  let column = 0;
  const nextPosition = () => ({ x: 80 + column++ * 320, y: 160 });

  let previous = appendInteractivityOperation(
    graph,
    behaviour.start === "interact"
      ? XRIFT_INTERACTION_OPERATIONS.onInteract
      : "event/onStart",
    nextPosition(),
  );
  let previousSocket: "out" | "done" = "out";

  for (const action of behaviour.actions) {
    const socket = action.after ?? "out";
    if (action.delay !== undefined) {
      const delay = appendInteractivityOperation(graph, "flow/setDelay", nextPosition());
      setInteractivityLiteralValue(graph, delay, "duration", [action.delay]);
      connectInteractivityFlow(graph, previous, socket, delay);
      previous = delay;
      previousSocket = "done";
    } else {
      previousSocket = socket;
    }

    const target = resolveRecipeActionTarget(action, placed);
    if (!target) return false;
    const descriptor = getXriftInteractionProperty(
      action.targetKind,
      action.property,
    );
    if (!descriptor) return false;

    const node = appendInteractivityOperation(
      graph,
      action.mode === "toggle"
        ? XRIFT_INTERACTION_OPERATIONS.toggleProperty
        : XRIFT_INTERACTION_OPERATIONS.setProperty,
      nextPosition(),
    );
    if (
      !configureInteractivityTriggerAction(graph, node, {
        entityId: target.entityId,
        componentId: target.componentId,
        targetKind: action.targetKind,
        property: action.property,
      })
    ) {
      return false;
    }
    if (action.mode !== "toggle" && action.value !== undefined) {
      if (descriptor.kind === "string") {
        setInteractivityTriggerActionText(graph, node, String(action.value));
      } else {
        const value = recipeActionValue(descriptor, action.value);
        if (!value) return false;
        setInteractivityTriggerActionValue(graph, node, descriptor, value);
      }
    }
    if (action.duration !== undefined) {
      setInteractivityTriggerActionDuration(graph, node, action.duration);
    }
    connectInteractivityFlow(graph, previous, previousSocket, node);
    previous = node;
    previousSocket = "out";
  }

  return true;
}

function resolveRecipeActionTarget(
  action: SceneRecipeAction,
  placed: ReadonlyMap<string, SceneRecipePlacedPart>,
): { entityId: string; componentId: string } | null {
  if (action.target.scope === "player") {
    return { entityId: XRIFT_INTERACTION_PLAYER_ENTITY_ID, componentId: "" };
  }
  if (action.target.scope === "scene") {
    return { entityId: XRIFT_INTERACTION_SCENE_ENTITY_ID, componentId: "" };
  }
  const part = placed.get(action.target.part);
  if (!part) return null;
  // The Entity row is addressed by the Entity alone. An Audio Source, a Light,
  // a Text or a Particle Emitter is not — a set with two speakers has to say
  // which one — so those actions carry the Component the part actually got.
  const componentId = part.componentIds[action.targetKind];
  if (
    componentId === undefined &&
    (action.targetKind === "audio-source" ||
      action.targetKind === "light" ||
      action.targetKind === "text" ||
      action.targetKind === "particle")
  ) {
    return null;
  }
  // Transform and Material are addressed by these fixed ids rather than by a
  // Component of their own -- the same ids the node editor's picker uses, so
  // an action placed here reads back as「マテリアル」rather than as the
  // Entity row it would otherwise fall into.
  if (action.targetKind === "transform") {
    return { entityId: part.entityId, componentId: "transform" };
  }
  if (action.targetKind === "material") {
    return { entityId: part.entityId, componentId: "material" };
  }
  return { entityId: part.entityId, componentId: componentId ?? "" };
}

/** The action's authored value, in the shape its property's socket takes. */
function recipeActionValue(
  descriptor: XriftInteractionPropertyDescriptor,
  value: boolean | number | string | readonly number[],
): KhrInteractivityJsonValue[] | null {
  switch (descriptor.kind) {
    case "bool":
      return typeof value === "boolean" ? [value] : null;
    case "float":
      return typeof value === "number" ? [value] : null;
    case "color": {
      if (typeof value === "string") {
        const [red, green, blue] = tintToLinearRgb(value);
        return [red, green, blue];
      }
      return Array.isArray(value) && value.length >= 3
        ? [value[0], value[1], value[2]]
        : null;
    }
    case "vector3":
      return Array.isArray(value) && value.length >= 3
        ? [value[0], value[1], value[2]]
        : null;
    case "enum": {
      if (typeof value !== "string") return null;
      const index = xriftInteractionEnumIndex(descriptor, value);
      return index < 0 ? null : [index];
    }
    case "asset":
    case "string":
      // Both live in `configuration`; nothing goes on the socket.
      return [];
  }
}

function uniqueEntityName(scene: SceneDocument, base: string): string {
  const names = new Set(
    Object.values(scene.entities).map((entity) =>
      entity.name.toLocaleLowerCase(),
    ),
  );
  if (!names.has(base.toLocaleLowerCase())) return base;
  for (let index = 2; index < 1000; index += 1) {
    if (!names.has(`${base} ${index}`.toLocaleLowerCase())) {
      return `${base} ${index}`;
    }
  }
  return base;
}

function uniqueAssetName(assets: AssetManifest, base: string): string {
  const names = new Set(Object.values(assets.assets).map((asset) => asset.name));
  if (!names.has(base)) return base;
  for (let index = 2; index < 1000; index += 1) {
    if (!names.has(`${base} ${index}`)) return `${base} ${index}`;
  }
  return base;
}
