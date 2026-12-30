export { t, translations } from "./translations";
export type { TranslationKey } from "./translations";

export {
  BUILT_IN_ROLE_LABELS,
  BUILT_IN_ROLE_PERMISSIONS,
  PERMISSIONS,
  hasPermission,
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

export { initFirebase, testWorkspaceRoundTrip } from "./firebase";
export type {
  FirebaseClientConfig,
  FirebaseClients,
  FirebaseEmulatorOptions,
} from "./firebase";

/**
 * Simple verification helper used in Step 2 to confirm both apps
 * can import and execute TypeScript code from @himalaya/shared.
 */
export function getSharedCheckMessage(clientName: "web" | "mobile"): string {
  return `@himalaya/shared is ready for ${clientName}`;
}
