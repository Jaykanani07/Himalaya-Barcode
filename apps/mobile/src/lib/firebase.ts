import AsyncStorage from "@react-native-async-storage/async-storage";
import { initFirebase, type FirebaseClients } from "@himalaya/shared";

let cachedClients: FirebaseClients | null = null;

export function getMobileFirebaseClients(): FirebaseClients {
  if (cachedClients) return cachedClients;

  cachedClients = initFirebase(
    {
      apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? "",
      authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
      projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? "",
      storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "",
      messagingSenderId:
        process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
      appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? "",
    },
    {
      enabled: process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS === "true",
      host: process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST || "127.0.0.1",
    },
    { authStorage: AsyncStorage }
  );

  return cachedClients;
}

