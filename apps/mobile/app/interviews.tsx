import React from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { colors } from "@flexspeak/design-tokens";
import { ScreenContainer } from "@/components/ScreenContainer";
import { useMobileStore } from "@/store/useMobileStore";

export default function MobileInterviewsScreen() {
  const router = useRouter();
  const { apiClient, theme } = useMobileStore();
  const palette = colors[theme];
  const { data } = useQuery({
    queryKey: ["mobile-interview"],
    queryFn: () => apiClient.request<{ role_title: string; questions: Array<{ category: string; question: string }> } | null>("/interviews/history"),
    retry: 1,
  });

  return (
    <ScreenContainer title="Mock Interviews" subtitle="HR, Technical, and STAR method questions" showBack>
      <TouchableOpacity
        onPress={() => router.push("/(tabs)/call")}
        style={{ backgroundColor: palette.primary, padding: 14, borderRadius: 12, alignItems: "center" }}
      >
        <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Start Mock Voice Interview</Text>
      </TouchableOpacity>
      <View style={{ gap: 10 }}>
        {(data?.questions || []).map((q, idx) => (
          <View key={idx} style={{ backgroundColor: palette.card, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: palette.border }}>
            <Text style={{ color: palette.warning, fontSize: 11, fontWeight: "700" }}>{q.category}</Text>
            <Text style={{ color: palette.text, fontSize: 14, marginTop: 4 }}>{q.question}</Text>
          </View>
        ))}
      </View>
    </ScreenContainer>
  );
}
