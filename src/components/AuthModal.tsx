"use client";

import React, { useState } from "react";
import { ShieldCheck, X } from "lucide-react";

export interface ClientAuthUser {
  id: string;
  name: string;
  email: string;
  role: "member" | "moderator";
  ageGroup: "adult_18_plus" | "minor_restricted";
  verified: boolean;
  communityCode: string | null;
}

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: ClientAuthUser) => void;
}

export function AuthModal({ open, onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [ageGroup, setAgeGroup] = useState<"adult_18_plus" | "minor_restricted">(
    "adult_18_plus"
  );
  const [communityCode, setCommunityCode] = useState("DELHI-CENTRAL");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleDemoLogin() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "demo@breathetogether.local",
          password: "BreatheDemo2026!",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Demo login failed");
      onAuthenticated(data.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo login failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { email, password }
          : { name, email, password, ageGroup, communityCode };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Authentication failed");
      onAuthenticated(data.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#dce7dc] bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#14532d]" />
            <h2 id="auth-modal-title" className="text-lg font-semibold">
              {mode === "login" ? "Sign in to BreatheTogether" : "Create Account"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="rounded-lg p-1.5 text-[#5c7262] hover:bg-[#eef4ee]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleDemoLogin}
          disabled={loading}
          className="mb-4 w-full rounded-xl border border-[#16a34a]/40 bg-[#eef7ef] px-4 py-2.5 text-sm font-medium text-[#14532d] hover:bg-[#e1f1e3] disabled:opacity-50"
        >
          Quick Sign-In: Verified Demo Adult Account
        </button>

        {error && (
          <div
            role="alert"
            className="mb-3 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === "register" && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-medium text-[#4b6352] mb-1">
                Full Name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-[#dce7dc] px-3 py-2 text-sm focus:border-[#14532d] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-[#4b6352] mb-1">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-[#dce7dc] px-3 py-2 text-sm focus:border-[#14532d] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-[#4b6352] mb-1">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-[#dce7dc] px-3 py-2 text-sm focus:border-[#14532d] focus:outline-none"
            />
          </div>

          {mode === "register" && (
            <>
              <div>
                <label htmlFor="auth-age" className="block text-xs font-medium text-[#4b6352] mb-1">
                  Age Group (Community Safety Policy)
                </label>
                <select
                  id="auth-age"
                  value={ageGroup}
                  onChange={(e) =>
                    setAgeGroup(
                      e.target.value as "adult_18_plus" | "minor_restricted"
                    )
                  }
                  className="w-full rounded-lg border border-[#dce7dc] px-3 py-2 text-sm bg-white"
                >
                  <option value="adult_18_plus">Adult (18+)</option>
                  <option value="minor_restricted">
                    Under 18 (Shared travel & private meetups restricted)
                  </option>
                </select>
              </div>
              <div>
                <label htmlFor="auth-code" className="block text-xs font-medium text-[#4b6352] mb-1">
                  Community Verification Code (optional, 4+ chars to verify)
                </label>
                <input
                  id="auth-code"
                  type="text"
                  value={communityCode}
                  onChange={(e) => setCommunityCode(e.target.value)}
                  className="w-full rounded-lg border border-[#dce7dc] px-3 py-2 text-sm"
                />
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#14532d] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
          >
            {loading
              ? "Please wait..."
              : mode === "login"
                ? "Sign In"
                : "Create Account"}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-[#5c7262]">
          {mode === "login" ? "New to BreatheTogether?" : "Already registered?"}{" "}
          <button
            type="button"
            onClick={() => setMode(mode === "login" ? "register" : "login")}
            className="font-semibold text-[#14532d] underline"
          >
            {mode === "login" ? "Create an account" : "Sign in"}
          </button>
        </p>
      </div>
    </div>
  );
}
