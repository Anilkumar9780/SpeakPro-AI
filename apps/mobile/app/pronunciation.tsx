import React from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { Volume2 } from "lucide-react-native";
import { colors } from "@flexspeak/design-tokens";
import { ScreenContainer } from "@/components/ScreenContainer";
import { speakOffline } from "@/services/onDeviceAi";
import { useMobileStore } from "@/store/useMobileStore";

export default function MobilePronunciationScreen() {
  const { apiClient, theme } = useMobileStore();
  const palette = colors[theme];
  const { data } = useQuery({
    queryKey: ["pronunciation-drills"],
    queryFn: () => apiClient.request<Array<{ id: string; title: string; focus_area: string; sentence: string; hindi_tip: string }>>("/pronunciation/exercises"),
    retry: 1,
  });

  return (
    <ScreenContainer title="Pronunciation Trainer" subtitle="Clarity drills for Hindi speakers" showBack>
      <View style={{ gap: 10 }}>
        {(data || []).map((d) => (
          <View key={d.id} style={{ backgroundColor: palette.card, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: palette.border, gap: 6 }}>
            <Text style={{ color: palette.primary, fontSize: 12, fontWeight: "700" }}>{d.focus_area}</Text>
            <Text style={{ color: palette.text, fontSize: 15, fontWeight: "700" }}>{d.title}</Text>
            <Text style={{ color: palette.text, fontSize: 13 }}>{d.sentence}</Text>
            <Text style={{ color: palette.mutedText, fontSize: 12 }}>{d.hindi_tip}</Text>
            <TouchableOpacity
              onPress={() => speakOffline(d.sentence, 0.9)}
              style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}
            >
              <Volume2 size={16} color={palette.accentBlue} />
              <Text style={{ color: palette.accentBlue, fontWeight: "600", fontSize: 12 }}>Listen Reference</Text>
            </TouchableOpacity>
          </View>
        ))}
      </View>
    </ScreenContainer>
  );
}
