"use client";

import { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";

interface BarcodeSvgProps {
  value: string;
  height?: number;
  width?: number;
  className?: string;
}

export function BarcodeSvg({
  value,
  height = 44,
  width = 1.6,
  className,
}: BarcodeSvgProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      JsBarcode(svgRef.current, value, {
        format: "CODE128",
        displayValue: true,
        width,
        height,
        margin: 4,
        fontSize: 12,
        background: "#ffffff",
        lineColor: "#000000",
      });
    } catch {
      // Keep SVG empty if an invalid control character is entered
    }
  }, [value, height, width]);

  return <svg ref={svgRef} className={className} aria-label={value} />;
}

