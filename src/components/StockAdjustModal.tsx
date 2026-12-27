import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { adjustMaterialStock } from '../lib/workshopService';
import { formatNumber, roundNum } from '../lib/validation';
import type { Material } from '../types/workshop';

interface StockAdjustModalProps {
  uid: string;
  material: Material;
  defaultType?: 'entrada' | 'salida' | 'ajuste';
  defaultQty?: number;
  defaultReference?: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export function StockAdjustModal({
  uid,
  material,
  defaultType = 'entrada',
  defaultQty = 0,
  defaultReference = '',
  onClose,
  onSuccess,
}: StockAdjustModalProps) {
  const [type, setType] = useState<'entrada' | 'salida' | 'ajuste'>(defaultType);
  const [quantity, setQuantity] = useState<string>(defaultQty > 0 ? String(defaultQty) : '');
  const [reference, setReference] = useState(defaultReference);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedQty = Number(quantity);
  const isValidNum = Number.isFinite(parsedQty) && parsedQty >= 0;
  const previewStock = !isValidNum
    ? material.stock
    : type === 'entrada'
      ? roundNum(material.stock + parsedQty, 3)
      : type === 'salida'
        ? roundNum(material.stock - parsedQty, 3)
        : roundNum(parsedQty, 3);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const next = await adjustMaterialStock(
        uid,
        material,
        type,
        Number(quantity),
        reference,
        notes
      );
      onSuccess(
        `${material.name} actualizado: ${formatNumber(next)} ${material.unit} disponibles.`
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el stock.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="stock-modal-title"
        className="w-full max-w-md bg-white border border-[#E4E7EC] rounded-lg"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E4E7EC]">
          <div>
            <h2 id="stock-modal-title" className="font-display text-base font-semibold text-[#111827]">
              Movimiento de stock
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              {material.sku} · {material.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#6B7280] hover:text-[#111827] rounded-md"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="flex items-center gap-1 p-1 bg-[#F3F4F6] rounded-md">
            {(
              [
                { id: 'entrada', label: 'Entrada' },
                { id: 'salida', label: 'Salida' },
                { id: 'ajuste', label: 'Ajuste exacto' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setType(opt.id)}
                className={`flex-1 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  type === opt.id
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-4 py-3 px-4 bg-[#F9FAFB] border border-[#E4E7EC] rounded-md text-xs">
            <div>
              <div className="text-[#6B7280]">Stock actual</div>
              <div className="font-mono tabular-nums text-sm font-semibold text-[#111827] mt-0.5">
                {formatNumber(material.stock)} {material.unit}
              </div>
            </div>
            <div>
              <div className="text-[#6B7280]">Stock resultante</div>
              <div
                className={`font-mono tabular-nums text-sm font-semibold mt-0.5 ${
                  previewStock < 0
                    ? 'text-[#B91C1C]'
                    : previewStock <= material.minStock
                      ? 'text-[#B45309]'
                      : 'text-[#15803D]'
                }`}
              >
                {formatNumber(previewStock)} {material.unit}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151] mb-1.5">
              {type === 'ajuste'
                ? `Nuevo stock total (${material.unit})`
                : `Cantidad (${material.unit})`}
            </label>
            <input
              type="number"
              step="any"
              min={type === 'ajuste' ? '0' : '0.001'}
              required
              autoFocus
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="0.00"
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#D1D5DB] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151] mb-1.5">
              Referencia (opcional)
            </label>
            <input
              type="text"
              maxLength={120}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Ej. Factura #1042, reposición proveedor, escaneo"
              className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151] mb-1.5">
              Notas (opcional)
            </label>
            <input
              type="text"
              maxLength={400}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Observaciones del movimiento"
              className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            />
          </div>

          {error && <p className="text-xs text-[#B91C1C] font-medium">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#374151] hover:bg-[#F3F4F6] rounded-md transition-colors whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || previewStock < 0}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap"
            >
              {saving ? 'Guardando...' : 'Registrar movimiento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
