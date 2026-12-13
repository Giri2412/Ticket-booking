import { useState, type FormEvent } from "react";
import { api } from "../api";
import type { User } from "../types";

interface AuthPanelProps {
  onAuthenticated: (user: User, token: string) => void;
}

export function AuthPanel({ onAuthenticated }: AuthPanelProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result =
        mode === "login"
          ? await api.login({ email, password })
          : await api.register({ name, email, password });
      onAuthenticated(result.user, result.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-xl border border-[#111827]/10 bg-[#ffffff] p-6 shadow-[0_1px_2px_rgba(17,24,39,0.05)]">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#111827]/10 pb-4">
        <div>
          <h2 className="text-lg font-medium text-[#111827]">
            {mode === "login" ? "Sign in to reserve seats" : "Create an account"}
          </h2>
          <p className="text-sm text-[#4b5565]">
            {mode === "login"
              ? "Access your bookings and digital ticket passes"
              : "Password must be at least 6 characters"}
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-[#111827]/10 bg-[#eceff4] p-1 text-xs">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`rounded-md px-3 py-1.5 font-medium transition-colors duration-150 ${
              mode === "login"
                ? "bg-[#ffffff] text-[#111827] shadow-[0_1px_2px_rgba(17,24,39,0.08)]"
                : "text-[#4b5565] hover:text-[#111827]"
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError(null);
            }}
            className={`rounded-md px-3 py-1.5 font-medium transition-colors duration-150 ${
              mode === "register"
                ? "bg-[#ffffff] text-[#111827] shadow-[0_1px_2px_rgba(17,24,39,0.08)]"
                : "text-[#4b5565] hover:text-[#111827]"
            }`}
          >
            Register
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-3">
        {mode === "register" && (
          <label className="block text-xs font-medium text-[#4b5565]">
            Full name
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Alice Johnson"
              className="mt-1.5 w-full rounded-lg border border-[#111827]/15 bg-[#f5f7fa] px-3 py-2 text-sm text-[#111827] placeholder-[#6b7487] focus:border-[#1d4ed8] focus:bg-[#ffffff] focus:outline-none"
            />
          </label>
        )}

        <label className="block text-xs font-medium text-[#4b5565]">
          Email
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="mt-1.5 w-full rounded-lg border border-[#111827]/15 bg-[#f5f7fa] px-3 py-2 text-sm text-[#111827] placeholder-[#6b7487] focus:border-[#1d4ed8] focus:bg-[#ffffff] focus:outline-none"
          />
        </label>

        <label className="block text-xs font-medium text-[#4b5565]">
          Password
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 6 characters"
            className="mt-1.5 w-full rounded-lg border border-[#111827]/15 bg-[#f5f7fa] px-3 py-2 text-sm text-[#111827] placeholder-[#6b7487] focus:border-[#1d4ed8] focus:bg-[#ffffff] focus:outline-none"
          />
        </label>

        <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-4 pt-1">
          {error ? (
            <p className="text-xs font-medium text-[#dc2626]" role="alert">
              {error}
            </p>
          ) : (
            <span className="font-mono text-xs text-[#6b7487]">
              Demo admin: admin@eventora.local / Admin123!
            </span>
          )}
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-[#111827] px-5 py-2 text-sm font-medium text-[#ffffff] transition-colors duration-150 hover:bg-[#1f2937] disabled:opacity-50"
          >
            {loading
              ? "Submitting..."
              : mode === "login"
                ? "Sign In"
                : "Create Account"}
          </button>
        </div>
      </form>
    </section>
  );
}
