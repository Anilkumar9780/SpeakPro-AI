import { create } from "zustand";
import * as SecureStore from "expo-secure-store";
import { FlexSpeakApiClient } from "@flexspeak/api-client";
import type { OperatingMode, ThemeMode } from "@flexspeak/shared-types";

const SERVER_URL_KEY = "flexspeak_server_url";
const TOKEN_KEY = "flexspeak_access_token";
const MODE_KEY = "flexspeak_operating_mode";
const ONBOARDED_KEY = "flexspeak_onboarded";

interface MobileState {
  serverUrl: string;
  accessToken: string | null;
  operatingMode: OperatingMode;
  theme: ThemeMode;
  onboarded: boolean;
  connected: boolean;
  apiClient: FlexSpeakApiClient;
  hydrate: () => Promise<void>;
  setServerConnection: (url: string, token?: string | null) => Promise<void>;
  setOperatingMode: (mode: OperatingMode) => Promise<void>;
  toggleTheme: () => void;
  completeOnboarding: () => Promise<void>;
  checkConnection: () => Promise<boolean>;
}

const initialClient = new FlexSpeakApiClient({
  baseUrl: "http://127.0.0.1:8000",
});

export const useMobileStore = create<MobileState>((set, get) => ({
  serverUrl: "http://127.0.0.1:8000",
  accessToken: null,
  operatingMode: "local_computer",
  theme: "dark",
  onboarded: false,
  connected: false,
  apiClient: initialClient,

  hydrate: async () => {
    try {
      const [url, token, mode, onboarded] = await Promise.all([
        SecureStore.getItemAsync(SERVER_URL_KEY),
        SecureStore.getItemAsync(TOKEN_KEY),
        SecureStore.getItemAsync(MODE_KEY),
        SecureStore.getItemAsync(ONBOARDED_KEY),
      ]);
      const resolvedUrl = url || "http://127.0.0.1:8000";
      const client = new FlexSpeakApiClient({
        baseUrl: resolvedUrl,
        getToken: () => get().accessToken,
      });
      set({
        serverUrl: resolvedUrl,
        accessToken: token,
        operatingMode: (mode as OperatingMode) || "local_computer",
        onboarded: onboarded === "true",
        apiClient: client,
      });
      await get().checkConnection();
    } catch {
      // ignore hydration errors on unsupported web preview
    }
  },

  setServerConnection: async (url, token) => {
    const clean = url.trim().replace(/\/+$/, "");
    await SecureStore.setItemAsync(SERVER_URL_KEY, clean).catch(() => {});
    if (token !== undefined) {
      if (token) await SecureStore.setItemAsync(TOKEN_KEY, token).catch(() => {});
      else await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
    }
    const nextToken = token !== undefined ? token : get().accessToken;
    const client = new FlexSpeakApiClient({
      baseUrl: clean,
      getToken: () => get().accessToken,
    });
    set({ serverUrl: clean, accessToken: nextToken, apiClient: client });
    await get().checkConnection();
  },

  setOperatingMode: async (mode) => {
    await SecureStore.setItemAsync(MODE_KEY, mode).catch(() => {});
    set({ operatingMode: mode });
  },

  toggleTheme: () => {
    set((s) => ({ theme: s.theme === "dark" ? "light" : "dark" }));
  },

  completeOnboarding: async () => {
    await SecureStore.setItemAsync(ONBOARDED_KEY, "true").catch(() => {});
    set({ onboarded: true });
  },

  checkConnection: async () => {
    try {
      await get().apiClient.health();
      set({ connected: true });
      return true;
    } catch {
      set({ connected: false });
      return false;
    }
  },
}));
