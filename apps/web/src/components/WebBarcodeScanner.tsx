"use client";

import { useEffect, useId, useRef, useState } from "react";
import { t } from "@himalaya/shared";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";

interface WebBarcodeScannerProps {
  onScan: (decodedText: string) => void;
}

export function WebBarcodeScanner({ onScan }: WebBarcodeScannerProps) {
  const containerId = useId().replace(/:/g, "-");
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const onScanRef = useRef(onScan);
  const pauseRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [active, setActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (scannerRef.current?.isScanning) {
        void scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  async function startCamera() {
    setError(null);
    try {
      const scanner = new Html5Qrcode(containerId, {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.QR_CODE,
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
        ],
        verbose: false,
      });
      scannerRef.current = scanner;

      await scanner.start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: { width: 220, height: 130 },
        },
        (decodedText) => {
          if (pauseRef.current || !decodedText) return;
          pauseRef.current = true;
          setPaused(true);
          onScanRef.current(decodedText);

          if (timerRef.current) clearTimeout(timerRef.current);
          timerRef.current = setTimeout(() => {
            pauseRef.current = false;
            setPaused(false);
          }, 1000);
        },
        () => {
          // Ignore per-frame decode misses
        }
      );

      setActive(true);
    } catch {
      setError(t("cameraScanError"));
      setActive(false);
    }
  }

  async function stopCamera() {
    if (scannerRef.current?.isScanning) {
      await scannerRef.current.stop().catch(() => {});
    }
    setActive(false);
    setPaused(false);
  }

  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-base font-medium text-ink">
          {paused ? t("scanPausedHint") : t("scanPromptHint")}
        </p>
        {!active ? (
          <button
            type="button"
            onClick={() => void startCamera()}
            className="min-h-12 w-full rounded-xl bg-accent px-4 py-2 text-base font-semibold text-white hover:bg-accent-strong sm:w-auto"
          >
            {t("startCameraButton")}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void stopCamera()}
            className="min-h-12 w-full rounded-xl border border-field bg-surface px-4 py-2 text-base font-medium text-ink hover:bg-accent-soft sm:w-auto"
          >
            {t("stopCameraButton")}
          </button>
        )}
      </div>

      {error ? (
        <p className="mt-4 rounded-xl border border-line bg-warn-soft px-4 py-4 text-base text-warn">
          {error}
        </p>
      ) : null}

      <div
        id={containerId}
        className={`mt-4 overflow-hidden rounded-xl bg-ink ${
          active ? "min-h-56" : "hidden"
        }`}
      />
    </div>
  );
}
