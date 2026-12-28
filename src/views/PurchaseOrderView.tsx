import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  FileDown,
  FileSpreadsheet,
  PackageCheck,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import {
  ReceivePurchaseModal,
  type ReceivePurchaseRowMeta,
} from '../components/ReceivePurchaseModal';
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
import {
  generateNextMaterialLotCode,
  saveProductionOrderWorkbook,
} from '../lib/workshopService';
import type { Material, MaterialLot } from '../types/workshop';

interface PurchaseOrderViewProps {
  uid: string;
  workshopName: string;
  savedFormula: MasterFormulaData | null;
  savedWorkbook: ProductionOrderWorkbook | null;
  materials: Material[];
  materialLots: MaterialLot[];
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
      rowLotCodes: { ...(saved.purchaseOrder?.rowLotCodes || {}) },
      rowSupplierLots: { ...(saved.purchaseOrder?.rowSupplierLots || {}) },
      rowExpiries: { ...(saved.purchaseOrder?.rowExpiries || {}) },
      rowMaterialIds: { ...(saved.purchaseOrder?.rowMaterialIds || {}) },
      rowReceivedKeys: { ...(saved.purchaseOrder?.rowReceivedKeys || {}) },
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
  materials,
  materialLots,
  onNotify,
}: PurchaseOrderViewProps) {
  const [workbook, setWorkbook] = useState<ProductionOrderWorkbook>(() =>
    normalizeWorkbook(savedWorkbook)
  );
  const [saving, setSaving] = useState(false);
  const [receiveModalOpen, setReceiveModalOpen] = useState(false);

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

  const existingLotCodes = useMemo(
    () => materialLots.map((l) => l.lotCode),
    [materialLots]
  );

  const updateRowLotField = (
    field: 'rowLotCodes' | 'rowSupplierLots' | 'rowExpiries',
    key: string,
    value: string
  ) => {
    const current = { ...(po[field] || {}) };
    if (value === '') {
      delete current[key];
    } else {
      current[key] = value;
    }
    updatePo({ [field]: current });
  };

  const handleAutoFillRowLot = (key: string) => {
    const used = [
      ...existingLotCodes,
      ...Object.entries(po.rowLotCodes || {})
        .filter(([k, v]) => k !== key && v.trim())
        .map(([, v]) => v.trim()),
    ];
    const nextCode = generateNextMaterialLotCode(used);
    updatePo({ rowLotCodes: { ...(po.rowLotCodes || {}), [key]: nextCode } });
  };

  const handleAutoFillAllLots = () => {
    const allRows = [...computedPo.insumoRows, ...computedPo.empaqueRows];
    const nextMap = { ...(po.rowLotCodes || {}) };
    const used = [
      ...existingLotCodes,
      ...Object.values(nextMap).filter((v) => v && v.trim()),
    ];
    let assigned = 0;
    for (const row of allRows) {
      if (row.toBuy <= 0 || row.receivedInfo) continue;
      if (!nextMap[row.key] || !nextMap[row.key].trim()) {
        const nextCode = generateNextMaterialLotCode(used);
        nextMap[row.key] = nextCode;
        used.push(nextCode);
        assigned += 1;
      }
    }
    if (assigned === 0) {
      onNotify('Todos los renglones por comprar ya tienen lote asignado.');
      return;
    }
    updatePo({ rowLotCodes: nextMap });
    onNotify(`${assigned} ${assigned === 1 ? 'lote asignado' : 'lotes asignados'} (MP-AAMM-NN).`);
  };

  const receiveRows: ReceivePurchaseRowMeta[] = useMemo(
    () => [
      ...computedPo.insumoRows.map((row) => ({ section: 'insumos' as const, row })),
      ...computedPo.empaqueRows.map((row) => ({ section: 'empaque' as const, row })),
    ],
    [computedPo.insumoRows, computedPo.empaqueRows]
  );

  return (
    <div className="space-y-5 print-container">
      {/* Header Banner */}
      <div className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
        <div className="bg-[#092A58] text-white px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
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
              onClick={handleAutoFillAllLots}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-white/15 hover:bg-white/25 rounded-md whitespace-nowrap"
              title="Asignar lotes internos MP-AAMM-NN a renglones por comprar"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#48C5FF]" />
              Auto lotes
            </button>
            <button
              type="button"
              onClick={() => setReceiveModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#087BFF] hover:bg-[#0066DB] rounded-md whitespace-nowrap shadow-xs"
            >
              <PackageCheck className="w-3.5 h-3.5" />
              Recibir en inventario
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#092A58] bg-white hover:bg-[#EBF3FE] disabled:opacity-60 rounded-md whitespace-nowrap"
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
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#0B3570] hover:bg-[#0066DB] border border-white/20 rounded-md whitespace-nowrap"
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
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#C2D4EA] text-xs border-t border-[#DCE6F3]">
          <div className="divide-y divide-[#C2D4EA]">
            <div className="grid grid-cols-12 items-center">
              <label className="col-span-5 px-3 py-2 bg-[#EBF3FE] font-semibold text-[#092A58]">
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
              <label className="col-span-5 px-3 py-2 bg-[#EBF3FE] font-semibold text-[#092A58]">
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
              <label className="col-span-5 px-3 py-2 bg-[#EBF3FE] font-semibold text-[#092A58]">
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
              <div className="col-span-5 px-3 py-2 bg-[#EBF3FE] font-semibold text-[#092A58]">
                Orden de producción
              </div>
              <div className="col-span-7 px-3 py-2 bg-[#EBF3FE] font-mono text-[#092A58]">
                {workbook.meta.orderNumber}
              </div>
            </div>
            <div className="grid grid-cols-12 items-center">
              <div className="col-span-5 px-3 py-2 bg-[#EBF3FE] font-semibold text-[#092A58]">
                Litros a producir
              </div>
              <div className="col-span-7 px-3 py-2 bg-[#EBF3FE] font-mono tabular-nums font-semibold text-[#092A58]">
                {fmtNum(workbook.meta.targetLiters, 1)} L
              </div>
            </div>
          </div>

          <div className="divide-y divide-[#C2D4EA]">
            <div className="grid grid-cols-12 items-center">
              <label className="col-span-5 px-3 py-2 bg-[#EBF3FE] font-semibold text-[#092A58]">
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
              <label className="col-span-5 px-3 py-2 bg-[#EBF3FE] font-semibold text-[#092A58]">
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
              <label className="col-span-5 px-3 py-2 bg-[#EBF3FE] font-semibold text-[#092A58]">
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
              <div className="col-span-5 px-3 py-2 bg-[#EBF3FE] font-semibold text-[#092A58]">
                Lote
              </div>
              <div className="col-span-7 px-3 py-2 bg-[#EBF3FE] font-mono text-[#092A58]">
                {workbook.meta.lotCode}
              </div>
            </div>
            <div className="grid grid-cols-12 items-center">
              <div className="col-span-5 px-3 py-2 bg-[#EBF3FE] font-semibold text-[#092A58]">
                Aceite base
              </div>
              <div className="col-span-7 px-3 py-2 bg-[#EBF3FE] text-[#092A58]">
                {order.selectedOil.name}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Section 1: INSUMOS (Captura 2) */}
      <div className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
        <div className="bg-[#092A58] text-white px-4 py-2 flex items-center justify-between text-xs font-bold tracking-wide">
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
            <thead className="bg-[#EBF3FE] text-[#092A58] border-b border-[#C2D4EA]">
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
                <th className="text-right font-semibold px-3 py-2 whitespace-nowrap min-w-[100px]">
                  Subtotal ($)
                </th>
                <th className="text-left font-semibold px-2.5 py-2 whitespace-nowrap min-w-[138px]">
                  Lote int.
                </th>
                <th className="text-left font-semibold px-2.5 py-2 whitespace-nowrap min-w-[108px]">
                  Lote prov.
                </th>
                <th className="text-left font-semibold px-2.5 py-2 whitespace-nowrap min-w-[122px]">
                  Venc.
                </th>
                <th className="w-8 no-print" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE6F3]">
              {computedPo.insumoRows.map((row) => (
                <tr key={row.key} className="hover:bg-[#F3F7FC]">
                  <td className="px-2 py-2 text-center font-mono text-[#4E627E]">
                    {row.num}
                  </td>
                  <td className="px-3 py-2 text-[#092A58]">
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
                    {row.receivedInfo && (
                      <div className="text-[10px] text-[#15803D] font-mono mt-0.5 flex items-center gap-1">
                        <Check className="w-3 h-3 shrink-0" />
                        <span>Recibido: {row.receivedInfo}</span>
                      </div>
                    )}
                  </td>
                  <td className="px-2 py-2 text-center text-[#4E627E]">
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
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-[#092A58]">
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
                  <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#092A58]">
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
                          : 'text-[#092A58]'
                      }`}
                    />
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums font-medium text-[#092A58]">
                    {fmtMoneyRound(row.subtotal)}
                  </td>
                  <td className="px-2 py-1.5 bg-[#FEF9C3]/70">
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={row.lotCode || ''}
                        onChange={(e) =>
                          updateRowLotField('rowLotCodes', row.key, e.target.value)
                        }
                        placeholder="MP-AAMM-NN"
                        className="w-full min-w-[78px] text-[11px] font-mono font-semibold text-[#1D4ED8] placeholder:text-[#92400E]/40 bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleAutoFillRowLot(row.key)}
                        className="no-print px-1.5 py-0.5 text-[10px] font-semibold text-[#092A58] bg-white/90 hover:bg-white border border-[#C2D4EA] rounded shrink-0"
                        title="Generar lote interno automático"
                      >
                        Auto
                      </button>
                    </div>
                  </td>
                  <td className="px-2 py-1.5 bg-[#FEF9C3]/40">
                    <input
                      type="text"
                      value={row.supplierLot || ''}
                      onChange={(e) =>
                        updateRowLotField('rowSupplierLots', row.key, e.target.value)
                      }
                      placeholder="—"
                      className="w-full text-[11px] font-mono text-[#1D4ED8] placeholder:text-[#92400E]/40 bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      type="date"
                      value={row.expiryDate || ''}
                      onChange={(e) =>
                        updateRowLotField('rowExpiries', row.key, e.target.value)
                      }
                      className="w-full text-[11px] font-mono text-[#092A58] bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                    />
                  </td>
                  <td className="px-1 py-2 text-right no-print">
                    {row.isExtra && row.extraId && (
                      <button
                        type="button"
                        onClick={() => removeExtraItem(row.extraId!)}
                        className="p-1 text-[#8FA3BC] hover:text-[#B91C1C]"
                        aria-label={`Quitar ${row.description}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              <tr className="bg-[#EBF3FE] font-bold text-[#092A58]">
                <td colSpan={7} className="px-3 py-2.5 text-right">
                  Subtotal insumos
                </td>
                <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                  {fmtMoneyRound(computedPo.subtotalInsumos)}
                </td>
                <td colSpan={3} />
                <td className="no-print" />
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 2: EMPAQUE (Captura 3) */}
      <div className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
        <div className="bg-[#092A58] text-white px-4 py-2 flex items-center justify-between text-xs font-bold tracking-wide">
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
            <thead className="bg-[#EBF3FE] text-[#092A58] border-b border-[#C2D4EA]">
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
                <th className="text-right font-semibold px-3 py-2 whitespace-nowrap min-w-[100px]">
                  Subtotal ($)
                </th>
                <th className="text-left font-semibold px-2.5 py-2 whitespace-nowrap min-w-[138px]">
                  Lote int.
                </th>
                <th className="text-left font-semibold px-2.5 py-2 whitespace-nowrap min-w-[108px]">
                  Lote prov.
                </th>
                <th className="text-left font-semibold px-2.5 py-2 whitespace-nowrap min-w-[122px]">
                  Venc.
                </th>
                <th className="w-8 no-print" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE6F3]">
              {computedPo.empaqueRows.map((row) => (
                <tr key={row.key} className="hover:bg-[#F3F7FC]">
                  <td className="px-2 py-2 text-center font-mono text-[#4E627E]">
                    {row.num}
                  </td>
                  <td className="px-3 py-2 text-[#092A58]">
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
                    {row.receivedInfo && (
                      <div className="text-[10px] text-[#15803D] font-mono mt-0.5 flex items-center gap-1">
                        <Check className="w-3 h-3 shrink-0" />
                        <span>Recibido: {row.receivedInfo}</span>
                      </div>
                    )}
                  </td>
                  <td className="px-2 py-2 text-center text-[#4E627E]">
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
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-[#092A58]">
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
                  <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#092A58]">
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
                          : 'text-[#092A58]'
                      }`}
                    />
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums font-medium text-[#092A58]">
                    {row.subtotal > 0 ? fmtMoneyRound(row.subtotal) : '—'}
                  </td>
                  <td className="px-2 py-1.5 bg-[#FEF9C3]/70">
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={row.lotCode || ''}
                        onChange={(e) =>
                          updateRowLotField('rowLotCodes', row.key, e.target.value)
                        }
                        placeholder="MP-AAMM-NN"
                        className="w-full min-w-[78px] text-[11px] font-mono font-semibold text-[#1D4ED8] placeholder:text-[#92400E]/40 bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleAutoFillRowLot(row.key)}
                        className="no-print px-1.5 py-0.5 text-[10px] font-semibold text-[#092A58] bg-white/90 hover:bg-white border border-[#C2D4EA] rounded shrink-0"
                        title="Generar lote interno automático"
                      >
                        Auto
                      </button>
                    </div>
                  </td>
                  <td className="px-2 py-1.5 bg-[#FEF9C3]/40">
                    <input
                      type="text"
                      value={row.supplierLot || ''}
                      onChange={(e) =>
                        updateRowLotField('rowSupplierLots', row.key, e.target.value)
                      }
                      placeholder="—"
                      className="w-full text-[11px] font-mono text-[#1D4ED8] placeholder:text-[#92400E]/40 bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      type="date"
                      value={row.expiryDate || ''}
                      onChange={(e) =>
                        updateRowLotField('rowExpiries', row.key, e.target.value)
                      }
                      className="w-full text-[11px] font-mono text-[#092A58] bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                    />
                  </td>
                  <td className="px-1 py-2 text-right no-print">
                    {row.isExtra && row.extraId && (
                      <button
                        type="button"
                        onClick={() => removeExtraItem(row.extraId!)}
                        className="p-1 text-[#8FA3BC] hover:text-[#B91C1C]"
                        aria-label={`Quitar ${row.description}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              <tr className="bg-[#EBF3FE] font-bold text-[#092A58]">
                <td colSpan={7} className="px-3 py-2.5 text-right">
                  Subtotal empaque
                </td>
                <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                  {fmtMoneyRound(computedPo.subtotalEmpaque)}
                </td>
                <td colSpan={3} />
                <td className="no-print" />
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Total Banner & Observations */}
      <div className="bg-gradient-to-r from-[#092A58] via-[#0B3570] to-[#087BFF] text-white rounded-2xl shadow-[0_14px_30px_-20px_rgba(9,42,88,0.55)] px-5 py-3.5 flex items-center justify-between gap-4">
        <span className="font-display text-sm sm:text-base font-bold tracking-wide">
          TOTAL ESTIMADO DE LA COMPRA
        </span>
        <span className="font-mono tabular-nums text-xl sm:text-2xl font-bold">
          {fmtMoneyRound(computedPo.totalEstimated)}
        </span>
      </div>

      <p className="text-[11px] italic text-[#4E627E] px-1">
        Cantidades planificadas de la Orden de Producción. <span className="font-semibold text-[#092A58]">A comprar = requerido − existencia.</span> Costos vinculados a la Orden de Producción: actualízalos con la cotización ({fmtMoney(order.grandTotalCost)} total OP). Amarillo claro = se llena a mano.
      </p>

      <div className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
        <div className="bg-[#EBF3FE] border-b border-[#C2D4EA] px-4 py-2 text-xs font-bold text-[#092A58]">
          Observaciones
        </div>
        <textarea
          rows={3}
          value={po.observations}
          onChange={(e) => updatePo({ observations: e.target.value })}
          placeholder="Notas para el proveedor, dirección de entrega, horarios de recepción..."
          className="w-full p-4 text-xs text-[#092A58] bg-white focus:outline-none resize-y"
        />
      </div>

      {receiveModalOpen && (
        <ReceivePurchaseModal
          uid={uid}
          poNumber={po.poNumber}
          supplier={po.supplier}
          defaultDate={po.date}
          rows={receiveRows}
          materials={materials}
          materialLots={materialLots}
          onClose={() => setReceiveModalOpen(false)}
          onSuccess={async (res) => {
            const nextWorkbook: ProductionOrderWorkbook = {
              ...workbook,
              purchaseOrder: {
                ...(workbook.purchaseOrder || DEFAULT_PURCHASE_ORDER),
                rowLotCodes: {
                  ...(workbook.purchaseOrder?.rowLotCodes || {}),
                  ...res.rowLotCodes,
                },
                rowSupplierLots: {
                  ...(workbook.purchaseOrder?.rowSupplierLots || {}),
                  ...res.rowSupplierLots,
                },
                rowExpiries: {
                  ...(workbook.purchaseOrder?.rowExpiries || {}),
                  ...res.rowExpiries,
                },
                rowMaterialIds: {
                  ...(workbook.purchaseOrder?.rowMaterialIds || {}),
                  ...res.rowMaterialIds,
                },
                rowReceivedKeys: {
                  ...(workbook.purchaseOrder?.rowReceivedKeys || {}),
                  ...res.receivedKeys,
                },
              },
            };
            setWorkbook(nextWorkbook);
            try {
              await saveProductionOrderWorkbook(uid, DEFAULT_ORDER_ID, nextWorkbook);
            } catch {
              // Non-blocking: lots/stock were already committed atomically.
            }
            const createdMsg =
              res.createdCount > 0
                ? ` (${res.createdCount} ${res.createdCount === 1 ? 'material creado' : 'materiales creados'})`
                : '';
            onNotify(
              `${res.lotCount} ${res.lotCount === 1 ? 'lote ingresado' : 'lotes ingresados'} al inventario${createdMsg}.`
            );
          }}
        />
      )}
    </div>
  );
}
