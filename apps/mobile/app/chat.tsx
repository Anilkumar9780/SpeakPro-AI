import React, { useState } from "react";
import { Text, TextInput, TouchableOpacity, View } from "react-native";
import { colors } from "@flexspeak/design-tokens";
import { ScreenContainer } from "@/components/ScreenContainer";
import { enqueueOfflineMutation } from "@/services/offlineDb";
import { useMobileStore } from "@/store/useMobileStore";

export default function MobileChatScreen() {
  const { apiClient, theme } = useMobileStore();
  const palette = colors[theme];
  const [input, setInput] = useState("");
  const [msgs, setMsgs] = useState<Array<{ role: string; text: string }>>([]);

  const send = async () => {
    if (!input.trim()) return;
    const text = input.trim();
    setInput("");
    setMsgs((p) => [...p, { role: "user", text }]);
    try {
      const res = await apiClient.chat({ message: text, mode: "free" });
      setMsgs((p) => [...p, { role: "assistant", text: res.reply }]);
    } catch {
      await enqueueOfflineMutation({
        client_id: `chat_${Date.now()}`,
        entity: "chat_turn",
        payload: { message: text, mode: "free" },
        created_at: new Date().toISOString(),
      }).catch(() => {});
      setMsgs((p) => [...p, { role: "assistant", text: "Offline: saved message to sync queue." }]);
    }
  };

  return (
    <ScreenContainer title="AI Text Conversation" showBack>
      <View style={{ gap: 8 }}>
        {msgs.map((m, i) => (
          <View
            key={i}
            style={{
              alignSelf: m.role === "user" ? "flex-end" : "flex-start",
              backgroundColor: m.role === "user" ? palette.primary : palette.card,
              padding: 12,
              borderRadius: 12,
              maxWidth: "85%",
            }}
          >
            <Text style={{ color: m.role === "user" ? "#FFFFFF" : palette.text }}>{m.text}</Text>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Write in English..."
          placeholderTextColor={palette.mutedText}
          style={{ flex: 1, backgroundColor: palette.card, color: palette.text, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: palette.border }}
        />
        <TouchableOpacity onPress={send} style={{ backgroundColor: palette.primary, paddingHorizontal: 18, justifyContent: "center", borderRadius: 12 }}>
          <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Send</Text>
        </TouchableOpacity>
      </View>
    </ScreenContainer>
  );
}
