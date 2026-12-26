import React, { useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { colors } from "@flexspeak/design-tokens";
import { ScreenContainer } from "@/components/ScreenContainer";
import { useMobileStore } from "@/store/useMobileStore";

const ALL_GOALS = [
  "International job interviews",
  "Daily standups & team meetings",
  "Client communication",
  "System design & architecture explanations",
  "Public speaking & confidence",
  "Everyday conversations",
];

export default function GoalsScreen() {
  const router = useRouter();
  const { apiClient, theme } = useMobileStore();
  const palette = colors[theme];
  const [selected, setSelected] = useState<string[]>(["International job interviews", "Client communication"]);

  const toggle = (g: string) => {
    setSelected((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));
  };

  const save = async () => {
    await apiClient.updateMe({ learning_goals: selected }).catch(() => {});
    router.replace("/(tabs)");
  };

  return (
    <ScreenContainer title="Learning Goals" subtitle="Select your top priorities" showBack>
      <View style={{ gap: 10 }}>
        {ALL_GOALS.map((g) => {
          const active = selected.includes(g);
          return (
            <TouchableOpacity
              key={g}
              onPress={() => toggle(g)}
              style={{
                backgroundColor: active ? "rgba(99,102,241,0.18)" : palette.card,
                borderColor: active ? palette.primary : palette.border,
                borderWidth: 1,
                padding: 14,
                borderRadius: 12,
              }}
            >
              <Text style={{ color: palette.text, fontWeight: "600" }}>{g}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <TouchableOpacity
        onPress={save}
        style={{ backgroundColor: palette.primary, padding: 15, borderRadius: 12, alignItems: "center", marginTop: 8 }}
      >
        <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Save Goals</Text>
      </TouchableOpacity>
    </ScreenContainer>
  );
}
