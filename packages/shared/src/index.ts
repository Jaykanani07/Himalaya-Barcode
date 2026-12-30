export { t, translations } from "./translations";
export type { TranslationKey } from "./translations";

/**
 * Simple verification helper used in Step 2 to confirm both apps
 * can import and execute TypeScript code from @himalaya/shared.
 */
export function getSharedCheckMessage(clientName: "web" | "mobile"): string {
  return `@himalaya/shared is ready for ${clientName}`;
}

