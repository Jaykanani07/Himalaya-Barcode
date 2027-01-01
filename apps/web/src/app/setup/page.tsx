"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  normalizePrefix,
  normalizeWorkspaceId,
  t,
} from "@himalaya/shared";
import { useAuth } from "@/context/AuthContext";

export default function SetupPage() {
  const { user, workspace, loading, error, clearError, setupWorkspace } =
    useAuth();
  const router = useRouter();

  const [workspaceName, setWorkspaceName] = useState("");
  const [workspaceId, setWorkspaceId] = useState("");
  const [workspaceIdEdited, setWorkspaceIdEdited] = useState(false);
  const [prefix, setPrefix] = useState("");
  const [prefixEdited, setPrefixEdited] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [loginId, setLoginId] = useState("owner");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && user && workspace) {
      router.replace("/");
    }
  }, [loading, user, workspace, router]);

  function handleNameChange(value: string) {
    setWorkspaceName(value);
    if (!workspaceIdEdited) {
      setWorkspaceId(normalizeWorkspaceId(value));
    }
    if (!prefixEdited) {
      setPrefix(normalizePrefix(value).slice(0, 3));
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    clearError();

    if (
      !workspaceName.trim() ||
      !workspaceId.trim() ||
      !prefix.trim() ||
      !displayName.trim() ||
      !loginId.trim()
    ) {
      setLocalError(t("errorMissingFields"));
      return;
    }

    if (password.length < 6) {
      setLocalError(t("errorPasswordTooShort"));
      return;
    }

    if (password !== confirmPassword) {
      setLocalError(t("errorPasswordMismatch"));
      return;
    }

    setSubmitting(true);
    const ok = await setupWorkspace({
      workspaceName,
      workspaceId,
      prefix,
      displayName,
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
          {t("setupTitle")}
        </h1>
        <p className="mt-1 text-sm text-zinc-600">{t("setupSubtitle")}</p>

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
              htmlFor="shopName"
              className="block text-sm font-medium text-zinc-700"
            >
              {t("shopNameLabel")}
            </label>
            <input
              id="shopName"
              type="text"
              placeholder={t("shopNamePlaceholder")}
              value={workspaceName}
              onChange={(e) => handleNameChange(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="setupWorkspaceId"
                className="block text-sm font-medium text-zinc-700"
              >
                {t("workspaceIdLabel")}
              </label>
              <input
                id="setupWorkspaceId"
                type="text"
                placeholder={t("workspaceIdPlaceholder")}
                value={workspaceId}
                onChange={(e) => {
                  setWorkspaceIdEdited(true);
                  setWorkspaceId(e.target.value);
                }}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="prefix"
                className="block text-sm font-medium text-zinc-700"
              >
                {t("barcodePrefixLabel")}
              </label>
              <input
                id="prefix"
                type="text"
                placeholder={t("barcodePrefixPlaceholder")}
                value={prefix}
                onChange={(e) => {
                  setPrefixEdited(true);
                  setPrefix(e.target.value.toUpperCase());
                }}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="ownerName"
              className="block text-sm font-medium text-zinc-700"
            >
              {t("ownerNameLabel")}
            </label>
            <input
              id="ownerName"
              type="text"
              placeholder={t("ownerNamePlaceholder")}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="setupLoginId"
              className="block text-sm font-medium text-zinc-700"
            >
              {t("userIdLabel")}
            </label>
            <input
              id="setupLoginId"
              type="text"
              placeholder={t("userIdPlaceholder")}
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="setupPassword"
                className="block text-sm font-medium text-zinc-700"
              >
                {t("passwordLabel")}
              </label>
              <input
                id="setupPassword"
                type="password"
                placeholder={t("passwordPlaceholder")}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="confirmPassword"
                className="block text-sm font-medium text-zinc-700"
              >
                {t("confirmPasswordLabel")}
              </label>
              <input
                id="confirmPassword"
                type="password"
                placeholder={t("passwordPlaceholder")}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-700 disabled:opacity-50"
          >
            {submitting
              ? t("creatingWorkspaceButton")
              : t("createWorkspaceButton")}
          </button>
        </form>

        <p className="mt-6 border-t border-zinc-100 pt-4 text-center text-xs text-zinc-600">
          {t("alreadyHaveWorkspacePrompt")}{" "}
          <Link
            href="/login"
            className="font-medium text-zinc-900 underline underline-offset-2"
          >
            {t("goToLoginLink")}
          </Link>
        </p>
      </div>
    </main>
  );
}

