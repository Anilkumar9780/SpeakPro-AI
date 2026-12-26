import React from "react";
import { PublicNavbar } from "@/components/marketing/PublicNavbar";
import { HeroAndDemoSection } from "@/components/marketing/HeroAndDemoSection";
import { FeaturesAndInterviewSection } from "@/components/marketing/FeaturesAndInterviewSection";
import { CoachesAndBeforeAfterSection } from "@/components/marketing/CoachesAndBeforeAfterSection";
import { AnalyticsAndPricingSection } from "@/components/marketing/AnalyticsAndPricingSection";
import { MobileFaqFooterSection } from "@/components/marketing/MobileFaqFooterSection";

export default function PublicHomePage() {
  return (
    <div className="min-h-screen bg-[#F6F5FF] text-[#0B1026] overflow-x-clip">
      <PublicNavbar />
      <main>
        <HeroAndDemoSection />
        <FeaturesAndInterviewSection />
        <CoachesAndBeforeAfterSection />
        <AnalyticsAndPricingSection />
      </main>
      <MobileFaqFooterSection />
    </div>
  );
}
