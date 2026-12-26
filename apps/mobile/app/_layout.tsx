import React, { useEffect } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useMobileStore } from "@/store/useMobileStore";

const queryClient = new QueryClient();

export default function RootLayout() {
  const hydrate = useMobileStore((s) => s.hydrate);
  const theme = useMobileStore((s) => s.theme);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style={theme === "dark" ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false }} />
    </QueryClientProvider>
  );
}
