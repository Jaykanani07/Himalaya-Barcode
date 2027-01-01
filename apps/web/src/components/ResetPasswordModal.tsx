"use client";

import { useState, type FormEvent } from "react";
import { t, type User } from "@himalaya/shared";

interface ResetPasswordModalProps {
  targetUser: User;
  onClose: () => void;
  onSubmit: (currentPassword: string, newPassword: string) => Promise<boolean>;
}

export function ResetPasswordModal({
  targetUser,
  onClose,
  onSubmit,
}: ResetPasswordModalProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);

    if (!currentPassword || !newPassword) {
      setLocalError(t("errorMissingFields"));
      return;
    }
    if (newPassword.length < 6) {
      setLocalError(t("errorPasswordTooShort"));
      return;
    }

    setSaving(true);
    const ok = await onSubmit(currentPassword, newPassword);
    setSaving(false);
    if (ok) {
      onClose();
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-lg">
        <h2 className="text-lg font-semibold text-zinc-900">
          {t("resetPasswordTitle")} — {targetUser.displayName} (
          {targetUser.loginId})
        </h2>
        <p className="mt-1.5 text-sm text-zinc-600">{t("resetPasswordNote")}</p>

        {localError ? (
          <p className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-base text-red-700">
            {localError}
          </p>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="currentPwd"
              className="block text-base font-medium text-zinc-700"
            >
              {t("currentPasswordLabel")}
            </label>
            <input
              id="currentPwd"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 min-h-[48px] w-full rounded-xl border border-zinc-300 px-4 py-3 text-base focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="newPwd"
              className="block text-base font-medium text-zinc-700"
            >
              {t("newPasswordLabel")}
            </label>
            <input
              id="newPwd"
              type="password"
              placeholder={t("passwordPlaceholder")}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 min-h-[48px] w-full rounded-xl border border-zinc-300 px-4 py-3 text-base focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-zinc-300 px-4 py-2.5 text-base font-medium text-zinc-700 hover:bg-zinc-100"
            >
              {t("cancelButton")}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-xl bg-zinc-900 px-5 py-2.5 text-base font-semibold text-white hover:bg-zinc-700 disabled:opacity-50"
            >
              {saving ? t("savingButton") : t("savePasswordButton")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

