export {
  APP_NAME,
  APP_SHORT_NAME,
  INTERNAL_AUTH_DOMAIN,
} from "./config";

export { t, translations } from "./translations";
export type { TranslationKey } from "./translations";

export {
  BUILT_IN_ROLE_LABELS,
  BUILT_IN_ROLE_PERMISSIONS,
  PERMISSIONS,
  can,
  canAny,
  hasPermission,
  isPrivilegedPermissions,
} from "./permissions";
export type { BuiltInRoleKey, Permission } from "./permissions";

export type {
  Bill,
  BillLine,
  Product,
  ProductPricing,
  Role,
  StockChangeType,
  StockHistory,
  TimestampValue,
  User,
  UserProfile,
  Workspace,
  WorkspaceCounter,
} from "./types";

export {
  getSecondaryAuth,
  initFirebase,
  testWorkspaceRoundTrip,
} from "./firebase";
export type {
  FirebaseClientConfig,
  FirebaseClients,
  FirebaseEmulatorOptions,
} from "./firebase";

export {
  createWorkspace,
  isSuperAdminUser,
  listWorkspaces,
  loadSessionForAuthUser,
  loginIdToEmail,
  normalizeLoginId,
  normalizeWorkspaceId,
  renameWorkspace,
  signInWithUserId,
  signOutSession,
} from "./auth";
export type { AuthSession, SignInParams } from "./auth";

export {
  createCustomRole,
  createTeamMember,
  deleteCustomRole,
  listWorkspaceRoles,
  listWorkspaceUsers,
  resetTeamMemberPassword,
  setUserActiveStatus,
  updateCustomRole,
  updateTeamMemberRole,
} from "./team";
export type { CreateTeamMemberParams } from "./team";

export { changeStock } from "./stock";
export type { ChangeStockParams } from "./stock";

export {
  PRODUCTS_PAGE_SIZE,
  createProduct,
  fetchPricesForProducts,
  findProductByBarcode,
  formatGeneratedBarcode,
  getProductPricing,
  searchProductsByPrefix,
  setProductArchived,
  subscribeProductByBarcode,
  subscribeProductsPage,
  updateProduct,
} from "./products";
export type {
  CreateProductParams,
  ProductsPageResult,
  UpdateProductParams,
} from "./products";

export {
  HISTORY_PAGE_SIZE,
  buildStockHistoryCsv,
  fetchStockHistoryForExport,
  fetchStockHistoryPage,
  localDateEndIso,
  localDateStartIso,
} from "./history";
export type {
  HistoryPageResult,
  HistoryQueryOptions,
} from "./history";

export {
  BILLS_PAGE_SIZE,
  buildBillHtml,
  createBillTransaction,
  fetchBillsPage,
} from "./billing";
export type {
  BillsPageResult,
  CreateBillLineInput,
  CreateBillParams,
  ReceiptFormat,
} from "./billing";

export {
  encodeWorkspaceQrPayload,
  parseWorkspaceQrPayload,
  regenerateWorkspaceQrVersion,
} from "./workspaceQr";
export type { WorkspaceQrPayload } from "./workspaceQr";

export {
  exportWorkspaceBackupJson,
  updateWorkspaceSettings,
} from "./backup";
export type { WorkspaceBackupPayload } from "./backup";

/**
 * Simple verification helper used in Step 2 to confirm both apps
 * can import and execute TypeScript code from @himalaya/shared.
 */
export function getSharedCheckMessage(clientName: "web" | "mobile"): string {
  return `@himalaya/shared is ready for ${clientName}`;
}
