import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Layers,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { deleteMaterialLot, updateMaterialLot } from '../lib/workshopService';
import { formatCurrency, formatNumber } from '../lib/validation';
import type { CurrencyCode, Material, MaterialLot } from '../types/workshop';

interface MaterialLotsModalProps {
  material: Material;
  lots: MaterialLot[];
  currency: CurrencyCode;
  onClose: () => void;
  onNotify: (message: string) => void;
  onAddLot?: () => void;
}

function getExpiryStatus(expiryDate: string): 'expired' | 'soon' | 'ok' | 'none' {
  if (!expiryDate) return 'none';
  const target = new Date(`${expiryDate}T00:00:00`);
  if (Number.isNaN(target.getTime())) return 'none';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 'expired';
  if (diffDays <= 30) return 'soon';
  return 'ok';
}

export function MaterialLotsModal({
  material,
  lots,
  currency,
  onClose,
  onNotify,
  onAddLot,
}: MaterialLotsModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editSupplierLot, setEditSupplierLot] = useState('');
  const [editExpiry, setEditExpiry] = useState('');
  const [editAvailable, setEditAvailable] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const sortedLots = useMemo(() => {
    return [...lots]
      .filter((l) => l.materialId === material.id)
      .sort((a, b) => {
        const ae = a.expiryDate || '9999-12-31';
        const be = b.expiryDate || '9999-12-31';
        if (ae !== be) return ae.localeCompare(be);
        const ar = a.receivedDate || '';
        const br = b.receivedDate || '';
        if (ar !== br) return br.localeCompare(ar);
        const am = a.createdAt ? a.createdAt.toMillis() : 0;
        const bm = b.createdAt ? b.createdAt.toMillis() : 0;
        return bm - am;
      });
  }, [lots, material.id]);

  const totalLotsQty = useMemo(
    () => sortedLots.reduce((sum, l) => sum + (Number(l.availableQty) || 0), 0),
    [sortedLots]
  );
  const activeLotsCount = sortedLots.filter((l) => l.availableQty > 0).length;

  const startEdit = (lot: MaterialLot) => {
    setEditingId(lot.id);
    setEditSupplierLot(lot.supplierLot || '');
    setEditExpiry(lot.expiryDate || '');
    setEditAvailable(String(lot.availableQty));
    setEditNotes(lot.notes || '');
  };

  const handleSaveEdit = async (lot: MaterialLot) => {
    const qty = Number(editAvailable);
    if (!Number.isFinite(qty) || qty < 0) {
      onNotify('El saldo del lote debe ser un número mayor o igual a cero.');
      return;
    }
    setSaving(true);
    try {
      await updateMaterialLot(lot.id, {
        supplierLot: editSupplierLot.trim(),
        expiryDate: editExpiry.trim(),
        availableQty: qty,
        notes: editNotes.trim(),
      });
      setEditingId(null);
      onNotify(`Lote ${lot.lotCode} actualizado.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'No se pudo actualizar el lote.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (lot: MaterialLot) => {
    setSaving(true);
    try {
      await deleteMaterialLot(lot.id);
      setConfirmDeleteId(null);
      onNotify(`Registro de lote ${lot.lotCode} eliminado.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'No se pudo eliminar el lote.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#092A58]/45 backdrop-blur-[3px] p-3 sm:p-4 biorg-fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="material-lots-title"
        className="mt-modal-in w-full max-w-3xl max-h-[88vh] bg-white border border-[#DCE6F3] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#DCE6F3] bg-[#092A58] text-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5 text-[#48C5FF]" />
            </div>
            <div className="min-w-0">
              <h2 id="material-lots-title" className="font-display text-base font-bold truncate">
                Lotes de {material.name}
              </h2>
              <p className="text-xs text-white/75 mt-0.5 truncate font-mono">
                {material.sku} · ordenados FEFO (primero en vencer sale primero)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-white/80 hover:text-white hover:bg-white/15 rounded-lg"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary */}
        <div className="px-5 py-3 bg-[#F3F7FC] border-b border-[#DCE6F3] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
            <div>
              <div className="text-[#667A96]">Stock en inventario</div>
              <div className="font-mono tabular-nums text-sm font-bold text-[#092A58]">
                {formatNumber(material.stock)} {material.unit}
              </div>
            </div>
            <div>
              <div className="text-[#667A96]">Suma de lotes</div>
              <div className="font-mono tabular-nums text-sm font-bold text-[#087BFF]">
                {formatNumber(totalLotsQty)} {material.unit}
              </div>
            </div>
            <div>
              <div className="text-[#667A96]">Lotes activos</div>
              <div className="font-mono tabular-nums text-sm font-bold text-[#092A58]">
                {activeLotsCount} / {sortedLots.length}
              </div>
            </div>
          </div>
          {onAddLot && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onAddLot();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold mt-btn-primary rounded-lg whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Registrar entrada con lote
            </button>
          )}
        </div>

        {/* Lots list */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3 bg-white">
          {sortedLots.length === 0 ? (
            <div className="py-12 text-center">
              <Layers className="w-8 h-8 text-[#C2D4EA] mx-auto mb-2" />
              <p className="text-sm font-medium text-[#092A58]">
                Aún no hay lotes registrados para este material.
              </p>
              <p className="text-xs text-[#667A96] mt-1 max-w-sm mx-auto">
                Recibe una compra desde Orden de compra o registra una entrada manual con lote para empezar la trazabilidad.
              </p>
            </div>
          ) : (
            sortedLots.map((lot) => {
              const pct =
                lot.initialQty > 0
                  ? Math.max(0, Math.min(100, (lot.availableQty / lot.initialQty) * 100))
                  : 0;
              const expiryState = getExpiryStatus(lot.expiryDate);
              const isEditing = editingId === lot.id;

              return (
                <div
                  key={lot.id}
                  className={`border rounded-xl p-4 transition-colors ${
                    lot.availableQty <= 0
                      ? 'border-[#DCE6F3] bg-[#F8FAFC] opacity-75'
                      : 'border-[#DCE6F3] bg-white hover:border-[#C2D4EA]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="font-mono text-sm font-bold text-[#092A58]">
                          {lot.lotCode}
                        </span>
                        {lot.supplierLot && (
                          <span className="text-xs font-mono text-[#4E627E]">
                            Prov: {lot.supplierLot}
                          </span>
                        )}
                        {expiryState === 'expired' && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B91C1C]">
                            <AlertTriangle className="w-3 h-3" />
                            Vencido ({lot.expiryDate})
                          </span>
                        )}
                        {expiryState === 'soon' && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B45309]">
                            <AlertTriangle className="w-3 h-3" />
                            Por vencer ({lot.expiryDate})
                          </span>
                        )}
                        {expiryState === 'ok' && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#15803D]">
                            <Calendar className="w-3 h-3" />
                            Vence {lot.expiryDate}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#667A96] mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                        {lot.supplier && <span>{lot.supplier}</span>}
                        {lot.poNumber && <span className="font-mono">{lot.poNumber}</span>}
                        {lot.receivedDate && <span>Ingreso: {lot.receivedDate}</span>}
                        {lot.unitCost > 0 && (
                          <span className="font-mono tabular-nums">
                            Costo: {formatCurrency(lot.unitCost, currency)}/{lot.unit}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <div className="font-mono tabular-nums text-sm font-bold text-[#092A58]">
                          {formatNumber(lot.availableQty)}
                          <span className="text-xs font-normal text-[#667A96]">
                            {' '}/ {formatNumber(lot.initialQty)} {lot.unit}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#667A96]">
                          {lot.availableQty <= 0 ? 'Agotado' : `${Math.round(pct)}% disponible`}
                        </div>
                      </div>

                      {!isEditing && (
                        confirmDeleteId === lot.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleDelete(lot)}
                              className="px-2 py-1 text-[11px] font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded"
                            >
                              Borrar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-[11px] text-[#4E627E] hover:bg-[#EBF3FE] rounded"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEdit(lot)}
                              className="p-1.5 text-[#4E627E] hover:text-[#087BFF] hover:bg-[#EBF3FE] rounded-lg"
                              title="Editar lote"
                              aria-label={`Editar lote ${lot.lotCode}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(lot.id)}
                              className="p-1.5 text-[#4E627E] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg"
                              title="Eliminar registro de lote"
                              aria-label={`Eliminar lote ${lot.lotCode}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )
                      )}
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="h-1.5 w-full bg-[#EBF3FE] rounded-full overflow-hidden mt-3">
                    <div
                      className={`h-full rounded-full mt-bar-enter ${
                        lot.availableQty <= 0
                          ? 'bg-[#C2D4EA]'
                          : expiryState === 'expired'
                            ? 'bg-[#DC2626]'
                            : expiryState === 'soon'
                              ? 'bg-[#D97706]'
                              : 'bg-gradient-to-r from-[#087BFF] to-[#48C5FF]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {isEditing ? (
                    <div className="mt-3 pt-3 border-t border-[#DCE6F3] grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-semibold text-[#4E627E] mb-1">
                          Saldo ({lot.unit})
                        </label>
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          value={editAvailable}
                          onChange={(e) => setEditAvailable(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#C2D4EA] rounded-lg focus:outline-none focus:border-[#087BFF]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-[#4E627E] mb-1">
                          Lote proveedor
                        </label>
                        <input
                          type="text"
                          value={editSupplierLot}
                          onChange={(e) => setEditSupplierLot(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#C2D4EA] rounded-lg focus:outline-none focus:border-[#087BFF]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-[#4E627E] mb-1">
                          Vencimiento
                        </label>
                        <input
                          type="date"
                          value={editExpiry}
                          onChange={(e) => setEditExpiry(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#C2D4EA] rounded-lg focus:outline-none focus:border-[#087BFF]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-[#4E627E] mb-1">
                          Notas
                        </label>
                        <input
                          type="text"
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs border border-[#C2D4EA] rounded-lg focus:outline-none focus:border-[#087BFF]"
                        />
                      </div>
                      <div className="sm:col-span-4 flex justify-end gap-2 mt-1">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3 py-1.5 text-xs font-medium text-[#4E627E] hover:bg-[#F3F7FC] rounded-lg"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleSaveEdit(lot)}
                          className="px-3 py-1.5 text-xs font-semibold mt-btn-primary rounded-lg disabled:opacity-60"
                        >
                          {saving ? 'Guardando...' : 'Guardar cambios'}
                        </button>
                      </div>
                    </div>
                  ) : lot.notes ? (
                    <p className="text-[11px] text-[#4E627E] mt-2">{lot.notes}</p>
                  ) : null}
                </div>
              );
            })
          )}
        </div>

        {/* Footer note */}
        <div className="px-5 py-3 bg-[#F3F7FC] border-t border-[#DCE6F3] flex items-center justify-between text-[11px] text-[#667A96] shrink-0">
          <span>
            Nota: editar o eliminar un lote no altera automáticamente el stock global del material.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-semibold text-[#092A58] bg-white border border-[#C2D4EA] hover:bg-[#EBF3FE] rounded-lg"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
