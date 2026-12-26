import React from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { colors } from "@flexspeak/design-tokens";
import { ScreenContainer } from "@/components/ScreenContainer";
import { useMobileStore } from "@/store/useMobileStore";

export default function OnboardingScreen() {
  const router = useRouter();
  const { completeOnboarding, theme } = useMobileStore();
  const palette = colors[theme];

  return (
    <ScreenContainer title="Welcome to FlexSpeak AI" subtitle="Private, local-first English coaching for software developers">
      <View style={{ gap: 12, marginTop: 12 }}>
        <View style={{ backgroundColor: palette.card, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: palette.border }}>
          <Text style={{ color: palette.text, fontWeight: "700", fontSize: 15 }}>1. Real-Time AI Voice Calls</Text>
          <Text style={{ color: palette.mutedText, fontSize: 12, marginTop: 4 }}>
            Speak hands-free with your Windows laptop AI or offline on-device speech engine.
          </Text>
        </View>
        <View style={{ backgroundColor: palette.card, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: palette.border }}>
          <Text style={{ color: palette.text, fontWeight: "700", fontSize: 15 }}>2. Hindi-Friendly Grammar & Pronunciation</Text>
          <Text style={{ color: palette.mutedText, fontSize: 12, marginTop: 4 }}>
            Polite corrections, professional rewrites, and clear explanations without accent penalties.
          </Text>
        </View>
        <TouchableOpacity
          onPress={async () => {
            await completeOnboarding();
            router.push("/assessment");
          }}
          style={{ backgroundColor: palette.primary, padding: 16, borderRadius: 14, alignItems: "center", marginTop: 12 }}
        >
          <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 15 }}>Take Quick Level Assessment</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={async () => {
            await completeOnboarding();
            router.replace("/(tabs)");
          }}
          style={{ padding: 14, alignItems: "center" }}
        >
          <Text style={{ color: palette.mutedText, fontSize: 13 }}>Skip to Home Dashboard</Text>
        </TouchableOpacity>
      </View>
    </ScreenContainer>
  );
}
