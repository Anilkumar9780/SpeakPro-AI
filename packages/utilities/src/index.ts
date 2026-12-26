import type { OfflineSyncMutation } from "@flexspeak/shared-types";

export function formatCallDuration(totalSeconds: number): string {
  const mins = Math.floor(Math.max(0, totalSeconds) / 60)
    .toString()
    .padStart(2, "0");
  const secs = Math.floor(Math.max(0, totalSeconds) % 60)
    .toString()
    .padStart(2, "0");
  return `${mins}:${secs}`;
}

export function toWebSocketUrl(httpUrl: string, path = "/api/v1/ws/voice"): string {
  const clean = httpUrl.trim().replace(/\/+$/, "");
  const wsBase = clean.replace(/^http/i, "ws");
  return `${wsBase}${path}`;
}

export function deduplicateMutations(mutations: OfflineSyncMutation[]): OfflineSyncMutation[] {
  const seen = new Set<string>();
  const result: OfflineSyncMutation[] = [];
  for (const m of mutations) {
    if (!seen.has(m.client_id)) {
      seen.add(m.client_id);
      result.push(m);
    }
  }
  return result;
}

export function parseQrPairingPayload(raw: string): { serverUrl: string; pairingCode: string } | null {
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed.server_url === "string" && typeof parsed.pairing_code === "string") {
      return { serverUrl: parsed.server_url, pairingCode: parsed.pairing_code };
    }
  } catch {
    // ignore
  }
  return null;
}
