import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface DockNavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export interface DockNavProps {
  items: DockNavItem[];
  activePath: string;
  onNavigate: (to: string) => void;
  className?: string;
  layoutId?: string;
  magnification?: number;
  distance?: number;
}

/**
 * Gradient Menu (@minhxthanh style) mobile bottom navigation dock:
 * compact circular icon buttons that smoothly expand on active/hover
 * into an orange gradient pill with a soft orange gradient drop-shadow glow.
 */
export function DockNav({
  items,
  activePath,
  onNavigate,
  className,
}: DockNavProps) {
  const prefersReducedMotion = useReducedMotion();
  const [hoveredTo, setHoveredTo] = React.useState<string | null>(null);

  const isRouteActive = (to: string) =>
    to === "/" ? activePath === "/" : activePath.startsWith(to);

  return (
    <div
      className={cn(
        "fixed bottom-3 inset-x-0 z-30 flex justify-center pointer-events-none px-2 pb-[env(safe-area-inset-bottom)]",
        className,
      )}
    >
      <nav
        aria-label="Mobile Gradient Navigation"
        className={cn(
          "pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-2 rounded-full max-w-[calc(100vw-1rem)] overflow-x-auto no-scrollbar",
          "bg-white/95 backdrop-blur-xl",
          "border border-orange-200/80",
          "shadow-[0_10px_32px_rgba(236,125,67,0.16),0_2px_10px_rgba(15,23,42,0.06)]",
        )}
      >
        {items.map((item) => {
          const active = isRouteActive(item.to);
          const hovered = hoveredTo === item.to;
          const expanded = active || hovered;
          const Icon = item.icon;

          return (
            <motion.button
              key={item.to}
              type="button"
              layout={!prefersReducedMotion}
              onClick={() => onNavigate(item.to)}
              onMouseEnter={() => setHoveredTo(item.to)}
              onMouseLeave={() => setHoveredTo((prev) => (prev === item.to ? null : prev))}
              onFocus={() => setHoveredTo(item.to)}
              onBlur={() => setHoveredTo((prev) => (prev === item.to ? null : prev))}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.93 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { type: "spring", stiffness: 420, damping: 30 }
              }
              aria-label={item.label}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative h-[40px] rounded-full flex items-center justify-center cursor-pointer select-none shrink-0",
                "focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ec7d43]",
                expanded
                  ? "px-3.5 text-white"
                  : "w-[40px] bg-slate-100/90 text-slate-600 hover:text-orange-600 border border-slate-200/80",
              )}
            >
              {/* Soft orange gradient drop-shadow glow under active/hovered pill */}
              {expanded && (
                <motion.span
                  aria-hidden="true"
                  initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 0.65, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.25 }}
                  className="pointer-events-none absolute inset-x-1 -bottom-1 h-full rounded-full bg-gradient-to-r from-[#ff7a45] via-[#ec7d43] to-[#fb923c] blur-[10px]"
                />
              )}

              {/* Vibrant orange gradient pill surface */}
              {expanded && (
                <motion.span
                  aria-hidden="true"
                  initial={prefersReducedMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.22 }}
                  className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-r from-[#ff7a45] via-[#ec7d43] to-[#fb923c] shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]"
                />
              )}

              <span className="relative z-10 inline-flex items-center gap-1.5">
                <motion.span
                  animate={
                    prefersReducedMotion
                      ? undefined
                      : hovered && !active
                        ? { scale: 0.92, rotate: -6 }
                        : { scale: 1, rotate: 0 }
                  }
                  transition={{ duration: 0.2 }}
                  className="inline-flex items-center justify-center"
                >
                  <Icon className="w-[17px] h-[17px] stroke-[2]" />
                </motion.span>

                <AnimatePresence initial={false}>
                  {expanded && (
                    <motion.span
                      key="label"
                      initial={
                        prefersReducedMotion
                          ? { opacity: 1 }
                          : { opacity: 0, width: 0, scale: 0.85 }
                      }
                      animate={{ opacity: 1, width: "auto", scale: 1 }}
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, width: 0, scale: 0.85 }
                      }
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
                      }
                      className="overflow-hidden whitespace-nowrap text-[11.5px] font-semibold tracking-tight"
                    >
                      {item.label}
                    </motion.span>
                  )}
                </AnimatePresence>
              </span>

              {/* Unread badge */}
              {Boolean(item.badge && item.badge > 0) && (
                <span
                  className={cn(
                    "absolute -top-1 -right-0.5 z-20 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold font-mono flex items-center justify-center ring-2 ring-white",
                    expanded
                      ? "bg-slate-900 text-white"
                      : "bg-[#ec7d43] text-white",
                  )}
                >
                  {item.badge}
                </span>
              )}
            </motion.button>
          );
        })}
      </nav>
    </div>
  );
}

export default DockNav;
