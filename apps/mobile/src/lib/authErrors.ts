import { t } from "@himalaya/shared";

export function mapMobileAuthError(error: unknown): string {
  if (!(error instanceof Error)) {
    return t("errorGenericAuth");
  }

  const code = (error as { code?: string }).code ?? error.message;

  switch (code) {
    case "USER_DISABLED":
      return t("errorUserDisabled");
    case "PROFILE_NOT_FOUND":
      return t("errorProfileNotFound");
    case "STALE_WORKSPACE_QR":
      return t("staleWorkspaceQr");
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
    case "auth/invalid-email":
      return t("errorInvalidCredentials");
    case "auth/weak-password":
      return t("errorPasswordTooShort");
    default:
      return error.message || t("errorGenericAuth");
  }
}

