"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { APP_NAME, t } from "@himalaya/shared";
import { useAuth } from "@/context/AuthContext";

export default function LoginPage() {
  const { user, loading, error, clearError, signIn } = useAuth();
  const router = useRouter();

  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && user) {
      router.replace("/");
    }
  }, [loading, user, router]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    clearError();

    if (!loginId.trim() || !password) {
      setLocalError(t("errorMissingFields"));
      return;
    }

    setSubmitting(true);
    const ok = await signIn({ loginId, password });
    setSubmitting(false);
    if (ok) {
      router.replace("/");
    }
  }

  const displayError = localError || error;

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 py-8 text-zinc-900">
      <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
          {APP_NAME}
        </h1>

        {displayError ? (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-base text-red-700"
          >
            {displayError}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <label
              htmlFor="loginId"
              className="block text-base font-medium text-zinc-800"
            >
              {t("userIdLabel")}
            </label>
            <input
              id="loginId"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              placeholder={t("userIdPlaceholder")}
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              className="mt-2 min-h-[48px] w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-base text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-base font-medium text-zinc-800"
            >
              {t("passwordLabel")}
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder={t("passwordPlaceholder")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-2 min-h-[48px] w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-base text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[48px] w-full rounded-xl bg-zinc-900 px-4 py-3 text-base font-semibold text-white transition-colors hover:bg-zinc-700 disabled:opacity-50"
          >
            {submitting ? t("signingInButton") : t("signInButton")}
          </button>
        </form>
      </div>
    </main>
  );
}
