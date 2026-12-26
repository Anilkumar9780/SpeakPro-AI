"use client";

import React from "react";

export interface DiffToken {
  text: string;
  type: "equal" | "removed" | "added";
}

export function AccessibleDiff({ tokens }: { tokens: DiffToken[] }) {
  if (!tokens || tokens.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-1.5 items-center text-sm leading-relaxed" aria-label="Grammar comparison">
      {tokens.map((tok, idx) => {
        if (tok.type === "removed") {
          return (
            <span
              key={idx}
              className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-400 line-through decoration-2 border border-rose-500/30"
              title="Original (needs change)"
            >
              {tok.text}
            </span>
          );
        }
        if (tok.type === "added") {
          return (
            <span
              key={idx}
              className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 underline decoration-2 underline-offset-2 font-medium border border-emerald-500/30"
              title="Suggested correction"
            >
              {tok.text}
            </span>
          );
        }
        return (
          <span key={idx} className="text-foreground">
            {tok.text}
          </span>
        );
      })}
    </div>
  );
}
