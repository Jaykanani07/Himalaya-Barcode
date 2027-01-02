import { initFirebase, type FirebaseClients } from "@himalaya/shared";

let cachedClients: FirebaseClients | null = null;

export function getWebFirebaseClients(): FirebaseClients {
  if (cachedClients) return cachedClients;

  cachedClients = initFirebase(
    {
      apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
      authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
      storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "",
      messagingSenderId:
        process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
      appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
    },
    {
      enabled: process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "true",
      host: process.env.NEXT_PUBLIC_FIREBASE_EMULATOR_HOST || "127.0.0.1",
    },
    { persistentCache: true }
  );

  return cachedClients;
}

