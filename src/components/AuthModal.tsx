"use client";

import React, { useEffect, useState } from "react";
import type { UserProfile } from "@/lib/types";

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: "login" | "register";
  onClose: () => void;
  onSuccess: (user: UserProfile) => void;
}

export function AuthModal({
  isOpen,
  initialMode = "register",
  onClose,
  onSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setError(null);
  }, [initialMode, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint =
        mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          displayName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed.");
      } else if (data.user) {
        onSuccess(data.user as UserProfile);
        onClose();
      }
    } catch {
      setError("Could not reach server. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]">
      <div className="relative w-full max-w-sm rounded-xl bg-white border border-[#1c1917]/15 shadow-xl p-6 text-[#1c1917]">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">
              {mode === "register" ? "Create account" : "Sign in"}
            </h2>
            <p className="text-xs text-[#57534e] mt-0.5">
              {mode === "register"
                ? "Keep your rendered lyric videos accessible from any session."
                : "Sign in to view your saved lyric videos."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-[#78716c] hover:text-[#1c1917] px-1.5 py-0.5"
          >
            Esc
          </button>
        </div>

        <div className="grid grid-cols-2 p-1 rounded-lg bg-[#efece7] mb-5 text-xs font-medium">
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError(null);
            }}
            className={`py-1.5 rounded-md transition ${
              mode === "register"
                ? "bg-white text-[#1c1917] shadow-xs"
                : "text-[#57534e] hover:text-[#1c1917]"
            }`}
          >
            New account
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`py-1.5 rounded-md transition ${
              mode === "login"
                ? "bg-white text-[#1c1917] shadow-xs"
                : "text-[#57534e] hover:text-[#1c1917]"
            }`}
          >
            Log in
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === "register" && (
            <div>
              <label className="block text-xs font-medium text-[#1c1917] mb-1">
                Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Jordan"
                className="w-full px-3 py-2 rounded-lg bg-[#fcfbf9] border border-[#1c1917]/15 text-sm text-[#1c1917] placeholder:text-[#a8a29e] focus:outline-none focus:border-[#1c1917]/50"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#1c1917] mb-1">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@domain.com"
              className="w-full px-3 py-2 rounded-lg bg-[#fcfbf9] border border-[#1c1917]/15 text-sm text-[#1c1917] placeholder:text-[#a8a29e] focus:outline-none focus:border-[#1c1917]/50"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1c1917] mb-1">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full px-3 py-2 rounded-lg bg-[#fcfbf9] border border-[#1c1917]/15 text-sm text-[#1c1917] placeholder:text-[#a8a29e] focus:outline-none focus:border-[#1c1917]/50"
            />
          </div>

          {error && (
            <p className="text-xs text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg bg-[#1c1917] text-white font-medium text-xs hover:bg-[#292524] transition disabled:opacity-50"
          >
            {loading
              ? "Working..."
              : mode === "register"
              ? "Create account"
              : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
