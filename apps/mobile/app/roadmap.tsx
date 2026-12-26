import React from "react";
import { Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { colors } from "@flexspeak/design-tokens";
import { ScreenContainer } from "@/components/ScreenContainer";
import { useMobileStore } from "@/store/useMobileStore";

export default function MobileRoadmapScreen() {
  const { apiClient, theme } = useMobileStore();
  const palette = colors[theme];
  const { data } = useQuery({ queryKey: ["mobile-roadmap"], queryFn: () => apiClient.getRoadmap(), retry: 1 });

  return (
    <ScreenContainer title="90-Day Learning Roadmap" showBack>
      <View style={{ gap: 8 }}>
        {(data || []).slice(0, 30).map((item, idx) => (
          <View key={idx} style={{ backgroundColor: palette.card, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: palette.border }}>
            <Text style={{ color: palette.primary, fontSize: 11, fontWeight: "700" }}>Day {String(item.day_number)}</Text>
            <Text style={{ color: palette.text, fontWeight: "600", fontSize: 14 }}>{String(item.title)}</Text>
            <Text style={{ color: palette.mutedText, fontSize: 12 }}>{String(item.description)}</Text>
          </View>
        ))}
      </View>
    </ScreenContainer>
  );
}
