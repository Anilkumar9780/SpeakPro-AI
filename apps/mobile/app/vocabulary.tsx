import React, { useEffect, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { Volume2 } from "lucide-react-native";
import { colors } from "@flexspeak/design-tokens";
import type { VocabularyItem } from "@flexspeak/shared-types";
import { ScreenContainer } from "@/components/ScreenContainer";
import { cacheVocabulary, getCachedVocabulary } from "@/services/offlineDb";
import { speakOffline } from "@/services/onDeviceAi";
import { useMobileStore } from "@/store/useMobileStore";

export default function MobileVocabularyScreen() {
  const { apiClient, theme } = useMobileStore();
  const palette = colors[theme];
  const [items, setItems] = useState<VocabularyItem[]>([]);

  useEffect(() => {
    apiClient
      .listVocabulary()
      .then((data) => {
        setItems(data);
        cacheVocabulary(data).catch(() => {});
      })
      .catch(async () => {
        const cached = await getCachedVocabulary().catch(() => []);
        setItems(cached);
      });
  }, [apiClient]);

  return (
    <ScreenContainer title="Vocabulary Builder" subtitle="Works online & offline via SQLite cache" showBack>
      <View style={{ gap: 10 }}>
        {items.map((v) => (
          <View key={v.id} style={{ backgroundColor: palette.card, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: palette.border, gap: 4 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ color: palette.text, fontSize: 17, fontWeight: "700" }}>{v.word}</Text>
              <TouchableOpacity onPress={() => speakOffline(`${v.word}. ${v.example_sentence}`)}>
                <Volume2 size={18} color={palette.primary} />
              </TouchableOpacity>
            </View>
            <Text style={{ color: palette.warning, fontSize: 13 }}>{v.hindi_meaning}</Text>
            <Text style={{ color: palette.mutedText, fontSize: 12 }}>{v.english_definition}</Text>
          </View>
        ))}
      </View>
    </ScreenContainer>
  );
}
