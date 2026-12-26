import React from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Flame, Mic, Sparkles, Volume2, Wifi, WifiOff } from "lucide-react-native";
import { colors } from "@flexspeak/design-tokens";
import { ScreenContainer } from "@/components/ScreenContainer";
import { useMobileStore } from "@/store/useMobileStore";

export default function HomeScreen() {
  const router = useRouter();
  const { apiClient, connected, theme } = useMobileStore();
  const palette = colors[theme];

  const { data: dashboard } = useQuery({
    queryKey: ["mobile-dashboard"],
    queryFn: () => apiClient.getDashboard("weekly"),
    retry: 1,
  });

  const { data: vocab } = useQuery({
    queryKey: ["mobile-vocab"],
    queryFn: () => apiClient.listVocabulary(),
    retry: 1,
  });

  const userName = dashboard?.profile.name || "Anil";
  const streak = dashboard?.summary.streak_days ?? 0;
  const todayMin = dashboard?.summary.today_speaking_minutes ?? 0;
  const goalMin = dashboard?.profile.daily_goal_minutes ?? 30;
  const vocabOfDay = vocab?.[0];
  const recentMistake = dashboard?.common_mistakes?.[0];

  return (
    <ScreenContainer>
      {/* Header Greeting */}
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <View>
          <Text style={{ fontSize: 24, fontWeight: "800", color: palette.text }}>
            Good morning, {userName}!
          </Text>
          <Text style={{ fontSize: 14, color: palette.mutedText, marginTop: 2 }}>
            Ready to improve your English today?
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => router.push("/server-connection")}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: 20,
            backgroundColor: palette.card,
            borderWidth: 1,
            borderColor: palette.border,
          }}
        >
          {connected ? <Wifi size={14} color={palette.success} /> : <WifiOff size={14} color={palette.warning} />}
          <Text style={{ fontSize: 11, color: connected ? palette.success : palette.warning, fontWeight: "600" }}>
            {connected ? "Laptop Ready" : "Offline"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Primary Hero CTA */}
      <TouchableOpacity
        onPress={() => router.push("/(tabs)/call")}
        style={{
          backgroundColor: palette.primary,
          borderRadius: 20,
          padding: 20,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ color: "#FFFFFF", fontSize: 18, fontWeight: "700" }}>Start AI Call</Text>
          <Text style={{ color: "#E0E7FF", fontSize: 13, marginTop: 4 }}>
            Tap to speak with your personal English coach in real time
          </Text>
        </View>
        <View
          style={{
            width: 52,
            height: 52,
            borderRadius: 26,
            backgroundColor: "rgba(255,255,255,0.2)",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Mic size={26} color="#FFFFFF" />
        </View>
      </TouchableOpacity>

      {/* Goal & Streak Row */}
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1, backgroundColor: palette.card, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: palette.border }}>
          <Text style={{ fontSize: 12, color: palette.mutedText }}>Daily Progress</Text>
          <Text style={{ fontSize: 20, fontWeight: "700", color: palette.text, marginTop: 4 }}>
            {todayMin} / {goalMin} min
          </Text>
        </View>
        <View style={{ flex: 1, backgroundColor: palette.card, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: palette.border }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Flame size={14} color={palette.warning} />
            <Text style={{ fontSize: 12, color: palette.mutedText }}>Learning Streak</Text>
          </View>
          <Text style={{ fontSize: 20, fontWeight: "700", color: palette.text, marginTop: 4 }}>
            {streak} days
          </Text>
        </View>
      </View>

      {/* Recommended Lesson */}
      <TouchableOpacity
        onPress={() => router.push("/daily-practice")}
        style={{ backgroundColor: palette.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: palette.border }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Sparkles size={15} color={palette.accentPurple} />
          <Text style={{ fontSize: 12, fontWeight: "700", color: palette.accentPurple }}>RECOMMENDED LESSON</Text>
        </View>
        <Text style={{ fontSize: 16, fontWeight: "600", color: palette.text, marginTop: 6 }}>
          30-Minute Daily Speaking Plan
        </Text>
        <Text style={{ fontSize: 12, color: palette.mutedText, marginTop: 2 }}>
          Warm-up, V/W pronunciation, developer vocabulary, and revision
        </Text>
      </TouchableOpacity>

      {/* Vocabulary of the Day */}
      {vocabOfDay && (
        <TouchableOpacity
          onPress={() => router.push("/vocabulary")}
          style={{ backgroundColor: palette.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: palette.border }}
        >
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ fontSize: 12, fontWeight: "700", color: palette.accentBlue }}>VOCABULARY OF THE DAY</Text>
            <Volume2 size={16} color={palette.accentBlue} />
          </View>
          <Text style={{ fontSize: 18, fontWeight: "700", color: palette.text, marginTop: 6 }}>{vocabOfDay.word}</Text>
          <Text style={{ fontSize: 13, color: palette.warning, marginTop: 2 }}>{vocabOfDay.hindi_meaning}</Text>
          <Text style={{ fontSize: 12, color: palette.mutedText, marginTop: 4 }}>{vocabOfDay.example_sentence}</Text>
        </TouchableOpacity>
      )}

      {/* Recent Mistake */}
      <TouchableOpacity
        onPress={() => router.push("/mistakes")}
        style={{ backgroundColor: palette.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: palette.border }}
      >
        <Text style={{ fontSize: 12, fontWeight: "700", color: palette.warning }}>RECENT MISTAKE TO REVIEW</Text>
        {recentMistake ? (
          <View style={{ marginTop: 6, gap: 4 }}>
            <Text style={{ fontSize: 13, color: palette.danger, textDecorationLine: "line-through" }}>
              {recentMistake.original}
            </Text>
            <Text style={{ fontSize: 13, color: palette.success, fontWeight: "600" }}>
              {recentMistake.corrected}
            </Text>
          </View>
        ) : (
          <Text style={{ fontSize: 12, color: palette.mutedText, marginTop: 6 }}>
            No mistakes logged yet. Start an AI Call to get live feedback!
          </Text>
        )}
      </TouchableOpacity>

      {/* Upcoming Speaking Challenge */}
      <TouchableOpacity
        onPress={() => router.push("/challenges")}
        style={{ backgroundColor: palette.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: palette.border }}
      >
        <Text style={{ fontSize: 12, fontWeight: "700", color: palette.success }}>UPCOMING SPEAKING CHALLENGE</Text>
        <Text style={{ fontSize: 15, fontWeight: "600", color: palette.text, marginTop: 4 }}>
          1-Minute Impromptu Developer Pitch
        </Text>
      </TouchableOpacity>
    </ScreenContainer>
  );
}
