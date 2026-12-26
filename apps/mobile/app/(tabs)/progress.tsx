import React from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { colors } from "@flexspeak/design-tokens";
import { ScreenContainer } from "@/components/ScreenContainer";
import { useMobileStore } from "@/store/useMobileStore";

export default function ProgressScreen() {
  const router = useRouter();
  const { apiClient, theme } = useMobileStore();
  const palette = colors[theme];

  const { data } = useQuery({
    queryKey: ["mobile-progress"],
    queryFn: () => apiClient.getDashboard("monthly"),
    retry: 1,
  });

  const s = data?.summary;

  return (
    <ScreenContainer title="Progress Analytics" subtitle="Real metrics synchronized from your backend">
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <View style={{ width: "48%", backgroundColor: palette.card, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: palette.border }}>
          <Text style={{ fontSize: 12, color: palette.mutedText }}>Total Speaking</Text>
          <Text style={{ fontSize: 20, fontWeight: "700", color: palette.text }}>{s?.total_speaking_minutes ?? 0} min</Text>
        </View>
        <View style={{ width: "48%", backgroundColor: palette.card, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: palette.border }}>
          <Text style={{ fontSize: 12, color: palette.mutedText }}>Avg Speed</Text>
          <Text style={{ fontSize: 20, fontWeight: "700", color: palette.text }}>{s?.avg_wpm ?? "—"} WPM</Text>
        </View>
        <View style={{ width: "48%", backgroundColor: palette.card, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: palette.border }}>
          <Text style={{ fontSize: 12, color: palette.mutedText }}>Grammar Accuracy</Text>
          <Text style={{ fontSize: 20, fontWeight: "700", color: palette.text }}>
            {s?.grammar_accuracy_pct !== null && s?.grammar_accuracy_pct !== undefined ? `${s.grammar_accuracy_pct}%` : "—"}
          </Text>
        </View>
        <View style={{ width: "48%", backgroundColor: palette.card, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: palette.border }}>
          <Text style={{ fontSize: 12, color: palette.mutedText }}>Vocab Learned</Text>
          <Text style={{ fontSize: 20, fontWeight: "700", color: palette.text }}>
            {s?.vocab_learned ?? 0}/{s?.vocab_total ?? 0}
          </Text>
        </View>
      </View>

      <TouchableOpacity
        onPress={() => router.push("/roadmap")}
        style={{ backgroundColor: palette.card, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: palette.border }}
      >
        <Text style={{ fontSize: 15, fontWeight: "700", color: palette.text }}>90-Day Learning Roadmap</Text>
        <Text style={{ fontSize: 12, color: palette.mutedText, marginTop: 2 }}>View your adaptive daily milestones</Text>
      </TouchableOpacity>

      <TouchableOpacity
        onPress={() => router.push("/mistakes")}
        style={{ backgroundColor: palette.card, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: palette.border }}
      >
        <Text style={{ fontSize: 15, fontWeight: "700", color: palette.text }}>Mistake History</Text>
        <Text style={{ fontSize: 12, color: palette.mutedText, marginTop: 2 }}>Review and master past corrections</Text>
      </TouchableOpacity>

      <TouchableOpacity
        onPress={() => router.push("/history")}
        style={{ backgroundColor: palette.card, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: palette.border }}
      >
        <Text style={{ fontSize: 15, fontWeight: "700", color: palette.text }}>Conversation History</Text>
        <Text style={{ fontSize: 12, color: palette.mutedText, marginTop: 2 }}>Inspect past voice and text sessions</Text>
      </TouchableOpacity>
    </ScreenContainer>
  );
}
