import * as React from "react";
import { cn } from "@/lib/utils";

export const ORB_PRESETS = {
  ember: {
    bg: "conic-gradient(from 40deg, #ff7a45, #ec7d43, #ffb347, #f43f5e, #ff7a45)",
    glow: "rgba(236, 125, 67, 0.55)",
    core: "radial-gradient(circle at 32% 28%, rgba(255,255,255,0.68), rgba(255,255,255,0) 56%)",
  },
  ocean: {
    bg: "conic-gradient(from 40deg, #0ea5e9, #2563eb, #38bdf8, #818cf8, #0ea5e9)",
    glow: "rgba(14, 165, 233, 0.55)",
    core: "radial-gradient(circle at 32% 28%, rgba(255,255,255,0.68), rgba(255,255,255,0) 56%)",
  },
  aurora: {
    bg: "conic-gradient(from 40deg, #10b981, #06b6d4, #6366f1, #34d399, #10b981)",
    glow: "rgba(16, 185, 129, 0.5)",
    core: "radial-gradient(circle at 32% 28%, rgba(255,255,255,0.68), rgba(255,255,255,0) 56%)",
  },
  violet: {
    bg: "conic-gradient(from 40deg, #8b5cf6, #ec4899, #6366f1, #a855f7, #8b5cf6)",
    glow: "rgba(139, 92, 246, 0.55)",
    core: "radial-gradient(circle at 32% 28%, rgba(255,255,255,0.68), rgba(255,255,255,0) 56%)",
  },
} as const;

export type OrbPreset = keyof typeof ORB_PRESETS;

export interface AIOrbAvatarProps {
  size?: "sm" | "md" | "lg";
  shape?: "circle" | "squircle" | "square";
  preset?: OrbPreset;
  thinking?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: { px: 28, eyeW: 2.5, eyeH: 5, gap: 4 },
  md: { px: 38, eyeW: 3.2, eyeH: 6.5, gap: 5.5 },
  lg: { px: 52, eyeW: 4, eyeH: 8.5, gap: 7.5 },
};

const SHAPE_RADIUS = {
  circle: "9999px",
  squircle: "30%",
  square: "18%",
};

/**
 * AI Orb Avatar (@odysseyui style): luminous rotating orb with blinking eyes
 * and an active thinking pulse, driven by compositor-safe CSS keyframes.
 */
export function AIOrbAvatar({
  size = "md",
  shape = "circle",
  preset = "ember",
  thinking = false,
  className,
}: AIOrbAvatarProps) {
  const dims = SIZE_MAP[size];
  const palette = ORB_PRESETS[preset];
  const borderRadius = SHAPE_RADIUS[shape];

  return (
    <span
      aria-hidden="true"
      style={{
        width: dims.px,
        height: dims.px,
        borderRadius,
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        boxShadow: thinking
          ? `0 0 20px ${palette.glow}, inset 0 1px 2px rgba(255,255,255,0.5)`
          : `0 4px 12px ${palette.glow}, inset 0 1px 1.5px rgba(255,255,255,0.45)`,
        overflow: "hidden",
      }}
      className={cn(
        "jr-orb-avatar select-none",
        thinking && "is-thinking",
        className,
      )}
    >
      {/* Swirling conic plasma layer */}
      <span
        className="jr-orb-plasma"
        style={{
          position: "absolute",
          inset: "-25%",
          background: palette.bg,
          filter: "blur(3px) saturate(1.15)",
        }}
      />

      {/* Specular glass dome */}
      <span
        style={{
          position: "absolute",
          inset: 0,
          background: palette.core,
          borderRadius,
        }}
      />

      {/* Subtle inner rim for eye contrast */}
      <span
        style={{
          position: "absolute",
          inset: 1.5,
          borderRadius,
          background:
            "radial-gradient(circle at 50% 62%, rgba(15, 23, 42, 0.34), rgba(15, 23, 42, 0.08) 70%)",
        }}
      />

      {/* Blinking AI eyes */}
      <span
        className="jr-orb-eyes"
        style={{
          position: "relative",
          zIndex: 2,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: dims.gap,
          marginTop: 1,
        }}
      >
        {[0, 1].map((idx) => (
          <span
            key={idx}
            className="jr-orb-eye"
            style={{
              width: dims.eyeW,
              height: dims.eyeH,
              borderRadius: 999,
              backgroundColor: "#ffffff",
              boxShadow: "0 0 6px rgba(255,255,255,0.85)",
              display: "block",
              transformOrigin: "center",
            }}
          />
        ))}
      </span>
    </span>
  );
}

export default AIOrbAvatar;
