import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/AppShell";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-heading",
  weight: ["500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "SpeakPro | Personal AI English Coach & Mock Interview Studio",
  description:
    "Speak confidently, interview better, and grow faster with SpeakPro—a local-first AI English communication coach and mock interview platform by Code Logic Flex.",
  openGraph: {
    title: "SpeakPro | Speak Confidently. Interview Better.",
    description:
      "Practice real voice conversations, improve grammar with Hindi explanations, and rehearse resume-personalized AI mock interviews.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`dark ${inter.variable} ${plusJakarta.variable}`}
      suppressHydrationWarning
    >
      <body className="font-sans antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
