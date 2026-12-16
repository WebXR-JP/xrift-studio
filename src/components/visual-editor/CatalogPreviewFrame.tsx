import { createEditorCanvasEvents } from "../../lib/visual-editor/canvas-events";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { WebGLRenderer } from "three";
import { useCatalogPreviewVisibility } from "./useCatalogPreviewVisibility";

/**
 * Catalog cards, drawn by the real renderer without holding its context.
 *
 * A card cannot keep a WebGL context. This WebView evicts aggressively —
 * measured here, creating contexts destroys older ones long before any
 * documented limit — and the oldest context in the app is the editor's own
 * Scene View, which goes black while a shelf is open. One context per card is
 * therefore not a budgeting problem to tune but a design that cannot hold.
 *
 * So a card renders the real scene once, keeps the frame as an image, and
 * gives the context straight back. What the author sees is genuinely what the
 * renderer produced from the same data the placement uses — a photograph of
 * the thing rather than a drawing of it. Motion lives in the detail pane,
 * which is a single long-lived preview.
 *
 * Captures are queued one at a time, so no matter how many cards scroll into
 * view at once, at most one extra context exists.
 */


type PreviewAssetLoads = {
  pending: Set<symbol>;
  failed: boolean;
  begin: () => (success?: boolean) => void;
  /** Told each time a load ends, which is when a card may have become ready. */
  onLoadEnd: (() => void) | null;
};

const PreviewAssetLoadContext = createContext<PreviewAssetLoads | null>(null);
const untrackedLoad = () => (_success = true) => {};

/**
 * A model registers before loading; still captures wait for its real geometry.
 *
 * The frame is taken as soon as the last load ends, so a load reports itself
 * finished only once its result is in the scene or in React state.
 */
export function useCatalogPreviewAssetLoad() {
  return useContext(PreviewAssetLoadContext)?.begin ?? untrackedLoad;
}

function createAssetLoads(): PreviewAssetLoads {
  const loads: PreviewAssetLoads = {
    pending: new Set(),
    failed: false,
    onLoadEnd: null,
    begin: () => {
      const token = Symbol("catalog-model");
      loads.pending.add(token);
      return (success = true) => {
        if (!loads.pending.delete(token)) return;
        if (!success) loads.failed = true;
        loads.onLoadEnd?.();
      };
    },
  };
  return loads;
}

const frameCache = new Map<string, string>();

/** How long a card may hold the queue before it gives up on its frame. */
const CAPTURE_LIMIT_MS = 4000;

type CaptureTurn = { begin: () => void };

const waitingTurns: CaptureTurn[] = [];
let currentTurn: CaptureTurn | null = null;

function beginNextCapture() {
  if (currentTurn) return;
  currentTurn = waitingTurns.shift() ?? null;
  currentTurn?.begin();
}

/**
 * Asks for the next free turn and returns the way to give it back, taken or
 * not. A card gives its turn back the moment it has its frame, has failed or
 * is gone, so the card behind it starts at once: one that left mid-capture
 * used to hold the queue until its limit ran out.
 */
function requestCaptureTurn(begin: () => void): () => void {
  const turn: CaptureTurn = { begin };
  waitingTurns.push(turn);
  beginNextCapture();
  return () => {
    const waiting = waitingTurns.indexOf(turn);
    if (waiting >= 0) waitingTurns.splice(waiting, 1);
    if (currentTurn !== turn) return;
    currentTurn = null;
    beginNextCapture();
  };
}

export function CatalogPreviewFrame({
  cacheKey,
  cameraPosition,
  lookAtY = 0,
  fov = 42,
  className = "h-full w-full",
  live = false,
  children,
}: {
  /** Identifies the frame in the cache. Include anything that changes it. */
  cacheKey: string;
  cameraPosition: readonly [number, number, number];
  lookAtY?: number;
  fov?: number;
  className?: string;
  /** The detail pane keeps one long-lived context and stays in motion. */
  live?: boolean;
  children: ReactNode;
}) {
  const { ref, visible } = useCatalogPreviewVisibility<HTMLDivElement>();
  const assetLoads = useMemo(createAssetLoads, [cacheKey]);
  const [frame, setFrame] = useState<string | null>(
    () => frameCache.get(cacheKey) ?? null,
  );
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const limit = useRef<number | undefined>(undefined);

  useEffect(() => {
    setError(null);
    setFrame(frameCache.get(cacheKey) ?? null);
  }, [cacheKey]);

  // A card waits for its turn while it is near the screen, and sees a capture
  // through once it has begun. One scrolled past before its turn came leaves
  // the queue to the cards the author is looking at, and asks again when it
  // comes back.
  const wanted = !live && !frame && !error && (visible || capturing);
  useEffect(() => {
    if (!wanted) return;
    const giveBackTurn = requestCaptureTurn(() => {
      setCapturing(true);
      // The limit stops a context that never produces a frame from holding
      // the queue. The card stays in an explicit failure state without
      // automatic retries, because failures such as a lost WebGL context
      // under context churn repeat on every attempt and would otherwise loop
      // forever.
      limit.current = window.setTimeout(
        () => setError("プレビューを読み込めませんでした"),
        CAPTURE_LIMIT_MS,
      );
    });
    return () => {
      window.clearTimeout(limit.current);
      setCapturing(false);
      giveBackTurn();
    };
  }, [cacheKey, wanted]);

  // The capture has its answer, so the limit no longer applies. Left to the
  // effect above it could still go off first, and replace a frame that was
  // taken just in time with a failure.
  const onFailed = useCallback(() => {
    window.clearTimeout(limit.current);
    setError("モデルを読み込めませんでした");
  }, []);

  const onCaptured = useCallback((dataUrl: string) => {
    window.clearTimeout(limit.current);
    frameCache.set(cacheKey, dataUrl);
    setFrame(dataUrl);
  }, [cacheKey]);

  if (live) {
    return (
      <div ref={ref} className={`${className} bg-[#0b1120]`}>
        <Canvas events={createEditorCanvasEvents}
          dpr={[1, 1.5]}
          camera={{ position: [...cameraPosition], fov }}
          gl={{ antialias: true }}
          onCreated={({ camera }) => camera.lookAt(0, lookAtY, 0)}
        >
          <PreviewAssetLoadContext.Provider value={assetLoads}>
            {children}
          </PreviewAssetLoadContext.Provider>
        </Canvas>
      </div>
    );
  }

  return (
    <div ref={ref} className={`${className} relative bg-[#0b1120]`}>
      {error ? (
        <div className="flex h-full flex-col items-center justify-center gap-2 px-2 text-center text-[10px] text-slate-400" role="status">
          <span>{error}</span>
          <span>選択して詳細を確認するか、一覧を開き直してください</span>
        </div>
      ) : frame ? (
        <img
          src={frame}
          alt=""
          className="h-full w-full object-cover"
          draggable={false}
        />
      ) : capturing ? (
        // Drawn only when FrameCapture steps it: a card has nothing to show
        // while it loads, and its frame should not wait for the wall clock.
        <Canvas events={createEditorCanvasEvents}
          key={cacheKey}
          dpr={1}
          frameloop="never"
          camera={{ position: [...cameraPosition], fov }}
          gl={{ antialias: true, preserveDrawingBuffer: true }}
          onCreated={({ camera }) => camera.lookAt(0, lookAtY, 0)}
        >
          <PreviewAssetLoadContext.Provider value={assetLoads}>
            {children}
            <FrameCapture onCaptured={onCaptured} onFailed={onFailed} assetLoads={assetLoads} />
          </PreviewAssetLoadContext.Provider>
        </Canvas>
      ) : (
        <div className="flex h-full w-full items-center justify-center text-[10px] text-slate-500">
          表示待ち
        </div>
      )}
    </div>
  );
}

/** How far a card's scene has run when its frame is taken, and in what steps. */
const STILL_STEPS = 9;
const STILL_STEP_SECONDS = 0.1;

/**
 * Lets the scene run briefly, then hands back one frame.
 *
 * Particle systems start empty; capturing the first frame would show an empty
 * card for every emitter. Running the scene is what makes the still
 * representative, and it is the scene's own clock that runs, not the wall
 * clock: as soon as everything the card waits for has arrived, its Canvas is
 * stepped through 0.9 seconds, in steps no longer than an emitter accepts.
 *
 * Only the first and the last of those steps are drawn. The first brings the
 * scene onto the GPU and leaves behind whatever a frame leaves for the one
 * after it; the last is the still. The steps between only move the scene on,
 * so a card costs two frames where it used to be drawn for the whole wait.
 */
function FrameCapture({
  onCaptured,
  onFailed,
  assetLoads,
}: {
  onCaptured: (dataUrl: string) => void;
  onFailed: () => void;
  assetLoads: PreviewAssetLoads;
}) {
  const get = useThree((state) => state.get);
  // Counts the moments at which nothing was left to wait for. Each is counted
  // where the last load ends, in the same breath as that load puts what it
  // brought into React state, so the pass that shows the new count also shows
  // everything that has arrived. Reading the loads when the effect below runs
  // would not do: effects run late, and a load that ended in between would
  // look finished before its model is in the scene.
  const [settled, setSettled] = useState(0);
  const done = useRef(false);
  const drawsStep = useRef(false);

  // Draws in R3F's place, which is what lets a step go by without a frame.
  useFrame(({ gl, scene, camera }) => {
    if (drawsStep.current) gl.render(scene, camera);
  }, 1);

  useEffect(() => {
    const look = () => {
      if (assetLoads.pending.size > 0 && !assetLoads.failed) return;
      setSettled((count) => count + 1);
    };
    assetLoads.onLoadEnd = look;
    look();
    return () => {
      assetLoads.onLoadEnd = null;
    };
  }, [assetLoads]);

  useEffect(() => {
    if (settled === 0 || done.current) return;
    // A load that began since then ends with a moment of its own.
    if (assetLoads.pending.size > 0 || assetLoads.failed) {
      if (assetLoads.failed) {
        done.current = true;
        onFailed();
      }
      return;
    }
    done.current = true;
    try {
      const { gl, advance } = get();
      for (let step = 1; step <= STILL_STEPS; step += 1) {
        drawsStep.current = step === 1 || step === STILL_STEPS;
        advance(step * STILL_STEP_SECONDS, false);
      }
      const dataUrl = gl.domElement.toDataURL("image/webp", 0.85);
      releaseContext(gl);
      onCaptured(dataUrl);
    } catch {
      onFailed();
    }
  }, [assetLoads, get, onCaptured, onFailed, settled]);

  return null;
}

/**
 * Gives a card's context back the moment its frame is taken.
 *
 * R3F releases a Canvas's context half a second after it unmounts. That was
 * soon enough while every card held its turn for a second; cards now follow
 * each other faster than that, and the contexts still waiting for their
 * release would add up to the very crowd the queue exists to prevent.
 */
function releaseContext(gl: WebGLRenderer) {
  gl.forceContextLoss();
  // R3F's own release is still to come, and would only be told that the
  // context is already lost.
  gl.forceContextLoss = () => {};
}
