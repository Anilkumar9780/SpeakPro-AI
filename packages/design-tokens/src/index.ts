export const colors = {
  dark: {
    background: "#070B19",
    surface: "#0F162E",
    card: "#141D3B",
    border: "#222E54",
    text: "#F8FAFC",
    mutedText: "#94A3B8",
    primary: "#6366F1",
    accentPurple: "#8B5CF6",
    accentBlue: "#3B82F6",
    success: "#10B981",
    warning: "#F59E0B",
    danger: "#F43F5E",
  },
  light: {
    background: "#F8FAFC",
    surface: "#FFFFFF",
    card: "#FFFFFF",
    border: "#E2E8F0",
    text: "#0F172A",
    mutedText: "#64748B",
    primary: "#4F46E5",
    accentPurple: "#7C3AED",
    accentBlue: "#2563EB",
    success: "#059669",
    warning: "#D97706",
    danger: "#E11D48",
  },
} as const;

export const gradients = {
  voiceOrbListening: ["#6366F1", "#8B5CF6", "#3B82F6"],
  voiceOrbSpeaking: ["#10B981", "#14B8A6", "#3B82F6"],
  voiceOrbThinking: ["#F59E0B", "#F97316", "#8B5CF6"],
  heroCard: ["#1E1B4B", "#312E81", "#1E3A8A"],
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;
