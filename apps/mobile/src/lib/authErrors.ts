import { t } from "@himalaya/shared";

export function mapMobileAuthError(error: unknown): string {
  if (!(error instanceof Error)) {
    return t("errorGenericAuth");
  }

  const code = (error as { code?: string }).code ?? error.message;

  if (code.startsWith("INSUFFICIENT_STOCK:")) {
    const productName = code.slice("INSUFFICIENT_STOCK:".length);
    return `${t("errorInsufficientStockForLine")}: ${productName}`;
  }

  switch (code) {
    case "BILL_NEEDS_PRICE_PERMISSION":
      return t("errorBillNeedsPrice");
    case "unavailable":
      return t("errorNeedsInternet");
    case "EMPTY_BILL_LINES":
      return t("errorEmptyBill");
    case "WORKSPACE_DISABLED":
      return t("errorWorkspaceDisabled");
    case "ADMIN_LIMIT":
      return t("errorAdminLimit");
    case "EMPLOYEE_LIMIT":
      return t("errorEmployeeLimit");
    case "USER_DISABLED":
      return t("errorUserDisabled");
    case "PROFILE_NOT_FOUND":
      return t("errorProfileNotFound");
    case "STALE_WORKSPACE_QR":
      return t("staleWorkspaceQr");
    case "INSUFFICIENT_STOCK":
      return t("errorInsufficientStock");
    case "INVALID_STOCK_AMOUNT":
      return t("errorInvalidStockAmount");
    case "DUPLICATE_BARCODE":
      return t("errorDuplicateBarcode");
    case "INVALID_PRODUCT_FIELDS":
    case "INVALID_LOGIN_ID":
      return t("errorMissingFields");
    case "INVALID_PRODUCT_PRICE":
      return t("errorInvalidProductPrice");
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

