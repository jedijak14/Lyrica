"use client";

import React, { useState } from "react";
import { X, User, Lock, Mail, Sparkles, Loader2 } from "lucide-react";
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
      setError("Network error while contacting server.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
      <div className="relative w-full max-w-md rounded-2xl bg-zinc-900 border border-white/15 shadow-2xl overflow-hidden">
        {/* Smoky ambient header */}
        <div className="relative px-6 pt-6 pb-5 bg-gradient-to-br from-zinc-800/80 via-zinc-900 to-zinc-950 border-b border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/10 text-xs font-medium text-white/90 mb-3">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            Lyrica Studio Account
          </div>
          <h2 className="text-xl font-bold text-white">
            {mode === "register"
              ? "Create your Lyrica account"
              : "Welcome back to Lyrica"}
          </h2>
          <p className="text-xs text-zinc-400 mt-1">
            {mode === "register"
              ? "Save, replay, and download all your 480p–4K Braccato lyric videos in your personal library."
              : "Sign in to access your saved lyric videos and studio presets."}
          </p>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 p-1.5 mx-6 mt-5 rounded-xl bg-zinc-950 border border-white/10">
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError(null);
            }}
            className={`py-2 text-xs font-semibold rounded-lg transition ${
              mode === "register"
                ? "bg-white text-zinc-950 shadow"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            Create Account
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`py-2 text-xs font-semibold rounded-lg transition ${
              mode === "login"
                ? "bg-white text-zinc-950 shadow"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            Log In
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {mode === "register" && (
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Creator / Studio Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Jordan Rivers"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-zinc-950 border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/35"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-zinc-950 border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/35"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-zinc-950 border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/35"
              />
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-xl bg-white text-zinc-950 font-semibold text-sm hover:bg-zinc-200 transition flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {mode === "register" ? "Create Account" : "Log In to Library"}
          </button>
        </form>
      </div>
    </div>
  );
}
