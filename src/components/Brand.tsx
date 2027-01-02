import { useId } from "react";

type Props = {
  size?: number;
  animate?: boolean;
};

/**
 * XRift Studio brand mark matching the Tauri desktop app icon and favicons:
 * purple-to-indigo rounded squircle with a crisp white rounded X.
 */
export function BrandMark({ size = 32, animate = false }: Props) {
  const gradientId = useId();
  const animClass = animate ? "animate-pulse-ring animate-float" : "";
  const borderRadius = Math.max(4, Math.round(size * (116 / 512)));
  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center shadow-brand ${animClass}`}
      style={{ width: size, height: size, borderRadius }}
    >
      <svg
        viewBox="0 0 512 512"
        width={size}
        height={size}
        className="block size-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#b494fb" />
            <stop offset="50%" stopColor="#8448ef" />
            <stop offset="100%" stopColor="#5c3ee8" />
          </linearGradient>
        </defs>
        <rect width="512" height="512" rx="116" fill={`url(#${gradientId})`} />
        <path
          d="M142 142 L370 370 M370 142 L142 370"
          fill="none"
          stroke="#ffffff"
          strokeWidth="62"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

export function BrandWordmark({ sub }: { sub?: string }) {
  return (
    <div className="leading-tight">
      <div className="text-[15px] font-semibold tracking-tight text-zinc-900">
        XRift <span className="text-zinc-400">Studio</span>
      </div>
      {sub && <div className="text-xs text-zinc-500">{sub}</div>}
    </div>
  );
}
