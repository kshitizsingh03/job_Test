"use client";

import * as React from "react";
import { useState, useRef, useEffect, useMemo } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { MousePointerClick } from "lucide-react";

export interface ParticleButtonProps extends ButtonProps {
  onSuccess?: () => void;
  successDuration?: number;
  showIcon?: boolean;
}

function SuccessParticles({
  buttonRef,
}: {
  buttonRef: React.RefObject<HTMLButtonElement | null>;
}) {
  const rect = buttonRef.current?.getBoundingClientRect();
  const offsets = useMemo(
    () =>
      [...Array(6)].map((_, i) => ({
        x: (i % 2 ? 1 : -1) * (Math.random() * 50 + 20),
        y: -Math.random() * 50 - 20,
      })),
    [],
  );

  if (!rect) return null;

  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;

  return (
    <AnimatePresence>
      {offsets.map((offset, i) => (
        <motion.div
          key={i}
          className="fixed z-50 pointer-events-none w-1.5 h-1.5 bg-[#0A66C2] dark:bg-white rounded-full"
          style={{ left: centerX, top: centerY }}
          initial={{
            scale: 0,
            x: 0,
            y: 0,
          }}
          animate={{
            scale: [0, 1, 0],
            x: [0, offset.x],
            y: [0, offset.y],
          }}
          transition={{
            duration: 0.6,
            delay: i * 0.08,
            ease: "easeOut",
          }}
        />
      ))}
    </AnimatePresence>
  );
}

function ParticleButton({
  children,
  onClick,
  onSuccess,
  successDuration = 1000,
  showIcon = true,
  className,
  disabled,
  ...props
}: ParticleButtonProps) {
  const [showParticles, setShowParticles] = useState(false);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;
    setShowParticles(true);
    onClick?.(e);

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setShowParticles(false);
      onSuccess?.();
    }, successDuration);
  };

  return (
    <>
      {showParticles && <SuccessParticles buttonRef={buttonRef} />}
      <Button
        ref={buttonRef}
        disabled={disabled}
        onClick={handleClick}
        className={cn(
          "relative gap-2",
          showParticles && "scale-95",
          "transition-transform duration-100",
          className,
        )}
        {...props}
      >
        {children}
        {showIcon && <MousePointerClick className="h-4 w-4 shrink-0" />}
      </Button>
    </>
  );
}

export { ParticleButton };
