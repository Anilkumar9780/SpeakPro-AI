import React from "react";
import { PublicNavbar } from "@/components/marketing/PublicNavbar";
import { AnalyticsAndPricingSection } from "@/components/marketing/AnalyticsAndPricingSection";
import { MobileFaqFooterSection } from "@/components/marketing/MobileFaqFooterSection";

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-animated-navy text-slate-100">
      <PublicNavbar />
      <main>
        <AnalyticsAndPricingSection />
      </main>
      <MobileFaqFooterSection />
    </div>
  );
}
