import React from "react";
import { Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { colors } from "@flexspeak/design-tokens";
import { ScreenContainer } from "@/components/ScreenContainer";
import { useMobileStore } from "@/store/useMobileStore";

export default function MobileMistakesScreen() {
  const { apiClient, theme } = useMobileStore();
  const palette = colors[theme];
  const { data } = useQuery({ queryKey: ["mobile-mistakes"], queryFn: () => apiClient.getMistakes(), retry: 1 });

  return (
    <ScreenContainer title="Mistake History" subtitle="Recurring grammar & phrasing patterns" showBack>
      <View style={{ gap: 10 }}>
        {(data || []).map((m, idx) => (
          <View key={idx} style={{ backgroundColor: palette.card, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: palette.border, gap: 4 }}>
            <Text style={{ color: palette.warning, fontSize: 11, fontWeight: "700" }}>{String(m.category || "grammar").toUpperCase()}</Text>
            <Text style={{ color: palette.danger, textDecorationLine: "line-through", fontSize: 13 }}>{String(m.original_sentence || "")}</Text>
            <Text style={{ color: palette.success, fontWeight: "600", fontSize: 13 }}>{String(m.corrected_sentence || "")}</Text>
          </View>
        ))}
      </View>
    </ScreenContainer>
  );
}
