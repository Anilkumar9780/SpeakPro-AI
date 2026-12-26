import React from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { colors } from "@flexspeak/design-tokens";
import { ScreenContainer } from "@/components/ScreenContainer";
import { useMobileStore } from "@/store/useMobileStore";

const LINKS = [
  { route: "/server-connection", title: "AI Server Connection", desc: "Pair with your Windows laptop via QR or IP" },
  { route: "/offline-downloads", title: "Offline Downloads & Sync", desc: "Manage cached lessons, vocab, and sync queue" },
  { route: "/settings", title: "Settings & Notifications", desc: "Theme, daily reminders, quiet hours, AI mode" },
  { route: "/assessment", title: "English Level Assessment", desc: "Re-evaluate your informal CEFR estimate" },
  { route: "/goals", title: "Learning Goals", desc: "Customize interview, office & fluency goals" },
  { route: "/onboarding", title: "Onboarding & Setup", desc: "View welcome & mode selection guide" },
];

export default function ProfileScreen() {
  const router = useRouter();
  const { theme, operatingMode, serverUrl } = useMobileStore();
  const palette = colors[theme];

  return (
    <ScreenContainer title="Profile & Setup" subtitle={`Active mode: ${operatingMode} (${serverUrl})`}>
      <View style={{ gap: 10 }}>
        {LINKS.map((l) => (
          <TouchableOpacity
            key={l.route}
            onPress={() => router.push(l.route as never)}
            style={{
              backgroundColor: palette.card,
              padding: 16,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: palette.border,
            }}
          >
            <Text style={{ fontSize: 15, fontWeight: "700", color: palette.text }}>{l.title}</Text>
            <Text style={{ fontSize: 12, color: palette.mutedText, marginTop: 2 }}>{l.desc}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </ScreenContainer>
  );
}
