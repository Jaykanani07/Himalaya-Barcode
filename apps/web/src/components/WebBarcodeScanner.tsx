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
    <div className="rounded-2xl border border-zinc-200 bg-white p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-base font-medium text-zinc-700">
          {paused ? t("scanPausedHint") : t("scanPromptHint")}
        </p>
        {!active ? (
          <button
            type="button"
            onClick={() => void startCamera()}
            className="min-h-[44px] w-full rounded-xl bg-zinc-900 px-4 py-2.5 text-base font-semibold text-white hover:bg-zinc-700 sm:w-auto"
          >
            {t("startCameraButton")}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void stopCamera()}
            className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-base font-medium text-zinc-800 hover:bg-zinc-100 sm:w-auto"
          >
            {t("stopCameraButton")}
          </button>
        )}
      </div>

      {error ? (
        <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-base text-red-700">
          {error}
        </p>
      ) : null}

      <div
        id={containerId}
        className={`mt-3 overflow-hidden rounded-xl bg-zinc-900 ${
          active ? "min-h-56" : "hidden"
        }`}
      />
    </div>
  );
}
