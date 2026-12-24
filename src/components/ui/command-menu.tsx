import * as React from "react";
import { Command } from "cmdk";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Home,
  Briefcase,
  FileText,
  Code2,
  Bot,
  MessageSquare,
  Crown,
  User,
  LayoutDashboard,
  Users,
  CreditCard,
  Megaphone,
  Settings,
  Search,
  Sparkles,
  Play,
  SlidersHorizontal,
  Minimize2,
  Maximize2,
  Sun,
  Moon,
  ArrowRight,
  CornerDownLeft,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface CommandItemDef {
  id: string;
  label: string;
  description?: string;
  group: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords?: string[];
  shortcut?: string;
  onSelect: () => void;
}

export interface CommandMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode?: "student" | "admin";
  onNavigate: (path: string) => void;
  darkMode?: boolean;
  onToggleDarkMode?: () => void;
  compactMode?: boolean;
  onToggleCompactMode?: () => void;
  onQuickAction?: (action: "ats" | "test" | "preferences" | "upgrade") => void;
  extraItems?: CommandItemDef[];
}

export function CommandMenuTrigger({
  onClick,
  className,
  label = "Search or jump...",
}: {
  onClick: () => void;
  className?: string;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Open command menu (Cmd+K)"
      className={cn(
        "group inline-flex items-center gap-2 h-7 px-2.5 rounded-full border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315] hover:bg-white dark:hover:bg-[#252A30] hover:border-[#CBD5E1] dark:hover:border-[#3D434A] text-[11px] text-[#65676B] dark:text-[#9AA0A6] transition-all cursor-pointer",
        className,
      )}
    >
      <Search className="w-3 h-3 text-[#65676B] dark:text-[#9AA0A6] group-hover:text-[#0A66C2] transition-colors" />
      <span className="hidden sm:inline truncate max-w-[140px]">{label}</span>
      <kbd className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] text-[9.5px] font-semibold font-mono text-[#475569] dark:text-[#9AA0A6] shadow-[0_1px_0_rgba(15,23,42,0.06)]">
        ⌘K
      </kbd>
    </button>
  );
}

export function CommandMenu({
  open,
  onOpenChange,
  mode = "student",
  onNavigate,
  darkMode = false,
  onToggleDarkMode,
  compactMode = false,
  onToggleCompactMode,
  onQuickAction,
  extraItems = [],
}: CommandMenuProps) {
  const prefersReducedMotion = useReducedMotion();
  const [search, setSearch] = React.useState("");

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === "Escape" && open) {
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  React.useEffect(() => {
    if (!open) setSearch("");
  }, [open]);

  const run = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  const studentNav: CommandItemDef[] = [
    {
      id: "nav-home",
      label: "Home",
      description: "Dashboard, daily feed & progress overview",
      group: "Student Pages",
      icon: Home,
      keywords: ["dashboard", "feed", "overview"],
      shortcut: "G H",
      onSelect: () => run(() => onNavigate("/")),
    },
    {
      id: "nav-jobs",
      label: "Jobs",
      description: "Matched roles, drives & application tracker",
      group: "Student Pages",
      icon: Briefcase,
      keywords: ["openings", "apply", "internships", "careers"],
      shortcut: "G J",
      onSelect: () => run(() => onNavigate("/jobs")),
    },
    {
      id: "nav-resume",
      label: "Resume",
      description: "AI Resume Builder & 100-point ATS studio",
      group: "Student Pages",
      icon: FileText,
      keywords: ["cv", "ats", "pdf", "overleaf"],
      shortcut: "G R",
      onSelect: () => run(() => onNavigate("/resume")),
    },
    {
      id: "nav-practice",
      label: "Practice",
      description: "Coding drills, quizzes & live company tests",
      group: "Student Pages",
      icon: Code2,
      keywords: ["quiz", "mcq", "coding", "test"],
      shortcut: "G P",
      onSelect: () => run(() => onNavigate("/practice")),
    },
    {
      id: "nav-mentor",
      label: "AI Assistant",
      description: "Personal career mentor & gap coaching",
      group: "Student Pages",
      icon: Bot,
      keywords: ["mentor", "assistant", "chat", "ai"],
      shortcut: "G A",
      onSelect: () => run(() => onNavigate("/assistant")),
    },
    {
      id: "nav-messages",
      label: "Messages",
      description: "Recruiter & mentor conversations",
      group: "Student Pages",
      icon: MessageSquare,
      keywords: ["inbox", "chat", "dm"],
      shortcut: "G M",
      onSelect: () => run(() => onNavigate("/messages")),
    },
    {
      id: "nav-profile",
      label: "Profile",
      description: "Skills, preferences & account settings",
      group: "Student Pages",
      icon: User,
      keywords: ["account", "skills", "settings"],
      onSelect: () => run(() => onNavigate("/profile")),
    },
    {
      id: "nav-upgrade",
      label: "Upgrade",
      description: "Compare Starter, Growth & JobReady Pro plans",
      group: "Student Pages",
      icon: Crown,
      keywords: ["pricing", "plan", "pro", "razorpay", "billing"],
      onSelect: () => run(() => onNavigate("/upgrade")),
    },
  ];

  const adminNav: CommandItemDef[] = [
    {
      id: "adm-home",
      label: "Admin Home",
      description: "Executive overview, metrics & Ask AI",
      group: "Admin Console",
      icon: LayoutDashboard,
      keywords: ["dashboard", "overview", "kpi"],
      onSelect: () => run(() => onNavigate("/admin")),
    },
    {
      id: "adm-students",
      label: "Admin Students",
      description: "Student directory, progress & CSV export",
      group: "Admin Console",
      icon: Users,
      keywords: ["users", "learners", "batches"],
      onSelect: () => run(() => onNavigate("/admin/students")),
    },
    {
      id: "adm-onboarding",
      label: "Admin Onboarding",
      description: "Razorpay links, QR codes & payments",
      group: "Admin Console",
      icon: CreditCard,
      keywords: ["payments", "razorpay", "qr"],
      onSelect: () => run(() => onNavigate("/admin/onboarding")),
    },
    {
      id: "adm-jobs",
      label: "Admin Jobs",
      description: "Create, edit & publish placement drives",
      group: "Admin Console",
      icon: Briefcase,
      keywords: ["post", "drives", "roles"],
      onSelect: () => run(() => onNavigate("/admin/jobs")),
    },
    {
      id: "adm-posters",
      label: "Admin Posters & Announcements",
      description: "Publish posters & student broadcasts",
      group: "Admin Console",
      icon: Megaphone,
      keywords: ["announcements", "broadcast", "posters"],
      onSelect: () => run(() => onNavigate("/admin/announcements")),
    },
    {
      id: "adm-settings",
      label: "Admin Settings",
      description: "Workspace configuration & preferences",
      group: "Admin Console",
      icon: Settings,
      keywords: ["config", "workspace"],
      onSelect: () => run(() => onNavigate("/admin/settings")),
    },
    {
      id: "adm-admins",
      label: "Manage Admins",
      description: "Roles, access control & audit logs",
      group: "Admin Console",
      icon: ShieldCheck,
      keywords: ["roles", "super_admin", "audit"],
      onSelect: () => run(() => onNavigate("/admin/admins")),
    },
  ];

  const quickActions: CommandItemDef[] = [
    ...(mode === "student"
      ? [
          {
            id: "qa-ats",
            label: "Run Resume ATS Check",
            description: "Jump straight to ATS compatibility analyzer",
            group: "Quick Actions",
            icon: Sparkles,
            keywords: ["score", "analyze", "scan"],
            onSelect: () =>
              run(() =>
                onQuickAction ? onQuickAction("ats") : onNavigate("/resume"),
              ),
          },
          {
            id: "qa-test",
            label: "Launch Live Company Test",
            description: "Start a timed mock placement assessment",
            group: "Quick Actions",
            icon: Play,
            keywords: ["exam", "mock", "live"],
            onSelect: () =>
              run(() =>
                onQuickAction ? onQuickAction("test") : onNavigate("/practice"),
              ),
          },
          {
            id: "qa-prefs",
            label: "Open Job Preferences",
            description: "Update target roles & preferred locations",
            group: "Quick Actions",
            icon: SlidersHorizontal,
            keywords: ["roles", "location", "filter"],
            onSelect: () =>
              run(() =>
                onQuickAction ? onQuickAction("preferences") : onNavigate("/jobs"),
              ),
          },
          {
            id: "qa-upgrade",
            label: "Jump to Upgrade Plans",
            description: "Unlock 20 resumes per month & AI coaching",
            group: "Quick Actions",
            icon: Crown,
            keywords: ["subscribe", "pro", "pay"],
            onSelect: () =>
              run(() =>
                onQuickAction ? onQuickAction("upgrade") : onNavigate("/upgrade"),
              ),
          },
        ]
      : []),
    ...(onToggleCompactMode
      ? [
          {
            id: "qa-density",
            label: compactMode
              ? "Switch to Comfortable Density"
              : "Toggle Compact Density",
            description: "Adjust padding & information density across views",
            group: "Preferences",
            icon: compactMode ? Maximize2 : Minimize2,
            keywords: ["density", "compact", "spacing", "view"],
            onSelect: () => run(onToggleCompactMode),
          },
        ]
      : []),
    ...(onToggleDarkMode
      ? [
          {
            id: "qa-theme",
            label: darkMode ? "Switch to Light Mode" : "Switch to Dark Mode",
            description: "Toggle interface color theme",
            group: "Preferences",
            icon: darkMode ? Sun : Moon,
            keywords: ["theme", "dark", "light", "appearance"],
            onSelect: () => run(onToggleDarkMode),
          },
        ]
      : []),
  ];

  const allItems = [
    ...(mode === "admin" ? adminNav : studentNav),
    ...quickActions,
    ...extraItems,
  ];

  const grouped = React.useMemo(() => {
    const map = new Map<string, CommandItemDef[]>();
    for (const item of allItems) {
      const list = map.get(item.group) || [];
      list.push(item);
      map.set(item.group, list);
    }
    return Array.from(map.entries());
  }, [mode, darkMode, compactMode, extraItems]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh] px-4"
          role="dialog"
          aria-modal="true"
          aria-label="Global Command Palette"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
            onClick={() => onOpenChange(false)}
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[4px]"
          />

          {/* Palette Surface */}
          <motion.div
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: -10 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.97, y: -6 }
            }
            transition={
              prefersReducedMotion
                ? { duration: 0.01 }
                : { type: "spring", stiffness: 460, damping: 34, mass: 0.7 }
            }
            className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-[#E2E8F0] dark:border-[#2D3238] bg-white/95 dark:bg-[#1B1F23]/95 backdrop-blur-xl shadow-2xl shadow-slate-950/20"
          >
            <Command
              label="JobReady Command Menu"
              className="flex flex-col w-full"
              loop
            >
              <div className="flex items-center gap-2.5 px-3.5 h-12 border-b border-[#E2E8F0] dark:border-[#2D3238]">
                <Search className="w-4 h-4 text-[#0A66C2] shrink-0" />
                <Command.Input
                  autoFocus
                  value={search}
                  onValueChange={setSearch}
                  placeholder={
                    mode === "admin"
                      ? "Jump to admin console, students, jobs..."
                      : "Jump to a page or run a quick action..."
                  }
                  className="flex-1 bg-transparent text-sm text-[#0F172A] dark:text-[#E9ECEF] placeholder:text-[#94A3B8] outline-none"
                />
                <kbd className="px-1.5 py-0.5 rounded bg-[#F1F5F9] dark:bg-[#252A30] border border-[#E2E8F0] dark:border-[#2D3238] text-[10px] font-mono text-[#64748B] dark:text-[#9AA0A6]">
                  ESC
                </kbd>
              </div>

              <Command.List className="max-h-[340px] overflow-y-auto p-2 space-y-1">
                <Command.Empty className="py-10 text-center text-xs text-[#64748B] dark:text-[#9AA0A6]">
                  No matching commands for &ldquo;{search}&rdquo;.
                </Command.Empty>

                {grouped.map(([group, items]) => (
                  <Command.Group
                    key={group}
                    heading={group}
                    className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-[#64748B] dark:[&_[cmdk-group-heading]]:text-[#9AA0A6]"
                  >
                    {items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <Command.Item
                          key={item.id}
                          value={`${item.label} ${item.description || ""} ${(item.keywords || []).join(" ")}`}
                          onSelect={item.onSelect}
                          className="group flex items-center gap-3 px-2.5 py-2 rounded-xl cursor-pointer text-xs text-[#0F172A] dark:text-[#E9ECEF] aria-selected:bg-[#0A66C2]/10 aria-selected:text-[#0A66C2] dark:aria-selected:bg-[#378FE9]/15 dark:aria-selected:text-[#60A5FA] transition-colors"
                        >
                          <div className="w-7 h-7 rounded-lg bg-[#F1F5F9] dark:bg-[#252A30] group-aria-selected:bg-[#0A66C2] group-aria-selected:text-white flex items-center justify-center shrink-0 transition-colors">
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="font-medium truncate">{item.label}</div>
                            {item.description && (
                              <div className="text-[11px] text-[#64748B] dark:text-[#9AA0A6] truncate">
                                {item.description}
                              </div>
                            )}
                          </div>
                          {item.shortcut ? (
                            <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-mono text-[#94A3B8] group-aria-selected:text-[#0A66C2] dark:group-aria-selected:text-[#60A5FA]">
                              {item.shortcut}
                            </span>
                          ) : (
                            <ArrowRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 group-aria-selected:opacity-100 group-aria-selected:translate-x-0 transition-all" />
                          )}
                        </Command.Item>
                      );
                    })}
                  </Command.Group>
                ))}
              </Command.List>

              <div className="px-3.5 py-2 border-t border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC]/80 dark:bg-[#111315]/80 flex items-center justify-between text-[10px] text-[#64748B] dark:text-[#9AA0A6]">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <kbd className="px-1 py-0.5 rounded bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] font-mono">
                      ↑↓
                    </kbd>
                    navigate
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <kbd className="px-1 py-0.5 rounded bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] font-mono">
                      <CornerDownLeft className="w-2.5 h-2.5" />
                    </kbd>
                    select
                  </span>
                </div>
                <span className="font-medium text-[#0A66C2] dark:text-[#60A5FA]">
                  JobReady ⌘K
                </span>
              </div>
            </Command>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export default CommandMenu;
