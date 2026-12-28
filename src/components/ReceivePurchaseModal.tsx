import { useMemo, useState, type FormEvent } from 'react';
import { Check, PackageCheck, RefreshCw, X } from 'lucide-react';
import type { PurchaseOrderRow } from '../lib/masterFormula';
import {
  generateNextMaterialLotCode,
  receivePurchaseOrderItems,
  type PurchaseReceiptItemInput,
} from '../lib/workshopService';
import {
  MATERIAL_CATEGORIES,
  UNITS,
  type Material,
  type MaterialCategory,
  type MaterialLot,
  type UnitType,
} from '../types/workshop';

export interface ReceivePurchaseRowMeta {
  section: 'insumos' | 'empaque';
  row: PurchaseOrderRow;
}

interface ReceivePurchaseModalProps {
  uid: string;
  poNumber: string;
  supplier: string;
  defaultDate: string;
  rows: ReceivePurchaseRowMeta[];
  materials: Material[];
  materialLots: MaterialLot[];
  onClose: () => void;
  onSuccess: (result: {
    receivedKeys: Record<string, string>;
    rowLotCodes: Record<string, string>;
    rowSupplierLots: Record<string, string>;
    rowExpiries: Record<string, string>;
    rowMaterialIds: Record<string, string>;
    lotCount: number;
    createdCount: number;
  }) => Promise<void> | void;
}

interface DraftRow {
  rowKey: string;
  description: string;
  section: 'insumos' | 'empaque';
  alreadyReceived: string;
  selected: boolean;
  materialId: string;
  newMaterialCategory: MaterialCategory;
  newMaterialUnit: UnitType;
  qty: string;
  unitCost: string;
  updateUnitCost: boolean;
  lotCode: string;
  supplierLot: string;
  expiryDate: string;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchMaterialId(row: PurchaseOrderRow, materials: Material[]): string {
  if (row.materialId && materials.some((m) => m.id === row.materialId)) {
    return row.materialId;
  }
  const desc = normalizeText(row.description);
  if (!desc) return '__new__';

  const exact = materials.find((m) => normalizeText(m.name) === desc);
  if (exact) return exact.id;

  const partial = materials.find((m) => {
    const matName = normalizeText(m.name);
    return (
      matName.length >= 4 &&
      (desc.includes(matName) || matName.includes(desc))
    );
  });
  return partial ? partial.id : '__new__';
}

function normalizeUnit(raw: string, section: 'insumos' | 'empaque'): UnitType {
  const clean = raw.trim().toLowerCase();
  if (clean === 'kg') return 'kg';
  if (clean === 'g') return 'g';
  if (clean === 'oz' || clean === 'onza' || clean === 'onzas') return 'oz';
  if (clean === 'l' || clean === 'lt' || clean === 'litro' || clean === 'litros') return 'L';
  if (clean === 'ml') return 'mL';
  if (
    clean === 'u' ||
    clean === 'un' ||
    clean === 'ud' ||
    clean === 'und' ||
    clean === 'unidad' ||
    clean === 'unidades'
  ) {
    return 'Und';
  }
  if (clean === 'pz' || clean === 'pza') return 'pz';
  if (clean === 'm') return 'm';
  if (clean === 'caja') return 'caja';
  return section === 'empaque' ? 'Und' : 'kg';
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function ReceivePurchaseModal({
  uid,
  poNumber,
  supplier,
  defaultDate,
  rows,
  materials,
  materialLots,
  onClose,
  onSuccess,
}: ReceivePurchaseModalProps) {
  const existingLotCodes = useMemo(
    () => materialLots.map((l) => l.lotCode),
    [materialLots]
  );

  const [docPoNumber, setDocPoNumber] = useState(poNumber || '');
  const [docSupplier, setDocSupplier] = useState(supplier || '');
  const [receivedDate, setReceivedDate] = useState(defaultDate || todayIso());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [drafts, setDrafts] = useState<DraftRow[]>(() => {
    const usedCodes = [...existingLotCodes];
    return rows.map(({ section, row }) => {
      const autoSelect = row.toBuy > 0 && !row.receivedInfo;
      let lotCode = (row.lotCode || '').trim();
      if (!lotCode && autoSelect) {
        lotCode = generateNextMaterialLotCode(usedCodes);
        usedCodes.push(lotCode);
      } else if (lotCode) {
        usedCodes.push(lotCode);
      }
      return {
        rowKey: row.key,
        description: row.description,
        section,
        alreadyReceived: row.receivedInfo || '',
        selected: autoSelect,
        materialId: matchMaterialId(row, materials),
        newMaterialCategory: section === 'empaque' ? 'Envase' : 'Materia Prima',
        newMaterialUnit: normalizeUnit(row.unit, section),
        qty: String(row.toBuy > 0 ? Number(row.toBuy.toFixed(3)) : Number(row.required.toFixed(3))),
        unitCost: row.unitCost > 0 ? String(Number(row.unitCost.toFixed(2))) : '0',
        updateUnitCost: row.unitCost > 0,
        lotCode,
        supplierLot: row.supplierLot || '',
        expiryDate: row.expiryDate || '',
      };
    });
  });

  const selectedCount = drafts.filter((d) => d.selected).length;

  const updateDraft = (rowKey: string, patch: Partial<DraftRow>) => {
    setDrafts((prev) =>
      prev.map((d) => (d.rowKey === rowKey ? { ...d, ...patch } : d))
    );
  };

  const handleAutoSingleLot = (rowKey: string) => {
    const usedCodes = [
      ...existingLotCodes,
      ...drafts.filter((d) => d.rowKey !== rowKey && d.lotCode.trim()).map((d) => d.lotCode.trim()),
    ];
    updateDraft(rowKey, { lotCode: generateNextMaterialLotCode(usedCodes) });
  };

  const handleAutoAllLots = () => {
    setDrafts((prev) => {
      const usedCodes = [
        ...existingLotCodes,
        ...prev.filter((d) => d.lotCode.trim()).map((d) => d.lotCode.trim()),
      ];
      return prev.map((d) => {
        if (!d.selected || d.lotCode.trim()) return d;
        const next = generateNextMaterialLotCode(usedCodes);
        usedCodes.push(next);
        return { ...d, lotCode: next };
      });
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const chosen = drafts.filter((d) => d.selected);
    if (chosen.length === 0) {
      setError('Selecciona al menos un renglón para ingresar al inventario.');
      return;
    }

    const items: PurchaseReceiptItemInput[] = [];
    for (const d of chosen) {
      const qty = Number(d.qty);
      if (!Number.isFinite(qty) || qty <= 0) {
        setError(`La cantidad de "${d.description}" debe ser mayor a cero.`);
        return;
      }
      if (!d.lotCode.trim() && !d.supplierLot.trim()) {
        setError(`Ingresa un lote interno o del proveedor para "${d.description}".`);
        return;
      }
      items.push({
        rowKey: d.rowKey,
        materialId: d.materialId,
        newMaterialName: d.description,
        newMaterialCategory: d.newMaterialCategory,
        newMaterialUnit: d.newMaterialUnit,
        qty,
        unitCost: Math.max(0, Number(d.unitCost) || 0),
        lotCode: d.lotCode.trim(),
        supplierLot: d.supplierLot.trim(),
        expiryDate: d.expiryDate.trim(),
        updateUnitCost: d.updateUnitCost,
      });
    }

    setSaving(true);
    try {
      const res = await receivePurchaseOrderItems(
        uid,
        docPoNumber.trim() || 'Orden de compra',
        docSupplier.trim(),
        receivedDate || todayIso(),
        items,
        materials
      );

      const rowLotCodes: Record<string, string> = {};
      const rowSupplierLots: Record<string, string> = {};
      const rowExpiries: Record<string, string> = {};
      const rowMaterialIds: Record<string, string> = {};

      for (const d of chosen) {
        if (d.lotCode.trim()) rowLotCodes[d.rowKey] = d.lotCode.trim();
        if (d.supplierLot.trim()) rowSupplierLots[d.rowKey] = d.supplierLot.trim();
        if (d.expiryDate.trim()) rowExpiries[d.rowKey] = d.expiryDate.trim();
        if (d.materialId && d.materialId !== '__new__') {
          rowMaterialIds[d.rowKey] = d.materialId;
        }
      }

      await onSuccess({
        receivedKeys: res.receivedKeys,
        rowLotCodes,
        rowSupplierLots,
        rowExpiries,
        rowMaterialIds,
        lotCount: res.lotCount,
        createdCount: res.createdCount,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo registrar la recepción en inventario.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#092A58]/45 backdrop-blur-[3px] p-3 sm:p-4 biorg-fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="receive-po-title"
        className="mt-modal-in w-full max-w-5xl max-h-[92vh] bg-white border border-[#DCE6F3] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#DCE6F3] bg-[#092A58] text-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
              <PackageCheck className="w-5 h-5 text-[#48C5FF]" />
            </div>
            <div className="min-w-0">
              <h2 id="receive-po-title" className="font-display text-base font-bold truncate">
                Recibir compra en inventario
              </h2>
              <p className="text-xs text-white/75 mt-0.5 truncate">
                Crea lotes nuevos (MP-AAMM-NN), suma stock y registra cada entrada en movimientos.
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

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          {/* Document metadata */}
          <div className="px-5 py-3.5 bg-[#F3F7FC] border-b border-[#DCE6F3] grid grid-cols-1 sm:grid-cols-12 gap-3 shrink-0">
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold text-[#4E627E] mb-1">
                N° OC / Factura
              </label>
              <input
                type="text"
                value={docPoNumber}
                onChange={(e) => setDocPoNumber(e.target.value)}
                placeholder="Ej. OC-0001 / FAC-452"
                className="w-full px-3 py-1.5 text-xs font-medium text-[#092A58] bg-white border border-[#C2D4EA] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#087BFF]/25 focus:border-[#087BFF]"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold text-[#4E627E] mb-1">
                Proveedor
              </label>
              <input
                type="text"
                value={docSupplier}
                onChange={(e) => setDocSupplier(e.target.value)}
                placeholder="Nombre del proveedor"
                className="w-full px-3 py-1.5 text-xs font-medium text-[#092A58] bg-white border border-[#C2D4EA] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#087BFF]/25 focus:border-[#087BFF]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-[#4E627E] mb-1">
                Fecha ingreso
              </label>
              <input
                type="date"
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono text-[#092A58] bg-white border border-[#C2D4EA] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#087BFF]/25 focus:border-[#087BFF]"
              />
            </div>
            <div className="sm:col-span-2 flex items-end">
              <button
                type="button"
                onClick={handleAutoAllLots}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#092A58] bg-white border border-[#C2D4EA] hover:border-[#087BFF] hover:bg-[#EBF3FE] rounded-lg transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#087BFF]" />
                Auto lotes
              </button>
            </div>
          </div>

          {/* Rows list */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3 bg-white">
            {drafts.length === 0 ? (
              <p className="text-sm text-[#667A96] text-center py-8">
                No hay renglones disponibles en esta orden de compra.
              </p>
            ) : (
              drafts.map((d) => (
                <div
                  key={d.rowKey}
                  className={`border rounded-xl p-3.5 transition-all ${
                    d.selected
                      ? 'border-[#087BFF]/45 bg-[#F3F7FC]/60 shadow-[0_4px_14px_-10px_rgba(8,123,255,0.28)]'
                      : 'border-[#DCE6F3] bg-white opacity-75'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 pb-2.5 border-b border-[#DCE6F3]/80">
                    <label className="flex items-start gap-2.5 cursor-pointer min-w-0">
                      <input
                        type="checkbox"
                        checked={d.selected}
                        onChange={(e) =>
                          updateDraft(d.rowKey, { selected: e.target.checked })
                        }
                        className="mt-0.5 w-4 h-4 accent-[#087BFF] rounded shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#092A58] truncate">
                          {d.description}
                        </div>
                        <div className="text-[11px] text-[#667A96] flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                          <span>{d.section === 'empaque' ? 'Empaque' : 'Insumos'}</span>
                          {d.alreadyReceived && (
                            <span className="inline-flex items-center gap-1 text-[#15803D] font-medium">
                              <Check className="w-3 h-3" />
                              Recibido antes: {d.alreadyReceived}
                            </span>
                          )}
                        </div>
                      </div>
                    </label>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <select
                        value={d.materialId}
                        onChange={(e) =>
                          updateDraft(d.rowKey, { materialId: e.target.value })
                        }
                        disabled={!d.selected}
                        className="max-w-[260px] px-2.5 py-1.5 text-xs font-medium text-[#092A58] bg-white border border-[#C2D4EA] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#087BFF]/25 focus:border-[#087BFF] disabled:opacity-60"
                      >
                        <option value="__new__">+ Crear nuevo en inventario</option>
                        {materials.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.stock} {m.unit})
                          </option>
                        ))}
                      </select>

                      {d.materialId === '__new__' && (
                        <>
                          <select
                            value={d.newMaterialCategory}
                            onChange={(e) =>
                              updateDraft(d.rowKey, {
                                newMaterialCategory: e.target.value as MaterialCategory,
                              })
                            }
                            disabled={!d.selected}
                            className="px-2 py-1.5 text-xs text-[#092A58] bg-white border border-[#C2D4EA] rounded-lg focus:outline-none"
                          >
                            {MATERIAL_CATEGORIES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                          <select
                            value={d.newMaterialUnit}
                            onChange={(e) =>
                              updateDraft(d.rowKey, {
                                newMaterialUnit: e.target.value as UnitType,
                              })
                            }
                            disabled={!d.selected}
                            className="px-2 py-1.5 text-xs text-[#092A58] bg-white border border-[#C2D4EA] rounded-lg focus:outline-none"
                          >
                            {UNITS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-12 gap-2.5 pt-2.5 items-end">
                    <div className="lg:col-span-2">
                      <label className="block text-[10px] font-semibold text-[#4E627E] mb-1">
                        Cant. recibida
                      </label>
                      <input
                        type="number"
                        step="0.001"
                        min="0"
                        disabled={!d.selected}
                        value={d.qty}
                        onChange={(e) => updateDraft(d.rowKey, { qty: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums font-semibold text-[#1D4ED8] bg-[#FEF9C3] border border-[#E5D37F] rounded-lg focus:outline-none focus:border-[#087BFF] disabled:opacity-60"
                      />
                    </div>

                    <div className="lg:col-span-2">
                      <label className="block text-[10px] font-semibold text-[#4E627E] mb-1">
                        Costo unit. ($)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        disabled={!d.selected}
                        value={d.unitCost}
                        onChange={(e) =>
                          updateDraft(d.rowKey, { unitCost: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums text-[#092A58] bg-white border border-[#C2D4EA] rounded-lg focus:outline-none focus:border-[#087BFF] disabled:opacity-60"
                      />
                    </div>

                    <div className="lg:col-span-3">
                      <label className="block text-[10px] font-semibold text-[#4E627E] mb-1">
                        Lote interno
                      </label>
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          disabled={!d.selected}
                          value={d.lotCode}
                          onChange={(e) =>
                            updateDraft(d.rowKey, { lotCode: e.target.value })
                          }
                          placeholder="MP-2612-01"
                          className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold text-[#1D4ED8] bg-[#FEF9C3] border border-[#E5D37F] rounded-lg focus:outline-none focus:border-[#087BFF] disabled:opacity-60"
                        />
                        <button
                          type="button"
                          disabled={!d.selected}
                          onClick={() => handleAutoSingleLot(d.rowKey)}
                          className="px-2 py-1.5 text-[10px] font-semibold text-[#092A58] bg-white border border-[#C2D4EA] hover:bg-[#EBF3FE] rounded-lg shrink-0 disabled:opacity-50"
                          title="Generar siguiente lote interno"
                        >
                          Auto
                        </button>
                      </div>
                    </div>

                    <div className="lg:col-span-2">
                      <label className="block text-[10px] font-semibold text-[#4E627E] mb-1">
                        Lote proveedor
                      </label>
                      <input
                        type="text"
                        disabled={!d.selected}
                        value={d.supplierLot}
                        onChange={(e) =>
                          updateDraft(d.rowKey, { supplierLot: e.target.value })
                        }
                        placeholder="Opcional"
                        className="w-full px-2.5 py-1.5 text-xs font-mono text-[#092A58] bg-white border border-[#C2D4EA] rounded-lg focus:outline-none focus:border-[#087BFF] disabled:opacity-60"
                      />
                    </div>

                    <div className="lg:col-span-3">
                      <label className="block text-[10px] font-semibold text-[#4E627E] mb-1">
                        Vencimiento (opc.)
                      </label>
                      <input
                        type="date"
                        disabled={!d.selected}
                        value={d.expiryDate}
                        onChange={(e) =>
                          updateDraft(d.rowKey, { expiryDate: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono text-[#092A58] bg-white border border-[#C2D4EA] rounded-lg focus:outline-none focus:border-[#087BFF] disabled:opacity-60"
                      />
                    </div>
                  </div>

                  {d.materialId !== '__new__' && (
                    <label className="inline-flex items-center gap-1.5 mt-2 text-[11px] text-[#4E627E] cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!d.selected}
                        checked={d.updateUnitCost}
                        onChange={(e) =>
                          updateDraft(d.rowKey, { updateUnitCost: e.target.checked })
                        }
                        className="w-3.5 h-3.5 accent-[#087BFF] rounded"
                      />
                      Actualizar costo unitario en el inventario con esta compra
                    </label>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Footer */}
          <div className="px-5 py-3.5 bg-[#F3F7FC] border-t border-[#DCE6F3] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
            <div className="text-xs text-[#4E627E]">
              {error ? (
                <span className="text-[#B91C1C] font-medium">{error}</span>
              ) : (
                <span>
                  <strong className="text-[#092A58] font-mono tabular-nums">
                    {selectedCount}
                  </strong>{' '}
                  {selectedCount === 1 ? 'renglón seleccionado' : 'renglones seleccionados'} para ingresar con lote nuevo.
                </span>
              )}
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-[#4E627E] hover:text-[#092A58] hover:bg-white rounded-lg whitespace-nowrap"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving || selectedCount === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold mt-btn-primary disabled:opacity-60 rounded-lg whitespace-nowrap"
              >
                <PackageCheck className="w-4 h-4" />
                {saving
                  ? 'Ingresando...'
                  : `Ingresar ${selectedCount} ${selectedCount === 1 ? 'lote' : 'lotes'} al inventario`}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
