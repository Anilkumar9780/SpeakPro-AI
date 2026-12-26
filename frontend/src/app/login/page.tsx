"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowRight, Lock } from "lucide-react";
import { API_BASE } from "@/lib/api";
import { PublicNavbar } from "@/components/marketing/PublicNavbar";
import { BrandLogo } from "@/components/BrandLogo";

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
    <div className="min-h-screen bg-animated-navy text-slate-100 relative overflow-x-clip">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-30 bg-cover bg-center"
        style={{ backgroundImage: "url('/flexspeak-ai-dashboard-background.png')" }}
      />
      <div className="relative z-10">
        <PublicNavbar dark />
        <main className="max-w-md mx-auto px-4 py-16">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="rounded-3xl bg-[#0D1330]/80 border border-[#8B5CF6]/30 backdrop-blur-xl p-8 shadow-2xl space-y-6"
          >
            <div className="flex flex-col items-center text-center space-y-3">
              <BrandLogo onDark size="lg" />
              <div>
                <h1 className="text-2xl font-extrabold text-white">Log In</h1>
                <p className="text-xs text-slate-300 mt-1">Sign in or continue directly in local personal mode.</p>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-200">Username</label>
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 focus:border-[#8B5CF6] focus:outline-none text-sm text-white placeholder:text-slate-400"
                  placeholder="Enter your username"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-200">Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 focus:border-[#8B5CF6] focus:outline-none text-sm text-white placeholder:text-slate-400"
                  placeholder="••••••••"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-xl glow-btn-purple text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <Lock className="h-4 w-4" /> Log In
              </button>
            </form>

            <div className="pt-3 border-t border-white/10 flex flex-col gap-2.5 text-center text-xs">
              <Link
                href="/dashboard"
                className="font-semibold text-[#29E6B2] hover:underline inline-flex items-center justify-center gap-1"
              >
                Continue Locally to Dashboard <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <span className="text-slate-400">
                Need an account?{" "}
                <Link href="/register" className="text-[#C4B5FD] font-semibold hover:underline">
                  Register
                </Link>
              </span>
            </div>
          </motion.div>
        </main>
      </div>
    </div>
  );
}
