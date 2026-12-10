import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch, getInitials } from '../lib/api';
import { AcadPulseLogo } from './Logo';
import {
  BellIcon,
  CloseIcon,
  LogoutIcon,
  MenuIcon,
  SearchIcon,
} from './Icons';

interface SearchResults {
  students: Array<{ id: string; full_name: string; roll_number: string; section_name: string; department_code: string }>;
  faculty: Array<{ id: string; full_name: string; faculty_code: string; department_code: string }>;
  subjects: Array<{ id: string; code: string; name: string; course_code: string }>;
  courses: Array<{ id: string; code: string; name: string }>;
  departments: Array<{ id: string; code: string; name: string }>;
}

interface NotificationItem {
  id: string;
  category: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  is_read: number;
  created_at: string;
}

export const AppShell: React.FC = () => {
  const { user, currentSession, logout } = useAuth();
  const navigate = useNavigate();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);

  const moreRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (moreRef.current && !moreRef.current.contains(target)) setMoreOpen(false);
      if (searchRef.current && !searchRef.current.contains(target)) setSearchOpen(false);
      if (notifRef.current && !notifRef.current.contains(target)) setNotifOpen(false);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpen(false);
        setSearchOpen(false);
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadNotifs = async () => {
      try {
        const res = await apiFetch<{ items: NotificationItem[]; unreadCount: number }>('/api/notifications');
        if (active) {
          setNotifications(res.items);
          setUnreadCount(res.unreadCount);
        }
      } catch {
        // ignore
      }
    };
    loadNotifs();
    const timer = setInterval(loadNotifs, 45000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<SearchResults>(`/api/search?q=${encodeURIComponent(trimmed)}`);
        setSearchResults(res);
        setSearchOpen(true);
      } catch {
        // ignore
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const markNotifRead = async (id: string) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
  };

  // Primary sticky top navbar pill tabs
  const primaryTabs =
    user?.role === 'student'
      ? [
          { to: '/dashboard', label: 'Overview' },
          { to: '/my-attendance', label: 'Attendance' },
          { to: '/my-performance', label: 'Performance' },
          { to: '/calendar', label: 'Calendar' },
          { to: '/reports', label: 'Reports' },
        ]
      : [
          { to: '/dashboard', label: 'Overview' },
          { to: '/students', label: 'Students' },
          { to: '/attendance', label: 'Attendance' },
          { to: '/analytics', label: 'Analytics' },
          { to: '/academics', label: 'Marks' },
        ];

  const secondaryLinks =
    user?.role === 'admin'
      ? [
          { to: '/faculty', label: 'Faculty Directory' },
          { to: '/structure', label: 'Classes & Subjects' },
          { to: '/reports', label: 'Reports Center' },
          { to: '/notifications', label: 'Notifications' },
          { to: '/settings', label: 'Policies & Audit' },
        ]
      : user?.role === 'teacher'
      ? [
          { to: '/faculty', label: 'Faculty Directory' },
          { to: '/reports', label: 'Reports Center' },
          { to: '/notifications', label: 'Notifications' },
        ]
      : [{ to: '/notifications', label: 'Notifications' }];

  const allMobileLinks = [...primaryTabs, ...secondaryLinks];

  const hasAnySearchResults =
    searchResults &&
    (searchResults.students.length > 0 ||
      searchResults.faculty.length > 0 ||
      searchResults.subjects.length > 0 ||
      searchResults.courses.length > 0 ||
      searchResults.departments.length > 0);

  return (
    <div className="min-h-screen flex flex-col bg-[#0F1115] text-[#F3F4F6]">
      {/* Sticky Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-[#171A21] border-b border-[#262B36]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Left: Brand Logo + Pill Tabs */}
          <div className="flex items-center gap-6 min-w-0">
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen((o) => !o)}
                aria-label="Toggle navigation menu"
                className="lg:hidden p-2 text-[#9CA3AF] hover:text-[#F3F4F6] border border-[#262B36] bg-[#0F1115] rounded-[8px]"
              >
                {mobileNavOpen ? <CloseIcon /> : <MenuIcon className="w-4 h-4" />}
              </button>
              <Link to="/dashboard" className="shrink-0">
                <AcadPulseLogo />
              </Link>
            </div>

            <nav className="hidden lg:flex items-center gap-1 bg-[#0F1115] p-1 rounded-full border border-[#262B36]" aria-label="Primary">
              {primaryTabs.map((tab) => (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  className={({ isActive }) =>
                    `px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#10B981] text-[#0F1115] font-semibold'
                        : 'text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#171A21]'
                    }`
                  }
                >
                  {tab.label}
                </NavLink>
              ))}

              {/* Secondary Workspace Menu */}
              <div className="relative" ref={moreRef}>
                <button
                  type="button"
                  onClick={() => setMoreOpen((o) => !o)}
                  className="px-3 py-1.5 text-xs font-medium rounded-full text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#171A21]"
                >
                  Workspace ▾
                </button>
                {moreOpen && (
                  <div
                    onMouseLeave={() => setMoreOpen(false)}
                    className="absolute left-0 mt-2 w-52 acad-card p-1.5 z-50"
                  >
                    {secondaryLinks.map((link) => (
                      <NavLink
                        key={link.to}
                        to={link.to}
                        onClick={() => setMoreOpen(false)}
                        className={({ isActive }) =>
                          `block px-3 py-2 text-xs rounded-[6px] ${
                            isActive
                              ? 'bg-[#10B981]/15 text-[#34D399] font-medium'
                              : 'text-[#9CA3AF] hover:bg-[#1D212A] hover:text-[#F3F4F6]'
                          }`
                        }
                      >
                        {link.label}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            </nav>
          </div>

          {/* Right: Search, Session Pill, Notifications, Profile */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Search Bar */}
            <div className="relative hidden md:block w-56 xl:w-64" ref={searchRef}>
              <label htmlFor="global-search" className="sr-only">
                Search students, faculty, subjects
              </label>
              <div className="flex items-center border border-[#262B36] bg-[#0F1115] rounded-full px-3 py-1.5 focus-within:border-[#10B981]">
                <SearchIcon className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
                <input
                  id="global-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => searchResults && setSearchOpen(true)}
                  placeholder={user?.role === 'student' ? 'Search subjects...' : 'Search students, roll, faculty...'}
                  className="w-full bg-transparent text-xs text-[#F3F4F6] placeholder:text-[#6B7280] pl-2 focus:outline-none"
                />
              </div>

              {searchOpen && searchQuery.trim().length >= 2 && (
                <div className="absolute right-0 mt-2 w-80 acad-card z-50 max-h-80 overflow-y-auto p-2 text-xs">
                  <div className="flex items-center justify-between px-2 py-1 border-b border-[#262B36] text-[#9CA3AF]">
                    <span>Results</span>
                    <button type="button" onClick={() => setSearchOpen(false)} className="text-[#10B981] hover:underline">
                      Close
                    </button>
                  </div>
                  {!hasAnySearchResults && (
                    <div className="px-2 py-4 text-center text-[#9CA3AF]">No matching records found.</div>
                  )}
                  {searchResults && searchResults.students.length > 0 && (
                    <div className="mt-1">
                      <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                        Students
                      </div>
                      {searchResults.students.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            setSearchQuery('');
                            navigate(`/students/${st.id}`);
                          }}
                          className="w-full text-left px-2 py-1.5 hover:bg-[#1D212A] rounded-[6px] flex items-center justify-between"
                        >
                          <span className="font-medium text-[#F3F4F6]">{st.full_name}</span>
                          <span className="font-mono-num text-[#10B981]">{st.roll_number}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults && searchResults.faculty.length > 0 && (
                    <div className="mt-1">
                      <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                        Faculty
                      </div>
                      {searchResults.faculty.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            setSearchQuery('');
                            navigate(`/faculty/${f.id}`);
                          }}
                          className="w-full text-left px-2 py-1.5 hover:bg-[#1D212A] rounded-[6px] flex items-center justify-between"
                        >
                          <span className="font-medium text-[#F3F4F6]">{f.full_name}</span>
                          <span className="font-mono-num text-[#9CA3AF]">{f.faculty_code}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults && searchResults.subjects.length > 0 && (
                    <div className="mt-1">
                      <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                        Subjects
                      </div>
                      {searchResults.subjects.map((sb) => (
                        <button
                          key={sb.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            setSearchQuery('');
                            navigate(user?.role === 'student' ? '/my-performance' : '/structure');
                          }}
                          className="w-full text-left px-2 py-1.5 hover:bg-[#1D212A] rounded-[6px] flex items-center justify-between"
                        >
                          <span className="font-medium text-[#F3F4F6]">{sb.name}</span>
                          <span className="font-mono-num text-[#9CA3AF]">{sb.code}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <span className="hidden xl:inline-flex px-2.5 py-1 text-[11px] font-mono-num bg-[#0F1115] border border-[#262B36] text-[#9CA3AF] rounded-full">
              {currentSession?.name || '2026-27'}
            </span>

            {/* Notification Popover */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative p-2 border border-[#262B36] bg-[#0F1115] hover:bg-[#1D212A] rounded-full text-[#F3F4F6]"
              >
                <BellIcon className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-[#F43F5E] text-[#F3F4F6] text-[10px] font-mono-num font-bold rounded-full flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 acad-card z-50">
                  <div className="px-4 py-2.5 border-b border-[#262B36] flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#F3F4F6]">
                      Alerts ({unreadCount} unread)
                    </span>
                    <Link
                      to="/notifications"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-[#10B981] hover:underline"
                    >
                      View all
                    </Link>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[#262B36]">
                    {notifications.slice(0, 6).map((n) => (
                      <div key={n.id} className={`px-4 py-3 text-xs ${n.is_read === 0 ? 'bg-[#1D212A]/60' : ''}`}>
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-[#F3F4F6]">{n.title}</span>
                          {n.is_read === 0 && (
                            <button
                              type="button"
                              onClick={() => markNotifRead(n.id)}
                              className="text-[11px] text-[#10B981] hover:underline shrink-0"
                            >
                              Mark read
                            </button>
                          )}
                        </div>
                        <p className="text-[#9CA3AF] mt-1 leading-relaxed">{n.message}</p>
                      </div>
                    ))}
                    {notifications.length === 0 && (
                      <div className="px-4 py-6 text-center text-xs text-[#9CA3AF]">No alerts.</div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Chip & Logout */}
            <div className="flex items-center gap-2 pl-2 border-l border-[#262B36]">
              <div className="w-8 h-8 rounded-full bg-[#10B981]/15 border border-[#10B981]/40 text-[#34D399] flex items-center justify-center text-xs font-mono-num font-bold">
                {getInitials(user?.fullName || 'AP')}
              </div>
              <div className="hidden sm:block leading-tight">
                <div className="text-xs font-semibold text-[#F3F4F6] max-w-[120px] truncate">{user?.fullName}</div>
                <div className="text-[10px] uppercase tracking-wider text-[#9CA3AF]">
                  {user?.role === 'teacher' ? 'Faculty' : user?.role}
                </div>
              </div>
              <button
                type="button"
                onClick={logout}
                title="Sign out"
                aria-label="Sign out"
                className="p-1.5 border border-[#262B36] bg-[#0F1115] text-[#9CA3AF] hover:text-[#F43F5E] hover:border-[#F43F5E]/40 rounded-full"
              >
                <LogoutIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Pill Nav Drawer */}
        {mobileNavOpen && (
          <div className="lg:hidden border-t border-[#262B36] bg-[#171A21] px-4 py-3 flex flex-wrap gap-2">
            {allMobileLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileNavOpen(false)}
                className={({ isActive }) =>
                  `px-3 py-1.5 text-xs font-medium rounded-full border ${
                    isActive
                      ? 'bg-[#10B981] text-[#0F1115] border-[#10B981] font-semibold'
                      : 'bg-[#0F1115] text-[#9CA3AF] border-[#262B36]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>
        )}
      </header>

      <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
        <Outlet />
      </main>
    </div>
  );
};
