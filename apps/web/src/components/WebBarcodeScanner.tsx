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
          qrbox: { width: 240, height: 140 },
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
    <div className="rounded-xl border border-zinc-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-zinc-700">
          {paused ? t("scanPausedHint") : t("scanPromptHint")}
        </p>
        {!active ? (
          <button
            type="button"
            onClick={() => void startCamera()}
            className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700"
          >
            {t("startCameraButton")}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void stopCamera()}
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
          >
            {t("stopCameraButton")}
          </button>
        )}
      </div>

      {error ? (
        <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </p>
      ) : null}

      <div
        id={containerId}
        className={`mt-3 overflow-hidden rounded-lg bg-zinc-900 ${
          active ? "min-h-56" : "hidden"
        }`}
      />
    </div>
  );
}

