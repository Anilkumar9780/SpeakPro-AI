import React from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { colors } from "@flexspeak/design-tokens";
import { ScreenContainer } from "@/components/ScreenContainer";
import { useMobileStore } from "@/store/useMobileStore";

const MODULES = [
  { route: "/chat", title: "AI Text Conversation", desc: "Practice writing & reading replies" },
  { route: "/daily-practice", title: "Daily Practice", desc: "30-minute structured routine" },
  { route: "/grammar", title: "Grammar Coach", desc: "Tenses, articles & Hindi explanations" },
  { route: "/pronunciation", title: "Pronunciation Trainer", desc: "V/W, TH, S/SH & stress drills" },
  { route: "/vocabulary", title: "Vocabulary Builder", desc: "Daily words & quizzes" },
  { route: "/flashcards", title: "Flashcards", desc: "Spaced repetition offline review" },
  { route: "/interviews", title: "Mock Interviews", desc: "HR, technical & STAR prep" },
  { route: "/office", title: "Office Communication", desc: "Standups, blockers & client calls" },
  { route: "/challenges", title: "Daily Challenges", desc: "1-minute speaking drills" },
];

export default function PracticeHubScreen() {
  const router = useRouter();
  const theme = useMobileStore((s) => s.theme);
  const palette = colors[theme];

  return (
    <ScreenContainer title="Practice Modules" subtitle="Choose a skill to train today">
      <View style={{ gap: 10 }}>
        {MODULES.map((m) => (
          <TouchableOpacity
            key={m.route}
            onPress={() => router.push(m.route as never)}
            style={{
              backgroundColor: palette.card,
              padding: 16,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: palette.border,
            }}
          >
            <Text style={{ fontSize: 16, fontWeight: "700", color: palette.text }}>{m.title}</Text>
            <Text style={{ fontSize: 12, color: palette.mutedText, marginTop: 2 }}>{m.desc}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </ScreenContainer>
  );
}
