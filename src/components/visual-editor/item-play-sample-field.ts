import type { Vec3 } from "../../lib/visual-editor/scene-document";
import { WORLD_PLAY_EYE_HEIGHT } from "./world-play-spawn";

/*
 * Where things stand on the sample field an Item is played on.
 *
 * An Item has no world of its own: XRift drops it into somebody else's. Play
 * used to show it floating in an empty view the author could only orbit, so
 * nothing that needs a player - walking up to it, pressing it, picking it up,
 * being teleported by it - could be checked before upload. Item Play now puts
 * the Item, exactly where the Scene has it, on a small floor with the same
 * player a World gets.
 *
 * The field belongs to the editor. It is never written to the Scene, so it is
 * never compiled and never uploaded; this module only decides its layout, and
 * stays free of Three.js so the fixture suite can run it.
 */

/** What the Item draws, as a sphere in world space. */
export type ItemPlayItemBounds = {
  center: Vec3;
  radius: number;
};

/** A plain box standing on the floor. */
export type ItemPlayFieldBlock = {
  id: "stand" | "step";
  /** Centre of the box; its underside rests on the floor. */
  position: Vec3;
  /** Width, height and depth in metres. */
  size: Vec3;
};

export type ItemPlaySampleFieldLayout = {
  /** What the field was arranged around: the Item, or its origin if it draws nothing. */
  item: ItemPlayItemBounds;
  /** Side of the square floor in metres. Its top face is Y = 0. */
  floorSize: number;
  spawn: {
    /** The floor position the player starts on. */
    position: Vec3;
    /** Heading in radians; 0 faces -Z. */
    yaw: number;
    /** Radians above (positive) or below the horizon the player starts looking. */
    pitch: number;
  };
  blocks: readonly ItemPlayFieldBlock[];
};

/** Smallest floor, measured from the origin to an edge. */
export const ITEM_PLAY_FIELD_MIN_HALF_SIZE = 20;

/** Floor kept clear beyond the farthest thing standing on it. */
const FIELD_EDGE_MARGIN = 8;

/**
 * Closest the player starts to the Item's centre.
 *
 * Near enough that a hand-sized Item is in reach of the crosshair the moment
 * Play begins - the official reach is 3.5 m from the eyes - and far enough
 * that the Item is not under the player's feet.
 */
export const ITEM_PLAY_SPAWN_MIN_DISTANCE = 2.5;

/**
 * Bounding radii to stand back so the whole Item is in view.
 *
 * The default camera sees 23 degrees either side of where it looks, and a
 * sphere fills that at 1 / sin(23 deg) = 2.56 radii. Slightly inside it,
 * because a bounding sphere is always larger than what it bounds.
 */
const SPAWN_FIT_RADII = 2.4;

/** Past this the fit stops backing away; a huge Item is walked around. */
const SPAWN_FIT_MAX_DISTANCE = 14;

/** Never start closer than this to the Item's bounding sphere. */
const SPAWN_CLEARANCE = 1.5;

/** Looking further up or down than this hides the horizon the player walks by. */
const SPAWN_MAX_PITCH = 1.2;

/** An Item that draws nothing still gets a field around its origin. */
const EMPTY_ITEM_BOUNDS: ItemPlayItemBounds = { center: [0, 0, 0], radius: 0.5 };

/** Blocks keep at least this much of the Item's surroundings clear. */
const BLOCK_MIN_ITEM_RADIUS = 0.5;

/** A table-high stand: somewhere to put a held Item down. */
const STAND_SIZE: Vec3 = [1.6, 0.8, 0.9];

/** A low step: something to walk onto and to drop things off. */
const STEP_SIZE: Vec3 = [1.8, 0.3, 1.2];

function isFiniteBounds(bounds: ItemPlayItemBounds | null): bounds is ItemPlayItemBounds {
  return (
    bounds !== null &&
    bounds.center.every((value) => Number.isFinite(value)) &&
    Number.isFinite(bounds.radius) &&
    bounds.radius >= 0
  );
}

/**
 * Lays the field out around the Item.
 *
 * The Item is never moved - it stays where the Scene puts it, origin on the
 * floor, because that is where XRift will place it. Everything else is
 * arranged around what it draws: the player starts in front of it (+Z) looking
 * at its centre, the blocks stand behind it to either side, and the floor
 * reaches past all of them.
 */
export function resolveItemPlaySampleFieldLayout(
  measured: ItemPlayItemBounds | null,
): ItemPlaySampleFieldLayout {
  const bounds = isFiniteBounds(measured) ? measured : EMPTY_ITEM_BOUNDS;
  const [centerX, centerY, centerZ] = bounds.center;
  const radius = bounds.radius;

  const distance = Math.max(
    ITEM_PLAY_SPAWN_MIN_DISTANCE,
    Math.min(radius * SPAWN_FIT_RADII, SPAWN_FIT_MAX_DISTANCE),
    radius + SPAWN_CLEARANCE,
  );
  const pitch = Math.max(
    -SPAWN_MAX_PITCH,
    Math.min(
      SPAWN_MAX_PITCH,
      Math.atan2(centerY - WORLD_PLAY_EYE_HEIGHT, distance),
    ),
  );

  const clearRadius = Math.max(radius, BLOCK_MIN_ITEM_RADIUS);
  const blocks: ItemPlayFieldBlock[] = [
    {
      id: "stand",
      position: [
        centerX - (clearRadius + STAND_SIZE[0]),
        STAND_SIZE[1] / 2,
        centerZ - (clearRadius + STAND_SIZE[2] + 0.3),
      ],
      size: STAND_SIZE,
    },
    {
      id: "step",
      position: [
        centerX + (clearRadius + STEP_SIZE[0]),
        STEP_SIZE[1] / 2,
        centerZ - (clearRadius + STEP_SIZE[2]),
      ],
      size: STEP_SIZE,
    },
  ];

  // The farthest anything stands from the origin, along either floor axis.
  const reach = Math.max(
    Math.abs(centerX) + clearRadius + STEP_SIZE[0] * 1.5,
    Math.abs(centerZ) + Math.max(distance, clearRadius + STEP_SIZE[2] * 1.5),
  );
  const halfSize = Math.max(
    ITEM_PLAY_FIELD_MIN_HALF_SIZE,
    Math.ceil(reach + FIELD_EDGE_MARGIN),
  );

  return {
    item: { center: [centerX, centerY, centerZ], radius },
    floorSize: halfSize * 2,
    spawn: {
      position: [centerX, 0, centerZ + distance],
      yaw: 0,
      pitch,
    },
    blocks,
  };
}
