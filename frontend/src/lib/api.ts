export const API_BASE = process.env.NEXT_PUBLIC_API_BASE || (typeof window !== "undefined" && window.location.hostname === "localhost"
  ? "http://localhost:8000" : "http://127.0.0.1:8000");
export const WS_BASE = API_BASE.replace(/^http/, "ws");

export function backendFetch(input: RequestInfo | URL, init?: RequestInit) {
  return fetch(input, { ...init, credentials: "include" });
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await backendFetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      detail = typeof data.detail === "string" ? data.detail : Array.isArray(data.detail)
        ? data.detail.map((item: { msg: string }) => item.msg).join(". ") : detail;
    } catch {
      // ignore
    }
    throw Object.assign(new Error(detail), { status: res.status });
  }
  return res.json() as Promise<T>;
}
