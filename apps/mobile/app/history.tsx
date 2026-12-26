import React from "react";
import { Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { colors } from "@flexspeak/design-tokens";
import { ScreenContainer } from "@/components/ScreenContainer";
import { useMobileStore } from "@/store/useMobileStore";

export default function MobileHistoryScreen() {
  const { apiClient, theme } = useMobileStore();
  const palette = colors[theme];
  const { data } = useQuery({ queryKey: ["mobile-sessions"], queryFn: () => apiClient.listSessions(20, 0), retry: 1 });

  return (
    <ScreenContainer title="Conversation History" showBack>
      <View style={{ gap: 10 }}>
        {(data?.items || []).map((s, idx) => (
          <View key={idx} style={{ backgroundColor: palette.card, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: palette.border }}>
            <Text style={{ color: palette.text, fontWeight: "700", fontSize: 14 }}>{String(s.topic || "Conversation")}</Text>
            <Text style={{ color: palette.mutedText, fontSize: 12, marginTop: 2 }}>
              {String(s.mode)} • {String(s.user_words_count || 0)} words • {String(s.duration_seconds || 0)}s
            </Text>
          </View>
        ))}
      </View>
    </ScreenContainer>
  );
}
