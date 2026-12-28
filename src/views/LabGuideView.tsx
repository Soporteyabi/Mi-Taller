import { useEffect, useMemo, useState } from 'react';
import {
  FileDown,
  FileSpreadsheet,
  Lightbulb,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import {
  computeTrialRow,
  DEFAULT_LAB_GUIDE,
  exportLabGuideExcel,
  exportLabSectionPdf,
  type AcceptanceCriterion,
  type LabGuideData,
  type TrialMeasurementRow,
  type TrialPlanRow,
  type WashDoseRow,
} from '../lib/labGuide';
import {
  DEFAULT_WORKBOOK,
  fmtNum,
  type MasterFormulaData,
  type ProductionOrderWorkbook,
} from '../lib/masterFormula';
import { saveProductionOrderWorkbook } from '../lib/workshopService';

interface LabGuideViewProps {
  uid: string;
  workshopName: string;
  savedFormula: MasterFormulaData | null;
  savedWorkbook: ProductionOrderWorkbook | null;
  onNotify: (message: string) => void;
}

type LabTab = 'criterios' | 'ensayos' | 'mediciones' | 'guia';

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
    ...(saved.processLog ? { processLog: saved.processLog } : {}),
    labData: saved.labData
      ? {
          trialOilMassG: saved.labData.trialOilMassG || DEFAULT_LAB_GUIDE.trialOilMassG,
          criteria: saved.labData.criteria?.length
            ? saved.labData.criteria
            : DEFAULT_LAB_GUIDE.criteria,
          trials: saved.labData.trials?.length
            ? saved.labData.trials
            : DEFAULT_LAB_GUIDE.trials,
          measurements: saved.labData.measurements?.length
            ? saved.labData.measurements
            : DEFAULT_LAB_GUIDE.measurements,
          washingGuide: saved.labData.washingGuide?.rows?.length
            ? saved.labData.washingGuide
            : DEFAULT_LAB_GUIDE.washingGuide,
        }
      : DEFAULT_LAB_GUIDE,
  };
}

export function LabGuideView({
  uid,
  workshopName,
  savedFormula,
  savedWorkbook,
  onNotify,
}: LabGuideViewProps) {
  const [activeTab, setActiveTab] = useState<LabTab>('criterios');
  const [workbook, setWorkbook] = useState<ProductionOrderWorkbook>(() =>
    normalizeWorkbook(savedWorkbook)
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (savedWorkbook) {
      setWorkbook(normalizeWorkbook(savedWorkbook));
    }
  }, [savedWorkbook]);

  const lab: LabGuideData = workbook.labData || DEFAULT_LAB_GUIDE;
  const kohPurityPct = savedFormula?.kohPurityPct ?? 98;
  const lyeConcPct = savedFormula?.lyeConcPct ?? 30;

  const computedTrials = useMemo(
    () =>
      lab.trials.map((t) =>
        computeTrialRow(t, lab.trialOilMassG, workbook.oils, kohPurityPct, lyeConcPct)
      ),
    [lab.trials, lab.trialOilMassG, workbook.oils, kohPurityPct, lyeConcPct]
  );

  // Ensure every trial has a corresponding measurement row
  const syncedMeasurements = useMemo(() => {
    const byId = new Map(lab.measurements.map((m) => [m.trialId, m]));
    return lab.trials.map(
      (t): TrialMeasurementRow =>
        byId.get(t.id) || {
          trialId: t.id,
          code: t.code,
          ph: '',
          freeAlkali: '',
          viscosityCp: '',
          appearance: '',
          hardWater: '',
          foamMm: '',
          washScore: '',
          stability5C: '',
          stability40C: '',
          doseMl: '',
          costPerWash: '',
          complies: '',
          decisionNotes: '',
        }
    );
  }, [lab.trials, lab.measurements]);

  const updateLab = (patch: Partial<LabGuideData>) => {
    setWorkbook((prev) => ({
      ...prev,
      labData: {
        ...(prev.labData || DEFAULT_LAB_GUIDE),
        ...patch,
      },
    }));
  };

  // --- Criterios handlers ---
  const updateCriterion = (id: string, patch: Partial<AcceptanceCriterion>) => {
    updateLab({
      criteria: lab.criteria.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    });
  };
  const addCriterion = () => {
    if (lab.criteria.length >= 40) return;
    updateLab({
      criteria: [
        ...lab.criteria,
        {
          id: `c-${Date.now().toString(36)}`,
          criterion: 'Nuevo criterio',
          minMax: '',
          method: '',
          howToMeasure: '',
          notes: '',
        },
      ],
    });
  };
  const removeCriterion = (id: string) => {
    updateLab({ criteria: lab.criteria.filter((c) => c.id !== id) });
  };

  // --- Ensayos handlers ---
  const updateTrial = (id: string, patch: Partial<TrialPlanRow>) => {
    const nextTrials = lab.trials.map((t) => (t.id === id ? { ...t, ...patch } : t));
    const nextMeasurements =
      patch.code !== undefined
        ? syncedMeasurements.map((m) =>
            m.trialId === id ? { ...m, code: patch.code! } : m
          )
        : syncedMeasurements;
    updateLab({ trials: nextTrials, measurements: nextMeasurements });
  };
  const addTrial = () => {
    if (lab.trials.length >= 40) return;
    const nextIdx = lab.trials.length + 1;
    const id = `t-${Date.now().toString(36)}`;
    const code = `E${nextIdx}`;
    const newTrial: TrialPlanRow = {
      id,
      code,
      roundVariable: 'Nueva ronda',
      oilId: workbook.oils[0]?.id || 'girasol',
      superfatPct: 3,
      ethanolPct: 20,
      finalConcPct: 20,
      observations: '',
    };
    const newMeas: TrialMeasurementRow = {
      trialId: id,
      code,
      ph: '',
      freeAlkali: '',
      viscosityCp: '',
      appearance: '',
      hardWater: '',
      foamMm: '',
      washScore: '',
      stability5C: '',
      stability40C: '',
      doseMl: '',
      costPerWash: '',
      complies: '',
      decisionNotes: '',
    };
    updateLab({
      trials: [...lab.trials, newTrial],
      measurements: [...syncedMeasurements, newMeas],
    });
  };
  const removeTrial = (id: string) => {
    updateLab({
      trials: lab.trials.filter((t) => t.id !== id),
      measurements: syncedMeasurements.filter((m) => m.trialId !== id),
    });
  };

  // --- Mediciones handler ---
  const updateMeasurement = (
    trialId: string,
    patch: Partial<TrialMeasurementRow>
  ) => {
    updateLab({
      measurements: syncedMeasurements.map((m) =>
        m.trialId === trialId ? { ...m, ...patch } : m
      ),
    });
  };

  // --- Guía de lavado handlers ---
  const updateWashRow = (id: string, patch: Partial<WashDoseRow>) => {
    updateLab({
      washingGuide: {
        ...lab.washingGuide,
        rows: lab.washingGuide.rows.map((r) =>
          r.id === id ? { ...r, ...patch } : r
        ),
      },
    });
  };
  const addWashRow = () => {
    if (lab.washingGuide.rows.length >= 20) return;
    updateLab({
      washingGuide: {
        ...lab.washingGuide,
        rows: [
          ...lab.washingGuide.rows,
          {
            id: `w-${Date.now().toString(36)}`,
            loadTitle: 'Nueva carga / uso',
            instruction: 'Indica la dosis recomendada.',
          },
        ],
      },
    });
  };
  const removeWashRow = (id: string) => {
    updateLab({
      washingGuide: {
        ...lab.washingGuide,
        rows: lab.washingGuide.rows.filter((r) => r.id !== id),
      },
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveProductionOrderWorkbook(uid, DEFAULT_ORDER_ID, {
        ...workbook,
        labData: { ...lab, measurements: syncedMeasurements },
      });
      onNotify('Criterios, ensayos, mediciones y guía guardados en la nube.');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'No se pudieron guardar los datos.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    updateLab(DEFAULT_LAB_GUIDE);
    onNotify('Plantilla original de criterios, ensayos, mediciones y guía restaurada.');
  };

  const headerTitle =
    activeTab === 'criterios'
      ? 'Criterios de aceptación (defínelos ANTES de hacer los ensayos)'
      : activeTab === 'ensayos'
        ? 'Plan de ensayos – cambia UNA variable por ronda'
        : activeTab === 'mediciones'
          ? 'Mediciones por ensayo'
          : lab.washingGuide.title;

  return (
    <div className="space-y-5 print-container">
      {/* Header Banner + Sub-Tabs */}
      <div className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
        <div className="bg-[#092A58] text-white px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold tracking-tight truncate">
              {headerTitle}
            </h2>
            <p className="text-xs italic text-white/80 mt-0.5">
              {activeTab === 'criterios'
                ? 'Amarillo = tú decides el valor. La fila de ejemplo es solo ilustrativa y no es una norma.'
                : activeTab === 'ensayos'
                  ? 'SAP y pureza de KOH vinculados a Aceites permitidos y Fórmula maestra. El alcohol se retira antes de diluir.'
                  : activeTab === 'mediciones'
                    ? 'Mide lo mismo, con el mismo método y a la misma temperatura, en todos los ensayos.'
                    : 'Documento editable y listo para imprimir como ficha de uso.'}
            </p>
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
                exportLabGuideExcel(
                  { ...lab, measurements: syncedMeasurements },
                  computedTrials,
                  workshopName
                );
                onNotify('Excel de laboratorio y guía (4 hojas) descargado.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-white/15 hover:bg-white/25 rounded-md whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => {
                exportLabSectionPdf(
                  activeTab,
                  { ...lab, measurements: syncedMeasurements },
                  computedTrials,
                  workshopName
                );
                onNotify('PDF descargado correctamente.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#092A58] hover:bg-[#0066DB] rounded-md whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              PDF
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="p-2 text-white/80 hover:text-white hover:bg-white/15 rounded-md"
              title="Restaurar plantilla original"
              aria-label="Restaurar plantilla original"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Underline Tabs */}
        <div className="px-5 bg-white border-b border-[#DCE6F3] no-print">
          <nav className="flex items-center gap-6 overflow-x-auto" aria-label="Secciones de laboratorio">
            {(
              [
                { id: 'criterios', label: 'Criterios' },
                { id: 'ensayos', label: 'Ensayos' },
                { id: 'mediciones', label: 'Mediciones' },
                { id: 'guia', label: 'Guía de lavado' },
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
        </div>
      </div>

      {/* ================================================================
          TAB 1: CRITERIOS (Captura 1)
         ================================================================ */}
      {activeTab === 'criterios' && (
        <div className="biorg-enter bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
          <div className="bg-[#092A58] text-white px-4 py-2 flex items-center justify-between text-xs font-bold">
            <span>Criterios de aceptación ({lab.criteria.length})</span>
            <button
              type="button"
              onClick={addCriterion}
              className="no-print inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-white/15 hover:bg-white/25 rounded"
            >
              <Plus className="w-3 h-3" />
              Agregar criterio
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#EBF3FE] text-[#092A58] border-b border-[#C2D4EA]">
                <tr>
                  <th className="text-left font-semibold px-3 py-2.5 min-w-[200px]">Criterio</th>
                  <th className="text-left font-semibold px-3 py-2.5 min-w-[155px]">
                    Mínimo / máximo aceptable
                  </th>
                  <th className="text-left font-semibold px-3 py-2.5 min-w-[175px]">
                    Método de medición
                  </th>
                  <th className="text-left font-semibold px-3 py-2.5 min-w-[220px]">
                    Cómo se mide
                  </th>
                  <th className="text-left font-semibold px-3 py-2.5 min-w-[180px]">Notas</th>
                  <th className="w-8 no-print" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE6F3]">
                {lab.criteria.map((c) => (
                  <tr
                    key={c.id}
                    className={c.isExample ? 'bg-[#F3F7FC] italic' : 'hover:bg-[#F3F7FC]'}
                  >
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        value={c.criterion}
                        onChange={(e) =>
                          updateCriterion(c.id, { criterion: e.target.value })
                        }
                        className={`w-full bg-transparent text-xs focus:outline-none ${
                          c.isExample ? 'text-[#4E627E] italic' : 'font-semibold text-[#092A58]'
                        }`}
                      />
                    </td>
                    <td
                      className={`px-2 py-1.5 ${
                        c.isExample ? '' : 'bg-[#FEF9C3]'
                      }`}
                    >
                      <input
                        type="text"
                        value={c.minMax}
                        placeholder="Definir valor"
                        onChange={(e) =>
                          updateCriterion(c.id, { minMax: e.target.value })
                        }
                        className="w-full bg-transparent text-xs font-medium text-[#1D4ED8] focus:outline-none"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        value={c.method}
                        onChange={(e) =>
                          updateCriterion(c.id, { method: e.target.value })
                        }
                        className="w-full bg-transparent text-xs text-[#092A58] focus:outline-none"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        value={c.howToMeasure}
                        onChange={(e) =>
                          updateCriterion(c.id, { howToMeasure: e.target.value })
                        }
                        className="w-full bg-transparent text-xs text-[#1E3A5F] focus:outline-none"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        value={c.notes}
                        placeholder="—"
                        onChange={(e) =>
                          updateCriterion(c.id, { notes: e.target.value })
                        }
                        className="w-full bg-transparent text-xs italic text-[#4E627E] focus:outline-none"
                      />
                    </td>
                    <td className="px-1 py-2 text-center no-print">
                      <button
                        type="button"
                        onClick={() => removeCriterion(c.id)}
                        className="p-1 text-[#8FA3BC] hover:text-[#B91C1C]"
                        aria-label={`Eliminar ${c.criterion}`}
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
      )}

      {/* ================================================================
          TAB 2: ENSAYOS (Captura 2)
         ================================================================ */}
      {activeTab === 'ensayos' && (
        <div className="space-y-4 biorg-enter">
          <div className="bg-white border border-[#DCE6F3] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3">
              <label className="font-semibold text-[#092A58]">
                Masa de aceite por ensayo (g)
              </label>
              <input
                type="number"
                step="50"
                min="10"
                max="100000"
                value={lab.trialOilMassG}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n > 0) updateLab({ trialOilMassG: n });
                }}
                className="w-24 px-2.5 py-1 font-mono tabular-nums font-bold text-right text-[#1D4ED8] bg-[#FEF9C3] border border-[#FDE047] rounded focus:outline-none"
              />
              <span className="text-[#667A96] hidden sm:inline">
                Pureza KOH: <strong className="font-mono">{fmtNum(kohPurityPct, 1)}%</strong> · Lejía: <strong className="font-mono">{fmtNum(lyeConcPct, 0)}%</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={addTrial}
              className="no-print inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#092A58] hover:bg-[#072044] rounded"
            >
              <Plus className="w-3.5 h-3.5" />
              Agregar ensayo
            </button>
          </div>

          <div className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
            <div className="overflow-x-auto">
              <table className="w-full text-[11px]">
                <thead className="bg-[#092A58] text-white">
                  <tr>
                    <th className="text-left font-semibold px-2.5 py-2.5 w-14">Ensayo</th>
                    <th className="text-left font-semibold px-2.5 py-2.5 min-w-[135px]">
                      Ronda / variable
                    </th>
                    <th className="text-left font-semibold px-2.5 py-2.5 min-w-[165px]">
                      Aceite (uno solo)
                    </th>
                    <th className="text-right font-semibold px-2 py-2.5 whitespace-nowrap">
                      Exceso (%)
                    </th>
                    <th className="text-right font-semibold px-2 py-2.5 whitespace-nowrap">
                      Alc. 96% (%)
                    </th>
                    <th className="text-right font-semibold px-2 py-2.5 whitespace-nowrap">
                      Conc. (%)
                    </th>
                    <th className="text-right font-semibold px-2 py-2.5 whitespace-nowrap">
                      Aceite (g)
                    </th>
                    <th className="text-right font-semibold px-2 py-2.5 whitespace-nowrap">
                      KOH com. (g)
                    </th>
                    <th className="text-right font-semibold px-2 py-2.5 whitespace-nowrap">
                      Agua lejía (g)
                    </th>
                    <th className="text-right font-semibold px-2 py-2.5 whitespace-nowrap">
                      Alc. 96% (g)
                    </th>
                    <th className="text-right font-semibold px-2 py-2.5 whitespace-nowrap">
                      Agua agr. (g)
                    </th>
                    <th className="text-right font-semibold px-2 py-2.5 whitespace-nowrap">
                      Masa final (g)
                    </th>
                    <th className="text-center font-semibold px-2 py-2.5">Ctrl</th>
                    <th className="text-left font-semibold px-2.5 py-2.5 min-w-[145px]">
                      Observaciones
                    </th>
                    <th className="w-7 no-print" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE6F3]">
                  {computedTrials.map((t) => (
                    <tr key={t.id} className="hover:bg-[#F3F7FC]">
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          value={t.code}
                          onChange={(e) => updateTrial(t.id, { code: e.target.value })}
                          className="w-11 font-mono font-bold text-[#092A58] bg-transparent focus:outline-none"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          value={t.roundVariable}
                          onChange={(e) =>
                            updateTrial(t.id, { roundVariable: e.target.value })
                          }
                          className="w-full text-[#1D4ED8] bg-transparent focus:outline-none"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <select
                          value={t.oilId}
                          onChange={(e) => updateTrial(t.id, { oilId: e.target.value })}
                          className="w-full text-[#1D4ED8] bg-transparent focus:outline-none"
                        >
                          {workbook.oils.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="50"
                          value={t.superfatPct}
                          onChange={(e) =>
                            updateTrial(t.id, { superfatPct: Number(e.target.value) })
                          }
                          className="w-12 text-right font-mono tabular-nums text-[#1D4ED8] bg-transparent focus:outline-none"
                        />
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        <input
                          type="number"
                          step="1"
                          min="0"
                          max="200"
                          value={t.ethanolPct}
                          onChange={(e) =>
                            updateTrial(t.id, { ethanolPct: Number(e.target.value) })
                          }
                          className="w-12 text-right font-mono tabular-nums text-[#1D4ED8] bg-transparent focus:outline-none"
                        />
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        <input
                          type="number"
                          step="1"
                          min="1"
                          max="80"
                          value={t.finalConcPct}
                          onChange={(e) =>
                            updateTrial(t.id, { finalConcPct: Number(e.target.value) })
                          }
                          className="w-12 text-right font-mono tabular-nums text-[#1D4ED8] bg-transparent focus:outline-none"
                        />
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono tabular-nums text-[#092A58]">
                        {fmtNum(t.oilG, 0)}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono tabular-nums font-semibold text-[#092A58]">
                        {fmtNum(t.kohCommercialG, 1)}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono tabular-nums text-[#092A58]">
                        {fmtNum(t.waterLyeG, 0)}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono tabular-nums text-[#092A58]">
                        {t.ethanol96G > 0 ? fmtNum(t.ethanol96G, 0) : '-'}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono tabular-nums font-semibold text-[#092A58]">
                        {fmtNum(t.waterToAddG, 0)}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono tabular-nums font-bold text-[#092A58]">
                        {fmtNum(t.finalMassG, 0)}
                      </td>
                      <td
                        className={`px-2 py-1.5 text-center font-semibold ${
                          t.controlOk ? 'text-[#15803D]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {t.controlOk ? 'OK' : 'REV'}
                      </td>
                      <td className="px-2 py-1.5 bg-[#FEF9C3]">
                        <input
                          type="text"
                          value={t.observations}
                          onChange={(e) =>
                            updateTrial(t.id, { observations: e.target.value })
                          }
                          className="w-full text-[#1D4ED8] bg-transparent focus:outline-none"
                        />
                      </td>
                      <td className="px-1 py-1.5 text-center no-print">
                        <button
                          type="button"
                          onClick={() => removeTrial(t.id)}
                          className="p-0.5 text-[#8FA3BC] hover:text-[#B91C1C]"
                          aria-label={`Eliminar ${t.code}`}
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

          <div className="bg-white border border-[#DCE6F3] rounded-lg p-4 text-[11px] text-[#1E3A5F] italic space-y-1">
            <div className="font-bold not-italic text-[#092A58]">Notas</div>
            <p>Cada ensayo usa un solo aceite. Si cambias otra variable además de la de la ronda, no sabrás cuál causó el resultado.</p>
            <p>Agua a agregar = agua total para llegar a la concentración elegida, menos el agua de la lejía y la impureza del KOH. Se añade por etapas, pesando.</p>
            <p>Antes de juzgar si saponificó, retira el alcohol: con alcohol dentro el aceite sin reaccionar también se ve transparente.</p>
          </div>
        </div>
      )}

      {/* ================================================================
          TAB 3: MEDICIONES (Captura 3)
         ================================================================ */}
      {activeTab === 'mediciones' && (
        <div className="biorg-enter bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
          <div className="overflow-x-auto">
            <table className="w-full text-[11px]">
              <thead className="bg-[#092A58] text-white">
                <tr>
                  <th className="text-left font-semibold px-2.5 py-2.5 w-14 sticky left-0 bg-[#092A58]">
                    Ensayo
                  </th>
                  <th className="text-left font-semibold px-2 py-2.5 min-w-[78px]">pH (1:10)</th>
                  <th className="text-left font-semibold px-2 py-2.5 min-w-[84px]">Álcali libre</th>
                  <th className="text-left font-semibold px-2 py-2.5 min-w-[88px]">Viscosidad (cP)</th>
                  <th className="text-left font-semibold px-2 py-2.5 min-w-[96px]">Aspecto</th>
                  <th className="text-left font-semibold px-2 py-2.5 min-w-[100px]">Agua dura</th>
                  <th className="text-left font-semibold px-2 py-2.5 min-w-[80px]">Espuma (mm)</th>
                  <th className="text-left font-semibold px-2 py-2.5 min-w-[80px]">Lavado (1–5)</th>
                  <th className="text-left font-semibold px-2 py-2.5 min-w-[84px]">Estab. 5 °C</th>
                  <th className="text-left font-semibold px-2 py-2.5 min-w-[86px]">Estab. 40 °C</th>
                  <th className="text-left font-semibold px-2 py-2.5 min-w-[84px]">Dosis (mL)</th>
                  <th className="text-left font-semibold px-2 py-2.5 min-w-[90px]">Costo lavada ($)</th>
                  <th className="text-left font-semibold px-2 py-2.5 min-w-[96px]">Cumple</th>
                  <th className="text-left font-semibold px-2.5 py-2.5 min-w-[155px]">Decisión / notas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE6F3]">
                {syncedMeasurements.map((m) => (
                  <tr key={m.trialId}>
                    <td className="px-2.5 py-2 font-mono font-bold text-[#092A58] bg-white sticky left-0 border-r border-[#DCE6F3]">
                      {m.code}
                    </td>
                    {(
                      [
                        ['ph', m.ph],
                        ['freeAlkali', m.freeAlkali],
                        ['viscosityCp', m.viscosityCp],
                        ['appearance', m.appearance],
                        ['hardWater', m.hardWater],
                        ['foamMm', m.foamMm],
                        ['washScore', m.washScore],
                        ['stability5C', m.stability5C],
                        ['stability40C', m.stability40C],
                        ['doseMl', m.doseMl],
                        ['costPerWash', m.costPerWash],
                      ] as const
                    ).map(([field, val]) => (
                      <td key={field} className="px-1.5 py-1.5 bg-[#FEF9C3]">
                        <input
                          type="text"
                          value={val}
                          onChange={(e) =>
                            updateMeasurement(m.trialId, { [field]: e.target.value })
                          }
                          className="w-full bg-transparent font-mono text-[#1D4ED8] focus:outline-none"
                        />
                      </td>
                    ))}
                    <td className="px-1.5 py-1.5 bg-[#FEF9C3]">
                      <select
                        value={m.complies}
                        onChange={(e) =>
                          updateMeasurement(m.trialId, {
                            complies: e.target.value as TrialMeasurementRow['complies'],
                          })
                        }
                        className={`w-full font-semibold bg-transparent focus:outline-none ${
                          m.complies === 'Sí'
                            ? 'text-[#15803D]'
                            : m.complies === 'No'
                              ? 'text-[#B91C1C]'
                              : 'text-[#1D4ED8]'
                        }`}
                      >
                        <option value="">—</option>
                        <option value="Sí">Sí</option>
                        <option value="No">No</option>
                        <option value="Parcial">Parcial</option>
                      </select>
                    </td>
                    <td className="px-2 py-1.5 bg-[#FEF9C3]">
                      <input
                        type="text"
                        value={m.decisionNotes}
                        onChange={(e) =>
                          updateMeasurement(m.trialId, { decisionNotes: e.target.value })
                        }
                        className="w-full text-[#1D4ED8] bg-transparent focus:outline-none"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================
          TAB 4: GUÍA DE LAVADO (Captura 4)
         ================================================================ */}
      {activeTab === 'guia' && (
        <div className="space-y-5 biorg-enter">
          <div className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
            <div className="px-5 py-4 border-b border-[#DCE6F3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <input
                type="text"
                value={lab.washingGuide.title}
                onChange={(e) =>
                  updateLab({
                    washingGuide: { ...lab.washingGuide, title: e.target.value },
                  })
                }
                className="flex-1 font-display text-lg font-bold text-[#092A58] bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
              />
              <button
                type="button"
                onClick={addWashRow}
                className="no-print inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#092A58] hover:bg-[#072044] rounded shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar carga
              </button>
            </div>

            <div className="divide-y divide-[#DCE6F3]">
              {lab.washingGuide.rows.map((r) => (
                <div key={r.id} className="p-5 flex items-start justify-between gap-4 hover:bg-[#F3F7FC]">
                  <div className="flex-1 space-y-1.5">
                    <input
                      type="text"
                      value={r.loadTitle}
                      onChange={(e) =>
                        updateWashRow(r.id, { loadTitle: e.target.value })
                      }
                      className="w-full text-sm font-bold text-[#092A58] bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none"
                    />
                    <textarea
                      rows={2}
                      value={r.instruction}
                      onChange={(e) =>
                        updateWashRow(r.id, { instruction: e.target.value })
                      }
                      className="w-full text-sm text-[#092A58] leading-relaxed bg-transparent border-b border-transparent focus:border-[#93C5FD] focus:outline-none resize-y"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeWashRow(r.id)}
                    className="no-print p-1.5 text-[#8FA3BC] hover:text-[#B91C1C] shrink-0"
                    aria-label={`Eliminar ${r.loadTitle}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[#EBF3FE] border border-[#B9D4F5] rounded-lg p-5 space-y-2">
            <div className="flex items-center gap-2 text-[#092A58]">
              <Lightbulb className="w-5 h-5 shrink-0" />
              <input
                type="text"
                value={lab.washingGuide.tipTitle}
                onChange={(e) =>
                  updateLab({
                    washingGuide: { ...lab.washingGuide, tipTitle: e.target.value },
                  })
                }
                className="flex-1 font-display text-base font-bold text-[#092A58] bg-transparent border-b border-transparent focus:border-[#092A58] focus:outline-none"
              />
            </div>
            <textarea
              rows={3}
              value={lab.washingGuide.tipBody}
              onChange={(e) =>
                updateLab({
                  washingGuide: { ...lab.washingGuide, tipBody: e.target.value },
                })
              }
              className="w-full text-sm text-[#092A58] leading-relaxed bg-transparent focus:outline-none resize-y"
            />
          </div>
        </div>
      )}
    </div>
  );
}
