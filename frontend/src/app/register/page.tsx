"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { API_BASE } from "@/lib/api";
import { PublicNavbar } from "@/components/marketing/PublicNavbar";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, username, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Registration failed");
      if (data.access_token) localStorage.setItem("flexspeak_token", data.access_token);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not register.");
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FF] text-[#0B1026]">
      <PublicNavbar />
      <main className="max-w-md mx-auto px-4 py-16">
        <div className="rounded-3xl bg-white border border-slate-200 p-8 shadow-lg space-y-5">
          <div>
            <h1 className="text-2xl font-extrabold">Create Account</h1>
            <p className="text-xs text-slate-600 mt-1">Optional local account for LAN pairing and multi-device sync.</p>
          </div>
          {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">{error}</div>}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold">Full Name</label>
              <input value={name} onChange={(e) => setName(e.target.value)} required className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">Username</label>
              <input value={username} onChange={(e) => setUsername(e.target.value)} required className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">Password</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm" />
            </div>
            <button type="submit" className="w-full py-3 rounded-xl bg-[#6C3BFF] text-white text-sm font-semibold">
              Get Started Free
            </button>
          </form>
          <div className="pt-2 border-t border-slate-100 text-center text-xs text-slate-500">
            Already have an account? <Link href="/login" className="text-[#6C3BFF] font-semibold">Log In</Link>
          </div>
        </div>
      </main>
    </div>
  );
}
