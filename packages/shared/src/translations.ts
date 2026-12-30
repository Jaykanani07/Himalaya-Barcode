/**
 * Central English translations file.
 * Kept in one place so another language (such as Gujarati) can be added later.
 */
export const translations = {
  appName: "Himalaya Inventory & Billing",
  step2Ready: "Shared package connected",
  webWelcomeTitle: "Himalaya Inventory & Billing (Web)",
  mobileWelcomeTitle: "Himalaya Inventory & Billing (Mobile)",
} as const;

export type TranslationKey = keyof typeof translations;

export function t(key: TranslationKey): string {
  return translations[key];
}

