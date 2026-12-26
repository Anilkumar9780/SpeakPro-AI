import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";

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
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
