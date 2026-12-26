"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  Briefcase,
  CalendarCheck,
  Compass,
  Flame,
  History,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Mic,
  Moon,
  Settings,
  Sparkles,
  Sun,
  Video,
  Volume2,
  X,
} from "lucide-react";
import { useAppStore } from "@/store/useAppStore";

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
  "/privacy",
  "/terms",
]);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { theme, toggleTheme, loadBootstrap, backendConnected, ollamaConnected } = useAppStore();

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    if (!PUBLIC_ROUTES.has(pathname)) {
      loadBootstrap();
    }
  }, [loadBootstrap, pathname, theme]);

  if (PUBLIC_ROUTES.has(pathname)) {
    return (
      <div className="h-screen w-screen overflow-y-auto overflow-x-hidden scroll-smooth bg-[#F8F9FF] text-[#0B1026]">
        {children}
      </div>
    );
  }

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.href === "/dashboard"
        ? pathname === "/dashboard"
        : pathname === item.href || pathname.startsWith(item.href + "/")
    ) ?? NAV_ITEMS[0];

  // Hide sidebar and normal navigation during active fullscreen AI Interview room
  if (pathname.startsWith("/ai-interview/session/")) {
    return <div className="h-screen w-screen overflow-hidden bg-background text-foreground">{children}</div>;
  }

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-background text-foreground">
      {/* Fixed Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col h-screen shrink-0 border-r border-border bg-card/85 backdrop-blur-md">
        <div className="h-16 px-4 shrink-0 flex items-center border-b border-border">
          <Link
            href="/dashboard"
            className="flex items-center rounded-xl dark:bg-white/95 dark:px-2.5 dark:py-1 transition-transform hover:scale-[1.01]"
          >
            <img
              src="/flexspeak-logo.png"
              alt="FlexSpeak AI"
              className="h-8 w-auto object-contain"
            />
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3.5 space-y-1">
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
                className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? "bg-indigo-500/15 text-indigo-500 dark:text-indigo-400 border border-indigo-500/25 shadow-sm"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3.5 shrink-0 border-t border-border space-y-2.5">
          <div className="rounded-lg bg-muted/60 p-3 text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Backend</span>
              <span className={backendConnected ? "text-emerald-500 dark:text-emerald-400 font-medium" : "text-amber-500"}>
                {backendConnected ? "Local Ready" : "Connecting..."}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Ollama AI</span>
              <span className={ollamaConnected ? "text-emerald-500 dark:text-emerald-400 font-medium" : "text-rose-500"}>
                {ollamaConnected ? "Connected" : "Offline"}
              </span>
            </div>
          </div>

          <button
            onClick={toggleTheme}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-border text-xs font-medium hover:bg-muted transition-colors"
          >
            {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            {theme === "dark" ? "Switch to Light" : "Switch to Dark"}
          </button>
        </div>
      </aside>

      {/* Main Column: Fixed Top Header + Scrollable Page Content */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {/* Fixed Header (Desktop + Mobile) */}
        <header className="h-16 shrink-0 px-4 md:px-6 border-b border-border bg-card/85 backdrop-blur-md flex items-center justify-between gap-4 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="lg:hidden flex items-center rounded-lg dark:bg-white/95 dark:px-2 dark:py-0.5"
            >
              <img
                src="/flexspeak-logo.png"
                alt="FlexSpeak AI"
                className="h-7 w-auto object-contain"
              />
            </Link>
            <div className="hidden lg:flex items-center gap-2.5 min-w-0">
              <currentNav.icon className="h-4 w-4 text-indigo-500 shrink-0" />
              <span className="font-semibold text-sm truncate">{currentNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden sm:flex items-center gap-2 text-[11px] px-2.5 py-1 rounded-full border border-border bg-muted/50">
              <span
                className={`h-2 w-2 rounded-full ${
                  backendConnected && ollamaConnected
                    ? "bg-emerald-500"
                    : backendConnected
                      ? "bg-amber-500"
                      : "bg-rose-500"
                }`}
              />
              <span className="text-muted-foreground font-medium">
                {backendConnected && ollamaConnected
                  ? "Local AI Ready"
                  : backendConnected
                    ? "Backend Ready • Ollama Offline"
                    : "Connecting..."}
              </span>
            </div>
            <button
              onClick={toggleTheme}
              className="p-2 rounded-lg border border-border hover:bg-muted transition-colors"
              aria-label="Toggle theme"
              title={theme === "dark" ? "Switch to Light" : "Switch to Dark"}
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="lg:hidden p-2 rounded-lg border border-border hover:bg-muted transition-colors"
              aria-label="Menu"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {mobileOpen && (
          <div className="lg:hidden shrink-0 border-b border-border bg-card px-4 py-3 grid grid-cols-2 gap-1.5 max-h-64 overflow-y-auto">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium ${
                    active ? "bg-indigo-500/15 text-indigo-400" : "text-muted-foreground hover:bg-muted"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        )}

        {/* Only the Page Content Scrolls */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden">
          <div className="p-4 sm:p-6 lg:p-7 max-w-[1400px] w-full mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}
