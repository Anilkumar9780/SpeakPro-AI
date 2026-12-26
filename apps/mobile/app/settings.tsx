import React, { useState } from "react";
import { Switch, Text, TouchableOpacity, View } from "react-native";
import { colors } from "@flexspeak/design-tokens";
import type { OperatingMode } from "@flexspeak/shared-types";
import { ScreenContainer } from "@/components/ScreenContainer";
import { scheduleDailyReminders } from "@/services/notifications";
import { useMobileStore } from "@/store/useMobileStore";

export default function MobileSettingsScreen() {
  const { theme, toggleTheme, operatingMode, setOperatingMode } = useMobileStore();
  const palette = colors[theme];
  const [remindersEnabled, setRemindersEnabled] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const modes: Array<{ id: OperatingMode; label: string }> = [
    { id: "local_computer", label: "Mode 1: Local Computer (Windows Laptop)" },
    { id: "on_device", label: "Mode 2: On-Device AI & Offline Drills" },
    { id: "self_hosted", label: "Mode 3: Self-Hosted Server (Docker)" },
  ];

  const toggleReminder = async (val: boolean) => {
    setRemindersEnabled(val);
    const ok = await scheduleDailyReminders({
      enabled: val,
      hour: 20,
      minute: 0,
      practiceMinutes: 30,
      quietStartHour: 23,
      quietEndHour: 7,
    });
    setNotice(ok ? "Daily reminder updated (8:00 PM)." : "Notification permission denied.");
  };

  return (
    <ScreenContainer title="Settings" subtitle="Theme, AI operating mode, and daily notifications" showBack>
      <View style={{ backgroundColor: palette.card, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: palette.border, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={{ color: palette.text, fontWeight: "600" }}>Dark Theme</Text>
        <Switch value={theme === "dark"} onValueChange={toggleTheme} />
      </View>

      <View style={{ backgroundColor: palette.card, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: palette.border, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={{ color: palette.text, fontWeight: "600" }}>Daily Practice Reminder (8:00 PM)</Text>
        <Switch value={remindersEnabled} onValueChange={toggleReminder} />
      </View>

      {notice && <Text style={{ color: palette.success, fontSize: 12 }}>{notice}</Text>}

      <Text style={{ color: palette.mutedText, fontSize: 12, fontWeight: "700", marginTop: 6 }}>AI OPERATING MODE</Text>
      {modes.map((m) => (
        <TouchableOpacity
          key={m.id}
          onPress={() => setOperatingMode(m.id)}
          style={{
            backgroundColor: operatingMode === m.id ? "rgba(99,102,241,0.18)" : palette.card,
            borderColor: operatingMode === m.id ? palette.primary : palette.border,
            borderWidth: 1,
            padding: 14,
            borderRadius: 12,
          }}
        >
          <Text style={{ color: palette.text, fontWeight: "600", fontSize: 13 }}>{m.label}</Text>
        </TouchableOpacity>
      ))}
    </ScreenContainer>
  );
}
