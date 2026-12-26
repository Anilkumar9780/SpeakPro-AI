"use client";

import React, { useState } from "react";
import { PublicNavbar } from "@/components/marketing/PublicNavbar";
import { MobileFaqFooterSection } from "@/components/marketing/MobileFaqFooterSection";

export default function ContactPage() {
  const [sent, setSent] = useState(false);

  return (
    <div className="min-h-screen bg-animated-navy text-slate-100">
      <PublicNavbar />
      <main className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-6">
        <div className="space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-[#29E6B2]">Contact</div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white">Contact Code Logic Flex</h1>
          <p className="text-sm text-slate-300">Questions about FlexSpeak AI? Send us a note.</p>
        </div>

        {sent ? (
          <div className="rounded-2xl bg-[#29E6B2]/10 border border-[#29E6B2]/35 p-6 text-sm text-[#29E6B2]">
            Thank you! Your message has been noted locally.
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSent(true);
            }}
            className="rounded-3xl bg-[#0D1330]/80 border border-[#8B5CF6]/25 backdrop-blur-xl p-6 sm:p-8 space-y-4 shadow-xl"
          >
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-200">Name</label>
              <input
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 focus:border-[#8B5CF6] focus:outline-none text-sm text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-200">Email</label>
              <input
                type="email"
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 focus:border-[#8B5CF6] focus:outline-none text-sm text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-200">Message</label>
              <textarea
                rows={4}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 focus:border-[#8B5CF6] focus:outline-none text-sm text-white"
              />
            </div>
            <button type="submit" className="px-6 py-3 rounded-xl glow-btn-purple text-sm font-semibold">
              Send Message
            </button>
          </form>
        )}
      </main>
      <MobileFaqFooterSection />
    </div>
  );
}
