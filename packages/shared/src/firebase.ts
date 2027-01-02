import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import * as firebaseAuth from "firebase/auth";
import {
  connectAuthEmulator,
  getAuth,
  initializeAuth,
  type Auth,
} from "firebase/auth";
import {
  connectFirestoreEmulator,
  doc,
  getDoc,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  setDoc,
  type Firestore,
} from "firebase/firestore";
import type { Workspace } from "./types";

export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export interface FirebaseEmulatorOptions {
  enabled: boolean;
  host?: string;
  authPort?: number;
  firestorePort?: number;
}

export interface FirebaseStorageOptions {
  /** Web: keep data and unsent changes on the device (IndexedDB). */
  persistentCache?: boolean;
  /** React Native: AsyncStorage, so the login survives closing the app. */
  authStorage?: unknown;
}

function createAuth(app: FirebaseApp, storage: unknown): Auth {
  if (!storage) return getAuth(app);
  // Only the React Native build of firebase/auth has this function.
  const { getReactNativePersistence } = firebaseAuth as unknown as {
    getReactNativePersistence: (s: unknown) => firebaseAuth.Persistence;
  };
  try {
    return initializeAuth(app, {
      persistence: getReactNativePersistence(storage),
    });
  } catch {
    return getAuth(app); // Already initialized (Fast Refresh).
  }
}

function createDb(app: FirebaseApp, persistent: boolean): Firestore {
  if (!persistent || typeof indexedDB === "undefined") return getFirestore(app);
  try {
    return initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    return getFirestore(app); // Already initialized (Fast Refresh).
  }
}

export interface FirebaseClients {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  config: FirebaseClientConfig;
  usingEmulators: boolean;
  emulatorHost: string;
  authPort: number;
  firestorePort: number;
}

// Guard against calling connect*Emulator twice across Next.js/Metro Fast Refresh.
let emulatorsConnected = false;
let secondaryEmulatorsConnected = false;
const SECONDARY_APP_NAME = "secondary-user-creator";

export function initFirebase(
  config: FirebaseClientConfig,
  emulator?: FirebaseEmulatorOptions,
  storage?: FirebaseStorageOptions
): FirebaseClients {
  if (!config.apiKey || !config.projectId || !config.appId) {
    throw new Error(
      "Missing Firebase configuration. Check your .env.local / .env file."
    );
  }

  const app = getApps().length > 0 ? getApp() : initializeApp(config);
  const auth = createAuth(app, storage?.authStorage);
  const db = createDb(app, Boolean(storage?.persistentCache));

  const usingEmulators = Boolean(emulator?.enabled);
  const emulatorHost = emulator?.host || "127.0.0.1";
  const authPort = emulator?.authPort ?? 9099;
  const firestorePort = emulator?.firestorePort ?? 8080;

  if (usingEmulators && !emulatorsConnected) {
    connectAuthEmulator(auth, `http://${emulatorHost}:${authPort}`, {
      disableWarnings: true,
    });
    connectFirestoreEmulator(db, emulatorHost, firestorePort);
    emulatorsConnected = true;
  }

  return {
    app,
    auth,
    db,
    config,
    usingEmulators,
    emulatorHost,
    authPort,
    firestorePort,
  };
}

/**
 * Returns a secondary Firebase Auth instance so admins can create team accounts
 * on the free Spark plan without signing out of their own primary session.
 */
export function getSecondaryAuth(clients: FirebaseClients): Auth {
  const existing = getApps().find((a) => a.name === SECONDARY_APP_NAME);
  const secondaryApp =
    existing ?? initializeApp(clients.config, SECONDARY_APP_NAME);
  const secondaryAuth = getAuth(secondaryApp);

  if (clients.usingEmulators && !secondaryEmulatorsConnected) {
    connectAuthEmulator(
      secondaryAuth,
      `http://${clients.emulatorHost}:${clients.authPort}`,
      { disableWarnings: true }
    );
    secondaryEmulatorsConnected = true;
  }

  return secondaryAuth;
}

/**
 * Step 3 verification helper: writes a test Workspace document and reads it back.
 */
export async function testWorkspaceRoundTrip(
  db: Firestore,
  workspaceId = "step3-test-workspace"
): Promise<Workspace> {
  const ref = doc(db, "workspaces", workspaceId);
  const payload: Workspace = {
    id: workspaceId,
    name: "Sample Test Shop",
    prefix: "SMP",
    ownerId: "step3-check",
    joinCode: "TEST01",
    qrVersion: 1,
    allowNegativeStock: false,
    createdAt: new Date().toISOString(),
  };

  await setDoc(ref, payload);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    throw new Error("Workspace test document was written but could not be read.");
  }

  return snap.data() as Workspace;
}

