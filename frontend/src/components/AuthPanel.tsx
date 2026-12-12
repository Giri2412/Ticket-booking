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
    <section className="rounded-xl border border-[#1f1b16]/10 bg-[#fdfbf7] p-6 shadow-[0_1px_2px_rgba(31,27,22,0.05)]">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1f1b16]/10 pb-4">
        <div>
          <h2 className="text-lg font-medium text-[#1f1b16]">
            {mode === "login" ? "Sign in to reserve seats" : "Create an account"}
          </h2>
          <p className="text-sm text-[#5e554a]">
            {mode === "login"
              ? "Access your bookings and digital ticket passes"
              : "Password must be at least 6 characters"}
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-[#1f1b16]/10 bg-[#efe9df] p-1 text-xs">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`rounded-md px-3 py-1.5 font-medium transition-colors duration-150 ${
              mode === "login"
                ? "bg-[#fdfbf7] text-[#1f1b16] shadow-[0_1px_2px_rgba(31,27,22,0.08)]"
                : "text-[#5e554a] hover:text-[#1f1b16]"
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
                ? "bg-[#fdfbf7] text-[#1f1b16] shadow-[0_1px_2px_rgba(31,27,22,0.08)]"
                : "text-[#5e554a] hover:text-[#1f1b16]"
            }`}
          >
            Register
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-3">
        {mode === "register" && (
          <label className="block text-xs font-medium text-[#5e554a]">
            Full name
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Alice Johnson"
              className="mt-1.5 w-full rounded-lg border border-[#1f1b16]/15 bg-[#f7f4ee] px-3 py-2 text-sm text-[#1f1b16] placeholder-[#7b7266] focus:border-[#b84a27] focus:bg-[#fdfbf7] focus:outline-none"
            />
          </label>
        )}

        <label className="block text-xs font-medium text-[#5e554a]">
          Email
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="mt-1.5 w-full rounded-lg border border-[#1f1b16]/15 bg-[#f7f4ee] px-3 py-2 text-sm text-[#1f1b16] placeholder-[#7b7266] focus:border-[#b84a27] focus:bg-[#fdfbf7] focus:outline-none"
          />
        </label>

        <label className="block text-xs font-medium text-[#5e554a]">
          Password
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 6 characters"
            className="mt-1.5 w-full rounded-lg border border-[#1f1b16]/15 bg-[#f7f4ee] px-3 py-2 text-sm text-[#1f1b16] placeholder-[#7b7266] focus:border-[#b84a27] focus:bg-[#fdfbf7] focus:outline-none"
          />
        </label>

        <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-4 pt-1">
          {error ? (
            <p className="text-xs font-medium text-[#b91c1c]" role="alert">
              {error}
            </p>
          ) : (
            <span className="font-mono text-xs text-[#7b7266]">
              Demo admin: admin@eventora.local / Admin123!
            </span>
          )}
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-[#1f1b16] px-5 py-2 text-sm font-medium text-[#fdfbf7] transition-colors duration-150 hover:bg-[#352f28] disabled:opacity-50"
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
