"use client";

import React, { useState } from "react";
import { PublicNavbar } from "@/components/marketing/PublicNavbar";
import { MobileFaqFooterSection } from "@/components/marketing/MobileFaqFooterSection";

export default function ContactPage() {
  const [sent, setSent] = useState(false);

  return (
    <div className="min-h-screen bg-[#F8F9FF] text-[#0B1026]">
      <PublicNavbar />
      <main className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-6">
        <div className="space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-[#6C3BFF]">Contact</div>
          <h1 className="text-3xl font-extrabold tracking-tight">Contact Code Logic Flex</h1>
          <p className="text-sm text-slate-600">Questions about FlexSpeak AI? Send us a note.</p>
        </div>

        {sent ? (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-6 text-sm text-emerald-800">
            Thank you! Your message has been noted locally.
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSent(true);
            }}
            className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 space-y-4 shadow-sm"
          >
            <div className="space-y-1">
              <label className="text-xs font-semibold">Name</label>
              <input required className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">Email</label>
              <input type="email" required className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">Message</label>
              <textarea rows={4} required className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm" />
            </div>
            <button type="submit" className="px-6 py-3 rounded-xl bg-[#6C3BFF] text-white text-sm font-semibold">
              Send Message
            </button>
          </form>
        )}
      </main>
      <MobileFaqFooterSection />
    </div>
  );
}
