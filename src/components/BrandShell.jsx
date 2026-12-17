import React, { useState, useRef, useEffect } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  Home,
  Briefcase,
  FileText,
  MessageSquare,
  Code2,
  User,
  Bell,
  Sun,
  Moon,
  Presentation,
  X,
  CheckCheck,
  ArrowRight,
  LogOut,
  Crown,
  Bot,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { apiFetch } from '../services/apiClient.js';
import WelcomeMentorModal from './student/WelcomeMentorModal.jsx';
import PaywallModal from './resume/PaywallModal.jsx';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/jobs', label: 'Jobs', icon: Briefcase },
  { to: '/resume', label: 'Resume', icon: FileText },
  { to: '/practice', label: 'Practice', icon: Code2 },
  { to: '/assistant', label: 'AI Assistant', icon: Bot },
  { to: '/messages', label: 'Messages', icon: MessageSquare },
  { to: '/upgrade', label: 'Upgrade', icon: Crown },
  { to: '/profile', label: 'Profile', icon: User },
];

const MOBILE_NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/jobs', label: 'Jobs', icon: Briefcase },
  { to: '/resume', label: 'Resume', icon: FileText },
  { to: '/practice', label: 'Practice', icon: Code2 },
  { to: '/assistant', label: 'Assistant', icon: Bot },
  { to: '/upgrade', label: 'Upgrade', icon: Crown },
];

export default function BrandShell({ children }) {
  const {
    darkMode,
    setDarkMode,
    presenterMode,
    setPresenterMode,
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
    subscription,
    planId,
    paywallState,
    openUpgradeModal,
    closeUpgradeModal,
  } = useApp();

  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  const unreadNotifs = notifications.filter((n) => n.unread).length;
  const unreadMessages = conversations.reduce((acc, c) => acc + (c.unread || 0), 0);

  useEffect(() => {
    function handleClickOutside(e) {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleNotificationClick = (notif) => {
    markNotificationRead(notif.id);
    if (notif.jobId) setSelectedJobId(notif.jobId);
    setNotifOpen(false);
    if (notif.route) navigate(notif.route);
  };

  const handlePresenterToggle = () => {
    const next = !presenterMode;
    setPresenterMode(next);
    if (next && location.pathname !== '/') {
      navigate('/');
    }
  };

  return (
    <div className="min-h-screen flex bg-[#F3F5F8] dark:bg-[#0F1216] text-[#0F172A] dark:text-[#E9ECEF]">
      {/* Desktop Slim Left Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-56 md:fixed md:inset-y-0 bg-white/95 dark:bg-[#1B1F23]/95 backdrop-blur-sm border-r border-[#E2E8F0] dark:border-[#2D3238] z-30">
        {/* Logo */}
        <div className="h-14 px-4 flex items-center gap-2.5 border-b border-[#E2E8F0] dark:border-[#2D3238]">
          <div className="w-8 h-8 rounded-[8px] bg-gradient-to-br from-[#0A66C2] to-[#004182] flex items-center justify-center text-white font-bold text-sm tracking-tight shadow-xs">
            JR
          </div>
          <div className="leading-tight">
            <div className="font-semibold text-[15px] tracking-tight text-[#191919] dark:text-[#E9ECEF]">
              JobReady
            </div>
            <div className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
              SkillFlow Learning
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Primary">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `relative flex items-center justify-between px-3 py-2.5 rounded-[8px] text-sm font-medium transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A66C2] ${
                  isActive
                    ? 'bg-[#0A66C2]/10 text-[#0A66C2] dark:bg-[#378FE9]/15 dark:text-[#378FE9] shadow-[inset_3px_0_0_#0A66C2]'
                    : 'text-[#65676B] dark:text-[#9AA0A6] hover:bg-[#F3F5F8] dark:hover:bg-[#252A30] hover:text-[#0F172A] dark:hover:text-[#E9ECEF] hover:translate-x-0.5'
                }`
              }
            >
              <span className="flex items-center gap-3">
                <Icon className="w-[18px] h-[18px] stroke-[1.8]" />
                <span>{label}</span>
              </span>
              {label === 'Messages' && unreadMessages > 0 && (
                <span className="px-1.5 py-0.5 text-[11px] font-semibold rounded-full bg-[#0A66C2] text-white">
                  {unreadMessages}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Bottom-left Presenter mode toggle & Sign out */}
        <div className="p-3 border-t border-[#E0DFDC] dark:border-[#2D3238] space-y-2">
          <button
            type="button"
            onClick={handlePresenterToggle}
            aria-pressed={presenterMode}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-[8px] border text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A66C2] ${
              presenterMode
                ? 'border-[#0A66C2] bg-[#0A66C2]/10 text-[#0A66C2] dark:border-[#378FE9] dark:text-[#378FE9]'
                : 'border-[#E0DFDC] dark:border-[#2D3238] text-[#65676B] dark:text-[#9AA0A6] hover:bg-[#F4F2EE] dark:hover:bg-[#252A30]'
            }`}
          >
            <span className="flex items-center gap-2">
              <Presentation className="w-4 h-4" />
              <span>Presenter mode</span>
            </span>
            <span
              className={`w-7 h-4 rounded-full p-0.5 transition-colors flex items-center ${
                presenterMode ? 'bg-[#0A66C2] justify-end' : 'bg-[#D0CFCB] dark:bg-[#3D434A] justify-start'
              }`}
            >
              <span className="w-3 h-3 rounded-full bg-white" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              logoutDummy();
              navigate('/login');
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-medium text-[#65676B] dark:text-[#9AA0A6] hover:bg-[#F4F2EE] dark:hover:bg-[#252A30] hover:text-[#0F172A] dark:hover:text-[#E9ECEF] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <LogOut className="w-4 h-4" />
              <span>Sign out</span>
            </span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-56 flex flex-col min-h-screen pb-16 md:pb-0">
        {/* Top Header */}
        <header className="sticky top-0 z-20 h-14 bg-white/90 dark:bg-[#1B1F23]/90 backdrop-blur-md border-b border-[#E2E8F0] dark:border-[#2D3238] px-4 lg:px-6 flex items-center justify-between">
          {/* Mobile Brand */}
          <div className="flex items-center gap-2 md:hidden">
            <div className="w-7 h-7 rounded-[8px] bg-[#0A66C2] flex items-center justify-center text-white font-bold text-xs">
              JR
            </div>
            <span className="font-semibold text-sm">JobReady</span>
          </div>

          {/* Desktop Breadcrumb / Context */}
          <div className="hidden md:flex items-center gap-2 text-xs text-[#65676B] dark:text-[#9AA0A6]">
            <span className="px-2.5 py-1 rounded-full bg-[#F4F2EE] dark:bg-[#252A30] font-medium text-[#191919] dark:text-[#E9ECEF]">
              Day {student.programDay} of {student.programTotalDays}
            </span>
            <span>
              {student.targetRole ? `Target role: ${student.targetRole}` : 'Target role: Not set'}
            </span>
          </div>

          {/* Top-right Controls */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Plan / Upgrade quick pill */}
            <button
              type="button"
              onClick={() => (planId === 'pro_400' ? navigate('/upgrade') : openUpgradeModal('upgrade'))}
              className={`px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                planId === 'pro_400'
                  ? 'bg-[#057642]/12 text-[#057642] border border-[#057642]/30'
                  : 'bg-gradient-to-r from-[#0A66C2] to-[#004182] text-white shadow-xs hover:opacity-95'
              }`}
            >
              <Crown className="w-3.5 h-3.5 text-amber-300" />
              <span>
                {planId === 'free'
                  ? 'Upgrade Plan'
                  : `${subscription?.planName || 'Plan'} (₹${subscription?.priceInr || 0})`}
              </span>
            </button>

            {/* Mobile Presenter mode quick pill */}
            <button
              type="button"
              onClick={handlePresenterToggle}
              className={`md:hidden px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                presenterMode
                  ? 'border-[#0A66C2] bg-[#0A66C2]/10 text-[#0A66C2]'
                  : 'border-[#E0DFDC] dark:border-[#2D3238] text-[#65676B] dark:text-[#9AA0A6]'
              }`}
            >
              Presenter
            </button>

            {/* Dark mode toggle */}
            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-full text-[#65676B] dark:text-[#9AA0A6] hover:bg-[#F4F2EE] dark:hover:bg-[#252A30] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A66C2]"
            >
              {darkMode ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>

            {/* Notification Bell */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative p-2 rounded-full text-[#65676B] dark:text-[#9AA0A6] hover:bg-[#F4F2EE] dark:hover:bg-[#252A30] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A66C2]"
              >
                <Bell className="w-[18px] h-[18px]" />
                {unreadNotifs > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#B24020] text-white text-[10px] font-semibold flex items-center justify-center">
                    {unreadNotifs}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] shadow-xl z-50 overflow-hidden animate-modal-in">
                  <div className="px-4 py-3 border-b border-[#E0DFDC] dark:border-[#2D3238] flex items-center justify-between">
                    <span className="text-sm font-semibold">Notifications</span>
                    {unreadNotifs > 0 && (
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-xs text-[#0A66C2] dark:text-[#378FE9] hover:underline flex items-center gap-1"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[#E0DFDC] dark:divide-[#2D3238]">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[#65676B] dark:text-[#9AA0A6]">
                        No notifications yet.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleNotificationClick(n)}
                          className={`w-full text-left px-4 py-3 hover:bg-[#F4F2EE] dark:hover:bg-[#252A30] transition-colors flex items-start gap-3 ${
                            n.unread ? 'bg-[#0A66C2]/[0.04] dark:bg-[#378FE9]/[0.06]' : ''
                          }`}
                        >
                          <span
                            className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                              n.unread ? 'bg-[#0A66C2]' : 'bg-transparent'
                            }`}
                          />
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-medium text-[#191919] dark:text-[#E9ECEF] truncate">
                              {n.title}
                            </div>
                            <div className="text-xs text-[#65676B] dark:text-[#9AA0A6] mt-0.5 line-clamp-2">
                              {n.detail}
                            </div>
                            <div className="text-[11px] text-[#65676B] dark:text-[#9AA0A6] mt-1">
                              {n.time}
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Student Avatar */}
            <button
              type="button"
              onClick={() => navigate('/profile')}
              className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-full hover:bg-[#F4F2EE] dark:hover:bg-[#252A30] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A66C2]"
            >
              <div className="w-8 h-8 rounded-full bg-[#0A66C2] text-white text-xs font-semibold flex items-center justify-center">
                {student.initials}
              </div>
              <div className="hidden sm:block text-left leading-tight">
                <div className="text-xs font-semibold">{student.name}</div>
                <div className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                  {student.headline}
                </div>
              </div>
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main key={location.pathname} className="flex-1 animate-page-enter">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white dark:bg-[#1B1F23] border-t border-[#E0DFDC] dark:border-[#2D3238] grid grid-cols-6 h-14"
      >
        {MOBILE_NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                isActive
                  ? 'text-[#0A66C2] dark:text-[#378FE9]'
                  : 'text-[#65676B] dark:text-[#9AA0A6]'
              }`
            }
          >
            <Icon className="w-[18px] h-[18px]" />
            <span>{label}</span>
            {label === 'Messages' && unreadMessages > 0 && (
              <span className="absolute top-1.5 right-3 w-2 h-2 rounded-full bg-[#0A66C2]" />
            )}
          </NavLink>
        ))}
      </nav>

      {/* Toasts */}
      <div className="fixed bottom-16 md:bottom-5 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className="pointer-events-auto bg-[#0F172A] dark:bg-[#252A30] text-white border border-[#334155] rounded-[10px] shadow-lg px-4 py-3 flex items-center justify-between gap-3 animate-fade-slide"
          >
            <div className="text-xs font-medium">{t.message}</div>
            <div className="flex items-center gap-2 shrink-0">
              {t.actionLabel && (
                <button
                  type="button"
                  onClick={() => {
                    if (t.jobId) setSelectedJobId(t.jobId);
                    if (t.actionRoute) navigate(t.actionRoute);
                    dismissToast(t.id);
                  }}
                  className="px-2.5 py-1 rounded-full bg-[#0A66C2] text-white text-[11px] font-semibold flex items-center gap-1 hover:bg-[#004182]"
                >
                  {t.actionLabel}
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss notification"
                className="text-white/70 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* One-time AI Mentor Welcome Popup on first dashboard visit */}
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

      {/* Global 3-Plan Upgrade Modal */}
      <PaywallModal
        open={paywallState?.open}
        reason={paywallState?.reason}
        defaultPlanId={paywallState?.defaultPlanId}
        onClose={closeUpgradeModal}
      />
    </div>
  );
}
