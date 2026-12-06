import { useThree } from "@react-three/fiber";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Object3D } from "three";

import {
  EDITOR_HELPER_USER_DATA,
  computeEntitiesFocusBounds,
} from "../../lib/visual-editor/gizmo-focus";
import {
  ITEM_PLAY_FIELD_MIN_HALF_SIZE,
  resolveItemPlaySampleFieldLayout,
  type ItemPlayItemBounds,
  type ItemPlaySampleFieldLayout,
} from "./item-play-sample-field";

/*
 * The sample field an Item is played on.
 *
 * It is the stand-in for the world XRift will drop the Item into: a floor to
 * walk on, light to see by, and two plain blocks to put things on. The
 * official Item template does the same for `npm run dev` - a ground plane at
 * Y = 0 under the Item's origin, an ambient light and a sun - so the floor
 * here sits at the same height. What Studio adds is the Collider under it,
 * because Item Play walks a player around.
 *
 * None of this is the Item. It is mounted by the Scene View only while an Item
 * plays, it never enters the SceneDocument, and so it is never compiled or
 * uploaded. Every object carries the editor-helper mark so measurements and
 * clean captures of the Item leave it out.
 */

/** The view behind the field, where an Item has no sky of its own. */
export const ITEM_PLAY_SAMPLE_FIELD_SKY_COLOR = "#c4d7ea";

const FLOOR_COLOR = "#8f949b";
const BLOCK_COLOR = "#c3c7cd";
/** The two lines through the origin: where XRift places the Item. */
const GRID_ORIGIN_LINE_COLOR = "#4b5563";
const GRID_LINE_COLOR = "#7b8087";

/** Thick enough that a dropped Rigid Body cannot tunnel through in one step. */
const FLOOR_COLLIDER_THICKNESS = 1;

const SUN_COLOR = "#fff7ed";
const SUN_INTENSITY = 2;
/** From in front of the Item, above and to the player's right. */
const SUN_DIRECTION: readonly [number, number, number] = [0.5, 0.75, 0.42];
// Strong enough that the side of the Item facing away from the sun still
// shows its colours: this is a place to inspect an Item, not to stage it.
const FILL_SKY_COLOR = "#dbe7f5";
const FILL_GROUND_COLOR = "#8a8f96";
const FILL_INTENSITY = 1.5;

/** Shadows are drawn this far around a small Item, and further for a large one. */
const SHADOW_MIN_EXTENT = 12;
const SHADOW_MAX_EXTENT = 60;

/** The grid is drawn with lines; a ray must never take one for a wall. */
const ignoreRaycast = () => null;

/** What the Item draws, measured from the Scene View's own objects. */
function measureItem(
  scene: Object3D,
  rootEntityIds: readonly string[],
): ItemPlayItemBounds | null {
  const wanted = new Set(rootEntityIds);
  const roots: Object3D[] = [];
  scene.traverse((object) => {
    const entityId: unknown = object.userData.renderedEntityId;
    // A disabled root Entity draws nothing, so it has no say in the layout.
    if (typeof entityId === "string" && wanted.has(entityId) && object.visible) {
      roots.push(object);
    }
  });
  return computeEntitiesFocusBounds(roots);
}

export function ItemPlaySampleField({
  itemReady,
  rootEntityIds,
  visible,
  onLayout,
}: {
  /** The Item's models have arrived, so what it draws can be measured. */
  itemReady: boolean;
  rootEntityIds: readonly string[];
  /** False while a clean frame of the Item is captured. */
  visible: boolean;
  /** Reports where the player starts, once the Item has been measured. */
  onLayout: (layout: ItemPlaySampleFieldLayout) => void;
}) {
  const scene = useThree((state) => state.scene);
  const [layout, setLayout] = useState<ItemPlaySampleFieldLayout | null>(null);
  const rootEntityIdsRef = useRef(rootEntityIds);
  rootEntityIdsRef.current = rootEntityIds;
  const onLayoutRef = useRef(onLayout);
  onLayoutRef.current = onLayout;

  // Once per Play session, when the Item is all there. Measuring earlier would
  // lay the field out around the part of a model that happened to load first.
  useLayoutEffect(() => {
    if (!itemReady) return;
    const next = resolveItemPlaySampleFieldLayout(
      measureItem(scene, rootEntityIdsRef.current),
    );
    setLayout(next);
    onLayoutRef.current(next);
  }, [itemReady, scene]);

  // The floor is there from the first frame, at its smallest, so a Rigid Body
  // has something under it the moment gravity turns on.
  const floorSize = layout?.floorSize ?? ITEM_PLAY_FIELD_MIN_HALF_SIZE * 2;
  const itemCenter = layout?.item.center ?? [0, 0, 0];
  const shadowExtent = Math.min(
    SHADOW_MAX_EXTENT,
    Math.max(SHADOW_MIN_EXTENT, (layout?.item.radius ?? 0) + 8),
  );
  const sunDistance = shadowExtent + 20;
  const sunTarget = useMemo(() => new Object3D(), []);

  return (
    <group
      name="Item Play sample field"
      visible={visible}
      userData={EDITOR_HELPER_USER_DATA}
    >
      <hemisphereLight
        args={[FILL_SKY_COLOR, FILL_GROUND_COLOR, FILL_INTENSITY]}
      />
      <group position={[itemCenter[0], 0, itemCenter[2]]}>
        <primitive object={sunTarget} />
        <directionalLight
          target={sunTarget}
          position={[
            SUN_DIRECTION[0] * sunDistance,
            SUN_DIRECTION[1] * sunDistance,
            SUN_DIRECTION[2] * sunDistance,
          ]}
          color={SUN_COLOR}
          intensity={SUN_INTENSITY}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0002}
          shadow-normalBias={0.03}
        >
          <orthographicCamera
            attach="shadow-camera"
            args={[
              -shadowExtent,
              shadowExtent,
              shadowExtent,
              -shadowExtent,
              0.5,
              sunDistance * 2 + shadowExtent,
            ]}
          />
        </directionalLight>
      </group>

      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider
          args={[floorSize / 2, FLOOR_COLLIDER_THICKNESS / 2, floorSize / 2]}
          position={[0, -FLOOR_COLLIDER_THICKNESS / 2, 0]}
        />
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
          userData={EDITOR_HELPER_USER_DATA}
        >
          <planeGeometry args={[floorSize, floorSize]} />
          {/* Pushed back in depth so the grid lines lying on it never flicker. */}
          <meshStandardMaterial
            color={FLOOR_COLOR}
            roughness={1}
            metalness={0}
            polygonOffset
            polygonOffsetFactor={1}
            polygonOffsetUnits={1}
          />
        </mesh>
        {/* One cell per metre, for judging the Item's size at a glance. */}
        <gridHelper
          args={[floorSize, floorSize, GRID_ORIGIN_LINE_COLOR, GRID_LINE_COLOR]}
          position={[0, 0.003, 0]}
          raycast={ignoreRaycast}
        />
      </RigidBody>

      {layout?.blocks.map((block) => (
        <RigidBody
          key={block.id}
          type="fixed"
          colliders={false}
          position={block.position}
        >
          <CuboidCollider
            args={[block.size[0] / 2, block.size[1] / 2, block.size[2] / 2]}
          />
          <mesh castShadow receiveShadow userData={EDITOR_HELPER_USER_DATA}>
            <boxGeometry args={block.size} />
            <meshStandardMaterial color={BLOCK_COLOR} roughness={0.9} metalness={0} />
          </mesh>
        </RigidBody>
      ))}
    </group>
  );
}
