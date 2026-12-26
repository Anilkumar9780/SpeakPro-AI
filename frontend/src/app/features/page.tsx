import React from "react";
import { PublicNavbar } from "@/components/marketing/PublicNavbar";
import { FeaturesAndInterviewSection } from "@/components/marketing/FeaturesAndInterviewSection";
import { MobileFaqFooterSection } from "@/components/marketing/MobileFaqFooterSection";

export default function FeaturesPage() {
  return (
    <div className="min-h-screen bg-animated-navy text-slate-100">
      <PublicNavbar />
      <main>
        <FeaturesAndInterviewSection />
      </main>
      <MobileFaqFooterSection />
    </div>
  );
}
