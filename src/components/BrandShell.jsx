import React, { useState, useRef, useEffect } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'framer-motion';
import {
  Home,
  Briefcase,
  FileText,
  MessageSquare,
  Code2,
  User,
  Bell,
  Search,
  X,
  CheckCheck,
  ArrowRight,
  LogOut,
  Crown,
  Bot,
  Sparkles,
  PanelLeft,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { apiFetch } from '../services/apiClient.js';
import WelcomeMentorModal from './student/WelcomeMentorModal.jsx';
import PaywallModal from './resume/PaywallModal.jsx';
import { CommandMenu } from './ui/command-menu.tsx';
import { PageTransition } from './ui/page-transition.tsx';
import { DockNav } from './ui/dock-nav.tsx';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: Home, shortcut: 'O' },
  { to: '/jobs', label: 'Jobs', icon: Briefcase, shortcut: 'J' },
  { to: '/resume', label: 'ATS Resume', icon: FileText, shortcut: 'R' },
  { to: '/messages', label: 'Messages', icon: MessageSquare, shortcut: 'M' },
  { to: '/practice', label: 'Mock Practice', icon: Code2, shortcut: 'P' },
  { to: '/assistant', label: 'AI Assistant', icon: Bot, shortcut: 'A' },
  { to: '/upgrade', label: 'Upgrade', icon: Crown },
  { to: '/profile', label: 'Profile', icon: User },
];

const WORKSPACE_TABS = [
  { to: '/', label: 'Overview', match: (p) => p === '/' },
  { to: '/jobs', label: 'Job Matches', match: (p) => p.startsWith('/jobs') },
  { to: '/resume', label: 'Resume Scanner', match: (p) => p.startsWith('/resume') },
];

/**
 * Vertical @ibelick/dock-inspired magnification item for the left sidebar.
 */
function SidebarDockLink({
  to,
  label,
  icon: Icon,
  shortcut,
  active,
  unreadMessages,
  sidebarExpanded,
  mouseY,
  prefersReducedMotion,
}) {
  const ref = useRef(null);
  const [hovered, setHovered] = useState(false);

  const distanceFromMouse = useTransform(mouseY, (val) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect || val === Infinity) return Infinity;
    return val - (rect.top + rect.height / 2);
  });

  const targetScale = useTransform(distanceFromMouse, [-110, 0, 110], [1, 1.28, 1]);
  const iconScale = useSpring(targetScale, {
    mass: 0.14,
    stiffness: 240,
    damping: 16,
  });

  return (
    <NavLink
      ref={ref}
      to={to}
      end={to === '/'}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      className={`relative flex items-center justify-between px-2 py-1.5 rounded-xl text-[13px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
        active
          ? 'text-slate-900'
          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
      }`}
    >
      {active && (
        <motion.span
          layoutId="jr-cursor-sidebar-active"
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { type: 'spring', stiffness: 480, damping: 36 }
          }
          className="absolute inset-0 rounded-xl bg-blue-50/85 border border-blue-200/80 shadow-[inset_2.5px_0_0_#2563EB]"
        />
      )}

      <span className="relative z-10 flex items-center gap-2.5 min-w-0">
        {/* Magnifying Dock Icon Tile */}
        <motion.span
          style={prefersReducedMotion ? undefined : { scale: iconScale }}
          className={`relative w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
            active
              ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
              : 'bg-white text-slate-600 border-slate-200 shadow-[0_1px_2px_rgba(15,23,42,0.04)]'
          }`}
        >
          <Icon className="w-[15px] h-[15px] stroke-[1.9]" />
          {label === 'Messages' && unreadMessages > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-blue-600 text-white text-[9px] font-bold font-mono flex items-center justify-center ring-2 ring-white">
              {unreadMessages}
            </span>
          )}
          {active && (
            <span className="absolute -left-2 w-1 h-1 rounded-full bg-blue-600" />
          )}
        </motion.span>

        <motion.span
          animate={{ opacity: sidebarExpanded ? 1 : 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.14 }}
          className="whitespace-nowrap truncate"
        >
          {label}
        </motion.span>
      </span>

      {sidebarExpanded && shortcut && (
        <kbd className="relative z-10 obsidian-kbd shrink-0">{shortcut}</kbd>
      )}

      {/* Floating tooltip when sidebar rail is collapsed */}
      <AnimatePresence>
        {!sidebarExpanded && hovered && (
          <motion.span
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -6, scale: 0.94 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -4, scale: 0.94 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.14 }}
            className="pointer-events-none absolute left-[62px] z-50 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-900 shadow-lg"
          >
            {label}
          </motion.span>
        )}
      </AnimatePresence>
    </NavLink>
  );
}

export default function BrandShell({ children }) {
  const {
    darkMode,
    setDarkMode,
    student,
    notifications,
    markAllNotificationsRead,
    markNotificationRead,
    setSelectedJobId,
    conversations,
    toasts,
    dismissToast,
    logoutDummy,
    authUser,
    studentDashboard,
    refreshStudentData,
    planId,
    paywallState,
    openUpgradeModal,
    closeUpgradeModal,
  } = useApp();

  const [notifOpen, setNotifOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [sidebarPinned, setSidebarPinned] = useState(true);
  const [compactMode, setCompactMode] = useState(() => {
    try {
      return localStorage.getItem('jr_compact_density') === 'true';
    } catch {
      return false;
    }
  });

  const notifRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();
  const sidebarMouseY = useMotionValue(Infinity);

  const sidebarExpanded = sidebarPinned || sidebarHovered;
  const unreadNotifs = notifications.filter((n) => n.unread).length;
  const unreadMessages = conversations.reduce((acc, c) => acc + (c.unread || 0), 0);

  // Enforce crisp Linear Light mode across the Student Dashboard
  useEffect(() => {
    document.documentElement.classList.remove('dark');
    if (darkMode) setDarkMode(false);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.density = compactMode ? 'compact' : 'comfortable';
    try {
      localStorage.setItem('jr_compact_density', String(compactMode));
    } catch {
      // ignore storage errors
    }
  }, [compactMode]);

  useEffect(() => {
    function handleClickOutside(e) {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Keyboard shortcuts: O, J, R, M, P
  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      const k = e.key.toLowerCase();
      if (k === 'o') navigate('/');
      else if (k === 'j') navigate('/jobs');
      else if (k === 'r') navigate('/resume');
      else if (k === 'm') navigate('/messages');
      else if (k === 'p') navigate('/practice');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  const handleNotificationClick = (notif) => {
    markNotificationRead(notif.id);
    if (notif.jobId) setSelectedJobId(notif.jobId);
    setNotifOpen(false);
    if (notif.route) navigate(notif.route);
  };

  const handleQuickAction = (action) => {
    if (action === 'ats') navigate('/resume');
    else if (action === 'test') navigate('/practice');
    else if (action === 'preferences') navigate('/jobs');
    else if (action === 'upgrade') {
      if (planId === 'pro_400') navigate('/upgrade');
      else openUpgradeModal('upgrade');
    }
  };

  const dockItems = [
    { to: '/', label: 'Overview', icon: Home },
    { to: '/jobs', label: 'Jobs', icon: Briefcase },
    { to: '/resume', label: 'ATS Resume', icon: FileText },
    { to: '/practice', label: 'Practice', icon: Code2 },
    { to: '/messages', label: 'Messages', icon: MessageSquare, badge: unreadMessages },
    { to: '/assistant', label: 'AI Assistant', icon: Bot },
  ];

  const isNavActive = (to) =>
    to === '/' ? location.pathname === '/' : location.pathname.startsWith(to);

  return (
    <div className="min-h-screen flex obsidian-canvas text-slate-900">
      {/* Collapsible Pure White Sidebar (68px -> 240px) */}
      <motion.aside
        onMouseEnter={() => setSidebarHovered(true)}
        onMouseLeave={() => setSidebarHovered(false)}
        animate={{ width: sidebarExpanded ? 240 : 68 }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { type: 'spring', stiffness: 400, damping: 36, mass: 0.75 }
        }
        className="hidden md:flex md:flex-col md:fixed md:inset-y-0 bg-white border-r border-slate-200 z-30 overflow-hidden shadow-[1px_0_3px_rgba(15,23,42,0.02)]"
      >
        <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 text-left cursor-pointer min-w-0 group"
          >
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-xs tracking-tight shrink-0 shadow-xs group-hover:scale-105 transition-transform">
              JR
            </div>
            <motion.div
              animate={{
                opacity: sidebarExpanded ? 1 : 0,
                x: sidebarExpanded ? 0 : -6,
              }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
              className="leading-tight whitespace-nowrap overflow-hidden"
            >
              <div className="font-semibold text-[13.5px] tracking-tight text-slate-900 flex items-center gap-1.5">
                JobReady
                <span className="px-1.5 py-0.2 rounded bg-blue-50 border border-blue-200 text-blue-700 text-[9px] font-mono">
                  AI
                </span>
              </div>
              <div className="text-[11px] text-slate-500">Career Telemetry</div>
            </motion.div>
          </button>

          {sidebarExpanded && (
            <button
              type="button"
              onClick={() => setSidebarPinned((p) => !p)}
              title={sidebarPinned ? 'Unpin sidebar (auto-collapse)' : 'Pin sidebar open'}
              aria-label={sidebarPinned ? 'Unpin sidebar' : 'Pin sidebar'}
              className={`p-1.5 rounded-md border transition-colors cursor-pointer shrink-0 ${
                sidebarPinned
                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                  : 'border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <PanelLeft className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <nav
          aria-label="Primary"
          onMouseMove={(e) => {
            if (!prefersReducedMotion) sidebarMouseY.set(e.clientY);
          }}
          onMouseLeave={() => sidebarMouseY.set(Infinity)}
          className="flex-1 px-2.5 py-3 space-y-1.5 overflow-y-auto overflow-x-visible"
        >
          {NAV_ITEMS.map(({ to, label, icon, shortcut }) => (
            <SidebarDockLink
              key={to}
              to={to}
              label={label}
              icon={icon}
              shortcut={shortcut}
              active={isNavActive(to)}
              unreadMessages={unreadMessages}
              sidebarExpanded={sidebarExpanded}
              mouseY={sidebarMouseY}
              prefersReducedMotion={prefersReducedMotion}
            />
          ))}
        </nav>

        <div className="p-2.5 border-t border-slate-200 space-y-2">
          <button
            type="button"
            onClick={() => navigate('/profile')}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer overflow-hidden"
          >
            <div className="w-7 h-7 rounded-full bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
              {student.initials}
            </div>
            {sidebarExpanded && (
              <div className="text-left leading-tight min-w-0">
                <div className="text-xs font-semibold text-slate-900 truncate">
                  {student.name || 'Student'}
                </div>
                <div className="text-[10.5px] text-slate-500 truncate">
                  {student.targetRole || 'SDE / Frontend Intern'}
                </div>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              logoutDummy();
              navigate('/login');
            }}
            title={!sidebarExpanded ? 'Back to Login' : undefined}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 hover:border-slate-300 transition-colors cursor-pointer overflow-hidden"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {sidebarExpanded && <span className="whitespace-nowrap">Back to Login</span>}
          </button>
        </div>
      </motion.aside>

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col min-w-0 min-h-screen overflow-x-hidden pb-24 md:pb-8 transition-[padding-left] duration-200 ${
          sidebarExpanded ? 'md:pl-[240px]' : 'md:pl-[68px]'
        }`}
      >
        {/* Pure White Sticky Header */}
        <header className="sticky top-0 z-20 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 lg:px-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/')}
              aria-label="Go to Overview"
              className="md:hidden w-7 h-7 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-xs shrink-0 cursor-pointer"
            >
              JR
            </button>
            <div
              role="tablist"
              aria-label="Workspace Views"
              className="hidden sm:inline-flex items-center gap-0.5 p-1 rounded-xl bg-slate-100 border border-slate-200"
            >
              {WORKSPACE_TABS.map((tab) => {
                const active = tab.match(location.pathname);
                return (
                  <button
                    key={tab.to}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => navigate(tab.to)}
                    className={`relative px-2.5 lg:px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="jr-framer-workspace-tab"
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 520, damping: 36 }
                        }
                        className="absolute inset-0 rounded-lg bg-slate-900 shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="flex-1 min-w-0 max-w-[240px] xl:max-w-[280px] h-8 px-2.5 rounded-lg bg-slate-100/80 border border-slate-200 hover:border-slate-300 hover:bg-slate-100 flex items-center justify-between gap-2 text-xs text-slate-700 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="truncate text-slate-500 sm:hidden">Search or jump...</span>
              <span className="truncate text-slate-500 hidden sm:inline">Search jobs, ATS, or jump...</span>
            </span>
            <kbd className="obsidian-kbd shrink-0 hidden sm:inline-flex">⌘K</kbd>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                planId === 'pro_400' ? navigate('/upgrade') : openUpgradeModal('upgrade')
              }
              className="inline-flex items-center gap-1 h-8 px-2.5 sm:px-3 rounded-lg obsidian-btn-primary text-[11px] sm:text-xs cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-blue-300" />
              <span className="hidden xs:inline sm:inline">Upgrade</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/profile')}
              aria-label="Profile"
              className="md:hidden w-8 h-8 rounded-full bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 cursor-pointer"
            >
              {student.initials}
            </button>

            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:border-slate-300 transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifs > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-blue-600 text-white text-[9px] font-bold font-mono flex items-center justify-center">
                    {unreadNotifs}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.97 }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 460, damping: 32 }
                    }
                    className="absolute right-0 mt-2 w-[min(20rem,calc(100vw-1.5rem))] bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden"
                  >
                    <div className="px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900">Notifications</span>
                      {unreadNotifs > 0 && (
                        <button
                          type="button"
                          onClick={markAllNotificationsRead}
                          className="text-[11px] text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCheck className="w-3 h-3" />
                          Mark read
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <div className="p-5 text-center text-xs text-slate-500">All caught up.</div>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => handleNotificationClick(n)}
                            className={`w-full text-left px-3.5 py-2.5 hover:bg-slate-50 transition-colors flex items-start gap-2.5 cursor-pointer ${
                              n.unread ? 'bg-blue-50/60' : ''
                            }`}
                          >
                            <span
                              className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                                n.unread ? 'bg-blue-600' : 'bg-transparent'
                              }`}
                            />
                            <div className="flex-1 min-w-0">
                              <div className="text-xs font-medium text-slate-900 truncate">
                                {n.title}
                              </div>
                              <div className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">
                                {n.detail}
                              </div>
                              <div className="text-[10px] text-slate-500 mt-0.5 font-mono">
                                {n.time}
                              </div>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Mobile Quick Switcher Strip */}
        <div className="sm:hidden bg-white/95 border-b border-slate-200 px-3 py-1.5 flex items-center gap-1 overflow-x-auto no-scrollbar">
          {WORKSPACE_TABS.map((tab) => {
            const active = tab.match(location.pathname);
            return (
              <button
                key={tab.to}
                type="button"
                onClick={() => navigate(tab.to)}
                className={`flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <main className="flex-1 jr-shell-main">
          <PageTransition transitionKey={location.pathname}>
            {children}
          </PageTransition>
        </main>
      </div>

      {/* Mobile-Only Floating DockNav */}
      <DockNav
        className="md:hidden"
        items={dockItems}
        activePath={location.pathname}
        onNavigate={navigate}
        layoutId="jr-ibelick-dock-dot"
      />

      <CommandMenu
        open={commandOpen}
        onOpenChange={setCommandOpen}
        mode="student"
        onNavigate={navigate}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode(!darkMode)}
        compactMode={compactMode}
        onToggleCompactMode={() => setCompactMode((v) => !v)}
        onQuickAction={handleQuickAction}
      />

      <div className="fixed bottom-20 md:bottom-5 right-4 z-50 flex flex-col gap-1.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              role="status"
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.96 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 460, damping: 32 }
              }
              className="pointer-events-auto bg-slate-900 text-white border border-slate-800 rounded-xl shadow-lg px-3.5 py-2.5 flex items-center justify-between gap-2.5"
            >
              <div className="text-xs font-medium">{t.message}</div>
              <div className="flex items-center gap-1.5 shrink-0">
                {t.actionLabel && (
                  <button
                    type="button"
                    onClick={() => {
                      if (t.jobId) setSelectedJobId(t.jobId);
                      if (t.actionRoute) navigate(t.actionRoute);
                      dismissToast(t.id);
                    }}
                    className="px-2 py-0.5 rounded-md bg-white text-slate-900 text-[10px] font-semibold flex items-center gap-1 hover:bg-slate-100 cursor-pointer"
                  >
                    {t.actionLabel}
                    <ArrowRight className="w-2.5 h-2.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  aria-label="Dismiss notification"
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <WelcomeMentorModal
        open={
          authUser?.role === 'student' &&
          Boolean(studentDashboard) &&
          studentDashboard?.aimProfile?.welcomeSeen === false
        }
        studentName={student.name !== 'Student' ? student.name : ''}
        aimRole={studentDashboard?.aimProfile?.aimRole || studentDashboard?.profile?.careerAim || ''}
        onDismiss={async () => {
          try {
            await apiFetch('/api/student/welcome-seen', { method: 'POST', body: '{}' });
            await refreshStudentData();
          } catch {
            // non-blocking
          }
        }}
      />

      <PaywallModal
        open={paywallState?.open}
        reason={paywallState?.reason}
        defaultPlanId={paywallState?.defaultPlanId}
        onClose={closeUpgradeModal}
      />
    </div>
  );
}
