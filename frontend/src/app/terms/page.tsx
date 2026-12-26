import React from "react";
import { PublicNavbar } from "@/components/marketing/PublicNavbar";
import { MobileFaqFooterSection } from "@/components/marketing/MobileFaqFooterSection";

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-animated-navy text-slate-100">
      <PublicNavbar />
      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-6">
        <h1 className="text-3xl font-extrabold text-white">Terms and Conditions</h1>
        <p className="text-sm text-slate-300 leading-relaxed">
          FlexSpeak AI is provided by Code Logic Flex as an educational English communication and mock interview practice
          platform. CEFR estimates and interview practice scores are informal estimates for self-improvement and do not
          constitute certified language or employment evaluations.
        </p>
      </main>
      <MobileFaqFooterSection />
    </div>
  );
}
