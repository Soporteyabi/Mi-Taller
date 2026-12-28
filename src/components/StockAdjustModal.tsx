import { useMemo, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import {
  adjustMaterialStock,
  generateNextMaterialLotCode,
} from '../lib/workshopService';
import { formatNumber, roundNum } from '../lib/validation';
import type { Material, MaterialLot } from '../types/workshop';

interface StockAdjustModalProps {
  uid: string;
  material: Material;
  materialLots?: MaterialLot[];
  defaultType?: 'entrada' | 'salida' | 'ajuste';
  defaultQty?: number;
  defaultReference?: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export function StockAdjustModal({
  uid,
  material,
  materialLots = [],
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
  const [lotCode, setLotCode] = useState('');
  const [supplierLot, setSupplierLot] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [selectedLotId, setSelectedLotId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeLots = useMemo(() => {
    return materialLots
      .filter((l) => l.materialId === material.id && l.availableQty > 0)
      .sort((a, b) => {
        const ae = a.expiryDate || '9999-12-31';
        const be = b.expiryDate || '9999-12-31';
        if (ae !== be) return ae.localeCompare(be);
        return (b.receivedDate || '').localeCompare(a.receivedDate || '');
      });
  }, [materialLots, material.id]);

  const selectedLot = useMemo(
    () => activeLots.find((l) => l.id === selectedLotId) || null,
    [activeLots, selectedLotId]
  );

  const parsedQty = Number(quantity);
  const isValidNum = Number.isFinite(parsedQty) && parsedQty >= 0;
  const previewStock = !isValidNum
    ? material.stock
    : type === 'entrada'
      ? roundNum(material.stock + parsedQty, 3)
      : type === 'salida'
        ? roundNum(material.stock - parsedQty, 3)
        : roundNum(parsedQty, 3);

  const handleAutoLotCode = () => {
    const existing = materialLots.map((l) => l.lotCode);
    setLotCode(generateNextMaterialLotCode(existing));
  };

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
        notes,
        type === 'entrada'
          ? {
              lotCode: lotCode.trim(),
              supplierLot: supplierLot.trim(),
              expiryDate: expiryDate.trim(),
              supplier: material.supplier,
            }
          : type === 'salida' && selectedLot
            ? { selectedLot }
            : undefined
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#092A58]/45 backdrop-blur-[3px] p-4 biorg-fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="stock-modal-title"
        className="mt-modal-in w-full max-w-md bg-white border border-[#DCE6F3] rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#DCE6F3] bg-[#F3F7FC]/70">
          <div>
            <h2 id="stock-modal-title" className="font-display text-base font-bold text-[#092A58]">
              Movimiento de stock
            </h2>
            <p className="text-xs text-[#4E627E] mt-0.5">
              {material.sku} · {material.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#4E627E] hover:text-[#092A58] hover:bg-white rounded-lg"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="flex items-center gap-1 p-1 bg-[#F3F7FC] border border-[#DCE6F3] rounded-xl">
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
                className={`flex-1 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                  type === opt.id
                    ? 'bg-white text-[#092A58] shadow-xs border border-[#DCE6F3]'
                    : 'text-[#4E627E] hover:text-[#092A58]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-4 py-3 px-4 bg-[#F3F7FC] border border-[#DCE6F3] rounded-xl text-xs">
            <div>
              <div className="text-[#4E627E]">Stock actual</div>
              <div className="font-mono tabular-nums text-sm font-bold text-[#092A58] mt-0.5">
                {formatNumber(material.stock)} {material.unit}
              </div>
            </div>
            <div>
              <div className="text-[#4E627E]">Stock resultante</div>
              <div
                className={`font-mono tabular-nums text-sm font-bold mt-0.5 ${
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
            <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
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
              className="w-full px-3.5 py-2 text-sm font-mono tabular-nums text-[#092A58] border border-[#C2D4EA] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#087BFF]/25 focus:border-[#087BFF]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
              Referencia (opcional)
            </label>
            <input
              type="text"
              maxLength={120}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Ej. Factura #1042, reposición proveedor, escaneo"
              className="w-full px-3.5 py-2 text-sm text-[#092A58] border border-[#C2D4EA] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#087BFF]/25 focus:border-[#087BFF]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
              Notas (opcional)
            </label>
            <input
              type="text"
              maxLength={400}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Observaciones del movimiento"
              className="w-full px-3.5 py-2 text-sm text-[#092A58] border border-[#C2D4EA] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#087BFF]/25 focus:border-[#087BFF]"
            />
          </div>

          {type === 'entrada' && (
            <div className="p-3.5 bg-[#F3F7FC] border border-[#DCE6F3] rounded-xl space-y-2.5">
              <div className="text-[11px] font-semibold text-[#092A58]">
                Lote de ingreso (opcional)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-medium text-[#4E627E] mb-1">
                    Lote interno
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      maxLength={60}
                      value={lotCode}
                      onChange={(e) => setLotCode(e.target.value)}
                      placeholder="MP-2612-01"
                      className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold text-[#1D4ED8] bg-[#FEF9C3] border border-[#E5D37F] rounded-lg focus:outline-none focus:border-[#087BFF]"
                    />
                    <button
                      type="button"
                      onClick={handleAutoLotCode}
                      className="px-2 py-1.5 text-[10px] font-semibold text-[#092A58] bg-white border border-[#C2D4EA] hover:bg-[#EBF3FE] rounded-lg shrink-0"
                    >
                      Auto
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-[#4E627E] mb-1">
                    Lote proveedor
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={supplierLot}
                    onChange={(e) => setSupplierLot(e.target.value)}
                    placeholder="Opcional"
                    className="w-full px-2.5 py-1.5 text-xs font-mono text-[#092A58] bg-white border border-[#C2D4EA] rounded-lg focus:outline-none focus:border-[#087BFF]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-medium text-[#4E627E] mb-1">
                    Fecha de vencimiento (opcional)
                  </label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono text-[#092A58] bg-white border border-[#C2D4EA] rounded-lg focus:outline-none focus:border-[#087BFF]"
                  />
                </div>
              </div>
            </div>
          )}

          {type === 'salida' && activeLots.length > 0 && (
            <div className="p-3.5 bg-[#F3F7FC] border border-[#DCE6F3] rounded-xl space-y-1.5">
              <label className="block text-[11px] font-semibold text-[#092A58]">
                Descontar de lote (FEFO, opcional)
              </label>
              <select
                value={selectedLotId}
                onChange={(e) => setSelectedLotId(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono text-[#092A58] bg-white border border-[#C2D4EA] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#087BFF]/25 focus:border-[#087BFF]"
              >
                <option value="">No descontar de un lote específico</option>
                {activeLots.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.lotCode} · disp. {formatNumber(l.availableQty)} {l.unit}
                    {l.expiryDate ? ` · vence ${l.expiryDate}` : ''}
                  </option>
                ))}
              </select>
              {selectedLot && isValidNum && parsedQty > selectedLot.availableQty && (
                <p className="text-[11px] text-[#B91C1C]">
                  Supera el saldo del lote ({formatNumber(selectedLot.availableQty)} {selectedLot.unit}).
                </p>
              )}
            </div>
          )}

          {error && <p className="text-xs text-[#B91C1C] font-medium">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#4E627E] hover:bg-[#F3F7FC] hover:text-[#092A58] rounded-xl whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || previewStock < 0}
              className="px-4 py-2 text-sm font-semibold mt-btn-primary disabled:opacity-60 rounded-xl whitespace-nowrap"
            >
              {saving ? 'Guardando...' : 'Registrar movimiento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
