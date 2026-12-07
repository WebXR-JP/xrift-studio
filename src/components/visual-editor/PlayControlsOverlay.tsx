import { LoaderCircle, Lock, MousePointerClick, TriangleAlert } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

/*
 * What Play tells the player, laid out the way `@xrift/world-components` lays
 * it out for a world author on `npm run dev`: the state of the mouse at the
 * top, the controls in a small panel in a bottom corner.
 *
 * The official parts are not mounted directly. They position themselves
 * against a full-window preview and are drawn for a dark world, and here the
 * view is one panel of an editor over whatever the Scene draws - an Item's
 * sample field is a pale sky. So Studio draws its own with the same content
 * and arrangement, on a backing that stays readable over any Scene, and adds
 * what only an editor has to say: that the Scene is still loading, that the
 * browser refused the mouse, and what in the view is not part of the work.
 */

export type PlayStatusTone =
  /** Nothing to act on yet: the Scene is still arriving. */
  | "loading"
  /** The mouse is captured and Play is being driven. */
  | "active"
  /** Play is waiting for the player: a click, a drag, a button. */
  | "waiting"
  /** Something did not work, and the player can carry on another way. */
  | "warning"
  /** Play could not start. */
  | "error";

const STATUS_TONE_CLASS: Record<PlayStatusTone, string> = {
  loading: "border-white/20 bg-zinc-950/80 text-zinc-100",
  active: "border-emerald-400/50 bg-emerald-950/85 text-emerald-100",
  waiting: "border-orange-400/50 bg-orange-950/85 text-orange-100",
  warning: "border-amber-400/60 bg-amber-950/90 text-amber-100",
  error: "border-rose-400/60 bg-rose-950/90 text-rose-100",
};

function StatusIcon({ tone }: { tone: PlayStatusTone }) {
  const props = { size: 14, "aria-hidden": true, className: "shrink-0" } as const;
  switch (tone) {
    case "loading":
      return <LoaderCircle {...props} className="shrink-0 animate-spin" />;
    case "active":
      return <Lock {...props} />;
    case "waiting":
      return <MousePointerClick {...props} />;
    case "warning":
    case "error":
      return <TriangleAlert {...props} />;
  }
}

/** The official panel stays for five seconds, then takes one to fade. */
const HELP_DISPLAY_MS = 5_000;
const HELP_FADE_MS = 1_000;

type HelpPhase = "shown" | "fading" | "hidden";

/**
 * When the controls are on screen.
 *
 * The official panel counts its five seconds from the moment the world opens,
 * because there the world is the whole window and opening it is starting to
 * play. In an editor Play can sit unclicked while the author reads the
 * Inspector, so the count starts when the mouse is captured instead - and the
 * panel is back whenever the mouse is released, which is the moment a player
 * who forgot a key looks for it.
 */
function useHelpPhase(pointerLocked: boolean): HelpPhase {
  const [phase, setPhase] = useState<HelpPhase>("shown");
  useEffect(() => {
    if (!pointerLocked) {
      setPhase("shown");
      return;
    }
    const fade = window.setTimeout(() => setPhase("fading"), HELP_DISPLAY_MS);
    const hide = window.setTimeout(
      () => setPhase("hidden"),
      HELP_DISPLAY_MS + HELP_FADE_MS,
    );
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(hide);
    };
  }, [pointerLocked]);
  return phase;
}

/**
 * The official rows, then the two an editor's player also needs: grabbing,
 * which `GrabSystem` answers to but the official panel does not list, and the
 * way back to the Hierarchy and the Inspector.
 */
const KEYBOARD_CONTROLS: readonly (readonly [key: string, label: string])[] = [
  ["WASD", "移動"],
  ["Space", "ジャンプ"],
  ["Click", "インタラクト"],
  ["G", "掴む・置く"],
  ["Esc", "マウス固定を解除"],
];

function ControlsHelp({ phase }: { phase: HelpPhase }) {
  if (phase === "hidden") return null;
  return (
    <div
      className="flex flex-col gap-1.5 rounded-md border border-white/15 bg-zinc-950/75 px-3.5 py-2.5 text-xs text-white/90 shadow-lg backdrop-blur-sm"
      style={{
        opacity: phase === "fading" ? 0 : 1,
        transition: `opacity ${HELP_FADE_MS}ms ease`,
      }}
    >
      <p className="mb-0.5 font-semibold">操作方法</p>
      {KEYBOARD_CONTROLS.map(([key, label]) => (
        <div key={key} className="flex items-center gap-2">
          <kbd className="inline-block min-w-10 rounded-[3px] border border-white/25 bg-white/10 px-1.5 py-0.5 text-center font-mono text-[11px] font-bold">
            {key}
          </kbd>
          <span className="text-[11px] text-white/75">{label}</span>
        </div>
      ))}
    </div>
  );
}

export function PlayControlsOverlay({
  statusTone,
  status,
  detail,
  pointerLocked,
  touch,
  notes,
}: {
  statusTone: PlayStatusTone;
  /** What Play is doing or waiting for, in one line. */
  status: ReactNode;
  /** A passing remark under the status, such as an Entity that was restarted. */
  detail?: ReactNode;
  pointerLocked: boolean;
  /** Touch Play has on-screen buttons in the bottom corners instead of keys. */
  touch: boolean;
  /** What stays on screen for the whole session. */
  notes: readonly string[];
}) {
  const helpPhase = useHelpPhase(pointerLocked);
  return (
    <>
      <div className="pointer-events-none absolute left-1/2 top-2.5 z-10 flex max-w-[84%] -translate-x-1/2 flex-col items-center gap-1">
        <p
          className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium leading-4 shadow-lg backdrop-blur-sm transition-colors ${STATUS_TONE_CLASS[statusTone]}`}
          role="status"
          aria-live="polite"
        >
          <StatusIcon tone={statusTone} />
          <span>{status}</span>
        </p>
        {detail ? (
          <p className="rounded-md border border-white/15 bg-zinc-950/75 px-2.5 py-1 text-[11px] leading-4 text-zinc-100 shadow-lg backdrop-blur-sm">
            {detail}
          </p>
        ) : null}
      </div>

      {/* Bottom left. The official panel moved to the bottom right in 0.74 to
          stay clear of the platform's chat; Play in the editor has no chat.
          On touch the movement buttons own this corner, so the notes sit
          above them and stop short of the action buttons on the right. */}
      <div
        className={`pointer-events-none absolute left-2.5 z-10 flex select-none flex-col items-start gap-1.5 ${
          touch ? "bottom-[7.25rem] max-w-[min(70%,calc(100%-9.5rem))]" : "bottom-2.5 max-w-[70%]"
        }`}
      >
        {touch ? null : <ControlsHelp phase={helpPhase} />}
        {notes.length > 0 ? (
          <ul className="flex flex-col gap-0.5 rounded-md border border-white/15 bg-zinc-950/75 px-2.5 py-1.5 text-[11px] leading-4 text-white/85 shadow-lg backdrop-blur-sm">
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </>
  );
}
