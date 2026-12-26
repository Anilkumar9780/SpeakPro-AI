import React, { useEffect } from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Mic } from "lucide-react-native";
import { colors } from "@flexspeak/design-tokens";
import { useMobileStore } from "@/store/useMobileStore";

export default function SplashScreen() {
  const router = useRouter();
  const { onboarded, theme } = useMobileStore();
  const palette = colors[theme];

  useEffect(() => {
    const t = setTimeout(() => {
      router.replace(onboarded ? "/(tabs)" : "/onboarding");
    }, 900);
    return () => clearTimeout(t);
  }, [onboarded, router]);

  return (
    <View style={{ flex: 1, backgroundColor: palette.background, alignItems: "center", justifyContent: "center" }}>
      <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: palette.primary, alignItems: "center", justifyContent: "center" }}>
        <Mic size={38} color="#FFFFFF" />
      </View>
      <Text style={{ fontSize: 28, fontWeight: "800", color: palette.text, marginTop: 16 }}>FlexSpeak AI</Text>
      <Text style={{ fontSize: 13, color: palette.mutedText, marginTop: 4 }}>Your Local English Communication Coach</Text>
    </View>
  );
}
