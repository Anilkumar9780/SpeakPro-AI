import React from "react";
import { PublicNavbar } from "@/components/marketing/PublicNavbar";
import { MobileFaqFooterSection } from "@/components/marketing/MobileFaqFooterSection";

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-animated-navy text-slate-100">
      <PublicNavbar />
      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-6">
        <h1 className="text-3xl font-extrabold text-white">Privacy Policy</h1>
        <p className="text-sm text-slate-300 leading-relaxed">
          FlexSpeak AI runs speech recognition (Faster-Whisper), language inference (Ollama), speech synthesis (Kokoro TTS),
          and learning storage (SQLite) locally on your computer by default. Your voice, camera preview, screen share, and
          uploaded resumes are not transmitted to third-party cloud AI services.
        </p>
        <div id="cookies" className="rounded-2xl bg-[#0D1330]/80 border border-[#8B5CF6]/25 backdrop-blur-xl p-6 space-y-2">
          <h2 className="text-lg font-bold text-white">Cookie &amp; Local Storage Policy</h2>
          <p className="text-sm text-slate-300">
            FlexSpeak AI uses local browser storage only for theme preferences and optional local authentication tokens.
          </p>
        </div>
      </main>
      <MobileFaqFooterSection />
    </div>
  );
}
