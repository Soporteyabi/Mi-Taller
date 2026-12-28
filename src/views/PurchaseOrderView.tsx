import { useEffect, useMemo, useState } from 'react';
import {
  FileDown,
  FileSpreadsheet,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import {
  computeProductionOrder,
  computePurchaseOrder,
  DEFAULT_POTASSIUM_SOAP_FORMULA,
  DEFAULT_PURCHASE_ORDER,
  DEFAULT_WORKBOOK,
  exportPurchaseOrderExcel,
  exportPurchaseOrderPdf,
  fmtMoney,
  fmtMoneyRound,
  fmtNum,
  type MasterFormulaData,
  type ProductionOrderWorkbook,
  type PurchaseExtraItem,
  type PurchaseOrderData,
} from '../lib/masterFormula';
import { saveProductionOrderWorkbook } from '../lib/workshopService';

interface PurchaseOrderViewProps {
  uid: string;
  workshopName: string;
  savedFormula: MasterFormulaData | null;
  savedWorkbook: ProductionOrderWorkbook | null;
  onNotify: (message: string) => void;
}

const DEFAULT_ORDER_ID = 'orden-activa';

function extractFormula(
  savedFormula: MasterFormulaData | null
): Omit<MasterFormulaData, 'id' | 'ownerId'> {
  if (!savedFormula) return DEFAULT_POTASSIUM_SOAP_FORMULA;
  return {
    title: savedFormula.title,
    baseOilName: savedFormula.baseOilName,
    baseOilSap: savedFormula.baseOilSap,
    baseOilNote: savedFormula.baseOilNote,
    castorOilName: savedFormula.castorOilName,
    castorOilSap: savedFormula.castorOilSap,
    castorOilPct: savedFormula.castorOilPct,
    castorOilNote: savedFormula.castorOilNote,
    baseLiters: savedFormula.baseLiters,
    superfatPct: savedFormula.superfatPct,
    kohPurityPct: savedFormula.kohPurityPct,
    lyeConcPct: savedFormula.lyeConcPct,
    finalConcPct: savedFormula.finalConcPct,
    soapDensity: savedFormula.soapDensity,
    ethanolPct: savedFormula.ethanolPct,
    ethanolDensity: savedFormula.ethanolDensity,
    initialDilutionRatio: savedFormula.initialDilutionRatio,
    additives: savedFormula.additives,
  };
}

function normalizeWorkbook(
  saved: ProductionOrderWorkbook | null
): ProductionOrderWorkbook {
  if (!saved) return DEFAULT_WORKBOOK;
  return {
    oils: saved.oils?.length ? saved.oils : DEFAULT_WORKBOOK.oils,
    castorCostPerKg:
      typeof saved.castorCostPerKg === 'number'
        ? saved.castorCostPerKg
        : DEFAULT_WORKBOOK.castorCostPerKg,
    meta: { ...DEFAULT_WORKBOOK.meta, ...(saved.meta || {}) },
    insumoCostsPerKg: {
      ...DEFAULT_WORKBOOK.insumoCostsPerKg,
      ...(saved.insumoCostsPerKg || {}),
    },
    insumoRealG: { ...(saved.insumoRealG || {}) },
    packaging: saved.packaging?.length ? saved.packaging : DEFAULT_WORKBOOK.packaging,
    purchaseOrder: {
      ...DEFAULT_PURCHASE_ORDER,
      ...(saved.purchaseOrder || {}),
      insumoStockKg: { ...(saved.purchaseOrder?.insumoStockKg || {}) },
      insumoUnitCostOverride: {
        ...(saved.purchaseOrder?.insumoUnitCostOverride || {}),
      },
      packagingStock: { ...(saved.purchaseOrder?.packagingStock || {}) },
      packagingUnitCostOverride: {
        ...(saved.purchaseOrder?.packagingUnitCostOverride || {}),
      },
      extraItems: saved.purchaseOrder?.extraItems
        ? [...saved.purchaseOrder.extraItems]
        : [],
    },
    ...(saved.processLog ? { processLog: saved.processLog } : {}),
    ...(saved.labData ? { labData: saved.labData } : {}),
  };
}

function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  const n = Number(trimmed);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function PurchaseOrderView({
  uid,
  workshopName,
  savedFormula,
  savedWorkbook,
  onNotify,
}: PurchaseOrderViewProps) {
  const [workbook, setWorkbook] = useState<ProductionOrderWorkbook>(() =>
    normalizeWorkbook(savedWorkbook)
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (savedWorkbook) {
      setWorkbook(normalizeWorkbook(savedWorkbook));
    }
  }, [savedWorkbook]);

  const formula = useMemo(() => extractFormula(savedFormula), [savedFormula]);
  const order = useMemo(
    () => computeProductionOrder(formula, workbook),
    [formula, workbook]
  );
  const po = workbook.purchaseOrder || DEFAULT_PURCHASE_ORDER;
  const computedPo = useMemo(() => computePurchaseOrder(order, po), [order, po]);

  const updatePo = (patch: Partial<PurchaseOrderData>) => {
    setWorkbook((prev) => ({
      ...prev,
      purchaseOrder: {
        ...(prev.purchaseOrder || DEFAULT_PURCHASE_ORDER),
        ...patch,
      },
    }));
  };

  const updateInsumoStock = (key: string, raw: string) => {
    const val = parseOptionalNumber(raw);
    updatePo({
      insumoStockKg: { ...po.insumoStockKg, [key]: val },
    });
  };

  const updateInsumoCostOverride = (key: string, raw: string) => {
    const val = parseOptionalNumber(raw);
    updatePo({
      insumoUnitCostOverride: { ...po.insumoUnitCostOverride, [key]: val },
    });
  };

  const updatePackagingStock = (key: string, raw: string) => {
    const val = parseOptionalNumber(raw);
    updatePo({
      packagingStock: { ...po.packagingStock, [key]: val },
    });
  };

  const updatePackagingCostOverride = (key: string, raw: string) => {
    const val = parseOptionalNumber(raw);
    updatePo({
      packagingUnitCostOverride: { ...po.packagingUnitCostOverride, [key]: val },
    });
  };

  const addExtraItem = (section: 'insumos' | 'empaque') => {
    if ((po.extraItems || []).length >= 30) return;
    const item: PurchaseExtraItem = {
      id: `ex-${Date.now().toString(36)}`,
      section,
      name: section === 'insumos' ? 'Nuevo insumo' : 'Nuevo empaque',
      unit: section === 'insumos' ? 'kg' : 'u',
      required: 1,
      inStock: null,
      unitCost: 0,
    };
    updatePo({ extraItems: [...(po.extraItems || []), item] });
  };

  const updateExtraItem = (id: string, patch: Partial<PurchaseExtraItem>) => {
    updatePo({
      extraItems: (po.extraItems || []).map((ex) =>
        ex.id === id ? { ...ex, ...patch } : ex
      ),
    });
  };

  const removeExtraItem = (id: string) => {
    updatePo({
      extraItems: (po.extraItems || []).filter((ex) => ex.id !== id),
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveProductionOrderWorkbook(uid, DEFAULT_ORDER_ID, workbook);
      onNotify('Orden de compra guardada en la nube.');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'No se pudo guardar la orden de compra.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleResetPo = () => {
    updatePo(DEFAULT_PURCHASE_ORDER);
    onNotify('Campos de orden de compra restaurados (vinculados a la orden de producción).');
  };

  return (
    <div className="space-y-5 print-container">
      {/* Header Banner */}
      <div className="bg-white border border-[#D4D7CD] rounded-lg overflow-hidden">
        <div className="bg-[#3A441E] text-white px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-bold tracking-wide">
              ORDEN DE COMPRA
            </h2>
            <p className="text-xs italic text-white/85 mt-0.5">
              {workbook.meta.product} · insumos y empaque de la orden de producción
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#3A441E] bg-white hover:bg-[#F3F4F6] disabled:opacity-60 rounded-md whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-white/15 hover:bg-white/25 rounded-md whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir
            </button>
            <button
              type="button"
              onClick={() => {
                exportPurchaseOrderExcel(workbook, order, computedPo, workshopName);
                onNotify('Orden de compra exportada a Excel.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-white/15 hover:bg-white/25 rounded-md whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => {
                exportPurchaseOrderPdf(workbook, order, computedPo, workshopName);
                onNotify('Orden de compra exportada a PDF.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#3A441E] hover:bg-[#565E2E] rounded-md whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              PDF
            </button>
            <button
              type="button"
              onClick={handleResetPo}
              className="p-2 text-white/80 hover:text-white hover:bg-white/15 rounded-md"
              title="Limpiar campos manuales de la orden de compra"
              aria-label="Restaurar orden de compra"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Metadata Table (Captura 1) */}
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#D1D5DB] text-xs border-t border-[#D4D7CD]">
          <div className="divide-y divide-[#D1D5DB]">
            <div className="grid grid-cols-12 items-center">
              <label className="col-span-5 px-3 py-2 bg-[#F3F4F6] font-semibold text-[#111827]">
                N° de orden de compra
              </label>
              <div className="col-span-7 px-3 py-1.5 bg-[#FEF9C3]">
                <input
                  type="text"
                  value={po.poNumber}
                  onChange={(e) => updatePo({ poNumber: e.target.value })}
                  placeholder="Ej. OC-0001"
                  className="w-full bg-transparent text-xs font-semibold text-[#1D4ED8] placeholder:text-[#92400E]/50 focus:outline-none"
                />
              </div>
            </div>
            <div className="grid grid-cols-12 items-center">
              <label className="col-span-5 px-3 py-2 bg-[#F3F4F6] font-semibold text-[#111827]">
                Proveedor
              </label>
              <div className="col-span-7 px-3 py-1.5 bg-[#FEF9C3]">
                <input
                  type="text"
                  value={po.supplier}
                  onChange={(e) => updatePo({ supplier: e.target.value })}
                  placeholder="Nombre del proveedor"
                  className="w-full bg-transparent text-xs font-medium text-[#1D4ED8] placeholder:text-[#92400E]/50 focus:outline-none"
                />
              </div>
            </div>
            <div className="grid grid-cols-12 items-center">
              <label className="col-span-5 px-3 py-2 bg-[#F3F4F6] font-semibold text-[#111827]">
                Fecha requerida de entrega
              </label>
              <div className="col-span-7 px-3 py-1.5 bg-[#FEF9C3]">
                <input
                  type="date"
                  value={po.requiredDeliveryDate}
                  onChange={(e) =>
                    updatePo({ requiredDeliveryDate: e.target.value })
                  }
                  className="w-full bg-transparent text-xs font-mono text-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>
            <div className="grid grid-cols-12 items-center">
              <div className="col-span-5 px-3 py-2 bg-[#ECEFE6] font-semibold text-[#111827]">
                Orden de producción
              </div>
              <div className="col-span-7 px-3 py-2 bg-[#ECEFE6] font-mono text-[#111827]">
                {workbook.meta.orderNumber}
              </div>
            </div>
            <div className="grid grid-cols-12 items-center">
              <div className="col-span-5 px-3 py-2 bg-[#ECEFE6] font-semibold text-[#111827]">
                Litros a producir
              </div>
              <div className="col-span-7 px-3 py-2 bg-[#ECEFE6] font-mono tabular-nums font-semibold text-[#111827]">
                {fmtNum(workbook.meta.targetLiters, 1)} L
              </div>
            </div>
          </div>

          <div className="divide-y divide-[#D1D5DB]">
            <div className="grid grid-cols-12 items-center">
              <label className="col-span-5 px-3 py-2 bg-[#F3F4F6] font-semibold text-[#111827]">
                Fecha
              </label>
              <div className="col-span-7 px-3 py-1.5 bg-[#FEF9C3]">
                <input
                  type="date"
                  value={po.date}
                  onChange={(e) => updatePo({ date: e.target.value })}
                  className="w-full bg-transparent text-xs font-mono font-medium text-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>
            <div className="grid grid-cols-12 items-center">
              <label className="col-span-5 px-3 py-2 bg-[#F3F4F6] font-semibold text-[#111827]">
                NIT / Teléfono
              </label>
              <div className="col-span-7 px-3 py-1.5 bg-[#FEF9C3]">
                <input
                  type="text"
                  value={po.nitPhone}
                  onChange={(e) => updatePo({ nitPhone: e.target.value })}
                  placeholder="NIT o teléfono"
                  className="w-full bg-transparent text-xs font-medium text-[#1D4ED8] placeholder:text-[#92400E]/50 focus:outline-none"
                />
              </div>
            </div>
            <div className="grid grid-cols-12 items-center">
              <label className="col-span-5 px-3 py-2 bg-[#F3F4F6] font-semibold text-[#111827]">
                Condiciones de pago
              </label>
              <div className="col-span-7 px-3 py-1.5 bg-[#FEF9C3]">
                <input
                  type="text"
                  value={po.paymentTerms}
                  onChange={(e) => updatePo({ paymentTerms: e.target.value })}
                  placeholder="Contado, 30 días..."
                  className="w-full bg-transparent text-xs font-medium text-[#1D4ED8] placeholder:text-[#92400E]/50 focus:outline-none"
                />
              </div>
            </div>
            <div className="grid grid-cols-12 items-center">
              <div className="col-span-5 px-3 py-2 bg-[#ECEFE6] font-semibold text-[#111827]">
                Lote
              </div>
              <div className="col-span-7 px-3 py-2 bg-[#ECEFE6] font-mono text-[#111827]">
                {workbook.meta.lotCode}
              </div>
            </div>
            <div className="grid grid-cols-12 items-center">
              <div className="col-span-5 px-3 py-2 bg-[#ECEFE6] font-semibold text-[#111827]">
                Aceite base
              </div>
              <div className="col-span-7 px-3 py-2 bg-[#ECEFE6] text-[#111827]">
                {order.selectedOil.name}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Section 1: INSUMOS (Captura 2) */}
      <div className="bg-white border border-[#D4D7CD] rounded-lg overflow-hidden">
        <div className="bg-[#3A441E] text-white px-4 py-2 flex items-center justify-between text-xs font-bold tracking-wide">
          <span>1. INSUMOS</span>
          <button
            type="button"
            onClick={() => addExtraItem('insumos')}
            className="no-print inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-white/15 hover:bg-white/25 rounded"
          >
            <Plus className="w-3 h-3" />
            Agregar renglón
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#ECEFE6] text-[#111827] border-b border-[#D1D5DB]">
              <tr>
                <th className="text-center font-semibold px-2 py-2 w-10">#</th>
                <th className="text-left font-semibold px-3 py-2 min-w-[230px]">
                  Descripción
                </th>
                <th className="text-center font-semibold px-2 py-2 w-14">Unid.</th>
                <th className="text-right font-semibold px-3 py-2 whitespace-nowrap">
                  Requerido
                </th>
                <th className="text-right font-semibold px-3 py-2 whitespace-nowrap min-w-[98px]">
                  En existencia
                </th>
                <th className="text-right font-semibold px-3 py-2 whitespace-nowrap">
                  A comprar
                </th>
                <th className="text-right font-semibold px-3 py-2 whitespace-nowrap min-w-[125px]">
                  Costo unit. ($/kg)
                </th>
                <th className="text-right font-semibold px-3 py-2 whitespace-nowrap min-w-[105px]">
                  Subtotal ($)
                </th>
                <th className="w-8 no-print" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D4D7CD]">
              {computedPo.insumoRows.map((row) => (
                <tr key={row.key} className="hover:bg-[#F9FAFB]">
                  <td className="px-2 py-2 text-center font-mono text-[#4B5563]">
                    {row.num}
                  </td>
                  <td className="px-3 py-2 text-[#111827]">
                    {row.isExtra && row.extraId ? (
                      <input
                        type="text"
                        value={row.description}
                        onChange={(e) =>
                          updateExtraItem(row.extraId!, { name: e.target.value })
                        }
                        className="w-full text-xs font-medium text-[#1D4ED8] bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                      />
                    ) : (
                      row.description
                    )}
                  </td>
                  <td className="px-2 py-2 text-center text-[#4B5563]">
                    {row.isExtra && row.extraId ? (
                      <input
                        type="text"
                        value={row.unit}
                        onChange={(e) =>
                          updateExtraItem(row.extraId!, { unit: e.target.value })
                        }
                        className="w-10 text-center text-xs text-[#1D4ED8] bg-transparent focus:outline-none"
                      />
                    ) : (
                      row.unit
                    )}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-[#111827]">
                    {row.isExtra && row.extraId ? (
                      <input
                        type="number"
                        step="0.001"
                        min="0"
                        value={row.required}
                        onChange={(e) =>
                          updateExtraItem(row.extraId!, {
                            required: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-20 text-right font-mono tabular-nums text-[#1D4ED8] bg-transparent border-b border-[#93C5FD] focus:outline-none"
                      />
                    ) : (
                      fmtNum(row.required, 3)
                    )}
                  </td>
                  <td className="px-2 py-1.5 bg-[#FEF9C3]">
                    <input
                      type="number"
                      step="0.001"
                      min="0"
                      value={row.inStock !== null ? String(row.inStock) : ''}
                      onChange={(e) =>
                        row.isExtra && row.extraId
                          ? updateExtraItem(row.extraId, {
                              inStock: parseOptionalNumber(e.target.value),
                            })
                          : updateInsumoStock(row.key, e.target.value)
                      }
                      className="w-full text-right font-mono tabular-nums font-medium text-[#1D4ED8] bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                    />
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#111827]">
                    {fmtNum(row.toBuy, 3)}
                  </td>
                  <td className="px-2 py-1.5 text-right">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={
                        row.isExtra
                          ? row.unitCost
                          : row.hasCostOverride
                            ? row.unitCost
                            : Number(row.unitCost.toFixed(2))
                      }
                      onChange={(e) =>
                        row.isExtra && row.extraId
                          ? updateExtraItem(row.extraId, {
                              unitCost: Math.max(0, Number(e.target.value) || 0),
                            })
                          : updateInsumoCostOverride(row.key, e.target.value)
                      }
                      title="Actualiza el costo unitario con la cotización"
                      className={`w-full text-right font-mono tabular-nums bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none ${
                        row.hasCostOverride
                          ? 'text-[#1D4ED8] font-semibold'
                          : 'text-[#111827]'
                      }`}
                    />
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums font-medium text-[#111827]">
                    {fmtMoneyRound(row.subtotal)}
                  </td>
                  <td className="px-1 py-2 text-right no-print">
                    {row.isExtra && row.extraId && (
                      <button
                        type="button"
                        onClick={() => removeExtraItem(row.extraId!)}
                        className="p-1 text-[#9CA3AF] hover:text-[#B91C1C]"
                        aria-label={`Quitar ${row.description}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              <tr className="bg-[#ECEFE6] font-bold text-[#111827]">
                <td colSpan={7} className="px-3 py-2.5 text-right">
                  Subtotal insumos
                </td>
                <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                  {fmtMoneyRound(computedPo.subtotalInsumos)}
                </td>
                <td className="no-print" />
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 2: EMPAQUE (Captura 3) */}
      <div className="bg-white border border-[#D4D7CD] rounded-lg overflow-hidden">
        <div className="bg-[#3A441E] text-white px-4 py-2 flex items-center justify-between text-xs font-bold tracking-wide">
          <span>2. EMPAQUE</span>
          <button
            type="button"
            onClick={() => addExtraItem('empaque')}
            className="no-print inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-white/15 hover:bg-white/25 rounded"
          >
            <Plus className="w-3 h-3" />
            Agregar renglón
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#ECEFE6] text-[#111827] border-b border-[#D1D5DB]">
              <tr>
                <th className="text-center font-semibold px-2 py-2 w-10">#</th>
                <th className="text-left font-semibold px-3 py-2 min-w-[230px]">
                  Descripción
                </th>
                <th className="text-center font-semibold px-2 py-2 w-14">Unid.</th>
                <th className="text-right font-semibold px-3 py-2 whitespace-nowrap">
                  Requerido
                </th>
                <th className="text-right font-semibold px-3 py-2 whitespace-nowrap min-w-[98px]">
                  En existencia
                </th>
                <th className="text-right font-semibold px-3 py-2 whitespace-nowrap">
                  A comprar
                </th>
                <th className="text-right font-semibold px-3 py-2 whitespace-nowrap min-w-[125px]">
                  Costo unit. ($/u)
                </th>
                <th className="text-right font-semibold px-3 py-2 whitespace-nowrap min-w-[105px]">
                  Subtotal ($)
                </th>
                <th className="w-8 no-print" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D4D7CD]">
              {computedPo.empaqueRows.map((row) => (
                <tr key={row.key} className="hover:bg-[#F9FAFB]">
                  <td className="px-2 py-2 text-center font-mono text-[#4B5563]">
                    {row.num}
                  </td>
                  <td className="px-3 py-2 text-[#111827]">
                    {row.isExtra && row.extraId ? (
                      <input
                        type="text"
                        value={row.description}
                        onChange={(e) =>
                          updateExtraItem(row.extraId!, { name: e.target.value })
                        }
                        className="w-full text-xs font-medium text-[#1D4ED8] bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                      />
                    ) : (
                      row.description
                    )}
                  </td>
                  <td className="px-2 py-2 text-center text-[#4B5563]">
                    {row.isExtra && row.extraId ? (
                      <input
                        type="text"
                        value={row.unit}
                        onChange={(e) =>
                          updateExtraItem(row.extraId!, { unit: e.target.value })
                        }
                        className="w-10 text-center text-xs text-[#1D4ED8] bg-transparent focus:outline-none"
                      />
                    ) : (
                      row.unit
                    )}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-[#111827]">
                    {row.isExtra && row.extraId ? (
                      <input
                        type="number"
                        step="1"
                        min="0"
                        value={row.required}
                        onChange={(e) =>
                          updateExtraItem(row.extraId!, {
                            required: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-20 text-right font-mono tabular-nums text-[#1D4ED8] bg-transparent border-b border-[#93C5FD] focus:outline-none"
                      />
                    ) : (
                      fmtNum(row.required, 0)
                    )}
                  </td>
                  <td className="px-2 py-1.5 bg-[#FEF9C3]">
                    <input
                      type="number"
                      step="1"
                      min="0"
                      value={row.inStock !== null ? String(row.inStock) : ''}
                      onChange={(e) =>
                        row.isExtra && row.extraId
                          ? updateExtraItem(row.extraId, {
                              inStock: parseOptionalNumber(e.target.value),
                            })
                          : updatePackagingStock(row.key, e.target.value)
                      }
                      className="w-full text-right font-mono tabular-nums font-medium text-[#1D4ED8] bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                    />
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#111827]">
                    {fmtNum(row.toBuy, 0)}
                  </td>
                  <td className="px-2 py-1.5 text-right">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={row.unitCost > 0 ? row.unitCost : ''}
                      placeholder="—"
                      onChange={(e) =>
                        row.isExtra && row.extraId
                          ? updateExtraItem(row.extraId, {
                              unitCost: Math.max(0, Number(e.target.value) || 0),
                            })
                          : updatePackagingCostOverride(row.key, e.target.value)
                      }
                      className={`w-full text-right font-mono tabular-nums bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none ${
                        row.hasCostOverride
                          ? 'text-[#1D4ED8] font-semibold'
                          : 'text-[#111827]'
                      }`}
                    />
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums font-medium text-[#111827]">
                    {row.subtotal > 0 ? fmtMoneyRound(row.subtotal) : '—'}
                  </td>
                  <td className="px-1 py-2 text-right no-print">
                    {row.isExtra && row.extraId && (
                      <button
                        type="button"
                        onClick={() => removeExtraItem(row.extraId!)}
                        className="p-1 text-[#9CA3AF] hover:text-[#B91C1C]"
                        aria-label={`Quitar ${row.description}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              <tr className="bg-[#ECEFE6] font-bold text-[#111827]">
                <td colSpan={7} className="px-3 py-2.5 text-right">
                  Subtotal empaque
                </td>
                <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                  {fmtMoneyRound(computedPo.subtotalEmpaque)}
                </td>
                <td className="no-print" />
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Total Banner & Observations */}
      <div className="bg-[#3A441E] text-white rounded-lg px-5 py-3.5 flex items-center justify-between gap-4">
        <span className="font-display text-sm sm:text-base font-bold tracking-wide">
          TOTAL ESTIMADO DE LA COMPRA
        </span>
        <span className="font-mono tabular-nums text-xl sm:text-2xl font-bold">
          {fmtMoneyRound(computedPo.totalEstimated)}
        </span>
      </div>

      <p className="text-[11px] italic text-[#4B5563] px-1">
        Cantidades planificadas de la Orden de Producción. <span className="font-semibold text-[#111827]">A comprar = requerido − existencia.</span> Costos vinculados a la Orden de Producción: actualízalos con la cotización ({fmtMoney(order.grandTotalCost)} total OP). Amarillo claro = se llena a mano.
      </p>

      <div className="bg-white border border-[#D4D7CD] rounded-lg overflow-hidden">
        <div className="bg-[#ECEFE6] border-b border-[#D1D5DB] px-4 py-2 text-xs font-bold text-[#111827]">
          Observaciones
        </div>
        <textarea
          rows={3}
          value={po.observations}
          onChange={(e) => updatePo({ observations: e.target.value })}
          placeholder="Notas para el proveedor, dirección de entrega, horarios de recepción..."
          className="w-full p-4 text-xs text-[#111827] bg-white focus:outline-none resize-y"
        />
      </div>
    </div>
  );
}
