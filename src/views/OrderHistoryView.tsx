import { useMemo, useState } from 'react';
import {
  FileDown,
  FileSpreadsheet,
  FolderOpen,
  History,
  Printer,
  Search,
  Trash2,
  X,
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
  type MasterFormulaData,
  type OrderStatus,
  type ProductionOrderWorkbook,
} from '../lib/masterFormula';
import { deleteOrderHistoryEntry } from '../lib/workshopService';
import type { OrderHistoryEntry } from '../types/workshop';

interface OrderHistoryViewProps {
  workshopName: string;
  entries: OrderHistoryEntry[];
  onRestoreOrder: (
    formula: Omit<MasterFormulaData, 'id' | 'ownerId'>,
    workbook: ProductionOrderWorkbook,
    label: string
  ) => Promise<void>;
  onGoToMaster: () => void;
  onNotify: (message: string) => void;
}

const STATUS_FILTERS: ('Todas' | OrderStatus)[] = [
  'Todas',
  'Abierta',
  'En proceso',
  'Cerrada',
  'Anulada',
];

function extractSnapshots(entry: OrderHistoryEntry): {
  formula: Omit<MasterFormulaData, 'id' | 'ownerId'>;
  workbook: ProductionOrderWorkbook;
} {
  const f = (entry.formulaSnapshot || {}) as Partial<Omit<MasterFormulaData, 'id' | 'ownerId'>>;
  const w = (entry.workbookSnapshot || {}) as Partial<ProductionOrderWorkbook>;
  return {
    formula: {
      ...DEFAULT_POTASSIUM_SOAP_FORMULA,
      ...f,
      additives: Array.isArray(f.additives) && f.additives.length
        ? f.additives
        : DEFAULT_POTASSIUM_SOAP_FORMULA.additives,
    },
    workbook: {
      oils: Array.isArray(w.oils) && w.oils.length ? w.oils : DEFAULT_WORKBOOK.oils,
      castorCostPerKg:
        typeof w.castorCostPerKg === 'number'
          ? w.castorCostPerKg
          : DEFAULT_WORKBOOK.castorCostPerKg,
      meta: { ...DEFAULT_WORKBOOK.meta, ...(w.meta || {}) },
      insumoCostsPerKg: {
        ...DEFAULT_WORKBOOK.insumoCostsPerKg,
        ...(w.insumoCostsPerKg || {}),
      },
      insumoRealG: { ...(w.insumoRealG || {}) },
      packaging: Array.isArray(w.packaging) && w.packaging.length
        ? w.packaging
        : DEFAULT_WORKBOOK.packaging,
      ...(w.purchaseOrder ? { purchaseOrder: w.purchaseOrder } : {}),
      ...(w.processLog ? { processLog: w.processLog } : {}),
      ...(w.labData ? { labData: w.labData } : {}),
    },
  };
}

function formatDateShort(raw: Date | null): string {
  if (!raw) return '—';
  try {
    return new Intl.DateTimeFormat('es-CO', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    }).format(raw);
  } catch {
    return raw.toISOString().slice(0, 10);
  }
}

export function OrderHistoryView({
  workshopName,
  entries,
  onRestoreOrder,
  onGoToMaster,
  onNotify,
}: OrderHistoryViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Todas' | OrderStatus>('Todas');
  const [selected, setSelected] = useState<OrderHistoryEntry | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (statusFilter !== 'Todas' && entry.status !== statusFilter) return false;
      if (!q) return true;
      return (
        entry.orderNumber.toLowerCase().includes(q) ||
        entry.lotCode.toLowerCase().includes(q) ||
        entry.product.toLowerCase().includes(q) ||
        entry.baseOilName.toLowerCase().includes(q) ||
        entry.responsible.toLowerCase().includes(q) ||
        entry.date.toLowerCase().includes(q)
      );
    });
  }, [entries, search, statusFilter]);

  const totals = useMemo(() => {
    const totalLiters = filtered.reduce(
      (sum, e) => sum + (e.realLiters !== null && e.realLiters > 0 ? e.realLiters : e.targetLiters),
      0
    );
    const totalValue = filtered.reduce((sum, e) => sum + e.grandTotalCost, 0);
    return { count: filtered.length, totalLiters, totalValue };
  }, [filtered]);

  const handleExportPdf = (entry: OrderHistoryEntry) => {
    const { formula, workbook } = extractSnapshots(entry);
    const order = computeProductionOrder(formula, workbook);
    exportFullOrderPdf(workbook, order, workshopName);
    onNotify(`PDF de la orden ${entry.orderNumber} descargado.`);
  };

  const handleExportExcel = (entry: OrderHistoryEntry) => {
    const { formula, workbook } = extractSnapshots(entry);
    const order = computeProductionOrder(formula, workbook);
    exportFullWorkbookExcel(formula, workbook, order, workshopName);
    onNotify(`Excel completo de la orden ${entry.orderNumber} descargado.`);
  };

  const handleRestore = async (entry: OrderHistoryEntry) => {
    setBusyId(entry.id);
    try {
      const { formula, workbook } = extractSnapshots(entry);
      await onRestoreOrder(
        formula,
        workbook,
        `${entry.orderNumber} (${entry.lotCode || 'sin lote'})`
      );
      setSelected(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (entry: OrderHistoryEntry) => {
    setBusyId(entry.id);
    try {
      await deleteOrderHistoryEntry(entry.id);
      if (selected?.id === entry.id) setSelected(null);
      setConfirmDeleteId(null);
      onNotify(`Orden ${entry.orderNumber} eliminada del historial.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'No se pudo eliminar la orden.');
    } finally {
      setBusyId(null);
    }
  };

  const selectedData = useMemo(() => {
    if (!selected) return null;
    const { formula, workbook } = extractSnapshots(selected);
    const order = computeProductionOrder(formula, workbook);
    return { formula, workbook, order };
  }, [selected]);

  return (
    <div className="space-y-5 print-container">
      {/* Header Banner */}
      <div className="bg-white border border-[#D4D7CD] rounded-lg overflow-hidden">
        <div className="bg-[#3A441E] text-white px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold leading-tight">
              Historial de órdenes de producción
            </h2>
            <p className="text-xs text-white/80 mt-0.5 italic">
              Cada orden archivada se conserva 1 año y luego se elimina automáticamente.
            </p>
          </div>
          <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#010101] bg-white hover:bg-[#ECEFE6] rounded-md whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 text-[#3A441E]" />
              Imprimir
            </button>
            <button
              type="button"
              onClick={onGoToMaster}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-white/15 hover:bg-white/25 rounded-md whitespace-nowrap"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Ir a Orden activa
            </button>
          </div>
        </div>

        {/* KPI summary */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#D4D7CD] bg-[#F9FAFB]">
          <div className="px-5 py-3">
            <div className="text-[11px] text-[#5D6054]">Órdenes archivadas</div>
            <div className="font-mono tabular-nums text-lg font-bold text-[#010101]">
              {totals.count}
            </div>
          </div>
          <div className="px-5 py-3">
            <div className="text-[11px] text-[#5D6054]">Volumen acumulado</div>
            <div className="font-mono tabular-nums text-lg font-bold text-[#010101]">
              {fmtNum(totals.totalLiters, 1)} L
            </div>
          </div>
          <div className="px-5 py-3 bg-[#ECEFE6]">
            <div className="text-[11px] font-medium text-[#3A441E]">Costo total registrado</div>
            <div className="font-mono tabular-nums text-lg font-bold text-[#3A441E]">
              {fmtMoneyRound(totals.totalValue)}
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#6E7266] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por N° orden, lote, aceite o responsable..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#D4D7CD] rounded-md text-[#010101] placeholder:text-[#6E7266] focus:outline-none focus:ring-2 focus:ring-[#7A8452]/25 focus:border-[#3A441E]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-[#D4D7CD] rounded-lg">
          {STATUS_FILTERS.map((st) => {
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#3A441E] text-white'
                    : 'text-[#5D6054] hover:text-[#010101] hover:bg-[#ECEFE6]'
                }`}
              >
                {st}
              </button>
            );
          })}
        </div>
      </div>

      {/* Table or Empty State */}
      {entries.length === 0 ? (
        <div className="bg-white border border-[#D4D7CD] rounded-lg p-10 text-center">
          <History className="w-8 h-8 text-[#7A8452] mx-auto mb-3" />
          <h3 className="font-display text-base font-semibold text-[#010101] mb-1">
            Aún no hay órdenes en el historial
          </h3>
          <p className="text-xs text-[#5D6054] max-w-md mx-auto mb-5">
            Desde <strong>Orden de producción</strong>, pulsa el botón{' '}
            <strong>Guardar en historial</strong> para conservar una copia de cada lote.
            Cada registro se elimina automáticamente después de 1 año.
          </p>
          <button
            type="button"
            onClick={onGoToMaster}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#3A441E] hover:bg-[#565E2E] rounded-md"
          >
            Ir a Orden de producción
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#D4D7CD] rounded-lg p-8 text-center text-xs text-[#5D6054]">
          No se encontraron órdenes con los filtros seleccionados.
        </div>
      ) : (
        <div className="bg-white border border-[#D4D7CD] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#3A441E] text-white">
                <tr>
                  <th className="text-left font-semibold px-4 py-2.5 whitespace-nowrap">N° orden</th>
                  <th className="text-left font-semibold px-3 py-2.5 whitespace-nowrap">Lote</th>
                  <th className="text-left font-semibold px-3 py-2.5 whitespace-nowrap">Fecha</th>
                  <th className="text-left font-semibold px-3 py-2.5 min-w-[150px]">Aceite base</th>
                  <th className="text-right font-semibold px-3 py-2.5 whitespace-nowrap">Litros</th>
                  <th className="text-right font-semibold px-3 py-2.5 whitespace-nowrap">Total ($)</th>
                  <th className="text-right font-semibold px-3 py-2.5 whitespace-nowrap">Costo/L</th>
                  <th className="text-left font-semibold px-3 py-2.5 whitespace-nowrap">Estado</th>
                  <th className="text-left font-semibold px-3 py-2.5 whitespace-nowrap">Vence</th>
                  <th className="no-print text-right font-semibold px-4 py-2.5 whitespace-nowrap">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D4D7CD]">
                {filtered.map((entry) => {
                  const createdDate = entry.createdAt ? entry.createdAt.toDate() : null;
                  const expiresDate = entry.expiresAt ? entry.expiresAt.toDate() : null;
                  const isDeleting = confirmDeleteId === entry.id;
                  const litersShown =
                    entry.realLiters !== null && entry.realLiters > 0
                      ? `${fmtNum(entry.realLiters, 1)} L`
                      : `${fmtNum(entry.targetLiters, 1)} L`;

                  return (
                    <tr key={entry.id} className="hover:bg-[#F9FAFB]">
                      <td className="px-4 py-2.5 font-mono tabular-nums font-semibold text-[#010101] whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelected(entry)}
                          className="hover:text-[#3A441E] hover:underline"
                        >
                          {entry.orderNumber}
                        </button>
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums text-[#5D6054] whitespace-nowrap">
                        {entry.lotCode || '—'}
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums text-[#5D6054] whitespace-nowrap">
                        {entry.date || formatDateShort(createdDate)}
                      </td>
                      <td className="px-3 py-2.5 text-[#010101] truncate max-w-[200px]">
                        {entry.baseOilName}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#010101] whitespace-nowrap">
                        {litersShown}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-[#010101] whitespace-nowrap">
                        {fmtMoneyRound(entry.grandTotalCost)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#5D6054] whitespace-nowrap">
                        {fmtMoneyRound(entry.costPerLiter)}
                      </td>
                      <td className="px-3 py-2.5 text-[#010101] whitespace-nowrap font-medium">
                        {entry.status}
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums text-[#6E7266] whitespace-nowrap">
                        {formatDateShort(expiresDate)}
                      </td>
                      <td className="no-print px-4 py-2 text-right whitespace-nowrap">
                        {isDeleting ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === entry.id}
                              onClick={() => handleDelete(entry)}
                              className="px-2 py-1 text-[11px] font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-[11px] font-medium text-[#5D6054] hover:text-[#010101]"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setSelected(entry)}
                              className="px-2 py-1 text-[11px] font-medium text-[#3A441E] hover:bg-[#ECEFE6] rounded"
                              title="Ver detalle"
                            >
                              Ver
                            </button>
                            <button
                              type="button"
                              onClick={() => handleExportPdf(entry)}
                              className="p-1.5 text-[#5D6054] hover:text-[#010101] hover:bg-[#ECEFE6] rounded"
                              title="Descargar PDF"
                              aria-label={`PDF ${entry.orderNumber}`}
                            >
                              <FileDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleExportExcel(entry)}
                              className="p-1.5 text-[#5D6054] hover:text-[#3A441E] hover:bg-[#ECEFE6] rounded"
                              title="Descargar Excel"
                              aria-label={`Excel ${entry.orderNumber}`}
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(entry.id)}
                              className="p-1.5 text-[#6E7266] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded"
                              title="Eliminar del historial"
                              aria-label={`Eliminar ${entry.orderNumber}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {selected && selectedData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="biorg-fade-in fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setSelected(null)}
            aria-hidden="true"
          />
          <div className="biorg-enter relative z-10 w-full max-w-3xl max-h-[88vh] bg-white border border-[#D4D7CD] rounded-lg overflow-hidden flex flex-col">
            <div className="bg-[#3A441E] text-white px-5 py-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-sm sm:text-base font-bold truncate">
                  {selected.orderNumber} · {selected.product}
                </h3>
                <p className="text-[11px] text-white/80 font-mono tabular-nums mt-0.5">
                  Lote {selected.lotCode || '—'} · {selected.date || '—'} · Resp.{' '}
                  {selected.responsible || '—'} · Se borra el{' '}
                  {formatDateShort(selected.expiresAt ? selected.expiresAt.toDate() : null)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1.5 text-white/80 hover:text-white rounded"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-b border-[#D4D7CD] pb-4">
                <div>
                  <div className="text-[#5D6054]">Aceite base</div>
                  <div className="font-semibold text-[#010101] mt-0.5">
                    {selected.baseOilName}
                  </div>
                </div>
                <div>
                  <div className="text-[#5D6054]">Est. / Real</div>
                  <div className="font-mono tabular-nums font-semibold text-[#010101] mt-0.5">
                    {fmtNum(selected.targetLiters, 1)} L /{' '}
                    {selected.realLiters !== null ? `${fmtNum(selected.realLiters, 1)} L` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[#5D6054]">Costo total</div>
                  <div className="font-mono tabular-nums font-bold text-[#3A441E] mt-0.5">
                    {fmtMoney(selected.grandTotalCost)}
                  </div>
                </div>
                <div>
                  <div className="text-[#5D6054]">Estado</div>
                  <div className="font-semibold text-[#010101] mt-0.5">{selected.status}</div>
                </div>
              </div>

              <div className="border border-[#D4D7CD] rounded-md overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-[#ECEFE6] text-[#010101] border-b border-[#D4D7CD]">
                    <tr>
                      <th className="text-left font-semibold px-3 py-2">Insumo</th>
                      <th className="text-right font-semibold px-3 py-2">Planificado</th>
                      <th className="text-right font-semibold px-3 py-2">Real</th>
                      <th className="text-right font-semibold px-3 py-2">$/kg</th>
                      <th className="text-right font-semibold px-3 py-2">Costo ($)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D4D7CD]">
                    {selectedData.order.insumos.map((r) => (
                      <tr key={r.key}>
                        <td className="px-3 py-1.5 text-[#010101]">{r.label}</td>
                        <td className="px-3 py-1.5 text-right font-mono tabular-nums">
                          {fmtNum(r.plannedG, 0)} g
                        </td>
                        <td className="px-3 py-1.5 text-right font-mono tabular-nums text-[#5D6054]">
                          {r.actualG !== null ? `${fmtNum(r.actualG, 0)} g` : '—'}
                        </td>
                        <td className="px-3 py-1.5 text-right font-mono tabular-nums text-[#5D6054]">
                          {fmtMoney(r.costPerKg)}
                        </td>
                        <td className="px-3 py-1.5 text-right font-mono tabular-nums font-medium">
                          {fmtMoney(r.cost)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="px-5 py-3 bg-[#F9FAFB] border-t border-[#D4D7CD] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExportExcel(selected)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#010101] bg-white border border-[#A9AD9D] hover:bg-[#ECEFE6] rounded-md"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#565E2E]" />
                  Excel
                </button>
                <button
                  type="button"
                  onClick={() => handleExportPdf(selected)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#010101] bg-white border border-[#A9AD9D] hover:bg-[#ECEFE6] rounded-md"
                >
                  <FileDown className="w-3.5 h-3.5 text-[#3A441E]" />
                  PDF
                </button>
              </div>
              <button
                type="button"
                disabled={busyId === selected.id}
                onClick={() => handleRestore(selected)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-[#3A441E] hover:bg-[#565E2E] disabled:opacity-60 rounded-md"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                {busyId === selected.id ? 'Cargando...' : 'Cargar en Orden activa'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
