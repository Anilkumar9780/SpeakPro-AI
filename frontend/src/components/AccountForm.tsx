"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { AudioLines, Eye, EyeOff, Sparkles } from "lucide-react";
import { API_BASE, apiFetch } from "@/lib/api";
import { BrandLogo } from "@/components/BrandLogo";

export type Account = { id: number; full_name: string; email: string; profile_image: string | null };
type Mode = "login" | "register" | "forgot-password" | "reset-password" | "verify-email" | "auth/callback" | "profile" | "security";
const headings: Record<Mode, string> = {
  login: "Welcome back!", register: "Create your account", "forgot-password": "Forgot your password?",
  "reset-password": "Choose a new password", "verify-email": "Verify your email",
  "auth/callback": "Google sign-in", profile: "Your profile", security: "Account security",
};

function nextPage() {
  const path = new URLSearchParams(location.search).get("next") || "/dashboard";
  return /^\/(?!\/)/.test(path) && !/[\\\s%]/.test(path) ? path : "/dashboard";
}
export function logout(all = false) {
  return apiFetch("/api/v1/auth/" + (all ? "logout-all" : "logout"), { method: "POST" })
    .then(() => { location.assign("/login"); });
}

export function AccountForm({ mode }: { mode: Mode }) {
  const [account, setAccount] = useState<Account>();
  const [next, setNext] = useState("/dashboard");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [token, setToken] = useState("");
  const newPassword = ["register", "reset-password", "security"].includes(mode);
  const hasPassword = mode === "login" || newPassword;
  const privatePage = mode === "profile" || mode === "security";

  useEffect(() => {
    setNext(nextPage());
    setToken(new URLSearchParams(location.hash.slice(1)).get("token") || "");
    if (mode === "auth/callback" && new URLSearchParams(location.search).has("error")) {
      const code = new URLSearchParams(location.search).get("error");
      if (code === "cancelled") {
        setError("Google sign-in was cancelled. You can try again or sign in with email.");
      } else if (code === "link_required") {
        setError("An account with this email already exists. Sign in with your password and link Google from Security.");
      } else {
        setError("Google sign-in could not be completed. Please try again or sign in with your password.");
      }
    } else if (privatePage || mode === "auth/callback") {
      apiFetch<Account>("/api/v1/auth/me").then(user => {
        if (mode === "auth/callback") location.replace(nextPage());
        else setAccount(user);
      }).catch(e => setError(e.message));
    }
  }, [mode, privatePage]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError("");
    setMessage("");
    if (newPassword && password !== data.get("confirm")) {
      setError("The passwords do not match.");
      return;
    }
    const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") || mode;
    const body = { ...Object.fromEntries(data), token, remember: data.has("remember"), accept_terms: data.has("accept_terms") };
    const path = mode === "profile" ? "/users/profile" : mode === "security" ? "/users/change-password" : "/auth/" + action;
    setPending(true);
    try {
      const result = await apiFetch<{ message?: string }>("/api/v1" + path, {
        method: mode === "profile" ? "PATCH" : "POST", body: JSON.stringify(body),
      });
      if (action === "login" || action === "verify-email") return location.assign(next);
      if (mode === "reset-password") return location.assign("/login");
      setMessage(result.message || "Changes saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setPending(false);
    }
  }

  const labelCls = "flex flex-col gap-1 text-xs font-medium text-slate-700 dark:text-slate-200";
  const input =
    "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B5CF6] focus:outline-none dark:border-white/15 dark:bg-slate-900/90 dark:text-white";
  const button =
    "w-full rounded-xl bg-gradient-to-r from-[#6C3BFF] to-[#8B5CF6] px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-[#6C3BFF]/25 hover:brightness-105 disabled:opacity-50 transition-all";
  const google = API_BASE + "/api/v1/auth/google?next=" + encodeURIComponent(privatePage ? "/settings/security" : next);

  return (
    <main
      className={
        privatePage
          ? "mx-auto max-w-xl rounded-2xl p-6"
          : "min-h-screen w-full overflow-x-hidden bg-[#F8F9FF] dark:bg-[#0B1026] lg:grid lg:h-screen lg:grid-cols-2 lg:overflow-hidden"
      }
    >
      {!privatePage && (
        <aside className="flex flex-col justify-center gap-5 bg-gradient-to-br from-[#0B1026] via-[#4c23ae] to-[#343da2] p-8 text-white lg:h-screen lg:p-12 xl:p-16">
          <Link href="/" aria-label="Home" className="w-fit">
            <BrandLogo onDark size="md" />
          </Link>
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#8B5CF6] shadow-[0_0_55px_#8B5CF6] motion-safe:animate-pulse">
            <AudioLines size={40} color="#29E6B2" aria-hidden />
          </div>
          <h2 className="text-3xl font-extrabold leading-tight tracking-tight lg:text-4xl xl:text-5xl">
            Speak confidently.
            <br />
            Interview successfully.
          </h2>
          <p className="max-w-md text-sm text-white/85 lg:text-base">
            Practice real conversations, improve your English and prepare for your next interview with your personal AI coach.
          </p>
          <ul className="grid gap-2.5 text-xs sm:grid-cols-2 sm:text-sm">
            {[
              "Real-time AI conversations",
              "Personalized mock interviews",
              "English communication coaching",
              "Progress tracking",
            ].map((feature) => (
              <li className="flex items-center gap-2 text-white/90" key={feature}>
                <Sparkles size={15} color="#29E6B2" aria-hidden />
                {feature}
              </li>
            ))}
          </ul>
        </aside>
      )}

      <section
        className={
          privatePage
            ? "mx-auto flex w-full max-w-lg flex-col justify-center gap-4 text-slate-900 dark:text-white"
            : "mx-auto flex w-full max-w-md flex-col justify-center gap-3 px-6 py-6 text-slate-900 dark:text-white lg:h-screen lg:overflow-y-auto lg:py-4"
        }
      >
        <div className="space-y-0.5">
          <h1 className="text-2xl font-extrabold tracking-tight lg:text-[26px]">{headings[mode]}</h1>
          {mode === "login" && (
            <p className="text-xs text-slate-500 dark:text-slate-300">Sign in to continue your learning journey.</p>
          )}
        </div>

        {(mode === "login" || mode === "register" || mode === "security") && (
          <a
            className="block w-full rounded-xl border border-slate-300 bg-white px-4 py-2 text-center text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
            href={google}
          >
            {mode === "security" ? "Link Google account" : "Continue with Google"}
          </a>
        )}

        {(mode === "login" || mode === "register") && (
          <div className="flex items-center gap-3 text-xs text-slate-500 before:h-px before:flex-1 before:bg-slate-300 after:h-px after:flex-1 after:bg-slate-300 dark:text-slate-400 dark:before:bg-white/15 dark:after:bg-white/15">
            or continue with email
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-lg border border-red-500/30 bg-red-100 px-3 py-2 text-xs text-red-900 dark:bg-red-500/15 dark:text-red-200">
            {error}
          </p>
        )}
        {message && (
          <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-100 px-3 py-2 text-xs text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-200">
            {message}
          </p>
        )}

        {mode !== "auth/callback" && (mode !== "profile" || account) && (
          <form className="grid gap-2.5" onSubmit={submit}>
            {(mode === "register" || mode === "profile") && (
              <label className={labelCls}>
                Full name
                <input className={input} name="full_name" autoComplete="name" required maxLength={120} defaultValue={account?.full_name} />
              </label>
            )}
            {(["login", "register", "forgot-password"].includes(mode) || (mode === "verify-email" && !token)) && (
              <label className={labelCls}>
                Email address
                <input className={input} name="email" type="email" required autoComplete="email" />
              </label>
            )}
            {mode === "profile" && <p className="text-sm text-slate-500 dark:text-slate-300">{account?.email}</p>}
            {mode === "security" && (
              <label className={labelCls}>
                Current password
                <input className={input} name="current_password" type="password" autoComplete="current-password" required />
              </label>
            )}
            {hasPassword && (
              <label className={labelCls}>
                {newPassword ? "New password" : "Password"}
                <div className="relative">
                  <input
                    className={input + " pr-11"}
                    name="password"
                    type={visible ? "text" : "password"}
                    autoComplete={newPassword ? "new-password" : "current-password"}
                    required
                    minLength={newPassword ? 12 : 1}
                    maxLength={128}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                  <button
                    type="button"
                    aria-label={visible ? "Hide password" : "Show password"}
                    onClick={() => setVisible(!visible)}
                    className="absolute inset-y-0 right-3 flex items-center text-slate-400 hover:text-slate-200"
                  >
                    {visible ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </label>
            )}
            {newPassword && (
              <>
                <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-300">
                  <span>Strength</span>
                  <meter className="h-2.5 flex-1" min={0} max={4} value={Math.min(4, Math.floor(password.length / 4))} />
                  <span>12+ chars</span>
                </div>
                <label className={labelCls}>
                  Confirm password
                  <input className={input} name="confirm" type={visible ? "text" : "password"} required autoComplete="new-password" />
                </label>
              </>
            )}
            {mode === "login" && (
              <div className="flex items-center justify-between gap-2 text-xs">
                <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <input type="checkbox" name="remember" /> Remember me
                </label>
                <Link href="/forgot-password" className="text-[#8B5CF6] hover:underline">
                  Forgot password?
                </Link>
              </div>
            )}
            {mode === "register" && (
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input type="checkbox" name="accept_terms" required />
                <span>
                  I accept the{" "}
                  <Link href="/terms" className="text-[#8B5CF6] hover:underline">
                    Terms
                  </Link>{" "}
                  and{" "}
                  <Link href="/privacy" className="text-[#8B5CF6] hover:underline">
                    Privacy Policy
                  </Link>
                  .
                </span>
              </label>
            )}
            <button
              value={mode === "verify-email" && !token ? "resend-verification" : mode}
              disabled={pending || (mode === "reset-password" && !token)}
              className={button + " mt-1"}
            >
              {pending
                ? "Please wait..."
                : {
                    login: "Sign In",
                    register: "Create Account",
                    profile: "Save profile",
                    security: "Change password",
                    "forgot-password": "Send reset link",
                    "reset-password": "Reset Password",
                    "verify-email": token ? "Verify email" : "Resend verification",
                  }[mode]}
            </button>
          </form>
        )}

        {mode === "security" && (
          <button className={button} onClick={() => logout(true).catch((e) => setError(e.message))}>
            Sign out on all devices
          </button>
        )}

        {!privatePage && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500 dark:text-slate-400">
            <div>
              {mode === "login" ? (
                <>
                  New here?{" "}
                  <Link className="font-semibold text-[#C4B5FD] hover:underline" href="/register">
                    Create account
                  </Link>{" "}
                  ·{" "}
                  <Link href="/verify-email" className="hover:underline">
                    Resend verification
                  </Link>
                </>
              ) : (
                <Link href="/login" className="font-semibold text-[#C4B5FD] hover:underline">
                  Already have an account? Sign in
                </Link>
              )}
            </div>
            <div className="flex gap-3">
              <Link href="/terms" className="hover:text-white">
                Terms
              </Link>
              <Link href="/privacy" className="hover:text-white">
                Privacy
              </Link>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
