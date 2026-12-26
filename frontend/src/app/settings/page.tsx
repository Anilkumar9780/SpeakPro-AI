"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Cpu, Database, Download, HardDrive, RefreshCw, Shield, Trash2 } from "lucide-react";
import { API_BASE, apiFetch } from "@/lib/api";
import { useAppStore } from "@/store/useAppStore";

interface HealthResponse {
  status: string;
  ollama: { connected: boolean; models: string[]; url: string; error?: string };
  stt: { loaded: boolean; model: string; device: string };
  tts: { active_engine: string; kokoro_models_present: boolean };
  hardware: {
    cpu_name: string;
    cpu_cores: number;
    cpu_threads: number;
    ram_total_gb: number;
    ram_available_gb: number;
    disk_free_gb: number;
    gpu: { available: boolean; name: string | null; vram_total_mb: number; vram_free_mb: number };
  };
  recommended_models: {
    llm_primary: string;
    whisper_model: string;
    tts_primary: string;
  };
  memory_usage_pct: number;
}

interface MemoryData {
  facts: Array<{ id: number; category: string; fact_key: string; fact_value: string }>;
}

interface PairedDevice {
  id: number;
  device_name: string;
  platform: string;
  trusted: boolean;
  last_seen_at: string;
}

interface PairingInfo {
  pairing_code: string;
  expires_in_seconds: number;
  lan_urls: string[];
  qr_payload: string;
}

export default function SettingsPage() {
  const { settings, updateSettings, theme, toggleTheme } = useAppStore();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [memory, setMemory] = useState<MemoryData | null>(null);
  const [factKey, setFactKey] = useState("");
  const [factValue, setFactValue] = useState("");
  const [devices, setDevices] = useState<PairedDevice[]>([]);
  const [pairingInfo, setPairingInfo] = useState<PairingInfo | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [h, m, d] = await Promise.all([
      apiFetch<HealthResponse>("/api/health"),
      apiFetch<MemoryData>("/api/memory"),
      apiFetch<PairedDevice[]>("/api/v1/devices").catch(() => []),
    ]);
    setHealth(h);
    setMemory(m);
    setDevices(d);
  }, []);

  useEffect(() => {
    loadAll().catch(() => {});
  }, [loadAll]);

  const handleSettingChange = async (partial: Record<string, unknown>) => {
    await updateSettings(partial);
    setSavedNotice("Settings saved locally.");
    setTimeout(() => setSavedNotice(null), 2000);
  };

  const addFact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!factKey.trim() || !factValue.trim()) return;
    await apiFetch("/api/memory", {
      method: "POST",
      body: JSON.stringify({ category: "preference", fact_key: factKey, fact_value: factValue }),
    });
    setFactKey("");
    setFactValue("");
    await loadAll();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Settings & System Health</h1>
          <p className="text-sm text-muted-foreground">
            100% offline-capable local configuration, hardware diagnostics, and personalized AI memory
          </p>
        </div>
        {savedNotice && <span className="text-xs text-emerald-400 font-medium">{savedNotice}</span>}
      </div>

      {/* System Health */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Cpu className="h-4 w-4 text-indigo-400" /> System Health & Hardware
          </h2>
          <button
            onClick={() => loadAll()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs hover:bg-muted"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>

        {health && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-3.5 rounded-lg bg-muted/40 border border-border space-y-1">
              <div className="font-semibold">Local AI & Audio Engines</div>
              <div>
                Ollama:{" "}
                <span className={health.ollama.connected ? "text-emerald-400" : "text-rose-400"}>
                  {health.ollama.connected ? "Connected" : "Offline"}
                </span>
              </div>
              <div>Installed Models: {health.ollama.models.join(", ") || "None detected"}</div>
              <div>STT: {health.stt.model} ({health.stt.device})</div>
              <div>TTS: {health.tts.active_engine}</div>
            </div>

            <div className="p-3.5 rounded-lg bg-muted/40 border border-border space-y-1">
              <div className="font-semibold">Compute & Memory</div>
              <div>CPU: {health.hardware.cpu_cores}C / {health.hardware.cpu_threads}T</div>
              <div>RAM: {health.hardware.ram_available_gb} / {health.hardware.ram_total_gb} GB free</div>
              <div>Disk Free: {health.hardware.disk_free_gb} GB</div>
              <div>
                GPU:{" "}
                {health.hardware.gpu.available
                  ? `${health.hardware.gpu.name} (${health.hardware.gpu.vram_total_mb} MB)`
                  : "CPU-only mode"}
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-muted/40 border border-border space-y-1">
              <div className="font-semibold flex items-center gap-1">
                <HardDrive className="h-3.5 w-3.5 text-indigo-400" /> Hardware-Recommended Models
              </div>
              <div>Primary LLM: {health.recommended_models.llm_primary}</div>
              <div>Whisper STT: {health.recommended_models.whisper_model}</div>
              <div>TTS Engine: {health.recommended_models.tts_primary}</div>
            </div>
          </div>
        )}
      </div>

      {/* Model & Coach Preferences */}
      {settings && (
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-base font-semibold">AI Coach & Privacy Preferences</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1">
              <label className="text-muted-foreground">Ollama LLM Model</label>
              <input
                value={settings.llm_model}
                onChange={(e) => handleSettingChange({ llm_model: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border"
              />
            </div>
            <div className="space-y-1">
              <label className="text-muted-foreground">Whisper Speech Recognition Model</label>
              <select
                value={settings.whisper_model}
                onChange={(e) => handleSettingChange({ whisper_model: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border"
              >
                <option value="tiny.en">tiny.en (Fastest)</option>
                <option value="base.en">base.en (Balanced - Recommended)</option>
                <option value="small.en">small.en (Higher Accuracy)</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-muted-foreground">Default Correction Mode</label>
              <select
                value={settings.correction_mode}
                onChange={(e) => handleSettingChange({ correction_mode: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border"
              >
                <option value="instant">Instant Correction</option>
                <option value="conversation">Conversation Mode</option>
                <option value="strict">Strict Teacher Mode</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-muted-foreground">Theme</label>
              <button
                onClick={toggleTheme}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-left capitalize"
              >
                Current: {theme} (Click to toggle)
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-2 text-xs">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={settings.show_hindi_explanations}
                onChange={(e) => handleSettingChange({ show_hindi_explanations: e.target.checked })}
              />
              Enable Hindi explanations
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={settings.save_audio_recordings}
                onChange={(e) => handleSettingChange({ save_audio_recordings: e.target.checked })}
              />
              Save local audio recordings (off by default for privacy)
            </label>
          </div>
        </div>
      )}

      {/* Local AI Memory Management */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Database className="h-4 w-4 text-emerald-400" /> Local AI Memory
          </h2>
          <div className="flex gap-2">
            <a
              href={`${API_BASE}/api/memory/export`}
              download="flexspeak-memory.json"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs"
            >
              <Download className="h-3.5 w-3.5" /> Export JSON
            </a>
            <button
              onClick={async () => {
                if (confirm("Delete all local conversation history, mistakes, and memory facts?")) {
                  await apiFetch("/api/memory/clear-all", { method: "DELETE" });
                  await loadAll();
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/30 text-rose-400 text-xs"
            >
              <Shield className="h-3.5 w-3.5" /> Clear All Data
            </button>
          </div>
        </div>

        <form onSubmit={addFact} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            value={factKey}
            onChange={(e) => setFactKey(e.target.value)}
            placeholder="Memory key (e.g. Target Company)"
            className="px-3 py-2 rounded-lg bg-background border border-border text-xs"
          />
          <input
            value={factValue}
            onChange={(e) => setFactValue(e.target.value)}
            placeholder="Value (e.g. Remote US SaaS Startup)"
            className="px-3 py-2 rounded-lg bg-background border border-border text-xs"
          />
          <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-500 text-white text-xs font-medium">
            Save Memory Fact
          </button>
        </form>

        <div className="space-y-2">
          {memory?.facts.map((f) => (
            <div key={f.id} className="flex items-center justify-between p-2.5 rounded-lg bg-muted/40 border border-border text-xs">
              <div>
                <span className="font-semibold">{f.fact_key}: </span>
                <span className="text-muted-foreground">{f.fact_value}</span>
              </div>
              <button
                onClick={async () => {
                  await apiFetch(`/api/memory/${f.id}`, { method: "DELETE" });
                  await loadAll();
                }}
                className="text-rose-400 p-1"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Mobile Device Pairing & Trusted Devices */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Mobile App Pairing (Local Wi-Fi)</h2>
            <p className="text-xs text-muted-foreground">
              Connect your Android or iOS FlexSpeak app to this Windows laptop using a short-lived pairing code.
            </p>
          </div>
          <button
            onClick={async () => {
              const res = await apiFetch<PairingInfo>("/api/v1/devices/pairing-code", { method: "POST" });
              setPairingInfo(res);
            }}
            className="px-4 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-semibold"
          >
            Generate Pairing Code
          </button>
        </div>

        {pairingInfo && (
          <div className="p-4 rounded-lg bg-indigo-500/10 border border-indigo-500/30 space-y-1.5 text-xs">
            <div className="text-sm font-bold tracking-widest text-indigo-400">
              Code: {pairingInfo.pairing_code}
            </div>
            <div>LAN Server URLs: {pairingInfo.lan_urls.join(" , ")}</div>
            <div className="text-[11px] text-muted-foreground break-all">
              QR Payload: {pairingInfo.qr_payload}
            </div>
          </div>
        )}

        <div className="space-y-2">
          {devices.map((d) => (
            <div key={d.id} className="flex items-center justify-between p-2.5 rounded-lg bg-muted/40 border border-border text-xs">
              <div>
                <span className="font-semibold">{d.device_name}</span> ({d.platform}) •{" "}
                <span className={d.trusted ? "text-emerald-400" : "text-rose-400"}>
                  {d.trusted ? "Trusted" : "Revoked"}
                </span>
              </div>
              {d.trusted && (
                <button
                  onClick={async () => {
                    await apiFetch(`/api/v1/devices/${d.id}`, { method: "DELETE" });
                    await loadAll();
                  }}
                  className="text-rose-400 hover:underline"
                >
                  Revoke Access
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
