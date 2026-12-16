import { INTERACT_DISTANCE } from "@xrift/world-components/dist/components/DevEnvironment/constants";

import {
  ITEM_PLAY_FIELD_MIN_HALF_SIZE,
  ITEM_PLAY_SPAWN_MIN_DISTANCE,
  resolveItemPlaySampleFieldLayout,
  type ItemPlayItemBounds,
  type ItemPlaySampleFieldLayout,
} from "./item-play-sample-field";
import { WORLD_PLAY_EYE_HEIGHT } from "./world-play-spawn";

/**
 * Asserts where Item Play stands the player and the field around an Item.
 *
 * The layout is the difference between pressing Play and seeing the Item, and
 * pressing Play and starting inside it or with the floor ending underfoot, so
 * each case here is one of those failures.
 */
export function runItemPlaySampleFieldFixtureAssertions(): void {
  // The starter Item: a one metre cube centred on the origin.
  const starter: ItemPlayItemBounds = {
    center: [0, 0, 0],
    radius: Math.sqrt(3) / 2,
  };
  const starterLayout = resolveItemPlaySampleFieldLayout(starter);
  assert(
    starterLayout.spawn.position[0] === 0 &&
      starterLayout.spawn.position[1] === 0 &&
      starterLayout.spawn.position[2] === ITEM_PLAY_SPAWN_MIN_DISTANCE,
    `A small Item is faced from ${ITEM_PLAY_SPAWN_MIN_DISTANCE}m in front on the floor, got ${starterLayout.spawn.position.join(", ")}`,
  );
  assert(
    starterLayout.spawn.yaw === 0,
    "The player starts facing -Z, towards the Item",
  );
  assert(
    starterLayout.spawn.pitch < 0,
    "An Item on the floor is below eye level, so the player starts looking down at it",
  );
  assert(
    aimsAt(starterLayout, starter.center),
    "The starting view is centred on the Item",
  );
  // The whole point of starting close: the crosshair is already on the Item.
  const eyesToStarter = Math.hypot(
    starterLayout.spawn.position[2] - starter.center[2],
    WORLD_PLAY_EYE_HEIGHT - starter.center[1],
  );
  assert(
    eyesToStarter - starter.radius < INTERACT_DISTANCE,
    `The starter Item must be in reach of the crosshair as Play begins: ${(eyesToStarter - starter.radius).toFixed(2)}m vs ${INTERACT_DISTANCE}m`,
  );
  assert(
    starterLayout.floorSize === ITEM_PLAY_FIELD_MIN_HALF_SIZE * 2,
    `A small Item keeps the smallest floor, got ${starterLayout.floorSize}`,
  );
  assertStandsOnFloor(starterLayout, starter, "starter Item");

  // An Item that draws nothing, or one that could not be measured.
  const emptyLayout = resolveItemPlaySampleFieldLayout(null);
  assert(
    emptyLayout.spawn.position[0] === 0 &&
      emptyLayout.spawn.position[2] === ITEM_PLAY_SPAWN_MIN_DISTANCE,
    "An Item with nothing to measure is faced from in front of the origin",
  );
  const brokenLayout = resolveItemPlaySampleFieldLayout({
    center: [Number.NaN, 0, 0],
    radius: Number.POSITIVE_INFINITY,
  });
  assert(
    JSON.stringify(brokenLayout) === JSON.stringify(emptyLayout),
    "A measurement that is not finite falls back to the origin rather than a NaN spawn",
  );

  // A room-sized Item built away from the origin.
  const large: ItemPlayItemBounds = { center: [18, 2, -30], radius: 9 };
  const largeLayout = resolveItemPlaySampleFieldLayout(large);
  const largeDistance = largeLayout.spawn.position[2] - large.center[2];
  assert(
    largeLayout.spawn.position[0] === large.center[0] && largeDistance > large.radius,
    `The player starts in front of a large Item, outside it, got ${largeDistance.toFixed(2)}m from a ${large.radius}m Item`,
  );
  assert(
    aimsAt(largeLayout, large.center),
    "The starting view is centred on an Item built away from the origin",
  );
  assert(
    largeLayout.floorSize > ITEM_PLAY_FIELD_MIN_HALF_SIZE * 2,
    "The floor grows to hold an Item the smallest floor would not",
  );
  assertStandsOnFloor(largeLayout, large, "large Item");

  // A tall Item is looked up at, but never past the point the floor leaves view.
  const tallLayout = resolveItemPlaySampleFieldLayout({ center: [0, 40, 0], radius: 1 });
  assert(
    tallLayout.spawn.pitch > 0 && tallLayout.spawn.pitch <= 1.2,
    `A view of an Item overhead is capped, got ${tallLayout.spawn.pitch}`,
  );
}

/** Whether the starting view points at `target` from the player's eyes. */
function aimsAt(layout: ItemPlaySampleFieldLayout, target: readonly number[]): boolean {
  const [x, , z] = layout.spawn.position;
  const forward = z - target[2];
  const expected = Math.atan2(target[1] - WORLD_PLAY_EYE_HEIGHT, forward);
  return x === target[0] && forward > 0 && Math.abs(layout.spawn.pitch - expected) < 1e-9;
}

function assertStandsOnFloor(
  layout: ItemPlaySampleFieldLayout,
  item: ItemPlayItemBounds,
  label: string,
): void {
  const half = layout.floorSize / 2;
  const onFloor = (x: number, z: number, margin: number) =>
    Math.abs(x) + margin <= half && Math.abs(z) + margin <= half;
  assert(
    onFloor(layout.spawn.position[0], layout.spawn.position[2], 1),
    `${label}: the player must start on the floor, not past its edge`,
  );
  assert(
    onFloor(item.center[0], item.center[2], item.radius),
    `${label}: the floor must reach under the whole Item`,
  );
  for (const block of layout.blocks) {
    const [x, y, z] = block.position;
    const [width, height, depth] = block.size;
    assert(
      onFloor(x, z, Math.max(width, depth) / 2),
      `${label}: the ${block.id} must stand on the floor`,
    );
    assert(
      Math.abs(y - height / 2) < 1e-9,
      `${label}: the ${block.id} must rest on the floor, not float or sink`,
    );
    // Nearest point of the block's footprint to the Item's centre.
    const nearestX = Math.max(Math.abs(x - item.center[0]) - width / 2, 0);
    const nearestZ = Math.max(Math.abs(z - item.center[2]) - depth / 2, 0);
    assert(
      Math.hypot(nearestX, nearestZ) > item.radius,
      `${label}: the ${block.id} must stand clear of the Item`,
    );
    // And never where the player starts.
    const fromSpawnX = Math.max(Math.abs(x - layout.spawn.position[0]) - width / 2, 0);
    const fromSpawnZ = Math.max(Math.abs(z - layout.spawn.position[2]) - depth / 2, 0);
    assert(
      Math.hypot(fromSpawnX, fromSpawnZ) > 1,
      `${label}: the ${block.id} must not stand where the player starts`,
    );
  }
}

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(`Item Play sample field fixture failed: ${message}`);
}
