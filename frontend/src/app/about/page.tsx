import React from "react";
import Link from "next/link";
import { PublicNavbar } from "@/components/marketing/PublicNavbar";
import { MobileFaqFooterSection } from "@/components/marketing/MobileFaqFooterSection";

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-animated-navy text-slate-100">
      <PublicNavbar />
      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-10">
        <div className="space-y-4">
          <div className="text-xs font-bold uppercase tracking-wider text-[#29E6B2]">About Us</div>
          <h1 className="text-4xl font-extrabold tracking-tight text-white">Built by Code Logic Flex</h1>
          <p className="text-base text-slate-300 leading-relaxed">
            FlexSpeak AI is built to help engineers, students, and professionals become confident English speakers and
            stronger interview candidates—without requiring expensive cloud subscriptions or sending private voice and
            resume data to third-party servers.
          </p>
        </div>

        <div id="careers" className="rounded-3xl bg-[#0D1330]/80 border border-[#8B5CF6]/25 backdrop-blur-xl p-8 space-y-3 shadow-xl">
          <h2 className="text-xl font-bold text-white">Careers</h2>
          <p className="text-sm text-slate-300">
            We are an independent AI engineering team focused on local-first voice AI and educational technology.
          </p>
          <Link href="/contact" className="inline-block text-sm font-semibold text-[#C4B5FD] hover:underline">
            Get in touch →
          </Link>
        </div>
      </main>
      <MobileFaqFooterSection />
    </div>
  );
}
