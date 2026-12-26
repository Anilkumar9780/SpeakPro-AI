import React from "react";
import { Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { colors } from "@flexspeak/design-tokens";
import { ScreenContainer } from "@/components/ScreenContainer";
import { useMobileStore } from "@/store/useMobileStore";

export default function MobileDailyPracticeScreen() {
  const { apiClient, theme } = useMobileStore();
  const palette = colors[theme];
  const { data } = useQuery({ queryKey: ["daily-plan"], queryFn: () => apiClient.getDailyPlan(), retry: 1 });

  return (
    <ScreenContainer title="Daily 30-Min Practice" subtitle={`Speaking today: ${data?.speaking_minutes ?? 0} min`} showBack>
      <View style={{ gap: 10 }}>
        {(data?.steps || []).map((s) => (
          <View key={s.id} style={{ backgroundColor: palette.card, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: palette.border }}>
            <Text style={{ color: palette.text, fontWeight: "700" }}>
              {s.completed ? "✓ " : "○ "} {s.title} ({s.minutes}m)
            </Text>
            <Text style={{ color: palette.mutedText, fontSize: 12, marginTop: 4 }}>{s.description}</Text>
          </View>
        ))}
      </View>
    </ScreenContainer>
  );
}
