import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { fmtNum, type AllowedOil } from './masterFormula';

export interface AcceptanceCriterion {
  id: string;
  criterion: string;
  minMax: string;
  method: string;
  howToMeasure: string;
  notes: string;
  isExample?: boolean;
}

export interface TrialPlanRow {
  id: string;
  code: string;
  roundVariable: string;
  oilId: string;
  superfatPct: number;
  ethanolPct: number;
  finalConcPct: number;
  observations: string;
}

export interface TrialMeasurementRow {
  trialId: string;
  code: string;
  ph: string;
  freeAlkali: string;
  viscosityCp: string;
  appearance: string;
  hardWater: string;
  foamMm: string;
  washScore: string;
  stability5C: string;
  stability40C: string;
  doseMl: string;
  costPerWash: string;
  complies: '' | 'Sí' | 'No' | 'Parcial';
  decisionNotes: string;
}

export interface WashDoseRow {
  id: string;
  loadTitle: string;
  instruction: string;
}

export interface WashingGuideData {
  title: string;
  rows: WashDoseRow[];
  tipTitle: string;
  tipBody: string;
}

export interface LabGuideData {
  criteria: AcceptanceCriterion[];
  trialOilMassG: number;
  trials: TrialPlanRow[];
  measurements: TrialMeasurementRow[];
  washingGuide: WashingGuideData;
}

export const DEFAULT_LAB_GUIDE: LabGuideData = {
  criteria: [
    {
      id: 'c-ej',
      criterion: 'EJEMPLO – pH (dilución 1:10)',
      minMax: '9,0 – 10,5',
      method: 'Medidor de pH calibrado',
      howToMeasure: 'Diluir 1 parte de jabón en 9 de agua destilada, 25 °C',
      notes: 'Valor de ejemplo; tu criterio real puede ser otro.',
      isExample: true,
    },
    {
      id: 'c1',
      criterion: 'pH (dilución 1:10)',
      minMax: '',
      method: 'Medidor de pH calibrado',
      howToMeasure: '1:10 en agua destilada, 25 °C',
      notes: '',
    },
    {
      id: 'c2',
      criterion: 'Álcali libre (KOH)',
      minMax: '',
      method: 'Titulación con ácido',
      howToMeasure: 'Procedimiento del laboratorio',
      notes: '',
    },
    {
      id: 'c3',
      criterion: 'Viscosidad',
      minMax: '',
      method: 'Viscosímetro',
      howToMeasure: 'Misma temperatura y husillo en todos los ensayos',
      notes: '',
    },
    {
      id: 'c4',
      criterion: 'Estabilidad a 5 °C (4 semanas)',
      minMax: '',
      method: 'Observación',
      howToMeasure: 'Sin turbidez, separación ni cristales',
      notes: '',
    },
    {
      id: 'c5',
      criterion: 'Estabilidad a 40 °C (4 semanas)',
      minMax: '',
      method: 'Observación',
      howToMeasure: 'Sin separación, cambio de olor ni de color',
      notes: '',
    },
    {
      id: 'c6',
      criterion: 'Tolerancia a agua dura',
      minMax: '',
      method: 'Prueba con agua de dureza conocida',
      howToMeasure: 'Misma dosis y agua en todos; anotar precipitado',
      notes: '',
    },
    {
      id: 'c7',
      criterion: 'Poder limpiador vs. referencia',
      minMax: '',
      method: 'Prueba de lavado estándar',
      howToMeasure: 'Misma suciedad, tela, dosis, tiempo y temperatura',
      notes: '',
    },
    {
      id: 'c8',
      criterion: 'Costo máximo por lavada ($)',
      minMax: '',
      method: 'Cálculo',
      howToMeasure: 'Dosis necesaria × costo por litro',
      notes: '',
    },
  ],
  trialOilMassG: 600,
  trials: [
    { id: 't1', code: 'E1', roundVariable: '1 · Tipo de aceite', oilId: 'girasol', superfatPct: 3, ethanolPct: 20, finalConcPct: 20, observations: '' },
    { id: 't2', code: 'E2', roundVariable: '1 · Tipo de aceite', oilId: 'mezcla-soya-palma', superfatPct: 3, ethanolPct: 20, finalConcPct: 20, observations: '' },
    { id: 't3', code: 'E3', roundVariable: '1 · Tipo de aceite', oilId: 'usado', superfatPct: 3, ethanolPct: 20, finalConcPct: 20, observations: '' },
    { id: 't4', code: 'E4', roundVariable: '2 · Alcohol', oilId: 'girasol', superfatPct: 3, ethanolPct: 0, finalConcPct: 20, observations: '' },
    { id: 't5', code: 'E5', roundVariable: '2 · Alcohol', oilId: 'girasol', superfatPct: 3, ethanolPct: 30, finalConcPct: 20, observations: '' },
    { id: 't6', code: 'E6', roundVariable: '3 · Exceso de aceite', oilId: 'girasol', superfatPct: 1, ethanolPct: 20, finalConcPct: 20, observations: '' },
    { id: 't7', code: 'E7', roundVariable: '3 · Exceso de aceite', oilId: 'girasol', superfatPct: 5, ethanolPct: 20, finalConcPct: 20, observations: '' },
    { id: 't8', code: 'E8', roundVariable: '4 · Concentración final', oilId: 'girasol', superfatPct: 3, ethanolPct: 20, finalConcPct: 15, observations: '' },
    { id: 't9', code: 'E9', roundVariable: '4 · Concentración final', oilId: 'girasol', superfatPct: 3, ethanolPct: 20, finalConcPct: 25, observations: '' },
  ],
  measurements: [
    'E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8', 'E9',
  ].map((code, i) => ({
    trialId: `t${i + 1}`,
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
  })),
  washingGuide: {
    title: 'Guía de Dosificación para la Lavadora (Para tus 4 Litros)',
    rows: [
      {
        id: 'w1',
        loadTitle: 'Carga Pequeña o Ropa Poco Sucía (Hasta 5 kg)',
        instruction:
          'Usa 1 tapa (50 mL). Es suficiente para limpiar la ropa de diario, sábanas o prendas de oficina.',
      },
      {
        id: 'w2',
        loadTitle: 'Carga Mediana o Suciedad Normal (De 5 kg a 9 kg)',
        instruction:
          'Usa 1 tazón o 1 tazón y medio (75 mL a 100 mL, lo que equivale a 1 tapa y media o 2 tapas de las pequeñas). Es la medida ideal para la lavada fuerte de la semana.',
      },
      {
        id: 'w3',
        loadTitle: 'Carga Grande o Ropa Muy Sucía (Más de 10 kg / Edredones)',
        instruction:
          'Usa 2 tapas completas (100 mL a 120 mL). Al ser un jabón potásico puro con aceite usado de soya y palma, tiene un poder desengrasante natural muy alto que removerá el sucio pesado sin dañar los tejidos.',
      },
    ],
    tipTitle: 'Un consejo para lavadoras modernas (Carga Frontal o de Alta Eficiencia - HE)',
    tipBody:
      'Si tu lavadora es de las modernas que ahorran mucha agua (las que tienen la puerta por el frente), este jabón es una maravilla porque no genera espuma descontrolada gracias al alcohol al 96 %. En ese tipo de lavadoras, reduce la dosis a media tapa menos de lo recomendado arriba para evitar que trabaje forzada. Usa la carga media como referencia.',
  },
};

export interface ComputedTrialRow extends TrialPlanRow {
  oilName: string;
  oilSap: number;
  oilG: number;
  kohCommercialG: number;
  waterLyeG: number;
  ethanol96G: number;
  waterToAddG: number;
  finalMassG: number;
  controlOk: boolean;
}

export function computeTrialRow(
  trial: TrialPlanRow,
  oilMassG: number,
  oils: AllowedOil[],
  kohPurityPct = 98,
  lyeConcPct = 30
): ComputedTrialRow {
  const oil = oils.find((o) => o.id === trial.oilId) || oils[0];
  const m = Math.max(1, Number(oilMassG) || 600);
  const sap = oil?.sap || 0.189;
  const superfat = Math.min(0.5, Math.max(0, (Number(trial.superfatPct) || 0) / 100));
  const purity = Math.min(1, Math.max(0.01, (Number(kohPurityPct) || 98) / 100));
  const lyeConc = Math.min(0.8, Math.max(0.01, (Number(lyeConcPct) || 30) / 100));
  const ethanolPct = Math.max(0, (Number(trial.ethanolPct) || 0) / 100);
  const finalConc = Math.min(0.8, Math.max(0.01, (Number(trial.finalConcPct) || 20) / 100));

  const kohPureG = m * sap * (1 - superfat);
  const kohCommercialG = kohPureG / purity;
  const waterLyeG = kohCommercialG * ((1 - lyeConc) / lyeConc);
  const ethanol96G = m * ethanolPct;
  const solidsG = m + kohPureG;
  const finalMassG = solidsG / finalConc;
  const waterToAddG = finalMassG - m - kohCommercialG - waterLyeG;

  return {
    ...trial,
    oilName: oil?.name || 'Aceite base',
    oilSap: sap,
    oilG: m,
    kohCommercialG,
    waterLyeG,
    ethanol96G,
    waterToAddG,
    finalMassG,
    controlOk: waterToAddG >= 0 && finalMassG > 0,
  };
}

export function exportLabGuideExcel(
  lab: LabGuideData,
  computedTrials: ComputedTrialRow[],
  workshopName: string
): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Criterios
  const wsCrit = XLSX.utils.aoa_to_sheet([
    [`Criterios de aceptación – ${workshopName}`],
    ['Criterio', 'Mínimo / máximo aceptable', 'Método de medición', 'Cómo se mide', 'Notas'],
    ...lab.criteria.map((c) => [c.criterion, c.minMax, c.method, c.howToMeasure, c.notes]),
  ]);
  wsCrit['!cols'] = [{ wch: 30 }, { wch: 24 }, { wch: 28 }, { wch: 44 }, { wch: 34 }];
  XLSX.utils.book_append_sheet(wb, wsCrit, 'Criterios');

  // Sheet 2: Ensayos
  const wsEns = XLSX.utils.aoa_to_sheet([
    ['Plan de ensayos – cambia UNA variable por ronda'],
    ['Masa de aceite por ensayo (g)', lab.trialOilMassG],
    [],
    ['Ensayo', 'Ronda / variable', 'Aceite', 'Exceso (%)', 'Alcohol 96% (%)', 'Conc. final (%)', 'Aceite (g)', 'KOH com. (g)', 'Agua lejía (g)', 'Alcohol 96% (g)', 'Agua a agregar (g)', 'Masa final (g)', 'Control', 'Observaciones'],
    ...computedTrials.map((t) => [
      t.code, t.roundVariable, t.oilName, t.superfatPct, t.ethanolPct, t.finalConcPct,
      Math.round(t.oilG), Number(t.kohCommercialG.toFixed(1)), Math.round(t.waterLyeG),
      Math.round(t.ethanol96G), Math.round(t.waterToAddG), Math.round(t.finalMassG),
      t.controlOk ? 'OK' : 'REV', t.observations,
    ]),
  ]);
  wsEns['!cols'] = [{ wch: 8 }, { wch: 22 }, { wch: 26 }, { wch: 11 }, { wch: 14 }, { wch: 13 }, { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 13 }, { wch: 16 }, { wch: 13 }, { wch: 8 }, { wch: 26 }];
  XLSX.utils.book_append_sheet(wb, wsEns, 'Ensayos');

  // Sheet 3: Mediciones
  const wsMed = XLSX.utils.aoa_to_sheet([
    ['Mediciones por ensayo'],
    ['Ensayo', 'pH (1:10)', 'Álcali libre', 'Viscosidad (cP)', 'Aspecto', 'Agua dura', 'Espuma (mm)', 'Lavado (1-5)', 'Estab. 5 °C', 'Estab. 40 °C', 'Dosis (mL)', 'Costo lavada ($)', 'Cumple', 'Decisión / notas'],
    ...lab.measurements.map((m) => [
      m.code, m.ph, m.freeAlkali, m.viscosityCp, m.appearance, m.hardWater, m.foamMm,
      m.washScore, m.stability5C, m.stability40C, m.doseMl, m.costPerWash, m.complies, m.decisionNotes,
    ]),
  ]);
  XLSX.utils.book_append_sheet(wb, wsMed, 'Mediciones');

  // Sheet 4: Guía de lavado
  const wsWash = XLSX.utils.aoa_to_sheet([
    [lab.washingGuide.title],
    [],
    ['Carga / suciedad', 'Instrucción de dosificación'],
    ...lab.washingGuide.rows.map((r) => [r.loadTitle, r.instruction]),
    [],
    [lab.washingGuide.tipTitle],
    [lab.washingGuide.tipBody],
  ]);
  wsWash['!cols'] = [{ wch: 44 }, { wch: 80 }];
  XLSX.utils.book_append_sheet(wb, wsWash, 'Guía de Lavado');

  XLSX.writeFile(wb, `Laboratorio_Guia_${workshopName.replace(/[^A-Za-z0-9\-]/g, '_')}.xlsx`);
}

export function exportLabSectionPdf(
  section: 'criterios' | 'ensayos' | 'mediciones' | 'guia',
  lab: LabGuideData,
  computedTrials: ComputedTrialRow[],
  workshopName: string
): void {
  const isLandscape = section === 'ensayos' || section === 'mediciones';
  const doc = new jsPDF({
    orientation: isLandscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  const pageW = doc.internal.pageSize.getWidth();

  doc.setFillColor(15, 76, 92);
  doc.rect(0, 0, pageW, 20, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);

  if (section === 'criterios') {
    doc.text('Criterios de aceptación', 14, 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(workshopName, 14, 16);
    autoTable(doc, {
      startY: 25,
      head: [['Criterio', 'Mín. / máx.', 'Método', 'Cómo se mide', 'Notas']],
      body: lab.criteria.map((c) => [c.criterion, c.minMax, c.method, c.howToMeasure, c.notes]),
      theme: 'grid',
      headStyles: { fillColor: [15, 76, 92], fontSize: 8 },
      bodyStyles: { fontSize: 7.8 },
      margin: { left: 14, right: 14 },
    });
    doc.save('Criterios_Aceptacion.pdf');
  } else if (section === 'ensayos') {
    doc.text('Plan de ensayos – cambia UNA variable por ronda', 14, 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(`Masa de aceite por ensayo: ${fmtNum(lab.trialOilMassG, 0)} g · ${workshopName}`, 14, 16);
    autoTable(doc, {
      startY: 25,
      head: [['Ens.', 'Ronda / variable', 'Aceite', 'Exc.', 'Alc.', 'Conc.', 'Aceite g', 'KOH g', 'Agua lejía', 'Alc. g', 'Agua agr.', 'Masa final', 'Ctrl', 'Obs.']],
      body: computedTrials.map((t) => [
        t.code, t.roundVariable, t.oilName, `${t.superfatPct}%`, `${t.ethanolPct}%`, `${t.finalConcPct}%`,
        fmtNum(t.oilG, 0), fmtNum(t.kohCommercialG, 1), fmtNum(t.waterLyeG, 0),
        t.ethanol96G > 0 ? fmtNum(t.ethanol96G, 0) : '-', fmtNum(t.waterToAddG, 0),
        fmtNum(t.finalMassG, 0), t.controlOk ? 'OK' : 'REV', t.observations,
      ]),
      theme: 'grid',
      headStyles: { fillColor: [15, 76, 92], fontSize: 7 },
      bodyStyles: { fontSize: 6.9 },
      margin: { left: 10, right: 10 },
    });
    doc.save('Plan_Ensayos.pdf');
  } else if (section === 'mediciones') {
    doc.text('Mediciones por ensayo', 14, 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(workshopName, 14, 16);
    autoTable(doc, {
      startY: 25,
      head: [['Ens.', 'pH', 'Álc. libre', 'Visc.', 'Aspecto', 'Ag. dura', 'Esp.', 'Lav.', '5 °C', '40 °C', 'Dosis', '$/lav.', 'Cumple', 'Notas']],
      body: lab.measurements.map((m) => [
        m.code, m.ph, m.freeAlkali, m.viscosityCp, m.appearance, m.hardWater,
        m.foamMm, m.washScore, m.stability5C, m.stability40C, m.doseMl, m.costPerWash,
        m.complies, m.decisionNotes,
      ]),
      theme: 'grid',
      headStyles: { fillColor: [15, 76, 92], fontSize: 7 },
      bodyStyles: { fontSize: 7 },
      margin: { left: 10, right: 10 },
    });
    doc.save('Mediciones_Ensayos.pdf');
  } else {
    doc.text(lab.washingGuide.title, 14, 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(workshopName, 14, 16);
    autoTable(doc, {
      startY: 26,
      head: [['Tipo de carga / suciedad', 'Dosis recomendada']],
      body: lab.washingGuide.rows.map((r) => [r.loadTitle, r.instruction]),
      theme: 'grid',
      headStyles: { fillColor: [15, 76, 92], fontSize: 9.5 },
      bodyStyles: { fontSize: 9.5, cellPadding: 4 },
      columnStyles: { 0: { fontStyle: 'bold', cellWidth: 65 } },
      margin: { left: 14, right: 14 },
    });
    const y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 100) + 10;
    doc.setFillColor(230, 240, 242);
    doc.rect(14, y, pageW - 28, 34, 'F');
    doc.setTextColor(15, 76, 92);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text(lab.washingGuide.tipTitle, 18, y + 8);
    doc.setTextColor(17, 24, 39);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    doc.text(lab.washingGuide.tipBody, 18, y + 16, { maxWidth: pageW - 36 });
    doc.save('Guia_Lavadora.pdf');
  }
}
