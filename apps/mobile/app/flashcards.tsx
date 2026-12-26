import React, { useEffect, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { colors } from "@flexspeak/design-tokens";
import type { VocabularyItem } from "@flexspeak/shared-types";
import { ScreenContainer } from "@/components/ScreenContainer";
import { enqueueOfflineMutation, getCachedVocabulary } from "@/services/offlineDb";
import { useMobileStore } from "@/store/useMobileStore";

export default function MobileFlashcardsScreen() {
  const { apiClient, theme } = useMobileStore();
  const palette = colors[theme];
  const [cards, setCards] = useState<VocabularyItem[]>([]);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    apiClient.listVocabulary().then(setCards).catch(async () => {
      setCards(await getCachedVocabulary().catch(() => []));
    });
  }, [apiClient]);

  const current = cards[idx % Math.max(1, cards.length)];

  const rate = async (quality: number) => {
    if (!current) return;
    await enqueueOfflineMutation({
      client_id: `vocab_${current.id}_${Date.now()}`,
      entity: "vocab_review",
      payload: { id: current.id, quality },
      created_at: new Date().toISOString(),
    }).catch(() => {});
    setFlipped(false);
    setIdx((i) => i + 1);
  };

  return (
    <ScreenContainer title="Flashcards" subtitle="Tap card to reveal Hindi & English meaning" showBack>
      {current ? (
        <View style={{ gap: 14 }}>
          <TouchableOpacity
            onPress={() => setFlipped(!flipped)}
            style={{ backgroundColor: palette.card, padding: 28, borderRadius: 18, borderWidth: 1, borderColor: palette.border, alignItems: "center", minHeight: 190, justifyContent: "center" }}
          >
            <Text style={{ color: palette.text, fontSize: 26, fontWeight: "800" }}>{current.word}</Text>
            {flipped && (
              <View style={{ marginTop: 14, alignItems: "center", gap: 6 }}>
                <Text style={{ color: palette.warning, fontSize: 16 }}>{current.hindi_meaning}</Text>
                <Text style={{ color: palette.mutedText, fontSize: 13, textAlign: "center" }}>{current.english_definition}</Text>
              </View>
            )}
          </TouchableOpacity>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
            <TouchableOpacity onPress={() => rate(1)} style={{ flex: 1, padding: 12, borderRadius: 10, backgroundColor: "rgba(244,63,94,0.18)", alignItems: "center" }}>
              <Text style={{ color: palette.danger, fontWeight: "700" }}>Hard</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => rate(3)} style={{ flex: 1, padding: 12, borderRadius: 10, backgroundColor: "rgba(245,158,11,0.18)", alignItems: "center" }}>
              <Text style={{ color: palette.warning, fontWeight: "700" }}>Good</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => rate(5)} style={{ flex: 1, padding: 12, borderRadius: 10, backgroundColor: "rgba(16,185,129,0.18)", alignItems: "center" }}>
              <Text style={{ color: palette.success, fontWeight: "700" }}>Easy</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <Text style={{ color: palette.mutedText }}>No flashcards loaded yet.</Text>
      )}
    </ScreenContainer>
  );
}
