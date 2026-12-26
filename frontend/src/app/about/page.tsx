import React from "react";
import Link from "next/link";
import { PublicNavbar } from "@/components/marketing/PublicNavbar";
import { MobileFaqFooterSection } from "@/components/marketing/MobileFaqFooterSection";

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#F8F9FF] text-[#0B1026]">
      <PublicNavbar />
      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-10">
        <div className="space-y-4">
          <div className="text-xs font-bold uppercase tracking-wider text-[#6C3BFF]">About Us</div>
          <h1 className="text-4xl font-extrabold tracking-tight">Built by Code Logic Flex</h1>
          <p className="text-base text-slate-600 leading-relaxed">
            FlexSpeak AI is built to help engineers, students, and professionals become confident English speakers and
            stronger interview candidates—without requiring expensive cloud subscriptions or sending private voice and
            resume data to third-party servers.
          </p>
        </div>

        <div id="careers" className="rounded-3xl bg-white border border-slate-200 p-8 space-y-3 shadow-sm">
          <h2 className="text-xl font-bold">Careers</h2>
          <p className="text-sm text-slate-600">
            We are an independent AI engineering team focused on local-first voice AI and educational technology.
          </p>
          <Link href="/contact" className="inline-block text-sm font-semibold text-[#6C3BFF] hover:underline">
            Get in touch →
          </Link>
        </div>
      </main>
      <MobileFaqFooterSection />
    </div>
  );
}
