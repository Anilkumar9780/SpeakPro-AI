"use client";

import { apiFetch } from "@/lib/api";
import { Account, logout } from "@/components/AccountForm";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Menu, X } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";

const NAV_LINKS = [
  { href: "/#home", label: "Home", id: "home" },
  { href: "/#features", label: "Features", id: "features" },
  { href: "/ai-interview", label: "Practice", id: "practice" },
  { href: "/#pricing", label: "Pricing", id: "pricing" },
  { href: "/#faq", label: "FAQ", id: "faq" },
];

export function PublicNavbar({ dark = false }: { dark?: boolean }) {
  const [scrolled, setScrolled] = useState(false);
  const [account, setAccount] = useState<Account>();
  const [accountError, setAccountError] = useState("");
  useEffect(() => { apiFetch<Account>("/api/v1/auth/me").then(setAccount).catch(() => {}); }, []);
  const accountActions = account ? <div className="flex items-center gap-3 text-sm">
    {account.profile_image ? <img src={account.profile_image} alt={account.full_name} referrerPolicy="no-referrer" className="h-8 w-8 rounded-full" />
      : <span aria-label={account.full_name} className="rounded-full bg-[#6C3BFF] px-2.5 py-1 text-white">{account.full_name[0]}</span>}
    <Link href="/dashboard">Go to Dashboard</Link>
    <button onClick={() => logout().catch(error => setAccountError(error.message))}>Logout</button>
    {accountError && <span role="alert">{accountError}</span>}
  </div> : null;

  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("home");

  useEffect(() => {
    const scroller = document.querySelector(".overflow-y-auto") || window;
    const onScroll = () => {
      const top = scroller === window ? window.scrollY : (scroller as HTMLElement).scrollTop;
      setScrolled(top > 16);
      const sections = ["home", "features", "practice", "pricing", "faq"];
      for (const id of sections) {
        const el = document.getElementById(id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= 140 && rect.bottom >= 140) {
            setActiveSection(id);
            break;
          }
        }
      }
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", onScroll);
  }, []);

  const headerClass = dark
    ? scrolled
      ? "bg-[#06091A]/90 backdrop-blur-xl border-b border-white/10 shadow-lg"
      : "bg-transparent border-b border-transparent"
    : scrolled
    ? "bg-white/90 backdrop-blur-xl border-b border-violet-100 shadow-sm"
    : "bg-transparent border-b border-transparent";

  return (
    <header className={`fixed top-0 left-0 right-0 z-40 w-full transition-all duration-200 ${headerClass}`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link
          href="/"
          className="flex items-center shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6C3BFF] rounded-lg transition-transform hover:scale-[1.02]"
        >
          <BrandLogo onDark={dark} size="md" />
        </Link>

        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7 text-sm font-medium">
          {NAV_LINKS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <Link
                key={item.label}
                href={item.href}
                className={`transition-colors whitespace-nowrap ${
                  dark
                    ? isActive
                      ? "text-[#C4B5FD] font-semibold"
                      : "text-slate-300 hover:text-white"
                    : isActive
                    ? "text-[#6C3BFF] font-semibold"
                    : "text-slate-600 hover:text-[#0B1026]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-3 shrink-0">{accountActions || <>
          <Link
            href="/login"
            className={`px-3.5 py-2 rounded-full text-sm font-medium transition-colors ${
              dark
                ? "text-slate-200 hover:text-white hover:bg-white/10"
                : "text-slate-700 hover:text-[#0B1026] hover:bg-violet-50"
            }`}
          >
            Log In
          </Link>
          <Link
            href="/register"
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-gradient-to-r from-[#6C3BFF] to-[#8B5CF6] hover:brightness-105 text-white text-sm font-semibold shadow-md shadow-[#6C3BFF]/25 transition-all"
          >
            Get Started Free <ArrowRight className="h-3.5 w-3.5" />
          </Link></>}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen(!mobileOpen)}
          className={`md:hidden p-2 rounded-xl border ${
            dark ? "border-white/15 bg-white/5 text-white" : "border-slate-200 bg-white text-[#0B1026]"
          }`}
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div
          className={`md:hidden border-t px-4 py-4 space-y-2 shadow-xl ${
            dark ? "border-white/10 bg-[#090D24]/95 text-white" : "border-slate-200 bg-white text-[#0B1026]"
          }`}
        >
          {NAV_LINKS.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className="block px-3 py-2 rounded-lg text-sm font-medium hover:bg-violet-500/10"
            >
              {item.label}
            </Link>
          ))}
          <div className="pt-2 border-t border-slate-200/40 flex flex-col gap-2">{accountActions || <>
            <Link
              href="/login"
              onClick={() => setMobileOpen(false)}
              className="w-full text-center py-2.5 rounded-full border border-slate-200 text-sm font-medium"
            >
              Log In
            </Link>
            <Link
              href="/register"
              onClick={() => setMobileOpen(false)}
              className="w-full text-center py-2.5 rounded-full bg-[#6C3BFF] text-white text-sm font-semibold"
            >
              Get Started Free
            </Link></>}
          </div>
        </div>
      )}
    </header>
  );
}
