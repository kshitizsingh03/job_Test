import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface GlowButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  glowColor?: string;
}

/**
 * Glow Button (@waleedkibhen style): ambient glowing CTA with a sliding glare
 * sweep on hover and soft spring press feedback.
 */
export function GlowButton({
  children,
  className,
  glowColor = "rgba(236, 125, 67, 0.45)",
  disabled,
  type = "button",
  ...props
}: GlowButtonProps) {
  const prefersReducedMotion = useReducedMotion();
  const [hovered, setHovered] = React.useState(false);

  return (
    <motion.button
      type={type}
      disabled={disabled}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      whileHover={prefersReducedMotion || disabled ? undefined : { y: -1 }}
      whileTap={prefersReducedMotion || disabled ? undefined : { scale: 0.96 }}
      transition={{ type: "spring", stiffness: 460, damping: 28 }}
      style={{
        boxShadow: hovered && !disabled
          ? `0 0 22px ${glowColor}, 0 6px 16px -4px rgba(15, 23, 42, 0.25)`
          : `0 0 12px ${glowColor.replace("0.45", "0.22")}, 0 2px 8px -2px rgba(15, 23, 42, 0.16)`,
      }}
      className={cn("jr-glow-btn", className)}
      {...(props as any)}
    >
      {/* Glare sweep */}
      {!prefersReducedMotion && !disabled && (
        <motion.span
          aria-hidden="true"
          initial={false}
          animate={hovered ? { x: ["-120%", "220%"] } : { x: "-120%" }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="jr-glow-glare"
        />
      )}
      <span className="jr-glow-inner">{children}</span>
    </motion.button>
  );
}

export default GlowButton;
