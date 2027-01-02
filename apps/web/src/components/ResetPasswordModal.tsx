"use client";

import { useState, type FormEvent } from "react";
import { t, type User } from "@himalaya/shared";
import { Field, Modal, ModalActions, inputClass } from "@/components/ui";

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
    if (ok) onClose();
  }

  return (
    <Modal
      title={`${t("resetPasswordTitle")} — ${targetUser.displayName}`}
      onClose={onClose}
    >
      <p className="text-sm text-muted">{t("resetPasswordNote")}</p>
      {localError ? (
        <p role="alert" className="mt-4 rounded-xl bg-warn-soft p-4 text-sm text-warn">
          {localError}
        </p>
      ) : null}
      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <Field label={t("currentPasswordLabel")}>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label={t("newPasswordLabel")}>
          <input
            type="password"
            placeholder={t("passwordPlaceholder")}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className={inputClass}
          />
        </Field>
        <ModalActions onCancel={onClose} busy={saving} submitLabel={t("savePasswordButton")} />
      </form>
    </Modal>
  );
}
