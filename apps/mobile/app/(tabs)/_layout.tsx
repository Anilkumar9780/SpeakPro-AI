import React from "react";
import { View } from "react-native";
import { Tabs } from "expo-router";
import { BarChart3, BookOpen, Home, Mic, User } from "lucide-react-native";
import { colors } from "@flexspeak/design-tokens";
import { useMobileStore } from "@/store/useMobileStore";

export default function TabsLayout() {
  const theme = useMobileStore((s) => s.theme);
  const palette = colors[theme];

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: palette.surface,
          borderTopColor: palette.border,
          height: 68,
          paddingBottom: 10,
          paddingTop: 8,
        },
        tabBarActiveTintColor: palette.primary,
        tabBarInactiveTintColor: palette.mutedText,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ color, size }) => <Home color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="practice"
        options={{
          title: "Practice",
          tabBarIcon: ({ color, size }) => <BookOpen color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="call"
        options={{
          title: "AI Call",
          tabBarIcon: () => (
            <View
              style={{
                width: 54,
                height: 54,
                borderRadius: 27,
                backgroundColor: palette.primary,
                alignItems: "center",
                justifyContent: "center",
                marginTop: -22,
                shadowColor: palette.primary,
                shadowOpacity: 0.45,
                shadowRadius: 8,
                elevation: 6,
              }}
            >
              <Mic color="#FFFFFF" size={24} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="progress"
        options={{
          title: "Progress",
          tabBarIcon: ({ color, size }) => <BarChart3 color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color, size }) => <User color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
