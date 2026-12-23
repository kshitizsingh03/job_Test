import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface TextShimmerProps {
  children: string;
  as?: React.ElementType;
  className?: string;
  duration?: number;
  spread?: number;
}

export function TextShimmer({
  children,
  as: Component = "span",
  className,
  duration = 1.9,
  spread = 2,
}: TextShimmerProps) {
  const prefersReducedMotion = useReducedMotion();
  const MotionComponent = React.useMemo(
    () => motion.create(Component as any),
    [Component],
  );

  const dynamicSpread = React.useMemo(
    () => `${String(children).length * spread}px`,
    [children, spread],
  );

  if (prefersReducedMotion) {
    return (
      <Component
        className={cn(
          "inline-block font-medium text-[#0A66C2] dark:text-[#60A5FA]",
          className,
        )}
      >
        {children}
      </Component>
    );
  }

  return (
    <MotionComponent
      className={cn(
        "relative inline-block bg-[length:250%_100%,auto] bg-clip-text text-transparent font-medium",
        "[--base-color:#94a3b8] [--base-gradient-color:#2563eb]",
        "dark:[--base-color:#94a3b8] dark:[--base-gradient-color:#f8fafc]",
        "[background-repeat:no-repeat,padding-box]",
        className,
      )}
      initial={{ backgroundPosition: "100% center" }}
      animate={{ backgroundPosition: "0% center" }}
      transition={{
        repeat: Infinity,
        duration,
        ease: "linear",
      }}
      style={
        {
          "--spread": dynamicSpread,
          backgroundImage:
            "linear-gradient(90deg, transparent calc(50% - var(--spread)), var(--base-gradient-color), transparent calc(50% + var(--spread))), linear-gradient(var(--base-color), var(--base-color))",
        } as React.CSSProperties
      }
    >
      {children}
    </MotionComponent>
  );
}

export default TextShimmer;
