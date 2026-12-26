"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";

const NAV_LINKS = [
  { href: "/#home", label: "Home", id: "home" },
  { href: "/#features", label: "Features", id: "features" },
  { href: "/ai-interview", label: "AI Interview", id: "ai-interview" },
  { href: "/#how-it-works", label: "How It Works", id: "how-it-works" },
  { href: "/#pricing", label: "Pricing", id: "pricing" },
  { href: "/#faq", label: "FAQ", id: "faq" },
];

export function PublicNavbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("home");

  useEffect(() => {
    const scroller = document.querySelector(".overflow-y-auto") || window;
    const onScroll = () => {
      const top = scroller === window ? window.scrollY : (scroller as HTMLElement).scrollTop;
      setScrolled(top > 16);
      const sections = ["home", "features", "how-it-works", "pricing", "faq"];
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

  return (
    <header
      className={`sticky top-0 z-40 w-full transition-all duration-200 ${
        scrolled
          ? "bg-white/85 backdrop-blur-md border-b border-slate-200/80 shadow-sm"
          : "bg-[#F8F9FF]/90 backdrop-blur-sm border-b border-transparent"
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6C3BFF] rounded-lg">
          <img src="/flexspeak-logo.png" alt="FlexSpeak AI" className="h-8 w-auto object-contain" />
        </Link>

        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6 text-sm font-medium">
          {NAV_LINKS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <Link
                key={item.label}
                href={item.href}
                className={`transition-colors whitespace-nowrap ${
                  isActive ? "text-[#6C3BFF] font-semibold" : "text-slate-600 hover:text-[#0B1026]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-3 shrink-0">
          <Link
            href="/login"
            className="px-3.5 py-2 rounded-xl text-sm font-medium text-slate-700 hover:text-[#0B1026] hover:bg-slate-100 transition-colors"
          >
            Log In
          </Link>
          <Link
            href="/voice"
            className="px-4 py-2 rounded-xl bg-[#6C3BFF] hover:bg-[#5B2EE8] text-white text-sm font-semibold shadow-sm shadow-[#6C3BFF]/25 transition-all"
          >
            Get Started Free
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen(!mobileOpen)}
          className="md:hidden p-2 rounded-xl border border-slate-200 bg-white text-[#0B1026]"
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-2 shadow-lg">
          {NAV_LINKS.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className="block px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {item.label}
            </Link>
          ))}
          <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
            <Link
              href="/login"
              onClick={() => setMobileOpen(false)}
              className="w-full text-center py-2.5 rounded-xl border border-slate-200 text-sm font-medium text-[#0B1026]"
            >
              Log In
            </Link>
            <Link
              href="/voice"
              onClick={() => setMobileOpen(false)}
              className="w-full text-center py-2.5 rounded-xl bg-[#6C3BFF] text-white text-sm font-semibold"
            >
              Get Started Free
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
