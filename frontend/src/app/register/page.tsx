"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { UserPlus } from "lucide-react";
import { API_BASE } from "@/lib/api";
import { PublicNavbar } from "@/components/marketing/PublicNavbar";
import { BrandLogo } from "@/components/BrandLogo";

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
                <h1 className="text-2xl font-extrabold text-white">Create Account</h1>
                <p className="text-xs text-slate-300 mt-1">
                  Optional local account for LAN pairing and multi-device sync.
                </p>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-200">Full Name</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 focus:border-[#8B5CF6] focus:outline-none text-sm text-white placeholder:text-slate-400"
                  placeholder="Your full name"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-200">Username</label>
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 focus:border-[#8B5CF6] focus:outline-none text-sm text-white placeholder:text-slate-400"
                  placeholder="Choose a username"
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
                  placeholder="Create a password"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-xl glow-btn-purple text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <UserPlus className="h-4 w-4" /> Get Started Free
              </button>
            </form>

            <div className="pt-3 border-t border-white/10 text-center text-xs text-slate-400">
              Already have an account?{" "}
              <Link href="/login" className="text-[#C4B5FD] font-semibold hover:underline">
                Log In
              </Link>
            </div>
          </motion.div>
        </main>
      </div>
    </div>
  );
}
