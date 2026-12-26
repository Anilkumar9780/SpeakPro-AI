import React from "react";

interface BrandLogoProps {
  /** Force dark-surface colors (white "Speak" + glowing purple "Pro") */
  onDark?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_MAP = {
  sm: { icon: "h-6 w-auto", text: "text-lg" },
  md: { icon: "h-8 w-auto", text: "text-xl" },
  lg: { icon: "h-10 w-auto", text: "text-2xl" },
};

export function BrandLogo({ onDark, size = "md", className = "" }: BrandLogoProps) {
  const s = SIZE_MAP[size];
  const speakColor =
    onDark === true
      ? "text-white"
      : onDark === false
      ? "text-[#0B1026]"
      : "text-[#0B1026] dark:text-white";

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      {/* 5-bar neon-purple soundwave emblem matching the uploaded SpeakPro logo */}
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${s.icon} shrink-0`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="speakproWave" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9333EA" />
            <stop offset="50%" stopColor="#6C3BFF" />
            <stop offset="100%" stopColor="#4318FF" />
          </linearGradient>
        </defs>
        <rect x="4" y="25" width="8" height="14" rx="4" fill="url(#speakproWave)" />
        <rect x="16" y="15" width="8" height="34" rx="4" fill="url(#speakproWave)" />
        <rect x="28" y="4" width="8" height="56" rx="4" fill="url(#speakproWave)" />
        <rect x="40" y="15" width="8" height="34" rx="4" fill="url(#speakproWave)" />
        <rect x="52" y="25" width="8" height="14" rx="4" fill="url(#speakproWave)" />
      </svg>

      <span className={`${s.text} font-extrabold tracking-tight leading-none inline-flex items-center gap-1.5`}>
        <span>
          <span className={speakColor}>Speak</span>
          <span className="bg-gradient-to-r from-[#8B5CF6] to-[#5B2EFF] bg-clip-text text-transparent">
            Pro
          </span>
        </span>
        <span className="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tracking-wider uppercase bg-gradient-to-r from-[#6C3BFF] to-[#8B5CF6] text-white leading-none shadow-sm">
          AI
        </span>
      </span>
    </span>
  );
}
