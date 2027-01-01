"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { t } from "@himalaya/shared";
import { useAuth } from "@/context/AuthContext";

export default function LoginPage() {
  const {
    user,
    workspace,
    loading,
    error,
    lastWorkspaceId,
    clearError,
    signIn,
  } = useAuth();
  const router = useRouter();

  const [workspaceInput, setWorkspaceInput] = useState<string | null>(null);
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const effectiveWorkspaceId = workspaceInput ?? lastWorkspaceId;

  useEffect(() => {
    if (!loading && user && workspace) {
      router.replace("/");
    }
  }, [loading, user, workspace, router]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    clearError();

    if (!effectiveWorkspaceId.trim() || !loginId.trim() || !password) {
      setLocalError(t("errorMissingFields"));
      return;
    }

    setSubmitting(true);
    const ok = await signIn({
      workspaceId: effectiveWorkspaceId,
      loginId,
      password,
    });
    setSubmitting(false);
    if (ok) {
      router.replace("/");
    }
  }

  const displayError = localError || error;

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-50 p-4 text-zinc-900">
      <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
          {t("appName")}
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          {t("loginTitle")}
        </h1>
        <p className="mt-1 text-sm text-zinc-600">{t("loginSubtitle")}</p>

        {displayError ? (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {displayError}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="workspaceId"
              className="block text-sm font-medium text-zinc-700"
            >
              {t("workspaceIdLabel")}
            </label>
            <input
              id="workspaceId"
              type="text"
              autoComplete="organization"
              placeholder={t("workspaceIdPlaceholder")}
              value={effectiveWorkspaceId}
              onChange={(e) => setWorkspaceInput(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="loginId"
              className="block text-sm font-medium text-zinc-700"
            >
              {t("userIdLabel")}
            </label>
            <input
              id="loginId"
              type="text"
              autoComplete="username"
              placeholder={t("userIdPlaceholder")}
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-sm font-medium text-zinc-700"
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
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-700 disabled:opacity-50"
          >
            {submitting ? t("signingInButton") : t("signInButton")}
          </button>
        </form>

        <p className="mt-6 border-t border-zinc-100 pt-4 text-center text-xs text-zinc-600">
          {t("firstTimePrompt")}{" "}
          <Link
            href="/setup"
            className="font-medium text-zinc-900 underline underline-offset-2"
          >
            {t("goToSetupLink")}
          </Link>
        </p>
      </div>
    </main>
  );
}
