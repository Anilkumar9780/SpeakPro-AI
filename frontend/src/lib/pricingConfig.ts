export interface PricingPlan {
  id: "free" | "plus" | "pro";
  name: string;
  badge?: string;
  monthlyPriceInr: number;
  yearlyPriceInr: number;
  description: string;
  highlighted?: boolean;
  ctaLabel: string;
  ctaHref?: string;
  isWaitlist?: boolean;
  features: string[];
}

export const PRICING_CONFIG: PricingPlan[] = [
  {
    id: "free",
    name: "Free Plan",
    monthlyPriceInr: 0,
    yearlyPriceInr: 0,
    description: "Start practicing spoken English locally with core AI coaching.",
    ctaLabel: "Start Speaking Free",
    ctaHref: "/voice",
    isWaitlist: false,
    features: [
      "5 minutes daily AI conversation",
      "Basic grammar feedback",
      "Limited interview practice",
      "Basic progress tracking",
    ],
  },
  {
    id: "plus",
    name: "Plus Plan",
    badge: "Proposed",
    monthlyPriceInr: 199,
    yearlyPriceInr: 159,
    description: "Deeper daily speaking practice with Hindi explanations and vocabulary.",
    ctaLabel: "Join Plus Waitlist",
    isWaitlist: true,
    features: [
      "30 minutes daily AI conversation",
      "Personalized feedback",
      "Hindi explanations",
      "Vocabulary practice",
      "Conversation history",
    ],
  },
  {
    id: "pro",
    name: "Pro Plan",
    badge: "Most Popular • Proposed",
    monthlyPriceInr: 399,
    yearlyPriceInr: 319,
    highlighted: true,
    description: "Complete AI mock interviews, CV analysis, and advanced coaching.",
    ctaLabel: "Join Pro Waitlist",
    isWaitlist: true,
    features: [
      "60 minutes daily AI conversation",
      "AI mock interviews",
      "Resume-based questions",
      "Interview reports",
      "Advanced communication coaching",
    ],
  },
];
