"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { APP_NAME, t } from "@himalaya/shared";
import { BrandMark } from "@/components/Icon";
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
    <main className="flex min-h-screen bg-page text-ink">
      <div className="hidden flex-1 flex-col justify-between bg-ink p-12 text-white lg:flex">
        <BrandMark className="h-10 self-start" />
        <p className="max-w-sm text-3xl font-semibold leading-snug tracking-tight">
          {APP_NAME}
        </p>
        <BrandMark className="h-24 self-end text-accent" />
      </div>

      <div className="flex flex-1 items-center justify-center px-4 py-8">
        <div className="w-full max-w-sm rounded-3xl border border-line bg-surface p-6 sm:p-8">
          <BrandMark className="mb-6 h-8 text-accent lg:hidden" />
          <h1 className="text-headline">{APP_NAME}</h1>

        {displayError ? (
          <div
            role="alert"
            className="mt-6 rounded-xl border border-line bg-warn-soft px-4 py-4 text-base text-warn"
          >
            {displayError}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-6 space-y-6">
          <div>
            <label
              htmlFor="loginId"
              className="block text-base font-medium text-ink"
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
              className="mt-2 min-h-12 w-full rounded-xl border border-field bg-surface px-4 py-4 text-base text-ink focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-base font-medium text-ink"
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
              className="mt-2 min-h-12 w-full rounded-xl border border-field bg-surface px-4 py-4 text-base text-ink focus:border-accent focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="min-h-12 w-full rounded-xl bg-accent px-4 py-4 text-base font-semibold text-white transition-colors hover:bg-accent-strong disabled:opacity-50"
          >
            {submitting ? t("signingInButton") : t("signInButton")}
          </button>
        </form>
        </div>
      </div>
    </main>
  );
}
