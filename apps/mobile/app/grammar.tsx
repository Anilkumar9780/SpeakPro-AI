import React, { useState } from "react";
import { Text, TextInput, TouchableOpacity, View } from "react-native";
import { colors } from "@flexspeak/design-tokens";
import type { GrammarAnalysis } from "@flexspeak/shared-types";
import { ScreenContainer } from "@/components/ScreenContainer";
import { useMobileStore } from "@/store/useMobileStore";

export default function MobileGrammarScreen() {
  const { apiClient, theme } = useMobileStore();
  const palette = colors[theme];
  const [sentence, setSentence] = useState("I am working in React from three years.");
  const [result, setResult] = useState<GrammarAnalysis | null>(null);

  const analyze = async () => {
    const res = await apiClient.analyzeGrammar(sentence, true);
    setResult(res);
  };

  return (
    <ScreenContainer title="Grammar Coach" subtitle="English + Hindi explanations" showBack>
      <TextInput
        multiline
        value={sentence}
        onChangeText={setSentence}
        style={{ backgroundColor: palette.card, color: palette.text, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: palette.border, minHeight: 80 }}
      />
      <TouchableOpacity onPress={analyze} style={{ backgroundColor: palette.primary, padding: 14, borderRadius: 12, alignItems: "center" }}>
        <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Analyze Grammar</Text>
      </TouchableOpacity>
      {result && (
        <View style={{ backgroundColor: palette.card, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: palette.border, gap: 6 }}>
          <Text style={{ color: palette.success, fontWeight: "700" }}>Corrected: {result.corrected}</Text>
          <Text style={{ color: palette.accentBlue, fontSize: 13 }}>Professional: {result.professional}</Text>
          <Text style={{ color: palette.mutedText, fontSize: 12 }}>{result.explanation_en}</Text>
          {result.explanation_hi ? <Text style={{ color: palette.text, fontSize: 12 }}>{result.explanation_hi}</Text> : null}
        </View>
      )}
    </ScreenContainer>
  );
}
