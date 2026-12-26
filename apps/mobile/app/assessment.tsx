import React, { useState } from "react";
import { Text, TextInput, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { colors } from "@flexspeak/design-tokens";
import { ScreenContainer } from "@/components/ScreenContainer";
import { useMobileStore } from "@/store/useMobileStore";

export default function AssessmentScreen() {
  const router = useRouter();
  const { apiClient, theme } = useMobileStore();
  const palette = colors[theme];
  const [sample, setSample] = useState("");
  const [result, setResult] = useState<{ estimated_cefr: string; disclaimer: string } | null>(null);

  const evaluate = async () => {
    if (!sample.trim()) return;
    const res = await apiClient.request<{ estimated_cefr: string; disclaimer: string }>("/learning/assessment", {
      method: "POST",
      body: JSON.stringify({ intro_sample: sample, self_reported_confidence: 3 }),
    });
    setResult(res);
  };

  return (
    <ScreenContainer title="English Level Assessment" subtitle="Informal CEFR estimate to personalize your lessons" showBack>
      <TextInput
        multiline
        numberOfLines={4}
        value={sample}
        onChangeText={setSample}
        placeholder="Introduce yourself and your software development work in 3-4 sentences..."
        placeholderTextColor={palette.mutedText}
        style={{
          backgroundColor: palette.card,
          color: palette.text,
          padding: 14,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: palette.border,
          minHeight: 110,
          textAlignVertical: "top",
        }}
      />
      <TouchableOpacity
        onPress={evaluate}
        style={{ backgroundColor: palette.primary, padding: 14, borderRadius: 12, alignItems: "center" }}
      >
        <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Evaluate My Level</Text>
      </TouchableOpacity>
      {result && (
        <View style={{ backgroundColor: palette.card, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: palette.border }}>
          <Text style={{ color: palette.primary, fontWeight: "800", fontSize: 18 }}>
            Estimated Level: {result.estimated_cefr}
          </Text>
          <Text style={{ color: palette.mutedText, fontSize: 12, marginTop: 4 }}>{result.disclaimer}</Text>
          <TouchableOpacity onPress={() => router.push("/goals")} style={{ marginTop: 10 }}>
            <Text style={{ color: palette.success, fontWeight: "700" }}>Continue to Goal Selection →</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScreenContainer>
  );
}
