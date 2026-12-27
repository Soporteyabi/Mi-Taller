import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

interface BarcodeDisplayProps {
  value: string;
  height?: number;
  width?: number;
  showValue?: boolean;
  className?: string;
}

export function BarcodeDisplay({
  value,
  height = 48,
  width = 1.6,
  showValue = true,
  className = '',
}: BarcodeDisplayProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    const el = svgRef.current;
    if (!el || !value.trim()) return;
    try {
      JsBarcode(el, value.trim(), {
        format: 'CODE128',
        lineColor: '#111827',
        background: 'transparent',
        width,
        height,
        displayValue: showValue,
        font: 'JetBrains Mono, monospace',
        fontSize: 12,
        margin: 4,
      });
    } catch {
      // Invalid characters for CODE128 are ignored cleanly
    }
  }, [value, height, width, showValue]);

  if (!value.trim()) {
    return (
      <div className="text-xs text-[#6B7280] font-mono">Sin código asignado</div>
    );
  }

  return <svg ref={svgRef} className={className} aria-label={`Código de barras ${value}`} />;
}
