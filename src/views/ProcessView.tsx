import { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Clock,
  FileDown,
  FileSpreadsheet,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Square,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_PROCESS_LOG,
  DEFAULT_WORKBOOK,
  exportProcessExcel,
  exportProcessPdf,
  fmtNum,
  type ProcessLogData,
  type ProcessStep,
  type ProductionOrderWorkbook,
  type QualityParam,
} from '../lib/masterFormula';
import { saveProductionOrderWorkbook } from '../lib/workshopService';

interface ProcessViewProps {
  uid: string;
  workshopName: string;
  savedWorkbook: ProductionOrderWorkbook | null;
  onNotify: (message: string) => void;
}

const DEFAULT_ORDER_ID = 'orden-activa';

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
    processLog: saved.processLog
      ? {
          safetyNote: saved.processLog.safetyNote || DEFAULT_PROCESS_LOG.safetyNote,
          steps: saved.processLog.steps?.length
            ? saved.processLog.steps.map((s, i) => ({ ...s, num: i + 1 }))
            : DEFAULT_PROCESS_LOG.steps,
          qualityParams: saved.processLog.qualityParams?.length
            ? saved.processLog.qualityParams.map((q, i) => ({ ...q, num: i + 1 }))
            : DEFAULT_PROCESS_LOG.qualityParams,
        }
      : DEFAULT_PROCESS_LOG,
    ...(saved.labData ? { labData: saved.labData } : {}),
  };
}

function nowHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function ProcessView({
  uid,
  workshopName,
  savedWorkbook,
  onNotify,
}: ProcessViewProps) {
  const [workbook, setWorkbook] = useState<ProductionOrderWorkbook>(() =>
    normalizeWorkbook(savedWorkbook)
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (savedWorkbook) {
      setWorkbook(normalizeWorkbook(savedWorkbook));
    }
  }, [savedWorkbook]);

  const pl: ProcessLogData = workbook.processLog || DEFAULT_PROCESS_LOG;
  const selectedOil = useMemo(
    () =>
      workbook.oils.find((o) => o.id === workbook.meta.selectedOilId) ||
      workbook.oils[0],
    [workbook.oils, workbook.meta.selectedOilId]
  );

  const completedCount = useMemo(
    () => pl.steps.filter((s) => s.done).length,
    [pl.steps]
  );
  const qcCompliesCount = useMemo(
    () => pl.qualityParams.filter((q) => q.complies === 'Sí').length,
    [pl.qualityParams]
  );

  const updateProcessLog = (patch: Partial<ProcessLogData>) => {
    setWorkbook((prev) => ({
      ...prev,
      processLog: {
        ...(prev.processLog || DEFAULT_PROCESS_LOG),
        ...patch,
      },
    }));
  };

  const updateStep = (id: string, patch: Partial<ProcessStep>) => {
    updateProcessLog({
      steps: pl.steps.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  };

  const addStep = () => {
    if (pl.steps.length >= 40) return;
    const nextNum = pl.steps.length + 1;
    updateProcessLog({
      steps: [
        ...pl.steps,
        {
          id: `p-${Date.now().toString(36)}`,
          num: nextNum,
          step: 'Nuevo paso del proceso',
          time: '',
          tempC: '',
          responsible: '',
          okObs: '',
          done: false,
        },
      ],
    });
  };

  const removeStep = (id: string) => {
    const remaining = pl.steps
      .filter((s) => s.id !== id)
      .map((s, idx) => ({ ...s, num: idx + 1 }));
    updateProcessLog({ steps: remaining });
  };

  const updateQualityParam = (id: string, patch: Partial<QualityParam>) => {
    updateProcessLog({
      qualityParams: pl.qualityParams.map((q) =>
        q.id === id ? { ...q, ...patch } : q
      ),
    });
  };

  const addQualityParam = () => {
    if (pl.qualityParams.length >= 30) return;
    const nextNum = pl.qualityParams.length + 1;
    updateProcessLog({
      qualityParams: [
        ...pl.qualityParams,
        {
          id: `q-${Date.now().toString(36)}`,
          num: nextNum,
          parameter: 'Nuevo parámetro',
          targetRange: 'Por definir',
          measuredValue: '',
          responsible: '',
          complies: '',
        },
      ],
    });
  };

  const removeQualityParam = (id: string) => {
    const remaining = pl.qualityParams
      .filter((q) => q.id !== id)
      .map((q, idx) => ({ ...q, num: idx + 1 }));
    updateProcessLog({ qualityParams: remaining });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveProductionOrderWorkbook(uid, DEFAULT_ORDER_ID, workbook);
      onNotify('Registro de proceso y control de calidad guardado.');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'No se pudo guardar el registro.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleClearReadings = () => {
    updateProcessLog({
      steps: pl.steps.map((s) => ({
        ...s,
        time: '',
        tempC: '',
        responsible: '',
        okObs: '',
        done: false,
      })),
      qualityParams: pl.qualityParams.map((q) => ({
        ...q,
        measuredValue: '',
        responsible: '',
        complies: '',
      })),
    });
    onNotify('Lecturas del lote limpiadas; pasos y criterios intactos.');
  };

  const handleRestoreDefaults = () => {
    updateProcessLog(DEFAULT_PROCESS_LOG);
    onNotify('Plantilla original de 12 pasos y 7 parámetros restaurada.');
  };

  return (
    <div className="space-y-5 print-container">
      {/* Header Banner */}
      <div className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
        <div className="bg-[#092A58] text-white px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs text-white/75 mb-0.5">
              {workbook.meta.product} · OP {workbook.meta.orderNumber} · Lote {workbook.meta.lotCode} · {fmtNum(workbook.meta.targetLiters, 1)} L
            </div>
            <h2 className="font-display text-lg font-bold tracking-tight">
              Proceso y control de calidad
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
                exportProcessExcel(workbook, pl, workshopName);
                onNotify('Hoja de proceso y calidad exportada a Excel.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-white/15 hover:bg-white/25 rounded-md whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => {
                exportProcessPdf(workbook, pl, workshopName);
                onNotify('Hoja de proceso y calidad exportada a PDF.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#092A58] hover:bg-[#0066DB] rounded-md whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              PDF
            </button>
            <button
              type="button"
              onClick={handleRestoreDefaults}
              className="p-2 text-white/80 hover:text-white hover:bg-white/15 rounded-md"
              title="Restaurar plantilla original"
              aria-label="Restaurar plantilla original"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Red Safety Line */}
        <div className="px-5 py-3 bg-[#FEF2F2] border-b border-[#FECACA] text-xs font-semibold text-[#991B1B] leading-snug">
          {pl.safetyNote}
        </div>

        {/* Linked Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#DCE6F3] bg-[#F3F7FC] text-xs">
          <div className="px-4 py-2.5">
            <div className="text-[#667A96]">Aceite base / Orden</div>
            <div className="font-semibold text-[#092A58] truncate mt-0.5">
              {selectedOil?.name || '—'} · {workbook.meta.orderNumber}
            </div>
          </div>
          <div className="px-4 py-2.5">
            <div className="text-[#667A96]">Avance de pasos</div>
            <div className="font-mono tabular-nums font-bold text-[#092A58] mt-0.5">
              {completedCount} / {pl.steps.length} completados
            </div>
          </div>
          <div className="px-4 py-2.5">
            <div className="text-[#667A96]">Control de calidad</div>
            <div className="font-mono tabular-nums font-bold text-[#092A58] mt-0.5">
              {qcCompliesCount} / {pl.qualityParams.length} cumple
            </div>
          </div>
          <div className="px-4 py-2.5 flex items-center justify-between gap-2 no-print">
            <span className="text-[#667A96]">Nuevo lote:</span>
            <button
              type="button"
              onClick={handleClearReadings}
              className="px-2.5 py-1 text-[11px] font-medium text-[#092A58] bg-white border border-[#C2D4EA] hover:bg-[#EBF3FE] rounded"
            >
              Limpiar lecturas
            </button>
          </div>
        </div>
      </div>

      {/* Table 1: Proceso paso a paso */}
      <div className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
        <div className="bg-[#092A58] text-white px-4 py-2 flex items-center justify-between text-xs font-bold">
          <span>Procedimiento paso a paso ({pl.steps.length} pasos)</span>
          <button
            type="button"
            onClick={addStep}
            className="no-print inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-white/15 hover:bg-white/25 rounded"
          >
            <Plus className="w-3 h-3" />
            Agregar paso
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#EBF3FE] text-[#092A58] border-b border-[#C2D4EA]">
              <tr>
                <th className="text-center font-semibold px-2 py-2.5 w-10">N.º</th>
                <th className="text-center font-semibold px-2 py-2.5 w-10 no-print">OK</th>
                <th className="text-left font-semibold px-3 py-2.5 min-w-[300px]">Paso</th>
                <th className="text-left font-semibold px-3 py-2.5 min-w-[115px]">Hora</th>
                <th className="text-left font-semibold px-3 py-2.5 min-w-[110px]">Temperatura (°C)</th>
                <th className="text-left font-semibold px-3 py-2.5 min-w-[130px]">Responsable</th>
                <th className="text-left font-semibold px-3 py-2.5 min-w-[175px]">OK / Observaciones</th>
                <th className="w-8 no-print" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE6F3]">
              {pl.steps.map((s) => (
                <tr key={s.id} className={s.done ? 'bg-[#F0FDF4]/60' : 'hover:bg-[#F3F7FC]'}>
                  <td className="px-2 py-2 text-center font-mono font-semibold text-[#092A58] align-top pt-2.5">
                    {s.num}
                  </td>
                  <td className="px-2 py-2 text-center align-top pt-2 no-print">
                    <button
                      type="button"
                      onClick={() =>
                        updateStep(s.id, {
                          done: !s.done,
                          ...(!s.done && !s.time ? { time: nowHHMM() } : {}),
                        })
                      }
                      className="text-[#092A58] hover:text-[#1D4ED8]"
                      aria-label={`Marcar paso ${s.num}`}
                    >
                      {s.done ? (
                        <CheckSquare className="w-4 h-4 text-[#15803D]" />
                      ) : (
                        <Square className="w-4 h-4 text-[#667A96]" />
                      )}
                    </button>
                  </td>
                  <td className="px-3 py-2 align-top">
                    <textarea
                      rows={s.step.length > 90 ? 3 : 2}
                      value={s.step}
                      onChange={(e) => updateStep(s.id, { step: e.target.value })}
                      className="w-full text-xs leading-snug text-[#092A58] bg-transparent focus:outline-none resize-none"
                    />
                  </td>
                  <td className="px-2 py-1.5 bg-[#FEF9C3] align-top">
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={s.time}
                        placeholder="HH:mm"
                        onChange={(e) => updateStep(s.id, { time: e.target.value })}
                        className="w-full font-mono text-xs text-[#1D4ED8] bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none py-0.5"
                      />
                      <button
                        type="button"
                        onClick={() => updateStep(s.id, { time: nowHHMM() })}
                        title="Registrar hora actual"
                        className="no-print p-1 text-[#854D0E] hover:text-[#092A58] shrink-0"
                        aria-label={`Hora actual paso ${s.num}`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                  <td className="px-2 py-1.5 bg-[#FEF9C3] align-top">
                    <input
                      type="text"
                      value={s.tempC}
                      placeholder="°C"
                      onChange={(e) => updateStep(s.id, { tempC: e.target.value })}
                      className="w-full font-mono text-xs text-[#1D4ED8] bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none py-0.5"
                    />
                  </td>
                  <td className="px-2 py-1.5 bg-[#FEF9C3] align-top">
                    <input
                      type="text"
                      value={s.responsible}
                      placeholder="Nombre"
                      onChange={(e) =>
                        updateStep(s.id, { responsible: e.target.value })
                      }
                      className="w-full text-xs text-[#1D4ED8] bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none py-0.5"
                    />
                  </td>
                  <td className="px-2 py-1.5 bg-[#FEF9C3] align-top">
                    <input
                      type="text"
                      value={s.okObs}
                      placeholder="OK / notas"
                      onChange={(e) => updateStep(s.id, { okObs: e.target.value })}
                      className="w-full text-xs text-[#1D4ED8] bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none py-0.5"
                    />
                  </td>
                  <td className="px-1 py-2 text-center align-top pt-2.5 no-print">
                    <button
                      type="button"
                      onClick={() => removeStep(s.id)}
                      className="p-1 text-[#8FA3BC] hover:text-[#B91C1C]"
                      aria-label={`Eliminar paso ${s.num}`}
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

      {/* Table 2: Control de calidad */}
      <div className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
        <div className="bg-[#092A58] text-white px-4 py-2 flex items-center justify-between text-xs font-bold">
          <span>Control de calidad ({pl.qualityParams.length} parámetros)</span>
          <button
            type="button"
            onClick={addQualityParam}
            className="no-print inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-white/15 hover:bg-white/25 rounded"
          >
            <Plus className="w-3 h-3" />
            Agregar parámetro
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#EBF3FE] text-[#092A58] border-b border-[#C2D4EA]">
              <tr>
                <th className="text-center font-semibold px-2 py-2.5 w-10">N.º</th>
                <th className="text-left font-semibold px-3 py-2.5 min-w-[230px]">
                  Parámetro de calidad
                </th>
                <th className="text-left font-semibold px-3 py-2.5 min-w-[220px]">
                  Rango objetivo
                </th>
                <th className="text-left font-semibold px-3 py-2.5 min-w-[140px]">
                  Valor medido
                </th>
                <th className="text-left font-semibold px-3 py-2.5 min-w-[140px]">
                  Responsable
                </th>
                <th className="text-center font-semibold px-3 py-2.5 min-w-[125px]">
                  Cumple (Sí/No)
                </th>
                <th className="w-8 no-print" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE6F3]">
              {pl.qualityParams.map((q) => (
                <tr key={q.id} className="hover:bg-[#F3F7FC]">
                  <td className="px-2 py-2 text-center font-mono font-semibold text-[#092A58]">
                    {q.num}
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      value={q.parameter}
                      onChange={(e) =>
                        updateQualityParam(q.id, { parameter: e.target.value })
                      }
                      className="w-full text-xs font-medium text-[#092A58] bg-transparent focus:outline-none"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      value={q.targetRange}
                      onChange={(e) =>
                        updateQualityParam(q.id, { targetRange: e.target.value })
                      }
                      className="w-full text-xs italic text-[#4E627E] bg-transparent focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5 bg-[#FEF9C3]">
                    <input
                      type="text"
                      value={q.measuredValue}
                      placeholder="Resultado"
                      onChange={(e) =>
                        updateQualityParam(q.id, { measuredValue: e.target.value })
                      }
                      className="w-full font-mono text-xs text-[#1D4ED8] bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5 bg-[#FEF9C3]">
                    <input
                      type="text"
                      value={q.responsible}
                      placeholder="Nombre"
                      onChange={(e) =>
                        updateQualityParam(q.id, { responsible: e.target.value })
                      }
                      className="w-full text-xs text-[#1D4ED8] bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5 bg-[#FEF9C3]">
                    <select
                      value={q.complies}
                      onChange={(e) =>
                        updateQualityParam(q.id, {
                          complies: e.target.value as QualityParam['complies'],
                        })
                      }
                      className={`w-full text-xs font-semibold bg-transparent focus:outline-none ${
                        q.complies === 'Sí'
                          ? 'text-[#15803D]'
                          : q.complies === 'No'
                            ? 'text-[#B91C1C]'
                            : 'text-[#1D4ED8]'
                      }`}
                    >
                      <option value="">—</option>
                      <option value="Sí">Sí</option>
                      <option value="No">No</option>
                      <option value="En revisión">En revisión</option>
                    </select>
                  </td>
                  <td className="px-1 py-2 text-center no-print">
                    <button
                      type="button"
                      onClick={() => removeQualityParam(q.id)}
                      className="p-1 text-[#8FA3BC] hover:text-[#B91C1C]"
                      aria-label={`Eliminar parámetro ${q.parameter}`}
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
  );
}
