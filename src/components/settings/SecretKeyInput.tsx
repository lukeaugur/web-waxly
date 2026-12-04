"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

interface SecretKeyInputProps {
  label: string;
  toggleAriaLabel?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  compact?: boolean;
}

/** Password-masked API key input with show/hide toggle. */
export function SecretKeyInput({
  label,
  toggleAriaLabel,
  value,
  onChange,
  placeholder,
  compact = false,
}: SecretKeyInputProps) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative flex-1">
      <input
        type={visible ? "text" : "password"}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`w-full rounded-xl border border-border bg-card ${
          compact ? "px-3 py-2 pr-9" : "px-3.5 py-2 pr-10"
        } text-base text-foreground placeholder:text-muted-foreground focus-visible:border-amber-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm`}
      />
      <button
        type="button"
        aria-label={toggleAriaLabel ?? (visible ? `Hide ${label}` : `Show ${label}`)}
        onClick={() => setVisible((v) => !v)}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}
