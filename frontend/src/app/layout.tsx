import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "FlexSpeak AI | Personal AI English Coach & Mock Interview Studio",
  description:
    "Speak confidently, interview better, and grow faster with FlexSpeak AI—a local-first AI English communication coach and mock interview platform by Code Logic Flex.",
  openGraph: {
    title: "FlexSpeak AI | Speak Confidently. Interview Better.",
    description:
      "Practice real voice conversations, improve grammar with Hindi explanations, and rehearse resume-personalized AI mock interviews.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
