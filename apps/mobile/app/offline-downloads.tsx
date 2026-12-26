import React, { useEffect, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { colors } from "@flexspeak/design-tokens";
import { ScreenContainer } from "@/components/ScreenContainer";
import { cacheVocabulary, getPendingSyncCount, syncPendingMutations } from "@/services/offlineDb";
import { detectDeviceCapabilities } from "@/services/onDeviceAi";
import { useMobileStore } from "@/store/useMobileStore";

export default function OfflineDownloadsScreen() {
  const { apiClient, theme } = useMobileStore();
  const palette = colors[theme];
  const [pending, setPending] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const caps = detectDeviceCapabilities();

  useEffect(() => {
    getPendingSyncCount().then(setPending).catch(() => {});
  }, []);

  const downloadOfflinePack = async () => {
    try {
      const vocab = await apiClient.listVocabulary();
      await cacheVocabulary(vocab);
      setMsg(`Cached ${vocab.length} vocabulary items locally in SQLite for offline study.`);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Download failed");
    }
  };

  const syncNow = async () => {
    const res = await syncPendingMutations(apiClient);
    setPending(res.remaining);
    setMsg(`Synced ${res.synced} pending updates. Remaining: ${res.remaining}`);
  };

  return (
    <ScreenContainer title="Offline Downloads & Sync" subtitle="Offline-first SQLite storage & On-Device AI check" showBack>
      <View style={{ backgroundColor: palette.card, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: palette.border, gap: 8 }}>
        <Text style={{ color: palette.text, fontWeight: "700" }}>Device Capabilities (Mode 2)</Text>
        <Text style={{ color: palette.mutedText, fontSize: 12 }}>{caps.note}</Text>
      </View>

      <TouchableOpacity
        onPress={downloadOfflinePack}
        style={{ backgroundColor: palette.primary, padding: 14, borderRadius: 12, alignItems: "center" }}
      >
        <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Download Vocabulary & Flashcards Offline</Text>
      </TouchableOpacity>

      <TouchableOpacity
        onPress={syncNow}
        style={{ backgroundColor: palette.card, padding: 14, borderRadius: 12, alignItems: "center", borderWidth: 1, borderColor: palette.border }}
      >
        <Text style={{ color: palette.text, fontWeight: "600" }}>Sync Pending Progress ({pending})</Text>
      </TouchableOpacity>

      {msg && <Text style={{ color: palette.success, fontSize: 12 }}>{msg}</Text>}
    </ScreenContainer>
  );
}
