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

  // Access control
  accessDeniedTitle: "Access denied",
  accessDeniedMessage: "Your current role does not have permission to view this screen.",
  backToDashboardLink: "Back to dashboard",

  // Team page (Step 6)
  teamTitle: "Team members",
  teamSubtitle:
    "Create staff logins, assign roles, reset passwords, or disable accounts.",
  addUserTitle: "Add team member",
  displayNameLabel: "Display name",
  displayNamePlaceholder: "e.g. Ramesh",
  roleLabel: "Role",
  addUserButton: "Add user",
  addingUserButton: "Adding user...",
  userCreatedSuccess: "Team member created.",
  usersListTitle: "Staff accounts",
  loadingText: "Loading...",
  statusActive: "Active",
  statusDisabled: "Disabled",
  disableButton: "Disable",
  enableButton: "Enable",
  resetPasswordButton: "Reset password",
  changeRoleLabel: "Role",
  currentUserTag: "You",
  resetPasswordTitle: "Reset password",
  resetPasswordNote:
    "On the free Spark plan without Cloud Functions, updating a password requires the user's current password. If forgotten, disable the account and create a new User ID.",
  currentPasswordLabel: "Current password",
  newPasswordLabel: "New password",
  savePasswordButton: "Update password",
  savingButton: "Saving...",
  cancelButton: "Cancel",
  passwordUpdatedSuccess: "Password updated.",
  userUpdatedSuccess: "User updated.",

  // Roles page (Step 6)
  rolesTitle: "Roles & permissions",
  rolesSubtitle:
    "Review the four starting roles or build custom roles from the permission list.",
  createRoleTitle: "Create custom role",
  roleNameLabel: "Role name",
  roleNamePlaceholder: "e.g. Stock Counter",
  permissionsLabel: "Permissions",
  createRoleButton: "Create role",
  creatingRoleButton: "Creating role...",
  builtInBadge: "Built-in",
  customBadge: "Custom",
  editRoleButton: "Edit",
  saveRoleButton: "Save role",
  deleteRoleButton: "Delete",
  roleCreatedSuccess: "Custom role created.",
  roleUpdatedSuccess: "Custom role updated.",
  roleDeletedSuccess: "Custom role deleted.",
  roleInUseError:
    "Reassign team members off this custom role before deleting it.",

  // Permission labels
  perm_scan_product: "Scan & view products",
  perm_view_price: "See product prices",
  perm_add_stock: "Add stock",
  perm_remove_stock: "Remove stock",
  perm_create_bill: "Create bills",
  perm_view_own_history: "View own stock history",
  perm_view_all_history: "View all stock history",
  perm_edit_product: "Create & edit products",
  perm_manage_employees: "Manage employees",
  perm_manage_admins: "Manage admins & roles",
} as const;

export type TranslationKey = keyof typeof translations;

export function t(key: TranslationKey): string {
  return translations[key];
}
