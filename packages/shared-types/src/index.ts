export type OperatingMode = "local_computer" | "on_device" | "self_hosted";
export type CorrectionMode = "instant" | "conversation" | "strict";
export type PracticeMode = "free" | "daily" | "office" | "developer" | "interview" | "confidence";
export type ThemeMode = "dark" | "light";

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

export interface PairedDevice {
  id: number;
  device_name: string;
  platform: "android" | "ios" | "desktop" | "web";
  trusted: boolean;
  last_seen_at: string;
  created_at: string;
}

export interface PairingCodeResponse {
  pairing_code: string;
  expires_in_seconds: number;
  lan_urls: string[];
  qr_payload: string;
}

export interface UserProfile {
  id?: number;
  name: string;
  native_language: string;
  profession: string;
  estimated_cefr: string;
  cefr_note: string;
  learning_goals: string[];
  daily_goal_minutes: number;
  self_reported_confidence: number;
  plan_tier?: "free" | "premium" | "team";
  organization_id?: string | null;
}

export interface UserPreferences {
  llm_model: string;
  whisper_model: string;
  tts_engine: string;
  tts_voice: string;
  ai_speaking_speed: number;
  correction_mode: CorrectionMode;
  difficulty_level: string;
  show_hindi_explanations: boolean;
  silence_detection_ms: number;
  save_audio_recordings: boolean;
  hardware_acceleration: string;
  theme: ThemeMode;
  selected_mic_id: string;
  selected_speaker_id: string;
  lan_access_enabled?: boolean;
  active_teacher_persona?: string;
}

export interface DiffToken {
  text: string;
  type: "equal" | "removed" | "added";
}

export interface GrammarAnalysis {
  has_errors: boolean;
  original: string;
  corrected: string;
  professional: string;
  category: string;
  explanation_en: string;
  explanation_hi: string;
  practice_prompt: string;
  diff_tokens: DiffToken[];
  latency_ms?: number;
  llm_available?: boolean;
}

export interface FluencyMetrics {
  word_count: number;
  duration_seconds: number;
  wpm: number;
  filler_count: number;
  filler_breakdown: Record<string, number>;
  repeated_words: string[];
  vocab_diversity: number;
  avg_sentence_length: number;
  pause_count: number;
  long_pause_count: number;
  avg_pause_sec: number;
  suggestions: string[];
}

export interface ChatTurnResponse {
  session_id: number;
  reply: string;
  grammar?: GrammarAnalysis | null;
  fluency: FluencyMetrics;
  latency: { llm_ms: number; tts_ms?: number | null };
  audio_base64?: string | null;
}

export interface VocabularyItem {
  id: number;
  word: string;
  category: string;
  hindi_meaning: string;
  english_definition: string;
  example_sentence: string;
  synonyms: string[];
  antonyms: string[];
  user_sentence?: string | null;
  status: "new" | "learning" | "learned";
  saved: boolean;
  interval_days: number;
  review_count: number;
  next_review_at: string;
}

export interface DailyPlanStep {
  id: string;
  title: string;
  minutes: number;
  mode: string;
  completed: boolean;
  description: string;
}

export interface DashboardAnalytics {
  period: "daily" | "weekly" | "monthly";
  profile: {
    name: string;
    estimated_cefr: string;
    cefr_note: string;
    daily_goal_minutes: number;
  };
  summary: {
    total_speaking_minutes: number;
    period_speaking_minutes: number;
    today_speaking_minutes: number;
    streak_days: number;
    vocab_learned: number;
    vocab_total: number;
    grammar_accuracy_pct: number | null;
    avg_wpm: number | null;
    total_fillers: number;
    total_words: number;
    sessions_count: number;
    pronunciation_attempts: number;
  };
  chart_series: Array<{
    date: string;
    speaking_minutes: number;
    words_spoken: number;
    filler_words: number;
    grammar_accuracy: number | null;
  }>;
  recent_conversations: Array<{
    id: number;
    mode: string;
    topic: string;
    duration_seconds: number;
    user_words_count: number;
    avg_wpm: number;
    started_at: string;
  }>;
  common_mistakes: Array<{
    id: number;
    category: string;
    original: string;
    corrected: string;
    occurrences: number;
  }>;
}

export interface OfflineSyncMutation {
  client_id: string;
  entity: "vocab_review" | "daily_plan_toggle" | "chat_turn" | "roadmap_toggle";
  payload: Record<string, unknown>;
  created_at: string;
}
