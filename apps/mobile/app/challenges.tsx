import React, { useEffect, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { colors } from "@flexspeak/design-tokens";
import { ScreenContainer } from "@/components/ScreenContainer";
import { useMobileStore } from "@/store/useMobileStore";

export default function MobileChallengesScreen() {
  const theme = useMobileStore((s) => s.theme);
  const palette = colors[theme];
  const [seconds, setSeconds] = useState(60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running || seconds <= 0) {
      if (seconds <= 0) setRunning(false);
      return;
    }
    const t = setInterval(() => setSeconds((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [running, seconds]);

  return (
    <ScreenContainer title="Daily Speaking Challenge" subtitle="Think directly in English for 60 seconds" showBack>
      <View style={{ backgroundColor: palette.card, padding: 20, borderRadius: 16, borderWidth: 1, borderColor: palette.border, alignItems: "center", gap: 12 }}>
        <Text style={{ fontSize: 36, fontWeight: "800", color: palette.primary }}>{seconds}s</Text>
        <Text style={{ color: palette.text, fontSize: 16, textAlign: "center" }}>
          Explain why automated testing saves time in production software.
        </Text>
        <TouchableOpacity
          onPress={() => {
            if (seconds === 0) setSeconds(60);
            setRunning(!running);
          }}
          style={{ backgroundColor: palette.primary, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 24 }}
        >
          <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>{running ? "Pause" : "Start 60s Challenge"}</Text>
        </TouchableOpacity>
      </View>
    </ScreenContainer>
  );
}
