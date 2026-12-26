import React from "react";
import { SafeAreaView, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import { colors } from "@flexspeak/design-tokens";
import { useMobileStore } from "@/store/useMobileStore";

export function ScreenContainer({
  title,
  subtitle,
  showBack = false,
  scrollable = true,
  children,
}: {
  title?: string;
  subtitle?: string;
  showBack?: boolean;
  scrollable?: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const theme = useMobileStore((s) => s.theme);
  const palette = colors[theme];

  const inner = (
    <View style={{ padding: 16, gap: 14, flex: scrollable ? undefined : 1 }}>
      {(title || showBack) && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          {showBack && (
            <TouchableOpacity
              onPress={() => router.back()}
              style={{
                padding: 8,
                borderRadius: 10,
                backgroundColor: palette.card,
                borderWidth: 1,
                borderColor: palette.border,
              }}
              accessibilityLabel="Go back"
            >
              <ArrowLeft size={18} color={palette.text} />
            </TouchableOpacity>
          )}
          <View style={{ flex: 1 }}>
            {title && (
              <Text style={{ fontSize: 22, fontWeight: "700", color: palette.text }}>{title}</Text>
            )}
            {subtitle && (
              <Text style={{ fontSize: 13, color: palette.mutedText, marginTop: 2 }}>{subtitle}</Text>
            )}
          </View>
        </View>
      )}
      {children}
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.background }}>
      {scrollable ? <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>{inner}</ScrollView> : inner}
    </SafeAreaView>
  );
}
