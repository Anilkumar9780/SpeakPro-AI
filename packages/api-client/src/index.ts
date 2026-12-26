import type {
  AuthTokens,
  ChatTurnResponse,
  DailyPlanStep,
  DashboardAnalytics,
  GrammarAnalysis,
  PairedDevice,
  PairingCodeResponse,
  UserPreferences,
  UserProfile,
  VocabularyItem,
} from "@flexspeak/shared-types";

export interface ApiClientConfig {
  baseUrl: string;
  getToken?: () => string | null | Promise<string | null>;
  onUnauthorized?: () => void;
}

export class FlexSpeakApiClient {
  private baseUrl: string;
  private getToken?: () => string | null | Promise<string | null>;
  private onUnauthorized?: () => void;

  constructor(config: ApiClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, "");
    this.getToken = config.getToken;
    this.onUnauthorized = config.onUnauthorized;
  }

  setBaseUrl(url: string): void {
    this.baseUrl = url.replace(/\/+$/, "");
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  async request<T>(path: string, init?: RequestInit): Promise<T> {
    const token = this.getToken ? await this.getToken() : null;
    const isForm = typeof FormData !== "undefined" && init?.body instanceof FormData;

    const headers: Record<string, string> = {
      ...(isForm ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };

    const res = await fetch(`${this.baseUrl}/api/v1${path}`, {
      ...init,
      headers: { ...headers, ...(init?.headers as Record<string, string> | undefined) },
    });

    if (res.status === 401 && this.onUnauthorized) {
      this.onUnauthorized();
    }

    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const body = await res.json();
        detail = body.detail || detail;
      } catch {
        // ignore
      }
      throw new Error(detail);
    }

    return res.json() as Promise<T>;
  }

  health() {
    return this.request<Record<string, unknown>>("/health");
  }

  systemStatus() {
    return this.request<Record<string, unknown>>("/system/status");
  }

  systemModels() {
    return this.request<Record<string, unknown>>("/system/models");
  }

  register(username: string, password: string, name?: string) {
    return this.request<AuthTokens>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ username, password, name }),
    });
  }

  login(username: string, password: string) {
    return this.request<AuthTokens>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
  }

  createPairingCode() {
    return this.request<PairingCodeResponse>("/devices/pairing-code", { method: "POST" });
  }

  pairDevice(pairingCode: string, deviceName: string, platform: "android" | "ios" | "desktop" | "web") {
    return this.request<{ device: PairedDevice; tokens: AuthTokens }>("/devices/pair", {
      method: "POST",
      body: JSON.stringify({ pairing_code: pairingCode, device_name: deviceName, platform }),
    });
  }

  listDevices() {
    return this.request<PairedDevice[]>("/devices");
  }

  revokeDevice(deviceId: number) {
    return this.request<{ revoked: boolean }>(`/devices/${deviceId}`, { method: "DELETE" });
  }

  getMe() {
    return this.request<UserProfile>("/users/me");
  }

  updateMe(partial: Partial<UserProfile>) {
    return this.request<UserProfile>("/users/me", {
      method: "PATCH",
      body: JSON.stringify(partial),
    });
  }

  getPreferences() {
    return this.request<UserPreferences>("/users/preferences");
  }

  updatePreferences(partial: Partial<UserPreferences>) {
    return this.request<UserPreferences>("/users/preferences", {
      method: "PATCH",
      body: JSON.stringify(partial),
    });
  }

  chat(payload: {
    session_id?: number | null;
    message: string;
    mode?: string;
    topic?: string;
    correction_mode?: string;
    duration_seconds?: number;
    include_audio?: boolean;
  }) {
    return this.request<ChatTurnResponse>("/chat", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  listSessions(limit = 20, offset = 0) {
    return this.request<{ items: Array<Record<string, unknown>>; total: number }>(
      `/sessions?limit=${limit}&offset=${offset}`
    );
  }

  getDailyPlan() {
    return this.request<{ date: string; speaking_minutes: number; steps: DailyPlanStep[] }>(
      "/learning/daily-plan"
    );
  }

  getRoadmap() {
    return this.request<Array<Record<string, unknown>>>("/learning/roadmap");
  }

  analyzeGrammar(sentence: string, includeHindi = true) {
    return this.request<GrammarAnalysis>("/grammar/analyze", {
      method: "POST",
      body: JSON.stringify({ sentence, include_hindi: includeHindi }),
    });
  }

  getMistakes() {
    return this.request<Array<Record<string, unknown>>>("/grammar/mistakes");
  }

  listVocabulary() {
    return this.request<VocabularyItem[]>("/vocabulary");
  }

  getDashboard(period: "daily" | "weekly" | "monthly" = "weekly") {
    return this.request<DashboardAnalytics>(`/analytics/dashboard?period=${period}`);
  }
}
