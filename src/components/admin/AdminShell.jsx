import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  CreditCard,
  Briefcase,
  Megaphone,
  Settings,
  LogOut,
  ShieldCheck,
  Sun,
  Moon,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';

const ADMIN_NAV = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/students', label: 'Students', icon: Users },
  { to: '/admin/onboarding', label: 'Onboarding', icon: CreditCard },
  { to: '/admin/jobs', label: 'Jobs', icon: Briefcase },
  { to: '/admin/announcements', label: 'Announcements', icon: Megaphone },
  { to: '/admin/admins', label: 'Admins', icon: Settings },
];

export default function AdminShell({ children }) {
  const { authUser, logout, darkMode, setDarkMode } = useApp();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await logout();
    navigate('/admin/login', { replace: true });
  };

  return (
    <div className="min-h-screen flex bg-[#F3F5F8] dark:bg-[#0F1216] text-[#0F172A] dark:text-[#E9ECEF]">
      <aside className="hidden md:flex md:flex-col md:w-56 md:fixed md:inset-y-0 bg-white dark:bg-[#1B1F23] border-r border-[#E2E8F0] dark:border-[#2D3238] z-30">
        <div className="h-14 px-4 flex items-center gap-2.5 border-b border-[#E2E8F0] dark:border-[#2D3238]">
          <div className="w-8 h-8 rounded-[8px] bg-[#191919] dark:bg-[#0A66C2] flex items-center justify-center text-white">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="leading-tight">
            <div className="font-semibold text-sm">JobReady Admin</div>
            <div className="text-[10px] uppercase tracking-wider text-[#0A66C2] font-bold">
              {authUser?.role === 'super_admin' ? 'Super Admin' : 'Admin'}
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {ADMIN_NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-[8px] text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#378FE9]'
                    : 'text-[#65676B] dark:text-[#9AA0A6] hover:bg-[#F3F5F8] dark:hover:bg-[#252A30]'
                }`
              }
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-[#E2E8F0] dark:border-[#2D3238] space-y-2">
          <div className="px-2 text-[11px] text-[#65676B] dark:text-[#9AA0A6] truncate">
            {authUser?.email}
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-medium hover:bg-[#F3F5F8] dark:hover:bg-[#252A30] cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 md:pl-56 flex flex-col min-h-screen pb-16 md:pb-0">
        <header className="sticky top-0 z-20 h-14 bg-white/95 dark:bg-[#1B1F23]/95 backdrop-blur-md border-b border-[#E2E8F0] dark:border-[#2D3238] px-4 lg:px-6 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">Placement Control Center</span>
            <span className="px-2 py-0.5 rounded-full bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#378FE9] text-[10px] font-bold">
              {authUser?.role}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 rounded-full hover:bg-[#F3F5F8] dark:hover:bg-[#252A30] cursor-pointer"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="md:hidden px-2.5 py-1 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-medium"
            >
              Sign out
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-6xl w-full mx-auto">{children}</main>
      </div>

      {/* Mobile bottom bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white dark:bg-[#1B1F23] border-t border-[#E2E8F0] dark:border-[#2D3238] grid grid-cols-6 h-14">
        {ADMIN_NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                isActive ? 'text-[#0A66C2]' : 'text-[#65676B] dark:text-[#9AA0A6]'
              }`
            }
          >
            <Icon className="w-4 h-4" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
