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

  // Products & Barcode Generation (Step 7)
  productsTitle: "Products & barcodes",
  productsSubtitle:
    "Manage your shop catalog, private pricing, and printable Code 128 labels.",
  searchProductsPlaceholder: "Search by product name prefix...",
  showArchivedLabel: "Show archived",
  newProductButton: "New product",
  editProductButton: "Edit",
  archiveProductButton: "Archive",
  unarchiveProductButton: "Unarchive",
  printLabelsButton: "Print labels",
  addToPrintQueueButton: "Add label",
  selectedLabelsCount: "Labels queued",
  printSheetTitle: "Printable Code 128 label sheet",
  printNowButton: "Print label sheet",
  clearLabelsButton: "Clear sheet",
  labelCopiesLabel: "Copies",
  productNameLabel: "Product name",
  productNamePlaceholder: "e.g. Cotton Shirt M",
  productPriceLabel: "Price",
  productPricePlaceholder: "0.00",
  productUnitLabel: "Unit",
  productUnitPlaceholder: "pcs",
  productCategoryLabel: "Category (optional)",
  productCategoryPlaceholder: "e.g. Clothing",
  productLowStockLabel: "Low stock alert level (optional)",
  productInitialStockLabel: "Opening stock",
  productBarcodeLabel: "Barcode (leave blank to auto-generate)",
  productBarcodePlaceholder: "Auto-generated Code 128",
  productBarcodeReadOnlyHint: "Barcode is locked once created.",
  saveProductButton: "Save product",
  createProductButton: "Create product",
  savingProductButton: "Saving...",
  productCreatedSuccess: "Product created.",
  productUpdatedSuccess: "Product updated.",
  productArchivedSuccess: "Product archived.",
  productUnarchivedSuccess: "Product restored.",
  noProductsFound: "No products match this view.",
  stockLabel: "Stock",
  barcodeLabel: "Barcode",
  priceHiddenLabel: "Hidden",
  previousPageButton: "Previous",
  nextPageButton: "Next",
  pageLabel: "Page",
  errorDuplicateBarcode:
    "A product with this barcode already exists in your workspace.",
  errorInvalidProductPrice: "Price must be zero or greater.",
  errorInsufficientStock: "Insufficient stock for this removal.",

  // Workspace QR (Step 8)
  workspaceQrTitle: "Workspace QR",
  workspaceQrSubtitle:
    "Staff scan this QR code once in the mobile app to connect to your shop workspace. It contains no password.",
  workspaceQrVersionLabel: "QR version",
  workspaceQrPayloadLabel: "QR payload",
  regenerateQrButton: "Regenerate QR",
  regeneratingQrButton: "Regenerating...",
  printQrButton: "Print QR",
  qrRegeneratedSuccess:
    "Workspace QR regenerated. Previous QR codes are now invalid.",

  // Mobile QR Join & Navigation (Step 9)
  mobileJoinTitle: "Join your shop workspace",
  mobileJoinSubtitle: "Scan the Workspace QR shown in the web admin app.",
  cameraPermissionRequired:
    "Camera permission is needed to scan QR codes and product barcodes.",
  grantCameraPermissionButton: "Allow camera",
  invalidWorkspaceQr:
    "Invalid Workspace QR code. Scan the QR from your admin.",
  staleWorkspaceQr:
    "This Workspace QR has expired. Ask an admin for the latest QR.",
  manualWorkspaceCodeToggle: "Enter Workspace ID manually",
  manualWorkspaceCodeHint: "Enter Workspace ID or QR text",
  continueButton: "Continue",
  changeWorkspaceButton: "Change workspace",
  joinedWorkspaceLabel: "Joined workspace",
  tabScan: "Scan",
  tabHistory: "History",
  tabBilling: "Bill",
  tabAccount: "Account",
  scanTabReadyTitle: "Barcode scanner",
  scanTabReadyBody:
    "Your role allows scanning products. Camera barcode lookup and stock actions will be wired here in Step 10.",
  historyTabReadyTitle: "Stock history",
  historyTabReadyBody:
    "Filtered stock history for your role will appear here in Step 11.",
  billingTabReadyTitle: "Billing",
  billingTabReadyBody:
    "Barcode billing and PDF receipts will appear here in Step 13.",
} as const;

export type TranslationKey = keyof typeof translations;

export function t(key: TranslationKey): string {
  return translations[key];
}
