"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { API_BASE } from "@/lib/api";
import { PublicNavbar } from "@/components/marketing/PublicNavbar";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Login failed");
      if (data.access_token) localStorage.setItem("flexspeak_token", data.access_token);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FF] text-[#0B1026]">
      <PublicNavbar />
      <main className="max-w-md mx-auto px-4 py-16">
        <div className="rounded-3xl bg-white border border-slate-200 p-8 shadow-lg space-y-5">
          <div>
            <h1 className="text-2xl font-extrabold">Log In</h1>
            <p className="text-xs text-slate-600 mt-1">Sign in or continue directly in local personal mode.</p>
          </div>
          {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">{error}</div>}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold">Username</label>
              <input value={username} onChange={(e) => setUsername(e.target.value)} required className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">Password</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm" />
            </div>
            <button type="submit" className="w-full py-3 rounded-xl bg-[#6C3BFF] text-white text-sm font-semibold">
              Log In
            </button>
          </form>
          <div className="pt-2 border-t border-slate-100 flex flex-col gap-2 text-center text-xs">
            <Link href="/dashboard" className="font-semibold text-[#6C3BFF] hover:underline">
              Continue Locally to Dashboard →
            </Link>
            <span className="text-slate-500">
              Need an account? <Link href="/register" className="text-[#6C3BFF] font-semibold">Register</Link>
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
