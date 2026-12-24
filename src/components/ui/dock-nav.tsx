import * as React from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";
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

const DEFAULT_BASE_SIZE = 38;
const DEFAULT_MAGNIFICATION = 56;
const DEFAULT_DISTANCE = 130;

function DockIconButton({
  item,
  active,
  mouseX,
  magnification,
  distance,
  layoutId,
  onNavigate,
  prefersReducedMotion,
}: {
  item: DockNavItem;
  active: boolean;
  mouseX: MotionValue<number>;
  magnification: number;
  distance: number;
  layoutId: string;
  onNavigate: (to: string) => void;
  prefersReducedMotion: boolean | null;
}) {
  const ref = React.useRef<HTMLButtonElement>(null);
  const [hovered, setHovered] = React.useState(false);

  const distanceFromMouse = useTransform(mouseX, (val) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect || val === Infinity) return Infinity;
    return val - rect.x - rect.width / 2;
  });

  const targetSize = useTransform(
    distanceFromMouse,
    [-distance, 0, distance],
    [DEFAULT_BASE_SIZE, magnification, DEFAULT_BASE_SIZE],
  );

  const width = useSpring(targetSize, {
    mass: 0.12,
    stiffness: 180,
    damping: 14,
  });

  const iconScale = useTransform(
    width,
    [DEFAULT_BASE_SIZE, magnification],
    [1, 1.24],
  );

  const Icon = item.icon;

  return (
    <motion.button
      ref={ref}
      type="button"
      style={
        prefersReducedMotion
          ? { width: DEFAULT_BASE_SIZE, height: DEFAULT_BASE_SIZE }
          : { width, height: width }
      }
      onClick={() => onNavigate(item.to)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
      aria-label={item.label}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex items-center justify-center rounded-xl border transition-colors cursor-pointer select-none shrink-0",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A66C2]",
        active
          ? "bg-neutral-900 text-white border-neutral-800 dark:bg-white dark:text-neutral-950 dark:border-white shadow-sm"
          : "bg-neutral-100/90 text-neutral-600 border-neutral-200/80 hover:text-neutral-950 hover:border-neutral-300 dark:bg-neutral-900/90 dark:text-neutral-400 dark:border-neutral-800 dark:hover:text-white dark:hover:border-neutral-700",
      )}
    >
      {/* Floating Vercel-style crisp tooltip label */}
      <AnimatePresence>
        {hovered && (
          <motion.span
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 6, scale: 0.94 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 4, scale: 0.94 }
            }
            transition={{ duration: prefersReducedMotion ? 0 : 0.14 }}
            className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md border border-neutral-200 dark:border-neutral-700 bg-white/95 dark:bg-neutral-950/95 px-2 py-0.5 text-[11px] font-medium text-neutral-900 dark:text-neutral-100 shadow-md"
          >
            {item.label}
          </motion.span>
        )}
      </AnimatePresence>

      {/* Scaled icon */}
      <motion.span
        style={prefersReducedMotion ? undefined : { scale: iconScale }}
        className="relative z-10 flex items-center justify-center"
      >
        <Icon className="w-[17px] h-[17px] stroke-[1.9]" />
      </motion.span>

      {/* Unread badge */}
      {Boolean(item.badge && item.badge > 0) && (
        <span className="absolute -top-1 -right-1 z-20 min-w-[16px] h-4 px-1 rounded-full bg-[#0A66C2] text-white text-[9px] font-bold font-mono flex items-center justify-center ring-2 ring-white dark:ring-neutral-950">
          {item.badge}
        </span>
      )}

      {/* Active hairline indicator dot */}
      {active && (
        <motion.span
          layoutId={layoutId}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { type: "spring", stiffness: 500, damping: 36 }
          }
          className="absolute -bottom-1.5 w-1 h-1 rounded-full bg-[#0A66C2] dark:bg-white"
        />
      )}
    </motion.button>
  );
}

/**
 * @ibelick/dock-inspired spring magnification dock styled with Vercel/Retool
 * hairline borders and crisp neutral contrast.
 */
export function DockNav({
  items,
  activePath,
  onNavigate,
  className,
  layoutId = "jr-ibelick-dock-dot",
  magnification = DEFAULT_MAGNIFICATION,
  distance = DEFAULT_DISTANCE,
}: DockNavProps) {
  const prefersReducedMotion = useReducedMotion();
  const mouseX = useMotionValue(Infinity);

  const isRouteActive = (to: string) =>
    to === "/" ? activePath === "/" : activePath.startsWith(to);

  return (
    <div
      className={cn(
        "fixed bottom-3 inset-x-0 z-30 flex justify-center pointer-events-none px-2 pb-[env(safe-area-inset-bottom)]",
        className,
      )}
    >
      <motion.nav
        aria-label="Quick Dock Navigation"
        onMouseMove={(e) => {
          if (!prefersReducedMotion) mouseX.set(e.pageX);
        }}
        onMouseLeave={() => mouseX.set(Infinity)}
        className={cn(
          "pointer-events-auto inline-flex items-end gap-1.5 px-2.5 py-2 rounded-2xl max-w-[calc(100vw-1rem)] overflow-x-auto no-scrollbar",
          "bg-white/88 dark:bg-[#0A0A0A]/88 backdrop-blur-xl",
          "border border-neutral-200/90 dark:border-neutral-800/90",
          "shadow-[0_8px_30px_rgba(0,0,0,0.08)] dark:shadow-[0_8px_30px_rgba(0,0,0,0.45)]",
          "h-[56px]",
        )}
      >
        {items.map((item) => (
          <DockIconButton
            key={item.to}
            item={item}
            active={isRouteActive(item.to)}
            mouseX={mouseX}
            magnification={magnification}
            distance={distance}
            layoutId={layoutId}
            onNavigate={onNavigate}
            prefersReducedMotion={prefersReducedMotion}
          />
        ))}
      </motion.nav>
    </div>
  );
}

export default DockNav;
