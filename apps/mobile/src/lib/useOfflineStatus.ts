import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { getMobileFirebaseClients } from "./firebase";

/**
 * Lightweight connectivity check without adding external native packages.
 * Combines Firestore snapshot cache status with a periodic HEAD probe.
 */
export function useOfflineStatus(snapshotFromCache = false): boolean {
  const [reachabilityOffline, setReachabilityOffline] = useState(false);

  useEffect(() => {
    let active = true;
    const clients = getMobileFirebaseClients();
    const probeUrl = clients.usingEmulators
      ? `http://${clients.emulatorHost}:${clients.firestorePort}/`
      : "https://firestore.googleapis.com/";

    async function check() {
      if (
        typeof navigator !== "undefined" &&
        "onLine" in navigator &&
        navigator.onLine === false
      ) {
        if (active) setReachabilityOffline(true);
        return;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      try {
        await fetch(probeUrl, {
          method: "HEAD",
          signal: controller.signal,
        });
        if (active) setReachabilityOffline(false);
      } catch {
        if (active) setReachabilityOffline(true);
      } finally {
        clearTimeout(timer);
      }
    }

    void check();
    const interval = setInterval(() => void check(), 10000);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void check();
      }
    });

    return () => {
      active = false;
      clearInterval(interval);
      sub.remove();
    };
  }, []);

  return reachabilityOffline || snapshotFromCache;
}

