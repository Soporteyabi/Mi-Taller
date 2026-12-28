import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  FileDown,
  FileSpreadsheet,
  History,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import {
  computeProductionOrder,
  DEFAULT_POTASSIUM_SOAP_FORMULA,
  DEFAULT_WORKBOOK,
  exportFullOrderPdf,
  exportFullWorkbookExcel,
  fmtMoney,
  fmtMoneyRound,
  fmtNum,
  type AllowedOil,
  type MasterAdditive,
  type MasterFormulaData,
  type OrderStatus,
  type PackagingItem,
  type ProductionOrderMeta,
  type ProductionOrderWorkbook,
} from '../lib/masterFormula';
import {
  archiveProductionOrder,
  saveMasterFormula,
  saveProductionOrderWorkbook,
} from '../lib/workshopService';

interface MasterFormulaViewProps {
  uid: string;
  workshopName: string;
  savedFormula: MasterFormulaData | null;
  savedWorkbook: ProductionOrderWorkbook | null;
  onNotify: (message: string) => void;
}

type WorkbookTab = 'orden' | 'formula' | 'aceites';

const DEFAULT_FORMULA_ID = 'jabon-liquido-potasico';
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
    ...(saved.purchaseOrder ? { purchaseOrder: saved.purchaseOrder } : {}),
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

function generateLotCode(dateStr: string, orderNumber: string): string {
  const cleanDate = dateStr.trim();
  let yy = '';
  let mm = '';
  const isoMatch = cleanDate.match(/^(\d{4})-(\d{2})/);
  if (isoMatch) {
    yy = isoMatch[1].slice(-2);
    mm = isoMatch[2];
  } else {
    const now = new Date();
    yy = String(now.getFullYear()).slice(-2);
    mm = String(now.getMonth() + 1).padStart(2, '0');
  }
  const numMatch = orderNumber.match(/(\d+)\s*$/);
  const seq = numMatch ? String(parseInt(numMatch[1], 10)).padStart(2, '0') : '01';
  return `L-${yy}${mm}-${seq}`;
}

function incrementOrderNumber(current: string): string {
  const trimmed = current.trim();
  const match = trimmed.match(/^(.*?)(\d+)\s*$/);
  if (!match) return 'N°0001';
  const prefix = match[1] || 'N°';
  const digits = match[2];
  const next = parseInt(digits, 10) + 1;
  return `${prefix}${String(next).padStart(digits.length, '0')}`;
}

export function MasterFormulaView({
  uid,
  workshopName,
  savedFormula,
  savedWorkbook,
  onNotify,
}: MasterFormulaViewProps) {
  const [activeTab, setActiveTab] = useState<WorkbookTab>('orden');
  const [formula, setFormula] = useState<Omit<MasterFormulaData, 'id' | 'ownerId'>>(
    () => extractFormula(savedFormula)
  );
  const [workbook, setWorkbook] = useState<ProductionOrderWorkbook>(() =>
    normalizeWorkbook(savedWorkbook)
  );
  const [saving, setSaving] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [customLiters, setCustomLiters] = useState<string>('10');
  const dirtyWorkbookRef = useRef(false);
  const dirtyFormulaRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(false);

  const scheduleAutoSave = (
    nextFormula: Omit<MasterFormulaData, 'id' | 'ownerId'>,
    nextWorkbook: ProductionOrderWorkbook,
    syncFormula: boolean,
    syncWorkbook: boolean
  ) => {
    if (syncFormula) dirtyFormulaRef.current = true;
    if (syncWorkbook) dirtyWorkbookRef.current = true;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(async () => {
      const doFormula = dirtyFormulaRef.current;
      const doWorkbook = dirtyWorkbookRef.current;
      if (!doFormula && !doWorkbook) return;
      try {
        const oil =
          nextWorkbook.oils.find((o) => o.id === nextWorkbook.meta.selectedOilId) ||
          nextWorkbook.oils[0];
        const tasks: Promise<void>[] = [];
        if (doFormula) {
          tasks.push(
            saveMasterFormula(uid, {
              id: savedFormula?.id || DEFAULT_FORMULA_ID,
              ...nextFormula,
              ...(oil
                ? {
                    baseOilName: oil.name,
                    baseOilSap: oil.sap,
                    baseOilNote: oil.note,
                  }
                : {}),
            })
          );
        }
        if (doWorkbook) {
          tasks.push(saveProductionOrderWorkbook(uid, DEFAULT_ORDER_ID, nextWorkbook));
        }
        await Promise.all(tasks);
        if (doFormula) dirtyFormulaRef.current = false;
        if (doWorkbook) dirtyWorkbookRef.current = false;
      } catch {
        // Keep dirty flags true so edits aren't overwritten by snapshots; user can click Guardar.
      }
    }, 650);
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (dirtyFormulaRef.current || dirtyWorkbookRef.current) {
        const nextWorkbook = latestWorkbookRef.current;
        const nextFormula = latestFormulaRef.current;
        const oil =
          nextWorkbook.oils.find((o) => o.id === nextWorkbook.meta.selectedOilId) ||
          nextWorkbook.oils[0];
        if (dirtyFormulaRef.current) {
          void saveMasterFormula(uid, {
            id: savedFormula?.id || DEFAULT_FORMULA_ID,
            ...nextFormula,
            ...(oil
              ? {
                  baseOilName: oil.name,
                  baseOilSap: oil.sap,
                  baseOilNote: oil.note,
                }
              : {}),
          });
        }
        if (dirtyWorkbookRef.current) {
          void saveProductionOrderWorkbook(uid, DEFAULT_ORDER_ID, nextWorkbook);
        }
      }
    };
  }, [uid, savedFormula?.id]);

  useEffect(() => {
    if (savedFormula && !dirtyFormulaRef.current) {
      setFormula(extractFormula(savedFormula));
    }
  }, [savedFormula]);

  useEffect(() => {
    if (savedWorkbook && !dirtyWorkbookRef.current) {
      setWorkbook(normalizeWorkbook(savedWorkbook));
    }
  }, [savedWorkbook]);

  // Persist user edits automatically so cost values and fields never revert
  const latestFormulaRef = useRef(formula);
  const latestWorkbookRef = useRef(workbook);
  latestFormulaRef.current = formula;
  latestWorkbookRef.current = workbook;

  const commitWorkbook = (
    updater: (prev: ProductionOrderWorkbook) => ProductionOrderWorkbook
  ) => {
    setWorkbook((prev) => {
      const next = updater(prev);
      scheduleAutoSave(latestFormulaRef.current, next, false, true);
      return next;
    });
  };

  const commitFormula = (
    updater: (
      prev: Omit<MasterFormulaData, 'id' | 'ownerId'>
    ) => Omit<MasterFormulaData, 'id' | 'ownerId'>
  ) => {
    setFormula((prev) => {
      const next = updater(prev);
      scheduleAutoSave(next, latestWorkbookRef.current, true, false);
      return next;
    });
  };

  const order = useMemo(
    () => computeProductionOrder(formula, workbook),
    [formula, workbook]
  );

  const { calc, selectedOil } = order;

  const updateMeta = <K extends keyof ProductionOrderMeta>(
    key: K,
    value: ProductionOrderMeta[K]
  ) => {
    commitWorkbook((prev) => ({
      ...prev,
      meta: { ...prev.meta, [key]: value },
    }));
  };

  const handleAutoOrder = () => {
    const nextOrder = incrementOrderNumber(workbook.meta.orderNumber);
    const nextLot = generateLotCode(workbook.meta.date, nextOrder);
    commitWorkbook((prev) => ({
      ...prev,
      meta: {
        ...prev.meta,
        orderNumber: nextOrder,
        lotCode: nextLot,
      },
    }));
    onNotify(`Orden generada: ${nextOrder} · Lote: ${nextLot}`);
  };

  const handleAutoLot = () => {
    const generated = generateLotCode(workbook.meta.date, workbook.meta.orderNumber);
    if (workbook.meta.lotCode.trim() === generated) {
      onNotify(`El lote ${generated} ya coincide con la fecha y el N° de orden.`);
      return;
    }
    updateMeta('lotCode', generated);
    onNotify(`Lote generado automáticamente: ${generated}`);
  };

  const selectBaseOil = (oilId: string) => {
    const oil = workbook.oils.find((o) => o.id === oilId);
    if (!oil) return;
    commitWorkbook((prev) => ({
      ...prev,
      meta: { ...prev.meta, selectedOilId: oil.id },
    }));
    commitFormula((prev) => ({
      ...prev,
      baseOilName: oil.name,
      baseOilSap: oil.sap,
      baseOilNote: oil.note,
    }));
  };

  const updateOil = (oilId: string, patch: Partial<AllowedOil>) => {
    commitWorkbook((prev) => ({
      ...prev,
      oils: prev.oils.map((o) => (o.id === oilId ? { ...o, ...patch } : o)),
    }));
    if (oilId === workbook.meta.selectedOilId) {
      commitFormula((prev) => ({
        ...prev,
        ...(patch.name !== undefined ? { baseOilName: patch.name } : {}),
        ...(patch.sap !== undefined ? { baseOilSap: patch.sap } : {}),
        ...(patch.note !== undefined ? { baseOilNote: patch.note } : {}),
      }));
    }
  };

  const updateInsumoCost = (key: string, raw: string) => {
    const n = Number(raw);
    commitWorkbook((prev) => ({
      ...prev,
      insumoCostsPerKg: {
        ...prev.insumoCostsPerKg,
        [key]: Number.isFinite(n) && n >= 0 ? n : 0,
      },
    }));
  };

  const updateInsumoReal = (key: string, raw: string) => {
    const parsed = parseOptionalNumber(raw);
    commitWorkbook((prev) => ({
      ...prev,
      insumoRealG: {
        ...prev.insumoRealG,
        [key]: parsed,
      },
    }));
  };

  const updatePackaging = (id: string, patch: Partial<PackagingItem>) => {
    commitWorkbook((prev) => ({
      ...prev,
      packaging: prev.packaging.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    }));
  };

  const updateFormulaField = <K extends keyof typeof formula>(
    key: K,
    value: (typeof formula)[K]
  ) => {
    commitFormula((prev) => ({ ...prev, [key]: value }));
  };

  const updateAdditive = (id: string, patch: Partial<MasterAdditive>) => {
    commitFormula((prev) => ({
      ...prev,
      additives: prev.additives.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    }));
  };

  const addAdditive = () => {
    if (formula.additives.length >= 25) return;
    commitFormula((prev) => ({
      ...prev,
      additives: [
        ...prev.additives,
        {
          id: `ad-${Date.now().toString(36)}`,
          name: 'Nuevo aditivo',
          pct: 0.1,
          note: 'Agregar al final y verificar estabilidad.',
          pending: true,
        },
      ],
    }));
  };

  const removeAdditive = (id: string) => {
    commitFormula((prev) => ({
      ...prev,
      additives: prev.additives.filter((a) => a.id !== id),
    }));
  };

  const handleSave = async () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    setSaving(true);
    try {
      const syncedFormula = {
        ...formula,
        baseOilName: selectedOil.name,
        baseOilSap: selectedOil.sap,
        baseOilNote: selectedOil.note,
      };
      await Promise.all([
        saveMasterFormula(uid, {
          id: savedFormula?.id || DEFAULT_FORMULA_ID,
          ...syncedFormula,
        }),
        saveProductionOrderWorkbook(uid, DEFAULT_ORDER_ID, workbook),
      ]);
      dirtyFormulaRef.current = false;
      dirtyWorkbookRef.current = false;
      onNotify('Orden de producción, fórmula y aceites guardados en la nube.');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'No se pudo guardar la información.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    setArchiving(true);
    try {
      const syncedFormula = {
        ...formula,
        baseOilName: selectedOil.name,
        baseOilSap: selectedOil.sap,
        baseOilNote: selectedOil.note,
      };
      // Ensure active order is saved alongside the history snapshot
      await Promise.all([
        saveMasterFormula(uid, {
          id: savedFormula?.id || DEFAULT_FORMULA_ID,
          ...syncedFormula,
        }),
        saveProductionOrderWorkbook(uid, DEFAULT_ORDER_ID, workbook),
        archiveProductionOrder(uid, syncedFormula, workbook, order),
      ]);
      dirtyFormulaRef.current = false;
      dirtyWorkbookRef.current = false;
      onNotify(
        `Orden ${workbook.meta.orderNumber} guardada en Historial (se borra automáticamente en 1 año).`
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'No se pudo archivar la orden.'
      );
    } finally {
      setArchiving(false);
    }
  };

  const handleReset = () => {
    setFormula(DEFAULT_POTASSIUM_SOAP_FORMULA);
    setWorkbook(DEFAULT_WORKBOOK);
    onNotify('Valores restaurados a la plantilla original de 30 L.');
  };

  const isScaled = Math.abs(workbook.meta.targetLiters - formula.baseLiters) > 0.001;

  return (
    <div className="space-y-5 print-container">
      {/* Top Workbook Header & Tabs */}
      <div className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
        <div className="bg-[#092A58] text-white px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs text-white/75 mb-0.5">
              Receta y orden informativa · Sin descuento de stock ni entradas/salidas
            </div>
            <h2 className="font-display text-lg font-bold tracking-tight truncate">
              {activeTab === 'orden'
                ? `Orden de producción – ${workbook.meta.product}`
                : activeTab === 'aceites'
                  ? 'Aceites permitidos – UNO solo por lote'
                  : `Fórmula maestra – ${formula.title}`}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#092A58] bg-white hover:bg-[#EBF3FE] disabled:opacity-60 rounded-md whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Guardando...' : 'Guardar orden'}
            </button>
            <button
              type="button"
              onClick={handleArchive}
              disabled={archiving}
              title="Guardar copia en el historial (se elimina automáticamente en 1 año)"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-white/15 hover:bg-white/25 disabled:opacity-60 rounded-md whitespace-nowrap"
            >
              <History className="w-3.5 h-3.5" />
              {archiving ? 'Archivando...' : 'En historial'}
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
                exportFullWorkbookExcel(formula, workbook, order, workshopName);
                onNotify(
                  `Excel completo (5 hojas · ${fmtNum(workbook.meta.targetLiters, 1)} L) descargado.`
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-white/15 hover:bg-white/25 rounded-md whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel (5 hojas)
            </button>
            <button
              type="button"
              onClick={() => {
                exportFullOrderPdf(workbook, order, workshopName);
                onNotify(
                  `Orden ${workbook.meta.orderNumber} (${fmtNum(workbook.meta.targetLiters, 1)} L) exportada a PDF.`
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#092A58] hover:bg-[#0066DB] rounded-md whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              Orden PDF
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="p-2 text-white/80 hover:text-white hover:bg-white/15 rounded-md"
              title="Restaurar plantilla original (30 L)"
              aria-label="Restaurar plantilla original"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Underline tab bar + legend */}
        <div className="px-5 bg-white border-b border-[#DCE6F3] flex flex-col md:flex-row md:items-center justify-between gap-2 no-print">
          <nav className="flex items-center gap-6 overflow-x-auto" aria-label="Hojas del libro">
            {(
              [
                { id: 'orden', label: 'Orden de producción' },
                { id: 'formula', label: 'Fórmula maestra' },
                { id: 'aceites', label: 'Aceites permitidos' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-3 text-xs sm:text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[#092A58] text-[#092A58]'
                      : 'border-transparent text-[#667A96] hover:text-[#092A58]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <p className="text-[11px] text-[#4E627E] pb-2 md:pb-0 whitespace-nowrap">
            <span className="text-[#1D4ED8] font-medium">Azul = editable</span>
            {' · '}
            <span className="bg-[#FEF9C3] px-1 py-0.5 rounded text-[#854D0E] font-medium">
              Amarillo = por llenar
            </span>
            {' · '}
            <span className="text-[#15803D] font-medium">Verde = vinculado</span>
            {' · '}
            <span className="font-semibold text-[#092A58]">Negro = cálculo</span>
          </p>
        </div>

        {/* Shared Scale & KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#DCE6F3] bg-[#F3F7FC]">
          <div className="px-4 py-3">
            <div className="text-[11px] text-[#667A96]">Litros a producir</div>
            <div className="font-mono tabular-nums text-lg font-bold text-[#092A58]">
              {fmtNum(calc.targetLiters, 1)} L
            </div>
            <div className="text-[11px] font-mono tabular-nums text-[#4E627E]">
              Factor escala: {fmtNum(calc.scaleFactor, 3)}
              {isScaled ? ` (base ${fmtNum(formula.baseLiters, 0)} L)` : ''}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] text-[#667A96]">Total insumos</div>
            <div className="font-mono tabular-nums text-lg font-bold text-[#092A58]">
              {fmtMoney(order.totalInsumosCost)}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-[#4E627E]">
              {fmtNum(order.totalPlannedG, 0)} g planificados
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] text-[#667A96]">Empaque, MO y CIF</div>
            <div className="font-mono tabular-nums text-lg font-bold text-[#092A58]">
              {fmtMoney(order.totalPackagingCost)}
            </div>
            <div className="text-[11px] text-[#4E627E] truncate">
              Aceite: {selectedOil.name}
            </div>
          </div>
          <div className="px-4 py-3 bg-[#EBF3FE]">
            <div className="text-[11px] font-medium text-[#092A58]">Costo total / por litro</div>
            <div className="font-mono tabular-nums text-lg font-bold text-[#092A58]">
              {fmtMoney(order.grandTotalCost)}
            </div>
            <div className="text-[11px] font-mono tabular-nums font-semibold text-[#092A58]">
              {fmtMoney(
                workbook.meta.realLiters !== null &&
                  workbook.meta.realLiters !== undefined &&
                  workbook.meta.realLiters > 0
                  ? order.grandTotalCost / workbook.meta.realLiters
                  : order.costPerLiter
              )}{' '}
              / L
            </div>
          </div>
        </div>
      </div>

      {/* ================================================================
          TAB 1: ORDEN DE PRODUCCIÓN (Capturas 2, 3, 4)
         ================================================================ */}
      {activeTab === 'orden' && (
        <div className="space-y-5 biorg-enter">
          {/* Metadata Grid Card */}
          <div className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
            <div className="px-4 py-2.5 bg-[#F3F7FC] border-b border-[#DCE6F3] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <p className="text-xs text-[#4E627E]">
                Cambia los <span className="font-semibold text-[#092A58]">litros a producir</span> (ej. 12, 13, 15 L en la casilla editable o botones rápidos) y todos los insumos y costos se recalculan al instante.
              </p>
              <div className="flex flex-wrap items-center gap-1 shrink-0">
                {(() => {
                  const parsedCustom = Number(customLiters);
                  const isCustomActive =
                    Number.isFinite(parsedCustom) &&
                    parsedCustom > 0 &&
                    Math.abs(workbook.meta.targetLiters - parsedCustom) < 0.001;
                  return (
                    <div
                      onClick={() => {
                        if (Number.isFinite(parsedCustom) && parsedCustom > 0) {
                          updateMeta('targetLiters', parsedCustom);
                        }
                      }}
                      title="Cantidad editable en litros (ej. 12, 13, 15)"
                      className={`inline-flex items-center px-1.5 py-0.5 text-xs font-mono tabular-nums rounded border transition-colors cursor-text ${
                        isCustomActive
                          ? 'bg-[#092A58] text-white border-[#092A58]'
                          : 'bg-[#FEF9C3] text-[#1D4ED8] border-[#C2D4EA] hover:border-[#93C5FD]'
                      }`}
                    >
                      <input
                        type="number"
                        min="0.1"
                        max="100000"
                        step="0.5"
                        value={customLiters}
                        aria-label="Litros personalizados"
                        onFocus={(e) => {
                          e.target.select();
                          if (Number.isFinite(parsedCustom) && parsedCustom > 0) {
                            updateMeta('targetLiters', parsedCustom);
                          }
                        }}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setCustomLiters(raw);
                          const n = Number(raw);
                          if (Number.isFinite(n) && n > 0 && n <= 100000) {
                            updateMeta('targetLiters', n);
                          }
                        }}
                        className={`w-10 text-right bg-transparent font-mono tabular-nums font-semibold focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
                          isCustomActive ? 'text-white' : 'text-[#1D4ED8]'
                        }`}
                      />
                      <span className="ml-1 font-medium">L</span>
                    </div>
                  );
                })()}
                {[20, 30, 50, 100].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => updateMeta('targetLiters', preset)}
                    className={`px-2 py-1 text-xs font-mono tabular-nums rounded border transition-colors ${
                      Math.abs(workbook.meta.targetLiters - preset) < 0.001
                        ? 'bg-[#092A58] text-white border-[#092A58]'
                        : 'bg-white text-[#1E3A5F] border-[#C2D4EA] hover:bg-[#EBF3FE]'
                    }`}
                  >
                    {preset} L
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#DCE6F3] text-xs">
              {/* Col 1 */}
              <div className="divide-y divide-[#DCE6F3]">
                <div className="grid grid-cols-12 items-center">
                  <label className="col-span-5 px-3 py-2 bg-[#EBF3FE] font-semibold text-[#092A58]">
                    N° de orden
                  </label>
                  <div className="col-span-7 px-2.5 py-1.5 bg-[#FEF9C3] flex items-center gap-1.5">
                    <input
                      type="text"
                      value={workbook.meta.orderNumber}
                      onChange={(e) => updateMeta('orderNumber', e.target.value)}
                      className="w-full min-w-0 bg-transparent text-xs font-semibold text-[#1D4ED8] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAutoOrder}
                      title="Generar siguiente número de orden y actualizar el lote"
                      className="no-print shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold text-[#092A58] bg-[#EBF3FE] hover:bg-[#D9E9FD] border border-[#C2D4EA] rounded transition-colors"
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                      Auto
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-12 items-center">
                  <label className="col-span-5 px-3 py-2 bg-[#EBF3FE] font-semibold text-[#092A58]">
                    Fecha
                  </label>
                  <div className="col-span-7 px-3 py-1.5 bg-[#FEF9C3]">
                    <input
                      type="date"
                      value={workbook.meta.date}
                      onChange={(e) => updateMeta('date', e.target.value)}
                      className="w-full bg-transparent text-xs font-medium text-[#1D4ED8] font-mono focus:outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12 items-center">
                  <label className="col-span-5 px-3 py-2 bg-[#EBF3FE] font-semibold text-[#092A58]">
                    Producto
                  </label>
                  <div className="col-span-7 px-3 py-1.5">
                    <input
                      type="text"
                      value={workbook.meta.product}
                      onChange={(e) => updateMeta('product', e.target.value)}
                      className="w-full bg-transparent text-xs font-medium text-[#1D4ED8] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12 items-center">
                  <label className="col-span-5 px-3 py-2 bg-[#EBF3FE] font-semibold text-[#092A58]">
                    Lote
                  </label>
                  <div className="col-span-7 px-2.5 py-1.5 flex items-center gap-1.5">
                    <input
                      type="text"
                      value={workbook.meta.lotCode}
                      onChange={(e) => updateMeta('lotCode', e.target.value)}
                      className="w-full min-w-0 bg-transparent text-xs font-mono font-medium text-[#1D4ED8] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAutoLot}
                      title="Generar lote automáticamente según fecha y N° de orden"
                      className="no-print shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold text-[#092A58] bg-[#EBF3FE] hover:bg-[#D9E9FD] border border-[#C2D4EA] rounded transition-colors"
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                      Auto
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-12 items-center">
                  <label className="col-span-5 px-3 py-2 bg-[#EBF3FE] font-semibold text-[#092A58]">
                    Responsable
                  </label>
                  <div className="col-span-7 px-3 py-1.5 bg-[#FEF9C3]">
                    <input
                      type="text"
                      value={workbook.meta.responsible}
                      onChange={(e) => updateMeta('responsible', e.target.value)}
                      className="w-full bg-transparent text-xs font-semibold text-[#1D4ED8] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Col 2 */}
              <div className="divide-y divide-[#DCE6F3]">
                <div className="grid grid-cols-12 items-center">
                  <label className="col-span-5 px-3 py-2 bg-[#EBF3FE] font-semibold text-[#092A58]">
                    Aceite base (uno solo)
                  </label>
                  <div className="col-span-7 px-2 py-1">
                    <select
                      value={workbook.meta.selectedOilId}
                      onChange={(e) => selectBaseOil(e.target.value)}
                      className="w-full bg-white text-xs font-semibold text-[#15803D] border border-[#C2D4EA] rounded px-1.5 py-1 focus:outline-none focus:border-[#092A58]"
                    >
                      {workbook.oils.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name} (SAP {fmtNum(o.sap, 3)})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-12 items-center">
                  <label className="col-span-5 px-3 py-2 bg-[#EBF3FE] font-semibold text-[#092A58]">
                    Litros a producir
                  </label>
                  <div className="col-span-7 px-3 py-1.5 bg-[#FEF9C3] flex items-center justify-end gap-1">
                    <input
                      type="number"
                      step="0.5"
                      min="0.1"
                      max="100000"
                      value={workbook.meta.targetLiters}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        if (Number.isFinite(n) && n > 0) updateMeta('targetLiters', n);
                      }}
                      className="w-24 text-right bg-transparent font-mono tabular-nums text-sm font-bold text-[#1D4ED8] border-b border-[#93C5FD] focus:outline-none"
                    />
                    <span className="font-mono font-bold text-[#1D4ED8]">L</span>
                  </div>
                </div>
                <div className="grid grid-cols-12 items-center">
                  <label className="col-span-5 px-3 py-2 bg-[#EBF3FE] font-semibold text-[#092A58]">
                    Fecha de inicio
                  </label>
                  <div className="col-span-7 px-3 py-1.5 bg-[#FEF9C3]">
                    <input
                      type="date"
                      value={workbook.meta.startDate}
                      onChange={(e) => updateMeta('startDate', e.target.value)}
                      className="w-full bg-transparent text-xs font-mono text-[#1D4ED8] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12 items-center">
                  <label className="col-span-5 px-3 py-2 bg-[#EBF3FE] font-semibold text-[#092A58]">
                    Fecha de fin
                  </label>
                  <div className="col-span-7 px-3 py-1.5 bg-[#FEF9C3]">
                    <input
                      type="date"
                      value={workbook.meta.endDate}
                      onChange={(e) => updateMeta('endDate', e.target.value)}
                      className="w-full bg-transparent text-xs font-mono text-[#1D4ED8] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12 items-center">
                  <label className="col-span-5 px-3 py-2 bg-[#EBF3FE] font-semibold text-[#092A58]">
                    Versión de fórmula
                  </label>
                  <div className="col-span-7 px-3 py-1.5 bg-[#FEF9C3]">
                    <input
                      type="text"
                      value={workbook.meta.formulaVersion}
                      onChange={(e) => updateMeta('formulaVersion', e.target.value)}
                      className="w-full bg-transparent text-xs font-medium text-[#1D4ED8] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Col 3 */}
              <div className="divide-y divide-[#DCE6F3]">
                <div className="grid grid-cols-12 items-center">
                  <label className="col-span-5 px-3 py-2 bg-[#EBF3FE] font-semibold text-[#092A58]">
                    Bodega origen
                  </label>
                  <div className="col-span-7 px-3 py-1.5 bg-[#FEF9C3]">
                    <input
                      type="text"
                      value={workbook.meta.sourceWarehouse}
                      onChange={(e) => updateMeta('sourceWarehouse', e.target.value)}
                      className="w-full bg-transparent text-xs font-semibold text-[#1D4ED8] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12 items-center">
                  <label className="col-span-5 px-3 py-2 bg-[#EBF3FE] font-semibold text-[#092A58]">
                    Bodega destino
                  </label>
                  <div className="col-span-7 px-3 py-1.5 bg-[#FEF9C3]">
                    <input
                      type="text"
                      value={workbook.meta.destWarehouse}
                      onChange={(e) => updateMeta('destWarehouse', e.target.value)}
                      className="w-full bg-transparent text-xs font-semibold text-[#1D4ED8] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12 items-center">
                  <div className="col-span-5 px-3 py-2 bg-[#EBF3FE] font-semibold text-[#092A58]">
                    Factor de escala
                  </div>
                  <div className="col-span-7 px-3 py-2 text-right font-mono tabular-nums font-bold text-[#092A58]">
                    {fmtNum(calc.scaleFactor, 3)}
                  </div>
                </div>
                <div className="px-3 py-2.5 text-[11px] italic text-[#4E627E] leading-snug">
                  Jabón líquido potásico para ropa y pisos (no apto para manos). Un aceite base por lote (hoja Aceites permitidos) más ricino al {fmtNum(formula.castorOilPct, 1)} %; sin coco.
                </div>
              </div>
            </div>
          </div>

          {/* Insumos Table (Captura 3) */}
          <div className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#092A58] text-white">
                  <tr>
                    <th className="text-left font-semibold px-4 py-2.5 min-w-[230px]">Insumo</th>
                    <th className="text-center font-semibold px-2 py-2.5 w-14">Unidad</th>
                    <th className="text-right font-semibold px-3 py-2.5 whitespace-nowrap">Planificado</th>
                    <th className="text-right font-semibold px-3 py-2.5 whitespace-nowrap min-w-[92px]">Real</th>
                    <th className="text-right font-semibold px-3 py-2.5 whitespace-nowrap min-w-[125px]">Costo unit. ($/kg)</th>
                    <th className="text-right font-semibold px-3 py-2.5 whitespace-nowrap min-w-[115px]">Costo ($)</th>
                    <th className="text-left font-semibold px-4 py-2.5 min-w-[210px]">Observaciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE6F3]">
                  {order.insumos.map((row) => (
                    <tr key={row.key} className="hover:bg-[#F3F7FC]">
                      <td
                        className={`px-4 py-2 font-medium ${
                          row.linkedFromOils ? 'text-[#15803D]' : 'text-[#092A58]'
                        }`}
                      >
                        {row.label}
                      </td>
                      <td className="px-2 py-2 text-center text-[#4E627E]">{row.unit}</td>
                      <td
                        className={`px-3 py-2 text-right font-mono tabular-nums font-medium ${
                          row.linkedFromOils ? 'text-[#15803D]' : 'text-[#092A58]'
                        }`}
                      >
                        {fmtNum(row.plannedG, 0)}
                      </td>
                      <td className="px-2 py-1.5 bg-[#FEF9C3]">
                        <input
                          type="number"
                          step="1"
                          min="0"
                          placeholder=""
                          value={row.actualG !== null ? String(row.actualG) : ''}
                          onChange={(e) => updateInsumoReal(row.key, e.target.value)}
                          className="w-full text-right font-mono tabular-nums text-[#1D4ED8] font-medium bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                        />
                      </td>
                      <td className="px-2 py-1.5 text-right bg-[#FEF9C3]">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={row.costPerKg}
                          title={
                            row.linkedFromOils
                              ? 'Editable aquí y sincronizado con la hoja Aceites permitidos'
                              : undefined
                          }
                          onChange={(e) => {
                            const raw = Number(e.target.value);
                            const safeVal = Number.isFinite(raw) && raw >= 0 ? raw : 0;
                            if (row.key === 'baseOil') {
                              updateOil(selectedOil.id, {
                                costPerKg: safeVal,
                                pendingCost: false,
                              });
                            } else if (row.key === 'castorOil') {
                              commitWorkbook((prev) => ({
                                ...prev,
                                castorCostPerKg: safeVal,
                              }));
                            } else {
                              updateInsumoCost(row.key, e.target.value);
                            }
                          }}
                          className={`w-full text-right font-mono tabular-nums font-medium bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none ${
                            row.linkedFromOils ? 'text-[#15803D]' : 'text-[#1D4ED8]'
                          }`}
                        />
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-medium text-[#092A58]">
                        {fmtNum(row.cost, 2)}
                      </td>
                      <td className="px-4 py-2 text-[11px] text-[#4E627E] italic">
                        {row.obs}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[#EBF3FE] font-bold text-[#092A58]">
                    <td className="px-4 py-2.5">Total insumos</td>
                    <td className="px-2 py-2.5 text-center text-[#4E627E] font-normal">g</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {fmtNum(order.totalPlannedG, 0)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {order.totalActualG > 0 ? fmtNum(order.totalActualG, 0) : '-'}
                    </td>
                    <td className="px-3 py-2.5" />
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {fmtMoney(order.totalInsumosCost)}
                    </td>
                    <td className="px-4 py-2.5" />
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Empaque, mano de obra y CIF (Captura 4) */}
          <div className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#092A58] text-white">
                  <tr>
                    <th className="text-left font-semibold px-4 py-2.5 min-w-[230px]">
                      Empaque, mano de obra y CIF
                    </th>
                    <th className="text-center font-semibold px-2 py-2.5 w-16">Unidad</th>
                    <th className="text-right font-semibold px-3 py-2.5 whitespace-nowrap min-w-[96px]">
                      Planificado
                    </th>
                    <th className="text-right font-semibold px-3 py-2.5 whitespace-nowrap min-w-[92px]">
                      Real
                    </th>
                    <th className="text-right font-semibold px-3 py-2.5 whitespace-nowrap min-w-[125px]">
                      Costo unit. ($/u)
                    </th>
                    <th className="text-right font-semibold px-3 py-2.5 whitespace-nowrap min-w-[115px]">
                      Costo ($)
                    </th>
                    <th className="text-left font-semibold px-4 py-2.5 min-w-[210px]">
                      Observaciones
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE6F3]">
                  {order.packagingComputed.map((item) => (
                    <tr key={item.id} className="hover:bg-[#F3F7FC]">
                      <td className="px-4 py-2 font-medium text-[#1D4ED8]">{item.name}</td>
                      <td className="px-2 py-2 text-center text-[#4E627E]">{item.unit}</td>
                      <td className="px-2 py-1.5 bg-[#FEF9C3]">
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          value={item.planned !== null ? String(item.planned) : ''}
                          onChange={(e) =>
                            updatePackaging(item.id, {
                              planned: parseOptionalNumber(e.target.value),
                            })
                          }
                          className="w-full text-right font-mono tabular-nums text-[#1D4ED8] font-medium bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                        />
                      </td>
                      <td className="px-2 py-1.5 bg-[#FEF9C3]">
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          value={item.actual !== null ? String(item.actual) : ''}
                          onChange={(e) =>
                            updatePackaging(item.id, {
                              actual: parseOptionalNumber(e.target.value),
                            })
                          }
                          className="w-full text-right font-mono tabular-nums text-[#1D4ED8] font-medium bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                        />
                      </td>
                      <td className="px-2 py-1.5 bg-[#FEF9C3]">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={item.unitCost !== null ? String(item.unitCost) : ''}
                          onChange={(e) =>
                            updatePackaging(item.id, {
                              unitCost: parseOptionalNumber(e.target.value),
                            })
                          }
                          className="w-full text-right font-mono tabular-nums text-[#1D4ED8] font-medium bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-medium text-[#092A58]">
                        {item.cost > 0 ? fmtMoney(item.cost) : '-'}
                      </td>
                      <td className="px-3 py-1.5">
                        <input
                          type="text"
                          value={item.note}
                          onChange={(e) =>
                            updatePackaging(item.id, { note: e.target.value })
                          }
                          className="w-full text-[11px] italic text-[#4E627E] bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                        />
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[#EBF3FE] font-bold text-[#092A58]">
                    <td className="px-4 py-2.5" colSpan={5}>
                      Total empaque, MO y CIF
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {fmtMoney(order.totalPackagingCost)}
                    </td>
                    <td className="px-4 py-2.5" />
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Financial Totals Strip */}
          <div className="bg-white border border-[#DCE6F3] rounded-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#DCE6F3]">
            <div className="p-4">
              <div className="text-xs text-[#667A96]">Total insumos</div>
              <div className="font-mono tabular-nums text-lg font-bold text-[#092A58] mt-0.5">
                {fmtMoney(order.totalInsumosCost)}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-[#667A96]">Total empaque, MO y CIF</div>
              <div className="font-mono tabular-nums text-lg font-bold text-[#092A58] mt-0.5">
                {fmtMoney(order.totalPackagingCost)}
              </div>
            </div>
            <div className="p-4 bg-[#EBF3FE]">
              <div className="text-xs font-semibold text-[#092A58]">
                Costo total de la orden
              </div>
              <div className="font-mono tabular-nums text-xl font-bold text-[#092A58] mt-0.5">
                {fmtMoney(order.grandTotalCost)}
              </div>
            </div>
            <div className="p-4 bg-[#092A58] text-white">
              <div className="text-xs text-white/80">
                Costo por litro (
                {workbook.meta.realLiters !== null &&
                workbook.meta.realLiters !== undefined &&
                workbook.meta.realLiters > 0
                  ? `${fmtNum(workbook.meta.realLiters, 1)} L reales`
                  : `${fmtNum(calc.targetLiters, 1)} L est.`}
                )
              </div>
              <div className="font-mono tabular-nums text-xl font-bold mt-0.5">
                {fmtMoney(
                  workbook.meta.realLiters !== null &&
                    workbook.meta.realLiters !== undefined &&
                    workbook.meta.realLiters > 0
                    ? order.grandTotalCost / workbook.meta.realLiters
                    : order.costPerLiter
                )}{' '}
                / L
              </div>
            </div>
          </div>

          {/* Cierre de la OP */}
          {(() => {
            const realL =
              workbook.meta.realLiters !== null && workbook.meta.realLiters !== undefined
                ? workbook.meta.realLiters
                : null;
            const hasReal = realL !== null && Number.isFinite(realL) && realL > 0;
            const yieldPct =
              hasReal && calc.targetLiters > 0 ? (realL / calc.targetLiters) * 100 : null;
            const mermaL =
              realL !== null && Number.isFinite(realL) ? calc.targetLiters - realL : null;
            const effectiveCostPerL = hasReal
              ? order.grandTotalCost / realL
              : order.costPerLiter;

            return (
              <div className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
                <div className="bg-[#092A58] text-white px-4 py-2.5">
                  <h3 className="text-xs sm:text-sm font-semibold">Cierre de la OP</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <tbody className="divide-y divide-[#DCE6F3]">
                      <tr className="hover:bg-[#F3F7FC]">
                        <td className="px-4 py-2 font-medium text-[#092A58] w-[260px]">
                          Producción estimada (L)
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#15803D] w-[150px] border-l border-[#DCE6F3]">
                          {fmtNum(calc.targetLiters, 1)}
                        </td>
                        <td className="px-4 py-2 text-[11px] italic text-[#4E627E]">
                          Vinculada a Litros a producir.
                        </td>
                      </tr>
                      <tr className="hover:bg-[#F3F7FC]">
                        <td className="px-4 py-2 font-medium text-[#092A58]">
                          Producción real (L)
                        </td>
                        <td className="px-3 py-1.5 bg-[#FEF9C3] border-l border-[#DCE6F3]">
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            value={realL !== null ? String(realL) : ''}
                            onChange={(e) =>
                              updateMeta('realLiters', parseOptionalNumber(e.target.value))
                            }
                            placeholder=""
                            className="w-full text-right font-mono tabular-nums font-semibold text-[#1D4ED8] bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                          />
                        </td>
                        <td className="px-4 py-2 text-[11px] italic text-[#4E627E]" />
                      </tr>
                      <tr className="hover:bg-[#F3F7FC]">
                        <td className="px-4 py-2 font-medium text-[#092A58]">
                          Rendimiento real vs. estimado
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums font-medium text-[#092A58] border-l border-[#DCE6F3]">
                          {yieldPct !== null ? `${fmtNum(yieldPct, 1)}%` : ''}
                        </td>
                        <td className="px-4 py-2 text-[11px] italic text-[#4E627E]" />
                      </tr>
                      <tr className="hover:bg-[#F3F7FC]">
                        <td className="px-4 py-2 font-medium text-[#092A58]">
                          Merma (L)
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-mono tabular-nums font-medium border-l border-[#DCE6F3] ${
                            mermaL !== null && mermaL > 0
                              ? 'text-[#B91C1C]'
                              : mermaL !== null && mermaL < 0
                              ? 'text-[#15803D]'
                              : 'text-[#092A58]'
                          }`}
                        >
                          {mermaL !== null ? `${fmtNum(mermaL, 1)}` : ''}
                        </td>
                        <td className="px-4 py-2 text-[11px] italic text-[#4E627E]" />
                      </tr>
                      <tr className="bg-[#F3F7FC]">
                        <td className="px-4 py-2 font-bold text-[#092A58]">
                          Costo total del lote ($)
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums font-bold text-[#092A58] border-l border-[#DCE6F3]">
                          {fmtMoneyRound(order.grandTotalCost)}
                        </td>
                        <td className="px-4 py-2 text-[11px] italic text-[#4E627E]" />
                      </tr>
                      <tr className="bg-[#F3F7FC]">
                        <td className="px-4 py-2 font-bold text-[#092A58]">
                          Costo por litro ($/L)
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums font-bold text-[#092A58] border-l border-[#DCE6F3]">
                          {fmtMoneyRound(effectiveCostPerL)}
                        </td>
                        <td className="px-4 py-2 text-[11px] italic text-[#4E627E]">
                          Usa la producción real si está cargada; si no, la estimada (el costo sería subestimado).
                        </td>
                      </tr>
                      <tr className="hover:bg-[#F3F7FC]">
                        <td className="px-4 py-2 font-medium text-[#092A58]">
                          Estado
                        </td>
                        <td className="px-3 py-1.5 bg-[#FEF9C3] border-l border-[#DCE6F3]">
                          <select
                            value={workbook.meta.status || 'Abierta'}
                            onChange={(e) =>
                              updateMeta('status', e.target.value as OrderStatus)
                            }
                            className="w-full bg-transparent text-xs font-semibold text-[#1D4ED8] focus:outline-none"
                          >
                            <option value="Abierta">Abierta</option>
                            <option value="En proceso">En proceso</option>
                            <option value="Cerrada">Cerrada</option>
                            <option value="Anulada">Anulada</option>
                          </select>
                        </td>
                        <td className="px-4 py-2 text-[11px] italic text-[#4E627E]" />
                      </tr>
                      <tr className="hover:bg-[#F3F7FC]">
                        <td className="px-4 py-2 font-medium text-[#092A58]">
                          Firma del responsable
                        </td>
                        <td className="px-3 py-1.5 bg-[#FEF9C3] border-l border-[#DCE6F3]">
                          <input
                            type="text"
                            value={workbook.meta.responsibleSignature ?? 'Washington'}
                            onChange={(e) =>
                              updateMeta('responsibleSignature', e.target.value)
                            }
                            className="w-full bg-transparent text-xs font-medium text-[#1D4ED8] focus:outline-none"
                          />
                        </td>
                        <td className="px-4 py-2 text-[11px] italic text-[#4E627E]" />
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ================================================================
          TAB 2: FÓRMULA MAESTRA (Capturas iniciales 1–3)
         ================================================================ */}
      {activeTab === 'formula' && (
        <div className="space-y-5 biorg-enter">
          {/* Aceites / grasas */}
          <div className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#092A58] text-white">
                  <tr>
                    <th className="text-left font-semibold px-4 py-2.5 min-w-[220px]">
                      Aceite / grasa
                    </th>
                    <th className="text-right font-semibold px-3 py-2.5 whitespace-nowrap">
                      Cantidad (g)
                    </th>
                    <th className="text-right font-semibold px-3 py-2.5 whitespace-nowrap">
                      Índice SAP KOH
                    </th>
                    <th className="text-right font-semibold px-3 py-2.5 whitespace-nowrap">
                      KOH puro (g)
                    </th>
                    <th className="text-right font-semibold px-3 py-2.5 whitespace-nowrap">
                      % del aceite
                    </th>
                    <th className="text-left font-semibold px-4 py-2.5 min-w-[260px]">
                      Notas
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE6F3]">
                  <tr>
                    <td className="px-3 py-2 bg-[#FEF9C3]">
                      <select
                        value={workbook.meta.selectedOilId}
                        onChange={(e) => selectBaseOil(e.target.value)}
                        className="w-full bg-transparent text-xs font-semibold text-[#1D4ED8] focus:outline-none"
                      >
                        {workbook.oils.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-[#092A58]">
                      {fmtNum(calc.baseOilG, 0)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#15803D] font-semibold">
                      {fmtNum(selectedOil.sap, 3)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#092A58]">
                      {fmtNum(calc.kohBaseG, 1)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#092A58]">
                      {fmtNum(calc.baseOilPct, 0)}%
                    </td>
                    <td className="px-4 py-2.5 text-[#4E627E] leading-snug italic">
                      {selectedOil.note}
                    </td>
                  </tr>

                  <tr>
                    <td className="px-4 py-2.5">
                      <input
                        type="text"
                        value={formula.castorOilName}
                        onChange={(e) =>
                          updateFormulaField('castorOilName', e.target.value)
                        }
                        className="w-full bg-transparent text-xs font-medium text-[#1D4ED8] focus:outline-none focus:underline"
                      />
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-[#092A58]">
                      {fmtNum(calc.castorOilG, 0)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <input
                        type="number"
                        step="0.001"
                        min="0.01"
                        max="1"
                        value={formula.castorOilSap}
                        onChange={(e) =>
                          updateFormulaField('castorOilSap', Number(e.target.value))
                        }
                        className="w-20 text-right font-mono tabular-nums text-[#15803D] font-medium border border-[#C2D4EA] rounded px-1.5 py-0.5 focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#092A58]">
                      {fmtNum(calc.kohCastorG, 1)}
                    </td>
                    <td className="px-3 py-2.5 text-right bg-[#FEF9C3]">
                      <div className="inline-flex items-center gap-0.5">
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="99"
                          value={formula.castorOilPct}
                          onChange={(e) =>
                            updateFormulaField('castorOilPct', Number(e.target.value))
                          }
                          className="w-14 text-right font-mono tabular-nums text-[#1D4ED8] font-semibold bg-transparent border-b border-[#93C5FD] focus:outline-none"
                        />
                        <span className="text-[#1D4ED8] font-semibold">%</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-[#4E627E] leading-snug italic">
                      {formula.castorOilNote}
                    </td>
                  </tr>

                  <tr className="bg-[#EBF3FE] font-semibold text-[#092A58]">
                    <td className="px-4 py-2.5">Total aceites</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {fmtNum(calc.totalOilG, 0)}
                    </td>
                    <td className="px-3 py-2.5" />
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {fmtNum(calc.kohPureFullG, 1)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">100%</td>
                    <td className="px-4 py-2.5 font-normal italic text-[#1E3A5F]">
                      La cantidad total se calcula para rendir {fmtNum(calc.targetLiters, 1)} L. El ricino va como % del aceite total.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Parámetros + Cálculo del lote */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <div className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
              <div className="bg-[#092A58] text-white px-4 py-2.5 text-xs font-semibold flex justify-between">
                <span>Parámetros</span>
                <span>Valor</span>
              </div>
              <div className="divide-y divide-[#DCE6F3] text-xs">
                {(
                  [
                    {
                      label: 'Litros del lote base (L)',
                      val: formula.baseLiters,
                      step: '0.5',
                      suffix: 'L',
                      yellow: true,
                      onChange: (v: number) => updateFormulaField('baseLiters', v),
                      note: 'Lote base de la receta. En Orden de producción eliges los litros a fabricar.',
                    },
                    {
                      label: 'Exceso de aceite (superfat)',
                      val: formula.superfatPct,
                      step: '0.5',
                      suffix: '%',
                      yellow: false,
                      onChange: (v: number) => updateFormulaField('superfatPct', v),
                      note: 'Con 0 % puede quedar KOH libre. Probar 1–3 % en ensayos.',
                    },
                    {
                      label: 'Pureza del KOH comercial',
                      val: formula.kohPurityPct,
                      step: '0.5',
                      suffix: '%',
                      yellow: true,
                      onChange: (v: number) => updateFormulaField('kohPurityPct', v),
                      note: 'KOH nuevo al 98 %. Confirmar con certificado de análisis del lote.',
                    },
                    {
                      label: 'Concentración de la lejía',
                      val: formula.lyeConcPct,
                      step: '0.5',
                      suffix: '%',
                      yellow: false,
                      onChange: (v: number) => updateFormulaField('lyeConcPct', v),
                      note: 'Calculada sobre el peso de KOH comercial.',
                    },
                    {
                      label: 'Concentración final de jabón',
                      val: formula.finalConcPct,
                      step: '0.5',
                      suffix: '%',
                      yellow: false,
                      onChange: (v: number) => updateFormulaField('finalConcPct', v),
                      note: 'Decide el agua total. Si gelifica, probar 15 %.',
                    },
                    {
                      label: 'Densidad estimada del jabón (kg/L)',
                      val: formula.soapDensity,
                      step: '0.01',
                      suffix: '',
                      yellow: false,
                      onChange: (v: number) => updateFormulaField('soapDensity', v),
                      note: 'Medir con probeta y balanza; si es mayor, los litros reales serán menores.',
                    },
                    {
                      label: 'Alcohol etanol 96 % (% peso aceite)',
                      val: formula.ethanolPct,
                      step: '1',
                      suffix: '%',
                      yellow: true,
                      onChange: (v: number) => updateFormulaField('ethanolPct', v),
                      note: 'Dosis inicial no validada. Probar 0, 10, 20 y 30 % en ensayos.',
                    },
                    {
                      label: 'Densidad del etanol 96 % (kg/L)',
                      val: formula.ethanolDensity,
                      step: '0.01',
                      suffix: '',
                      yellow: false,
                      onChange: (v: number) => updateFormulaField('ethanolDensity', v),
                      note: 'Valor de referencia ≈ 0,80 kg/L.',
                    },
                    {
                      label: 'Agua inicial de dilución (g/g aceite)',
                      val: Number(formula.initialDilutionRatio.toFixed(2)),
                      step: '0.01',
                      suffix: '',
                      yellow: true,
                      onChange: (v: number) => updateFormulaField('initialDilutionRatio', v),
                      note: 'Receta anterior: 11.000 g agua para 6.000 g aceite (≈ 1,83).',
                    },
                  ] as const
                ).map((row) => (
                  <div
                    key={row.label}
                    className="grid grid-cols-12 items-start gap-2 px-4 py-2.5"
                  >
                    <div className="col-span-8">
                      <div className="font-medium text-[#092A58]">{row.label}</div>
                      <div className="text-[11px] text-[#667A96] italic mt-0.5 leading-snug">
                        {row.note}
                      </div>
                    </div>
                    <div
                      className={`col-span-4 flex items-center justify-end gap-1 rounded px-2 py-1 ${
                        row.yellow ? 'bg-[#FEF9C3]' : ''
                      }`}
                    >
                      <input
                        type="number"
                        step={row.step}
                        value={row.val}
                        onChange={(e) => row.onChange(Number(e.target.value))}
                        className="w-20 text-right font-mono tabular-nums font-semibold text-[#1D4ED8] bg-transparent border-b border-[#93C5FD] focus:outline-none"
                      />
                      {row.suffix && (
                        <span className="font-mono text-[#1D4ED8] font-medium w-4">
                          {row.suffix}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)] h-fit">
              <div className="bg-[#092A58] text-white px-4 py-2.5 text-xs font-semibold flex justify-between">
                <span>Cálculo del lote ({fmtNum(calc.targetLiters, 1)} L)</span>
                <span>Valor</span>
              </div>
              <div className="divide-y divide-[#DCE6F3] text-xs">
                {[
                  {
                    label: 'KOH puro para saponificación completa',
                    val: `${fmtNum(calc.kohPureFullG, 1)} g`,
                    bold: false,
                  },
                  {
                    label: 'KOH puro con exceso de aceite',
                    val: `${fmtNum(calc.kohPureWithSuperfatG, 1)} g`,
                    bold: false,
                  },
                  {
                    label: 'KOH comercial a pesar',
                    val: `${fmtNum(calc.kohCommercialG, 0)} g`,
                    bold: true,
                    highlight: true,
                  },
                  {
                    label: 'Agua potable para la lejía',
                    val: `${fmtNum(calc.waterLyeG, 0)} g`,
                    bold: true,
                    highlight: true,
                  },
                  {
                    label: 'Alcohol etanol 96 % (g)',
                    val: `${fmtNum(calc.ethanol96G, 0)} g`,
                    bold: true,
                    note: 'Se retira por evaporación antes de diluir; NO cuenta en la masa final. Sin llama, al aire libre, baño maría < 78 °C.',
                  },
                  {
                    label: 'Alcohol etanol 96 % (mL)',
                    val: `${fmtNum(calc.ethanol96ML, 0)} mL`,
                    bold: true,
                  },
                  {
                    label: 'Si usas alcohol de 70 % (aproximado)',
                    val: `${fmtNum(calc.ethanol70ML, 0)} mL`,
                    bold: false,
                    note: 'Aproximado: el de 70 % trae más agua y requiere ~1,4 veces el volumen.',
                  },
                  {
                    label: 'Agua inicial de dilución (g)',
                    val: `${fmtNum(calc.initialDilutionWaterG, 0)} g`,
                    bold: false,
                  },
                  {
                    label: 'Agua adicional (calculada)',
                    val: `${fmtNum(calc.additionalWaterG, 0)} g`,
                    bold: true,
                    note: 'Añadir por etapas pesando para llegar a la concentración final elegida.',
                  },
                  {
                    label: 'Masa final base del lote',
                    val: `${fmtNum(calc.finalBaseMassG, 0)} g`,
                    bold: true,
                    highlight: true,
                  },
                  {
                    label: 'Producción estimada',
                    val: `${fmtNum(calc.estimatedLiters, 1)} L`,
                    bold: false,
                    note: 'Verificación: coincide con los litros de la orden.',
                  },
                ].map((row) => (
                  <div
                    key={row.label}
                    className={`px-4 py-2.5 flex items-start justify-between gap-4 ${
                      row.highlight ? 'bg-[#EBF3FE]' : ''
                    }`}
                  >
                    <div>
                      <div
                        className={
                          row.bold ? 'font-semibold text-[#092A58]' : 'text-[#1E3A5F]'
                        }
                      >
                        {row.label}
                      </div>
                      {row.note && (
                        <div className="text-[11px] text-[#667A96] italic mt-0.5 leading-snug">
                          {row.note}
                        </div>
                      )}
                    </div>
                    <div
                      className={`font-mono tabular-nums whitespace-nowrap ${
                        row.bold ? 'font-bold text-[#092A58]' : 'text-[#1E3A5F]'
                      }`}
                    >
                      {row.val}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Aditivos */}
          <div className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
            <div className="bg-[#092A58] text-white px-4 py-2.5 flex items-center justify-between text-xs font-semibold">
              <span>
                Aditivos (se agregan al final sobre {fmtNum(calc.finalBaseMassG, 0)} g de masa final base)
              </span>
              <button
                type="button"
                onClick={addAdditive}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-white/15 hover:bg-white/25 rounded whitespace-nowrap"
              >
                <Plus className="w-3 h-3" />
                Agregar aditivo
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#EBF3FE] text-[#092A58] border-b border-[#DCE6F3]">
                  <tr>
                    <th className="text-left font-semibold px-4 py-2 min-w-[230px]">
                      Aditivo
                    </th>
                    <th className="text-right font-semibold px-3 py-2 whitespace-nowrap">
                      % sobre masa
                    </th>
                    <th className="text-right font-semibold px-3 py-2 whitespace-nowrap">
                      g ({fmtNum(calc.targetLiters, 1)} L)
                    </th>
                    <th className="text-left font-semibold px-4 py-2 min-w-[260px]">
                      Notas
                    </th>
                    <th className="w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE6F3]">
                  {calc.additivesComputed.map((ad) => (
                    <tr key={ad.id}>
                      <td className="px-4 py-2.5">
                        <input
                          type="text"
                          value={ad.name}
                          onChange={(e) =>
                            updateAdditive(ad.id, { name: e.target.value })
                          }
                          className="w-full text-xs font-medium text-[#092A58] bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                        />
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right ${
                          ad.pending ? 'bg-[#FEF9C3]' : ''
                        }`}
                      >
                        <div className="inline-flex items-center gap-0.5">
                          <input
                            type="number"
                            step="0.001"
                            min="0"
                            max="100"
                            value={ad.pct}
                            onChange={(e) =>
                              updateAdditive(ad.id, { pct: Number(e.target.value) })
                            }
                            className="w-16 text-right font-mono tabular-nums font-semibold text-[#1D4ED8] bg-transparent border-b border-[#93C5FD] focus:outline-none"
                          />
                          <span className="font-mono text-[#1D4ED8] font-semibold">
                            %
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-[#092A58]">
                        {fmtNum(ad.grams, 1)} g
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          type="text"
                          value={ad.note}
                          onChange={(e) =>
                            updateAdditive(ad.id, { note: e.target.value })
                          }
                          className="w-full text-[11px] italic text-[#4E627E] bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                        />
                      </td>
                      <td className="px-2 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => removeAdditive(ad.id)}
                          className="p-1 text-[#8FA3BC] hover:text-[#B91C1C] rounded"
                          aria-label={`Quitar ${ad.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          TAB 3: ACEITES PERMITIDOS (Captura 1)
         ================================================================ */}
      {activeTab === 'aceites' && (
        <div className="space-y-5 biorg-enter">
          <div className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
            <div className="px-4 py-2.5 bg-[#F3F7FC] border-b border-[#DCE6F3] text-xs italic text-[#4E627E]">
              Coco NO está en esta lista a propósito. El ricino está en la última fila y se agrega aparte, como % del aceite total.
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#092A58] text-white">
                  <tr>
                    <th className="text-left font-semibold px-4 py-2.5 min-w-[210px]">
                      Aceite permitido
                    </th>
                    <th className="text-right font-semibold px-3 py-2.5 whitespace-nowrap">
                      Índice SAP KOH
                    </th>
                    <th className="text-right font-semibold px-3 py-2.5 whitespace-nowrap min-w-[130px]">
                      Costo ($/kg)
                    </th>
                    <th className="text-left font-semibold px-4 py-2.5 min-w-[300px]">
                      Notas
                    </th>
                    <th className="text-center font-semibold px-3 py-2.5 whitespace-nowrap">
                      En orden
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE6F3]">
                  {workbook.oils.map((oil) => {
                    const isSelected = oil.id === workbook.meta.selectedOilId;
                    const costEmpty = !oil.costPerKg || oil.costPerKg <= 0;
                    return (
                      <tr
                        key={oil.id}
                        className={isSelected ? 'bg-[#EBF3FE]/60' : 'hover:bg-[#F3F7FC]'}
                      >
                        <td className="px-4 py-2.5">
                          <input
                            type="text"
                            value={oil.name}
                            onChange={(e) =>
                              updateOil(oil.id, { name: e.target.value })
                            }
                            className="w-full bg-transparent text-xs font-semibold text-[#1D4ED8] focus:outline-none focus:underline"
                          />
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <input
                            type="number"
                            step="0.001"
                            min="0.01"
                            max="1"
                            value={oil.sap}
                            onChange={(e) =>
                              updateOil(oil.id, { sap: Number(e.target.value) })
                            }
                            className="w-20 text-right font-mono tabular-nums font-semibold text-[#1D4ED8] bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                          />
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right ${
                            costEmpty ? 'bg-[#FEF9C3]' : ''
                          }`}
                        >
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={oil.costPerKg || ''}
                            placeholder="Por llenar"
                            onChange={(e) =>
                              updateOil(oil.id, {
                                costPerKg: Math.max(0, Number(e.target.value) || 0),
                                pendingCost: false,
                              })
                            }
                            className="w-28 text-right font-mono tabular-nums font-semibold text-[#1D4ED8] bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                          />
                        </td>
                        <td className="px-4 py-2.5 text-[11px] italic text-[#4E627E] leading-snug">
                          {oil.note}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              selectBaseOil(oil.id);
                              onNotify(
                                `Aceite base cambiado a "${oil.name}" (SAP ${fmtNum(oil.sap, 3)}).`
                              );
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded whitespace-nowrap transition-colors ${
                              isSelected
                                ? 'bg-[#092A58] text-white'
                                : 'bg-white text-[#092A58] border border-[#092A58]/30 hover:bg-[#EBF3FE]'
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3" />}
                            {isSelected ? 'Activo' : 'Usar en orden'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}

                  {/* Ricino row (separate % additive oil) */}
                  <tr className="bg-[#F3F7FC]">
                    <td className="px-4 py-2.5">
                      <div className="text-xs font-semibold text-[#1D4ED8]">
                        {formula.castorOilName}
                      </div>
                      <div className="text-[11px] text-[#667A96]">
                        Aparte: {fmtNum(formula.castorOilPct, 1)} % del aceite total
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <input
                        type="number"
                        step="0.001"
                        min="0.01"
                        max="1"
                        value={formula.castorOilSap}
                        onChange={(e) =>
                          updateFormulaField('castorOilSap', Number(e.target.value))
                        }
                        className="w-20 text-right font-mono tabular-nums font-semibold text-[#1D4ED8] bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                      />
                    </td>
                    <td className="px-3 py-2.5 text-right bg-[#FEF9C3]">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={workbook.castorCostPerKg}
                        onChange={(e) =>
                          commitWorkbook((prev) => ({
                            ...prev,
                            castorCostPerKg: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-28 text-right font-mono tabular-nums font-semibold text-[#1D4ED8] bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                      />
                    </td>
                    <td className="px-4 py-2.5 text-[11px] italic text-[#4E627E] leading-snug">
                      {formula.castorOilNote}
                    </td>
                    <td className="px-3 py-2.5 text-center text-[11px] text-[#667A96]">
                      Complemento ({fmtNum(formula.castorOilPct, 0)}%)
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Restriction Notice */}
            <div className="px-4 py-2.5 bg-[#FEF2F2] border-t border-[#FECACA] text-xs font-semibold text-[#991B1B]">
              RESTRICCIÓN: un solo aceite BASE por lote, sin coco. El ricino se agrega aparte como % en la hoja Fórmula maestra.
            </div>
          </div>

          {/* General Trends */}
          <div className="bg-white border border-[#DCE6F3] rounded-lg p-5">
            <h3 className="text-xs font-bold text-[#092A58] mb-2">
              Tendencias generales a validar en ensayos (no son mediciones de tu fórmula)
            </h3>
            <ul className="space-y-1.5 text-xs text-[#1E3A5F] italic list-disc pl-5">
              <li>
                Sin coco, el jabón tiene menos espuma y menos poder limpiador que tu receta anterior.
              </li>
              <li>
                Aceites más saturados (palma) tienden a enturbiar o espesar el jabón potásico en frío; los más insaturados (girasol, soya) se mantienen más fluidos pero se oxidan antes.
              </li>
              <li>
                Aceite usado: la variabilidad entre lotes es mayor; no confíes en un SAP fijo sin medirlo.
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
