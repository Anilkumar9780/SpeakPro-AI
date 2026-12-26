"use client";

import { create } from "zustand";
import { apiFetch } from "@/lib/api";

export interface AppSettings {
  llm_model: string;
  whisper_model: string;
  tts_engine: string;
  tts_voice: string;
  ai_speaking_speed: number;
  correction_mode: "instant" | "conversation" | "strict";
  difficulty_level: string;
  show_hindi_explanations: boolean;
  silence_detection_ms: number;
  save_audio_recordings: boolean;
  hardware_acceleration: string;
  theme: "dark" | "light";
  selected_mic_id: string;
  selected_speaker_id: string;
}

interface AppState {
  theme: "dark" | "light";
  settings: AppSettings | null;
  ollamaConnected: boolean;
  backendConnected: boolean;
  setTheme: (theme: "dark" | "light") => void;
  toggleTheme: () => void;
  loadBootstrap: () => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
}

export const useAppStore = create<AppState>((set, get) => ({
  theme: "dark",
  settings: null,
  ollamaConnected: false,
  backendConnected: false,

  setTheme: (theme) => {
    set({ theme });
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", theme === "dark");
    }
  },

  toggleTheme: () => {
    const next = get().theme === "dark" ? "light" : "dark";
    get().setTheme(next);
    get().updateSettings({ theme: next }).catch(() => {});
  },

  loadBootstrap: async () => {
    try {
      const [settings, health] = await Promise.all([
        apiFetch<AppSettings>("/api/settings"),
        apiFetch<{ ollama: { connected: boolean } }>("/api/health"),
      ]);
      set({
        settings,
        backendConnected: true,
        ollamaConnected: Boolean(health.ollama?.connected),
      });
      if (settings.theme === "light" || settings.theme === "dark") {
        get().setTheme(settings.theme);
      }
    } catch {
      set({ backendConnected: false, ollamaConnected: false });
    }
  },

  updateSettings: async (partial) => {
    const updated = await apiFetch<AppSettings>("/api/settings", {
      method: "PUT",
      body: JSON.stringify(partial),
    });
    set({ settings: updated });
  },
}));
