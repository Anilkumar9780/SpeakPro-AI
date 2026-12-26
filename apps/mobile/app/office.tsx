import React from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { colors } from "@flexspeak/design-tokens";
import { ScreenContainer } from "@/components/ScreenContainer";
import { useMobileStore } from "@/store/useMobileStore";

const OFFICE_TOPICS = [
  { title: "Daily Standup Update", prompt: "Give a 60-second update on yesterday, today, and blockers." },
  { title: "Client Status Meeting", prompt: "Explain sprint progress and timeline adjustments clearly." },
  { title: "Polite Disagreement", prompt: "Propose a better technical approach respectfully." },
  { title: "Code Review Walkthrough", prompt: "Explain your React/TypeScript refactor decisions." },
];

export default function MobileOfficeScreen() {
  const router = useRouter();
  const theme = useMobileStore((s) => s.theme);
  const palette = colors[theme];

  return (
    <ScreenContainer title="Office Communication" subtitle="Meetings, standups & client calls" showBack>
      <View style={{ gap: 10 }}>
        {OFFICE_TOPICS.map((t) => (
          <TouchableOpacity
            key={t.title}
            onPress={() => router.push("/(tabs)/call")}
            style={{ backgroundColor: palette.card, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: palette.border }}
          >
            <Text style={{ color: palette.text, fontWeight: "700", fontSize: 15 }}>{t.title}</Text>
            <Text style={{ color: palette.mutedText, fontSize: 12, marginTop: 4 }}>{t.prompt}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </ScreenContainer>
  );
}
