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
} as const;

export type TranslationKey = keyof typeof translations;

export function t(key: TranslationKey): string {
  return translations[key];
}
