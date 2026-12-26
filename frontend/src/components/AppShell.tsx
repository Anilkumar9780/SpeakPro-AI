"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  BookOpen,
  Briefcase,
  CalendarCheck,
  ChevronDown,
  Compass,
  Flame,
  History,
  LayoutDashboard,
  Menu,
  LogOut,
  MessageSquare,
  Mic,
  Moon,
  Settings,
  Shield,
  Sparkles,
  Sun,
  User,
  Video,
  Volume2,
  X,
} from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { apiFetch } from "@/lib/api";
import { Account, logout } from "@/components/AccountForm";
import { BrandLogo } from "@/components/BrandLogo";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/voice", label: "AI Voice Coach", icon: Mic },
  { href: "/ai-interview", label: "AI Interview", icon: Video },
  { href: "/daily-practice", label: "Daily Practice", icon: CalendarCheck },
  { href: "/conversation", label: "Conversation", icon: MessageSquare },
  { href: "/interview", label: "Interview Prep", icon: Briefcase },
  { href: "/pronunciation", label: "Pronunciation", icon: Volume2 },
  { href: "/grammar", label: "Grammar", icon: Sparkles },
  { href: "/vocabulary", label: "Vocabulary", icon: BookOpen },
  { href: "/challenges", label: "Challenges", icon: Flame },
  { href: "/roadmap", label: "Learning Roadmap", icon: Compass },
  { href: "/mistakes", label: "Mistake History", icon: History },
  { href: "/reports", label: "Progress Reports", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

const PUBLIC_ROUTES = new Set([
  "/",
  "/features",
  "/pricing",
  "/about",
  "/contact",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/auth/callback",
  "/privacy",
  "/terms",
]);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [account, setAccount] = useState<Account>();
  const [authorizedPath, setAuthorizedPath] = useState("");
  const [authError, setAuthError] = useState("");
  useEffect(() => {
    if (PUBLIC_ROUTES.has(pathname)) return;
    let active = true;
    setAuthError("");
    apiFetch<Account>("/api/v1/auth/me").then(user => {
      if (active) {
        setAccount(user);
        setAuthorizedPath(pathname);
      }
    }).catch(error => {
      if (!active) return;
      if (error.status === 401) {
        location.replace("/login?next=" + encodeURIComponent(location.pathname + location.search));
      } else setAuthError(error.message);
    });
    return () => { active = false; };
  }, [pathname]);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const { theme, toggleTheme, loadBootstrap } = useAppStore();

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAccountMenuOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    if (authorizedPath === pathname) {
      loadBootstrap();
    }
  }, [loadBootstrap, pathname, theme, authorizedPath]);

  if (PUBLIC_ROUTES.has(pathname)) {
    return (
      <div className="h-screen w-screen overflow-y-auto overflow-x-hidden scroll-smooth bg-[#F6F5FF] text-[#0B1026]">
        {children}
      </div>
    );
  }

  if (authorizedPath !== pathname || !account) {
    return <main className="p-8" role="status">{authError || "Checking your session..."}</main>;
  }

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.href === "/dashboard"
        ? pathname === "/dashboard"
        : pathname === item.href || pathname.startsWith(item.href + "/")
    ) ?? NAV_ITEMS[0];

  // Hide sidebar and normal navigation during active fullscreen AI Interview room
  if (pathname.startsWith("/ai-interview/session/")) {
    return (
      <div className="h-screen w-screen overflow-hidden bg-animated-navy text-foreground">
        {children}
      </div>
    );
  }

  const isDashboard = pathname === "/dashboard";
  const isVoice = pathname === "/voice";

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-background text-foreground relative">
      {/* Subtle page-specific ambient background imagery */}
      {isDashboard && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 opacity-0 dark:opacity-100 transition-opacity duration-500"
        >
          <div
            className="absolute inset-0 bg-cover bg-center bg-no-repeat scale-[1.02]"
            style={{ backgroundImage: "url('/flexspeak-ai-dashboard-background.png')" }}
          />
          <div className="absolute inset-0 bg-gradient-to-br from-[#06091A]/90 via-[#090E28]/80 to-[#120C32]/85" />
        </div>
      )}

      {isVoice && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 opacity-0 dark:opacity-100 transition-opacity duration-500"
        >
          <div
            className="absolute inset-0 bg-cover bg-center bg-no-repeat"
            style={{ backgroundImage: "url('/flexspeak-ai-voice-background.png')" }}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#06091A]/85 via-[#070B22]/75 to-[#06091A]/90" />
        </div>
      )}

      {/* Fixed Desktop Sidebar (collapsible via hamburger button) */}
      <aside
        className={`relative z-20 hidden lg:flex lg:flex-col h-screen shrink-0 border-r border-border bg-white/85 dark:bg-[#080C22]/85 backdrop-blur-xl transition-all duration-200 ${sidebarCollapsed ? "lg:w-[72px]" : "lg:w-64"
          }`}
      >
        <div
          className={`h-16 shrink-0 flex items-center border-b border-border ${sidebarCollapsed ? "justify-center px-2" : "px-4"
            }`}
        >
          <Link
            href="/"
            className="flex items-center px-1 py-1 transition-transform hover:scale-[1.02]"
            title="SpeakPro AI Home"
          >
            {sidebarCollapsed ? (
              <svg viewBox="0 0 64 64" fill="none" className="h-7 w-7 shrink-0" aria-label="SpeakPro AI">
                <defs>
                  <linearGradient id="spCompactWave" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#9333EA" />
                    <stop offset="50%" stopColor="#6C3BFF" />
                    <stop offset="100%" stopColor="#4318FF" />
                  </linearGradient>
                </defs>
                <rect x="4" y="25" width="8" height="14" rx="4" fill="url(#spCompactWave)" />
                <rect x="16" y="15" width="8" height="34" rx="4" fill="url(#spCompactWave)" />
                <rect x="28" y="4" width="8" height="56" rx="4" fill="url(#spCompactWave)" />
                <rect x="40" y="15" width="8" height="34" rx="4" fill="url(#spCompactWave)" />
                <rect x="52" y="25" width="8" height="14" rx="4" fill="url(#spCompactWave)" />
              </svg>
            ) : (
              <BrandLogo size="md" />
            )}
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/dashboard"
                ? pathname === "/dashboard"
                : pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                title={sidebarCollapsed ? item.label : undefined}
                className={`group relative flex items-center rounded-xl text-sm font-medium transition-all duration-200 ${sidebarCollapsed ? "justify-center px-2 py-2.5" : "gap-3 px-3 py-2.5"
                  } ${active
                    ? "bg-gradient-to-r from-[#6C3BFF]/25 to-[#8B5CF6]/15 text-[#6C3BFF] dark:text-white border border-[#8B5CF6]/45 shadow-[0_0_20px_-8px_rgba(124,58,237,0.7)]"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/70 border border-transparent"
                  }`}
              >
                {active && (
                  <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-gradient-to-b from-[#8B5CF6] to-[#29E6B2]" />
                )}
                <Icon
                  className={`h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110 ${active ? "text-[#6C3BFF] dark:text-[#29E6B2]" : ""
                    }`}
                />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Main Column: Fixed Top Header + Scrollable Page Content */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {/* Fixed Header (Desktop + Mobile) */}
        <header className="h-16 shrink-0 px-4 md:px-6 border-b border-border bg-white/80 dark:bg-[#080C22]/75 backdrop-blur-xl flex items-center justify-between gap-4 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="hidden lg:inline-flex p-2 rounded-xl border border-border bg-muted/40 hover:bg-muted text-foreground transition-colors"
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              <Menu className="h-4 w-4" />
            </button>
            <Link
              href="/"
              className="lg:hidden flex items-center"
            >
              <BrandLogo size="sm" />
            </Link>
            <div className="hidden lg:flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 rounded-lg bg-[#6C3BFF]/15 border border-[#8B5CF6]/30 flex items-center justify-center">
                <currentNav.icon className="h-4 w-4 text-[#6C3BFF] dark:text-[#A78BFA] shrink-0" />
              </div>
              <span className="font-semibold text-sm tracking-tight truncate">{currentNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/voice"
              className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold glow-btn-purple"
            >
              <Mic className="h-3.5 w-3.5" /> Start Call
            </Link>
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl border border-border bg-muted/40 hover:bg-muted transition-colors"
              aria-label="Toggle theme"
              title={theme === "dark" ? "Switch to Light" : "Switch to Dark"}
            >
              {theme === "dark" ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4 text-indigo-600" />}
            </button>

            {/* Account Dropdown */}
            <div className="relative" ref={accountMenuRef}>
              <button
                type="button"
                onClick={() => setAccountMenuOpen((o) => !o)}
                aria-expanded={accountMenuOpen}
                aria-haspopup="menu"
                className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full border border-border bg-muted/40 hover:bg-muted transition-colors"
              >
                {account.profile_image ? (
                  <img
                    src={account.profile_image}
                    alt={account.full_name}
                    referrerPolicy="no-referrer"
                    className="h-7 w-7 rounded-full object-cover border border-[#8B5CF6]/40"
                  />
                ) : (
                  <span className="h-7 w-7 rounded-full bg-gradient-to-br from-[#6C3BFF] to-[#8B5CF6] text-white text-xs font-bold flex items-center justify-center">
                    {(account.full_name || account.email || "U").slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="hidden sm:inline text-xs font-semibold max-w-[130px] truncate">
                  {account.full_name}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-muted-foreground transition-transform duration-150 ${accountMenuOpen ? "rotate-180" : ""
                    }`}
                />
              </button>

              <AnimatePresence>
                {accountMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.98 }}
                    transition={{ duration: 0.14 }}
                    role="menu"
                    className="absolute right-0 mt-2 w-60 rounded-2xl border border-border bg-white/95 dark:bg-[#0D1330]/95 backdrop-blur-xl shadow-2xl p-1.5 z-50"
                  >
                    <div className="px-3 py-2.5 border-b border-border/80 mb-1">
                      <div className="text-sm font-bold truncate">{account.full_name}</div>
                      <div className="text-xs text-muted-foreground truncate">{account.email}</div>
                    </div>

                    <Link
                      href="/profile"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-muted transition-colors"
                    >
                      <User className="h-3.5 w-3.5 text-[#8B5CF6]" /> Profile
                    </Link>
                    <Link
                      href="/settings/security"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-muted transition-colors"
                    >
                      <Shield className="h-3.5 w-3.5 text-[#8B5CF6]" /> Account Security
                    </Link>
                    <Link
                      href="/settings"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-muted transition-colors"
                    >
                      <Settings className="h-3.5 w-3.5 text-[#8B5CF6]" /> Settings
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        toggleTheme();
                        setAccountMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-muted transition-colors text-left"
                    >
                      {theme === "dark" ? (
                        <Sun className="h-3.5 w-3.5 text-amber-300" />
                      ) : (
                        <Moon className="h-3.5 w-3.5 text-indigo-600" />
                      )}
                      {theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
                    </button>

                    <div className="my-1 border-t border-border/80" />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        logout().catch(() => { });
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-500 hover:bg-rose-500/10 transition-colors text-left"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Log out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="lg:hidden p-2 rounded-xl border border-border bg-muted/40 hover:bg-muted transition-colors"
              aria-label="Menu"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="lg:hidden shrink-0 border-b border-border bg-white/95 dark:bg-[#0B1026]/95 backdrop-blur-xl px-4 py-3 overflow-hidden"
            >
              <div className="grid grid-cols-2 gap-1.5 max-h-64 overflow-y-auto">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/dashboard"
                      ? pathname === "/dashboard"
                      : pathname === item.href || pathname.startsWith(item.href + "/");
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-colors ${active
                        ? "bg-[#6C3BFF]/20 text-[#6C3BFF] dark:text-white border border-[#8B5CF6]/40"
                        : "text-muted-foreground hover:bg-muted"
                        }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Only the Page Content Scrolls */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden">
          <div className="p-3 sm:p-3 lg:p-3  w-full">{children}</div>
        </main>
      </div>
    </div>
  );
}
