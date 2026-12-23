import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface PageTransitionProps {
  transitionKey: string;
  children: React.ReactNode;
  className?: string;
  yOffset?: number;
  blur?: boolean;
  mode?: "wait" | "popLayout" | "sync";
}

export function PageTransition({
  transitionKey,
  children,
  className,
  yOffset = 8,
  blur = true,
  mode = "wait",
}: PageTransitionProps) {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={cn("w-full", className)}>{children}</div>;
  }

  return (
    <AnimatePresence mode={mode} initial={false}>
      <motion.div
        key={transitionKey}
        initial={{
          opacity: 0,
          y: yOffset,
          filter: blur ? "blur(4px)" : "none",
        }}
        animate={{
          opacity: 1,
          y: 0,
          filter: "blur(0px)",
        }}
        exit={{
          opacity: 0,
          y: -Math.min(6, yOffset),
          filter: blur ? "blur(3px)" : "none",
        }}
        transition={{
          duration: 0.2,
          ease: [0.22, 1, 0.36, 1],
        }}
        className={cn("w-full will-change-[transform,opacity]", className)}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

export interface StaggerItemProps {
  children: React.ReactNode;
  index?: number;
  className?: string;
}

export function StaggerReveal({
  children,
  index = 0,
  className,
}: StaggerItemProps) {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.26,
        delay: Math.min(index * 0.045, 0.32),
        ease: [0.22, 1, 0.36, 1],
      }}
      className={cn("will-change-[transform,opacity]", className)}
    >
      {children}
    </motion.div>
  );
}

export default PageTransition;
