import type { WorldPlaySeatStore } from "./world-play-seat-store";
import { PointerLockControls } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { XR, createXRStore } from "@react-three/xr";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react";
import { Euler, type Group } from "three";
import type {
  PlayerMovement,
  UsersContextValue,
} from "@xrift/world-components";

/*
 * World Play runs the same player `@xrift/world-components` gives a world
 * author on `npm run dev`.
 *
 * `DevEnvironment` is the component that assembles it, but it opens its own
 * full-window `<Canvas>`, its own `<Physics>` and its own providers, and Studio
 * already has all three around the Scene View. Mounting it here would nest a
 * second renderer inside the editor. So Play mounts the parts `DevEnvironment`
 * itself composes, in Studio's Canvas, under Studio's Physics and XRiftProvider.
 *
 * Those parts are not on the package's public entry point, so they are reached
 * by path. That is deliberate and load-bearing: reimplementing a character
 * controller here would mean Studio's Play walks, jumps, falls and grabs by
 * numbers no world ever runs against, which is exactly the drift Play exists to
 * catch. `scripts/check-world-components-alignment.mjs` fails the build if any
 * of these paths stops resolving, so a package upgrade that moves them is a
 * build error rather than a silent behaviour change.
 *
 * From 0.75 the package's `exports` map lists only its entry points, which
 * closes every `dist/...` path to a bundler and to TypeScript. The patch in
 * `patches/` adds a single `./dist/*` line to that map and changes no code, so
 * these are still the published files. `dist/*` maps to `dist/*.js`, which is
 * why a folder is named by its `index`.
 */
import { Crosshair } from "@xrift/world-components/dist/components/DevEnvironment/components/Crosshair";
import { GrabSystem } from "@xrift/world-components/dist/components/DevEnvironment/components/GrabSystem/index";
import { GRAB_KEY } from "@xrift/world-components/dist/components/DevEnvironment/components/GrabSystem/constants";
import {
  createDevGrabStore,
  type DevGrabStore,
} from "@xrift/world-components/dist/components/DevEnvironment/components/GrabSystem/store";
import { PhysicsPlayer } from "@xrift/world-components/dist/components/DevEnvironment/components/PhysicsPlayer";
import {
  MOVE_SPEED,
  RESPAWN_Y_THRESHOLD,
} from "@xrift/world-components/dist/components/DevEnvironment/constants";
import { isGameKeyEvent } from "@xrift/world-components/dist/components/DevEnvironment/utils";

import type { Vec3 } from "../../lib/visual-editor/scene-document";
import { WORLD_PLAY_TOUCH_GRAB_EVENT } from "./WorldPlayTouchControls";
import { createDevTeleportStore, type DevTeleportStore } from "@xrift/world-components/dist/components/DevEnvironment/components/DevTeleport/store";

/** The aim reticle a player sees in a published world. */
export const WorldPlayCrosshair = Crosshair;

/**
 * Attribute the Scene View marks its viewport with while Play is running.
 *
 * Play scopes everything global it does - the pointer lock, the crosshair - to
 * this element, because in an editor the rest of the window is still the
 * Hierarchy and the Inspector.
 */
export const WORLD_PLAY_LOCK_SURFACE_ATTRIBUTE = "data-world-play-lock-surface";

/**
 * Deliberately matches nothing.
 *
 * drei's `PointerLockControls` installs its own click handler that calls
 * `lock()` on every click, with no catch. Chromium refuses a re-lock for about
 * a second after the user presses Escape, so a player who pressed Escape and
 * clicked straight back in got a rejected promise, a console error, and no
 * pointer lock - and, since Play's aiming follows the lock, a world that had
 * simply stopped responding. Play owns the lock request instead, so the
 * failure can be caught and explained.
 */
const NO_AUTO_LOCK_SELECTOR = "[data-world-play-auto-lock-disabled]";

/**
 * Why the mouse could not be captured.
 *
 * `retry` is the browser's own cooldown - it refuses a re-lock for about a
 * second after Escape - and clears itself. `unsupported` is a browser that
 * turned Play down more than once in a row, which on macOS WebViews is the
 * normal answer rather than a temporary one; Play stops promising the lock and
 * points at drag-to-look instead.
 */
export type WorldPlayLockFailure = "retry" | "unsupported";

/**
 * Refusals in a row before Play stops calling the lock temporary.
 *
 * Two, because the first one is usually the Escape cooldown and telling
 * somebody their environment cannot do this at all - when the next click would
 * have worked - is worse than asking them to click again.
 */
const LOCK_UNSUPPORTED_AFTER_FAILURES = 2;

/**
 * Radians per pixel dragged, matching `PointerLockControls`.
 *
 * Duplicated because three-stdlib keeps the constant private. It is the number
 * a published world turns by, so a drag here covers the same ground a locked
 * mouse does.
 */
const LOOK_SENSITIVITY = 0.002;

const HALF_PI = Math.PI / 2;

const IDLE_MOVEMENT: PlayerMovement = {
  position: { x: 0, y: 0, z: 0 },
  direction: { x: 0, z: 0 },
  horizontalSpeed: 0,
  verticalSpeed: 0,
  rotation: { yaw: 0, pitch: 0 },
  isGrounded: true,
  isJumping: false,
};

/**
 * The local user Play reports through `useUsers()`.
 *
 * A published world always has one. Without this, `localUser` is `null` in Play
 * and `null` nowhere else, so a world that greets the player by name looks
 * broken in the editor and correct after upload.
 */
const PLAY_LOCAL_USER = {
  id: "studio-play-local-user",
  displayName: "Studio Play",
  avatarUrl: null,
  isGuest: true,
} as const;

/** Matches the capsule the official `PhysicsPlayer` walks around in. */
const PLAY_LOCAL_AVATAR_HEIGHT = { height: 1.5, eyeHeight: 1.44 };

function subscribePointerLock(listener: () => void): () => void {
  document.addEventListener("pointerlockchange", listener);
  return () => document.removeEventListener("pointerlockchange", listener);
}

function getPointerLockSnapshot(): boolean {
  return document.pointerLockElement !== null;
}

/** Whether the mouse is currently captured by the Play view. */
export function useWorldPlayPointerLocked(): boolean {
  return useSyncExternalStore(
    subscribePointerLock,
    getPointerLockSnapshot,
    () => false,
  );
}

export type { DevGrabStore as WorldPlayGrabStore };

/**
 * The store `<Grabbable>` registers into and `GrabSystem` picks up from.
 *
 * It is created once for the viewport rather than per Play session: the default
 * `GrabbableProvider` implementation accepts registrations and never grabs, so
 * a Grabbable authored in Edit would silently be a no-op in Play if the store
 * only existed while the player is mounted.
 */
export function useWorldPlayGrabStore(): DevGrabStore {
  const [store] = useState(createDevGrabStore);
  return store;
}

export type WorldPlayUsers = {
  implementation: UsersContextValue;
  movementRef: RefObject<PlayerMovement>;
};

/** Local movement, written every frame by `PhysicsPlayer` and read by worlds. */
export function useWorldPlayUsers(): WorldPlayUsers {
  const movementRef = useRef<PlayerMovement>({
    ...IDLE_MOVEMENT,
    position: { ...IDLE_MOVEMENT.position },
    direction: { ...IDLE_MOVEMENT.direction },
    rotation: { ...IDLE_MOVEMENT.rotation },
  });
  const implementation = useMemo<UsersContextValue>(
    () => ({
      localUser: PLAY_LOCAL_USER,
      remoteUsers: [],
      getMovement: () => undefined,
      getLocalMovement: () => movementRef.current,
      getAvatarHeight: () => undefined,
      getLocalAvatarHeight: () => PLAY_LOCAL_AVATAR_HEIGHT,
    }),
    [],
  );
  return { implementation, movementRef };
}

/** Discard pending destinations when leaving or re-entering Play. */
export function useWorldPlayTeleport(playing: boolean): DevTeleportStore {
  return useMemo(createDevTeleportStore, [playing]);
}

/**
 * The Play player: pointer-lock look, the official physics character, grabbing.
 *
 * Mounted only while Play is running, inside Studio's `<Physics>` and
 * `XRiftProvider`, so the capsule collides with the same Colliders the
 * published world builds and `useSpawnPoint()` sees the same SpawnPoint.
 *
 * An Item's Play mounts the same player on the editor's sample field, so what
 * an Item does when somebody walks up to it, presses it or picks it up is
 * checked against the character XRift runs, not a second one written here.
 */
export function WorldPlayPlayer({
  spawnPosition,
  spawnYaw,
  spawnPitch = 0,
  allowInfiniteJump,
  grabStore,
  seatStore,
  movementRef,
  teleportStore,
  touchAim = false,
  onLockRefused,
}: {
  /** Capsule centre, already lifted off the floor the SpawnPoint marks. */
  spawnPosition: Vec3;
  /** SpawnPoint heading in radians. */
  spawnYaw: number;
  /**
   * Radians above the horizon the player starts looking, negative for below.
   *
   * A World starts level, as a SpawnPoint has no pitch. An Item starts with
   * the player looking at it, and an Item on the floor is below eye level.
   */
  spawnPitch?: number;
  allowInfiniteJump: boolean;
  grabStore: DevGrabStore;
  seatStore: WorldPlaySeatStore;
  movementRef: RefObject<PlayerMovement>;
  teleportStore: DevTeleportStore;
  /**
   * Touch Play: aim at grabbable objects without a pointer lock, as XRift does
   * on a phone. The touch controls' 掴む button then picks up what the
   * crosshair is on.
   */
  touchAim?: boolean;
  /** Called when the browser turns the pointer lock down, so Play can say so. */
  onLockRefused?: (reason: WorldPlayLockFailure) => void;
}) {
  const camera = useThree((state) => state.camera);
  const surface = useThree((state) => state.gl.domElement);
  // Studio's touch controls already feed the player's keyboard input.
  const touchInputRef = useRef({ moveX: 0, moveY: 0, jump: false });
  const vrInputRef = useRef({ moveX: 0, moveY: 0, jump: false });
  const xrOriginRef = useRef<Group>(null);
  const [xrStore, setXrStore] = useState<ReturnType<typeof createXRStore> | null>(null);
  useLayoutEffect(() => {
    const store = createXRStore({ emulate: false, offerSession: false, enterGrantedSession: false });
    setXrStore(store);
    return () => store.destroy();
  }, []);
  const aimedRef = useRef(false);
  const onLockRefusedRef = useRef(onLockRefused);
  onLockRefusedRef.current = onLockRefused;

  // Play's own press-to-lock, replacing the one drei installs. Locking the
  // canvas explicitly - the same element `PointerLockControls` is told to use -
  // keeps `isLocked` and the mouse-look in step with what actually holds the
  // pointer.
  //
  // The request rides `pointerdown` rather than `click`: WebKit grants pointer
  // lock from the press that starts a gesture and is far stricter about the
  // click that ends one, which is why macOS saw refusals where Windows did not.
  // Asking on the press also means a press that turns into a drag still locks.
  useEffect(() => {
    // A lock we asked for and have not heard back about. `pointerlockerror` is
    // a document event, so without this Play would also blame itself for a
    // refusal nothing in Play requested.
    let pendingRequest = false;
    let consecutiveFailures = 0;

    const reportFailure = () => {
      // Chromium rejects the promise *and* fires the event for one refusal.
      if (!pendingRequest) return;
      pendingRequest = false;
      consecutiveFailures += 1;
      onLockRefusedRef.current?.(
        consecutiveFailures >= LOCK_UNSUPPORTED_AFTER_FAILURES
          ? "unsupported"
          : "retry",
      );
    };

    const requestLock = () => {
      if (document.pointerLockElement) return;
      pendingRequest = true;
      let request: unknown;
      try {
        request = surface.requestPointerLock();
      } catch {
        reportFailure();
        return;
      }
      // Safari's `requestPointerLock` returns nothing; Chromium returns a
      // promise. Both report a refusal through `pointerlockerror` as well, and
      // `reportFailure` collapses the two into one.
      if (request instanceof Promise) request.catch(reportFailure);
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || event.pointerType !== "mouse") return;
      requestLock();
    };
    const onError = () => reportFailure();
    const onChange = () => {
      if (document.pointerLockElement !== surface) return;
      // The environment does grant the lock, so an earlier refusal was the
      // Escape cooldown rather than a browser that cannot do this at all.
      pendingRequest = false;
      consecutiveFailures = 0;
    };

    surface.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("pointerlockerror", onError);
    document.addEventListener("pointerlockchange", onChange);
    return () => {
      surface.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("pointerlockerror", onError);
      document.removeEventListener("pointerlockchange", onChange);
    };
  }, [surface]);

  // Drag-to-look, for every moment the pointer is not locked.
  //
  // `PointerLockControls` only turns the mouse while it holds the pointer, so
  // until now a refused lock left Play with a player who could walk but not
  // turn - and on a macOS WebView that refuses the lock outright, that was the
  // whole session. Dragging turns the same camera by the same numbers the
  // locked look uses, so a world checked this way is aimed the way it will be
  // after upload.
  useEffect(() => {
    const euler = new Euler(0, 0, 0, "YXZ");
    let draggingPointerId: number | null = null;
    let lastX = 0;
    let lastY = 0;

    const onPointerDown = (event: PointerEvent) => {
      if (
        event.button !== 0 ||
        document.pointerLockElement ||
        draggingPointerId !== null
      ) return;
      // The finger looking around keeps ownership when a second finger lands.
      // Suppress compatibility mouse events so looking never presses a world
      // button; touch interaction has its own explicit control.
      if (event.pointerType !== "mouse") event.preventDefault();
      draggingPointerId = event.pointerId;
      lastX = event.clientX;
      lastY = event.clientY;
    };
    // On `window`, not the canvas, and without pointer capture: capturing the
    // pointer on the element Play is also asking to lock makes the two fight
    // over the same press.
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerId !== draggingPointerId) return;
      if (document.pointerLockElement) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      if (dx === 0 && dy === 0) return;
      euler.setFromQuaternion(camera.quaternion);
      euler.y -= dx * LOOK_SENSITIVITY;
      euler.x -= dy * LOOK_SENSITIVITY;
      euler.x = Math.max(-HALF_PI, Math.min(HALF_PI, euler.x));
      camera.quaternion.setFromEuler(euler);
    };
    const endDrag = (event: PointerEvent) => {
      if (event.pointerId !== draggingPointerId) return;
      draggingPointerId = null;
    };
    // The press that starts a drag is also the press that asks for the lock.
    // When the lock lands, the drag is over: the locked look owns the mouse
    // from here, and leaving the drag open would turn the camera twice.
    const onLockChange = () => {
      if (document.pointerLockElement) draggingPointerId = null;
    };
    const cancelDrag = () => { draggingPointerId = null; };
    const onVisibilityChange = () => {
      if (document.hidden) cancelDrag();
    };

    surface.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
    window.addEventListener("blur", cancelDrag);
    document.addEventListener("visibilitychange", onVisibilityChange);
    document.addEventListener("pointerlockchange", onLockChange);
    return () => {
      surface.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", endDrag);
      window.removeEventListener("pointercancel", endDrag);
      window.removeEventListener("blur", cancelDrag);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      document.removeEventListener("pointerlockchange", onLockChange);
    };
  }, [camera, surface]);

  // PhysicsPlayer keeps pressed keys internally. Release them through its own
  // input path when focus/lock is lost, including keys released over an input.
  useLayoutEffect(() => {
    const held = new Map<string, string>();
    const down = (event: KeyboardEvent) => {
      if (/^(Key[WASDE]|Arrow(Up|Down|Left|Right)|Space|Shift(Left|Right))$/.test(event.code)) {
        held.set(event.code, event.key);
      }
    };
    const up = (event: KeyboardEvent) => { held.delete(event.code); };
    const clear = () => {
      const keys = [...held];
      held.clear();
      for (const [code, key] of keys) {
        window.dispatchEvent(new KeyboardEvent("keyup", { code, key }));
      }
    };
    const lock = () => { if (document.pointerLockElement !== surface) clear(); };
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    window.addEventListener("blur", clear);
    document.addEventListener("focusin", clear);
    document.addEventListener("pointerlockchange", lock);
    return () => {
      clear();
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
      window.removeEventListener("blur", clear);
      document.removeEventListener("focusin", clear);
      document.removeEventListener("pointerlockchange", lock);
    };
  }, [surface]);

  // G reaches the grab system.
  //
  // `GrabSystem` listens for G on `window` as the event comes back up, and the
  // official `PhysicsPlayer` - mounted beside it here the way `DevEnvironment`
  // mounts it - claims every key on the way down and stops it there. The press
  // never arrived, so nothing could be picked up in Play. This listener goes
  // on in a layout effect, ahead of the player's own, and does with the press
  // what `GrabSystem` does: put down what is held, or pick up what the
  // crosshair is on while the mouse is captured. The store, the reach and the
  // hold are still the official ones; only the key is carried across. The
  // touch controls' 掴む button arrives here too, as a canvas event.
  //
  // A press it acted on stops here, so a package version that lets G through
  // to `GrabSystem` cannot pick something up and put it down in one press.
  //
  // The camera is read through a ref so the listener is added once: adding it
  // again later would queue it behind the player's, which is the position
  // `GrabSystem` is stuck in.
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const touchAimRef = useRef(touchAim);
  touchAimRef.current = touchAim;
  // Where the crosshair may pick something up: while the mouse is captured, or
  // always in touch Play, where there is no lock to take. The same rule the
  // official DevEnvironment and a published world on a phone follow.
  const canAimGrab = useCallback(
    () => document.pointerLockElement === surface || touchAimRef.current,
    [surface],
  );
  useLayoutEffect(() => {
    // Put down what is held, or pick up what the crosshair is on. Reports
    // whether it did either.
    const toggleGrab = (): boolean => {
      const state = grabStore.getState();
      if (state.phase === "holding") {
        grabStore.release();
        return true;
      }
      if (!canAimGrab() || !state.hoveredId) return false;
      grabStore.grab(state.hoveredId, cameraRef.current.position);
      return true;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.key.toLowerCase() !== GRAB_KEY) return;
      if (!isGameKeyEvent(event)) return;
      if (!toggleGrab()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const onTouchGrab = () => { toggleGrab(); };
    window.addEventListener("keydown", onKeyDown, true);
    surface.addEventListener(WORLD_PLAY_TOUCH_GRAB_EVENT, onTouchGrab);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      surface.removeEventListener(WORLD_PLAY_TOUCH_GRAB_EVENT, onTouchGrab);
    };
  }, [canAimGrab, grabStore, surface]);

  // The official PhysicsPlayer owns seated movement. Studio only gates occupancy
  // to a mounted player and releases it on Stop.
  useLayoutEffect(() => seatStore.bindPlayer(() => true), [seatStore]);

  // Once, on entering Play. `PhysicsPlayer` sets the heading itself when an
  // official SpawnPoint registers, but a Scene whose spawn comes from the
  // Studio SpawnPoint Component has nothing to register, and every Scene starts
  // Play with the camera still holding the Edit view's rotation.
  useLayoutEffect(() => {
    if (aimedRef.current) return;
    aimedRef.current = true;
    camera.rotation.set(spawnPitch, spawnYaw, 0, "YXZ");
    camera.updateProjectionMatrix();
  }, [camera, spawnPitch, spawnYaw]);

  // Stop must hand the mouse back. Leaving the lock on after the player is gone
  // would leave the editor unclickable with nothing left on screen to explain
  // why.
  useLayoutEffect(
    () => () => {
      if (document.pointerLockElement) document.exitPointerLock();
    },
    [],
  );

  if (!xrStore) return null;
  return (
    <XR store={xrStore}>
      <PointerLockControls
        domElement={surface}
        selector={NO_AUTO_LOCK_SELECTOR}
      />
      <PhysicsPlayer
        moveSpeed={MOVE_SPEED}
        spawnPosition={spawnPosition}
        respawnThreshold={RESPAWN_Y_THRESHOLD}
        allowInfiniteJump={allowInfiniteJump}
        movementRef={movementRef}
        seatStore={seatStore}
        teleportStore={teleportStore}
        vrInputRef={vrInputRef}
        touchInputRef={touchInputRef}
        xrOriginRef={xrOriginRef}
      />
      <GrabSystem store={grabStore} canAim={canAimGrab} />
    </XR>
  );
}
