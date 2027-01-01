/**
 * Central English translations file.
 * Kept in one place so another language (such as Gujarati) can be added later.
 */
export const translations = {
  appName: "Himalaya Inventory & Billing",
  step2Ready: "Shared package connected",
  webWelcomeTitle: "Himalaya Inventory & Billing (Web)",
  mobileWelcomeTitle: "Himalaya Inventory & Billing (Mobile)",
  firebaseEmulatorLabel: "Firebase mode: Local Emulator",
  firebaseLiveLabel: "Firebase mode: Cloud Project",
  testWorkspaceButton: "Test Workspace Write & Read",
  testWorkspaceRunning: "Testing Workspace write and read...",
  testWorkspaceSuccess: "Workspace round-trip passed",
  testWorkspaceFailed: "Workspace round-trip failed",

  // Auth & Workspace Setup (Step 5)
  loadingSession: "Checking session...",
  redirectingToLogin: "Redirecting to sign in...",
  loginTitle: "Sign in to your shop",
  loginSubtitle: "Enter your Workspace ID, User ID, and password.",
  workspaceIdLabel: "Workspace ID",
  workspaceIdPlaceholder: "e.g. xyz",
  userIdLabel: "User ID",
  userIdPlaceholder: "e.g. owner",
  passwordLabel: "Password",
  passwordPlaceholder: "At least 6 characters",
  confirmPasswordLabel: "Confirm password",
  signInButton: "Sign in",
  signingInButton: "Signing in...",
  firstTimePrompt: "Setting up a new shop for the first time?",
  goToSetupLink: "Create workspace & super admin",
  alreadyHaveWorkspacePrompt: "Already have a workspace?",
  goToLoginLink: "Back to sign in",

  setupTitle: "First-time shop setup",
  setupSubtitle:
    "Create your shop workspace and the first Super Admin account.",
  shopNameLabel: "Shop / Workspace name",
  shopNamePlaceholder: "e.g. Himalaya Shop",
  barcodePrefixLabel: "Barcode prefix",
  barcodePrefixPlaceholder: "e.g. XYZ",
  ownerNameLabel: "Super Admin display name",
  ownerNamePlaceholder: "e.g. Jay",
  createWorkspaceButton: "Create workspace",
  creatingWorkspaceButton: "Creating workspace...",

  // Auth errors
  errorInvalidCredentials: "Invalid Workspace ID, User ID, or password.",
  errorUserDisabled: "This account has been disabled by an admin.",
  errorProfileNotFound: "User profile was not found in this workspace.",
  errorEmailInUse:
    "That User ID already exists in this Workspace ID. Choose another or sign in.",
  errorPasswordMismatch: "Passwords do not match.",
  errorPasswordTooShort: "Password must be at least 6 characters.",
  errorMissingFields: "Please fill in all required fields.",
  errorGenericAuth: "Could not complete request. Please try again.",

  // Shell & Dashboard
  signOutButton: "Sign out",
  navDashboard: "Dashboard",
  navTeam: "Team",
  navRoles: "Roles",
  navProducts: "Products",
  navWorkspaceQr: "Workspace QR",
  navHistory: "History",
  navBilling: "Billing",
  comingSoonBadge: "Next step",
  dashboardTitle: "Workspace Overview",
  dashboardSignedInAs: "Signed in as",
  dashboardRoleLabel: "Role",
  dashboardWorkspaceLabel: "Workspace",
  dashboardPrefixLabel: "Barcode prefix",
  dashboardJoinCodeLabel: "Join code",
  dashboardPermissionsTitle: "Active role permissions",
} as const;

export type TranslationKey = keyof typeof translations;

export function t(key: TranslationKey): string {
  return translations[key];
}
