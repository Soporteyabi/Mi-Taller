import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface MasterAdditive {
  id: string;
  name: string;
  pct: number; // percentage e.g. 0.38 means 0.380%
  note: string;
  pending?: boolean;
}

export interface AllowedOil {
  id: string;
  name: string;
  sap: number;
  costPerKg: number;
  note: string;
  pendingCost?: boolean;
}

export interface PackagingItem {
  id: string;
  name: string;
  unit: string;
  planned: number | null;
  actual: number | null;
  unitCost: number | null;
  note: string;
}

export type OrderStatus = 'Abierta' | 'En proceso' | 'Cerrada' | 'Anulada';

export interface ProductionOrderMeta {
  orderNumber: string;
  date: string;
  product: string;
  lotCode: string;
  responsible: string;
  sourceWarehouse: string;
  destWarehouse: string;
  startDate: string;
  endDate: string;
  formulaVersion: string;
  targetLiters: number;
  selectedOilId: string;
  realLiters?: number | null;
  status?: OrderStatus;
  responsibleSignature?: string;
}

export interface MasterFormulaData {
  id: string;
  ownerId?: string;
  title: string;
  baseOilName: string;
  baseOilSap: number;
  baseOilNote: string;
  castorOilName: string;
  castorOilSap: number;
  castorOilPct: number;
  castorOilNote: string;
  baseLiters: number;
  superfatPct: number;
  kohPurityPct: number;
  lyeConcPct: number;
  finalConcPct: number;
  soapDensity: number;
  ethanolPct: number;
  ethanolDensity: number;
  initialDilutionRatio: number;
  additives: MasterAdditive[];
}

export interface PurchaseExtraItem {
  id: string;
  section: 'insumos' | 'empaque';
  name: string;
  unit: string;
  required: number;
  inStock: number | null;
  unitCost: number;
}

export interface PurchaseOrderData {
  poNumber: string;
  date: string;
  supplier: string;
  nitPhone: string;
  requiredDeliveryDate: string;
  paymentTerms: string;
  observations: string;
  insumoStockKg: Record<string, number | null>;
  insumoUnitCostOverride: Record<string, number | null>;
  packagingStock: Record<string, number | null>;
  packagingUnitCostOverride: Record<string, number | null>;
  extraItems: PurchaseExtraItem[];
  rowLotCodes?: Record<string, string>;
  rowSupplierLots?: Record<string, string>;
  rowExpiries?: Record<string, string>;
  rowMaterialIds?: Record<string, string>;
  rowReceivedKeys?: Record<string, string>;
}

export interface ProcessStep {
  id: string;
  num: number;
  step: string;
  time: string;
  tempC: string;
  responsible: string;
  okObs: string;
  done?: boolean;
}

export interface QualityParam {
  id: string;
  num: number;
  parameter: string;
  targetRange: string;
  measuredValue: string;
  responsible: string;
  complies: '' | 'Sí' | 'No' | 'En revisión';
}

export interface ProcessLogData {
  safetyNote: string;
  steps: ProcessStep[];
  qualityParams: QualityParam[];
}

export interface ProductionOrderWorkbook {
  oils: AllowedOil[];
  castorCostPerKg: number;
  meta: ProductionOrderMeta;
  insumoCostsPerKg: Record<string, number>;
  insumoRealG: Record<string, number | null>;
  packaging: PackagingItem[];
  purchaseOrder?: PurchaseOrderData;
  processLog?: ProcessLogData;
  labData?: import('./labGuide').LabGuideData;
}

export const DEFAULT_ALLOWED_OILS: AllowedOil[] = [
  {
    id: 'girasol',
    name: 'Aceite de girasol',
    sap: 0.189,
    costPerKg: 6633.33,
    note: 'Aceite nuevo, insaturado: da un jabón líquido más fluido y claro, pero tiende a oxidarse y a oler a rancio con el tiempo. SAP y costo tomados de tu archivo (SAP de literatura); confirmar con la ficha del proveedor.',
    pendingCost: false,
  },
  {
    id: 'mezcla-soya-palma',
    name: 'Mezcla soya + oleína de palma',
    sap: 0.195,
    costPerKg: 0,
    note: 'Es el aceite de tu lote de prueba. SAP 0,195 = ESTIMADO MÍO (promedio de soya 0,191 y palma 0,199 de tu archivo; no conozco la proporción de la mezcla). La parte de palma sube el riesgo de turbidez o gel en frío. Pide la ficha técnica del aceite.',
    pendingCost: true,
  },
  {
    id: 'palma',
    name: 'Aceite de palma (oleína)',
    sap: 0.189,
    costPerKg: 6500,
    note: 'SAP 0,189 = valor con el que salió bien tu orden N°0002 (530 g de KOH comercial para 2.523 g de aceite); el de literatura para palma es 0,199. Más saturado: riesgo de turbidez o gel en frío; probar a 5 °C (hoja Criterios).',
    pendingCost: false,
  },
  {
    id: 'usado',
    name: 'Aceite usado',
    sap: 0.19,
    costPerKg: 0,
    note: 'SAP 0,190 DEDUCIDO de tu receta anterior (1.306 g de KOH comercial), suponiendo 4.200 g de aceite usado; NO medido. Filtrar bien. Los ácidos grasos libres y el agua del aceite usado consumen KOH y cambian el SAP real: haz un lote de prueba pequeño y mide el pH. Más variación entre lotes; color y olor más fuertes.',
    pendingCost: true,
  },
];

export const DEFAULT_CASTOR_COST_PER_KG = 28125;

export const DEFAULT_INSUMO_COSTS_PER_KG: Record<string, number> = {
  koh: 20000,
  waterLye: 4.85,
  ethanol: 10666.67,
  waterDilution: 4.85,
  waterAdditional: 4.85,
  bicarbonato: 5000,
  sal: 2990,
  fragancia: 72000,
  violeta: 3000,
  azul: 3000,
  edta: 8000,
};

export const DEFAULT_PACKAGING_ITEMS: PackagingItem[] = [
  {
    id: 'envases',
    name: 'Envases',
    unit: 'u',
    planned: 15,
    actual: null,
    unitCost: 800,
    note: '',
  },
  {
    id: 'tapas',
    name: 'Tapas',
    unit: 'u',
    planned: null,
    actual: null,
    unitCost: null,
    note: '',
  },
  {
    id: 'etiquetas',
    name: 'Etiquetas',
    unit: 'u',
    planned: 15,
    actual: null,
    unitCost: 1225,
    note: '',
  },
  {
    id: 'mano-obra',
    name: 'Mano de obra',
    unit: 'horas',
    planned: null,
    actual: null,
    unitCost: null,
    note: '',
  },
  {
    id: 'energia',
    name: 'Energía / gas (CIF)',
    unit: 'global',
    planned: null,
    actual: null,
    unitCost: null,
    note: '',
  },
];

export const DEFAULT_ORDER_META: ProductionOrderMeta = {
  orderNumber: 'N°0005',
  date: '2026-12-26',
  product: 'Jabón líquido potásico (ropa y pisos)',
  lotCode: 'L-2612-05',
  responsible: 'WASHINGTON',
  sourceWarehouse: 'INSUMOS',
  destWarehouse: 'TERMINADO',
  startDate: '',
  endDate: '',
  formulaVersion: 'v8 palma + ricino 5 %',
  targetLiters: 30,
  selectedOilId: 'palma',
  realLiters: null,
  status: 'Abierta',
  responsibleSignature: 'Washington',
};

export const DEFAULT_PURCHASE_ORDER: PurchaseOrderData = {
  poNumber: '',
  date: '2026-11-28',
  supplier: '',
  nitPhone: '',
  requiredDeliveryDate: '',
  paymentTerms: '',
  observations: '',
  insumoStockKg: {},
  insumoUnitCostOverride: {},
  packagingStock: {},
  packagingUnitCostOverride: {},
  extraItems: [],
  rowLotCodes: {},
  rowSupplierLots: {},
  rowExpiries: {},
  rowMaterialIds: {},
  rowReceivedKeys: {},
};

export const DEFAULT_PROCESS_LOG: ProcessLogData = {
  safetyNote:
    'Seguridad: guantes, gafas y delantal resistentes a álcali. KOH siempre sobre el agua, nunca al revés. Ventilar. Tener agua limpia cerca. Alcohol: sin llama ni chispas, al aire libre, extintor a mano; baño maría por debajo de 78 °C.',
  steps: [
    {
      id: 'p1',
      num: 1,
      step: 'Verificar que el aceite base sea el indicado en la OP; filtrar y pesar EN GRAMOS (palma y ricino por separado)',
      time: '',
      tempC: '',
      responsible: '',
      okObs: '',
      done: false,
    },
    {
      id: 'p2',
      num: 2,
      step: 'Pesar KOH (anotar lote y pureza: 98 %) y agua potable',
      time: '',
      tempC: '',
      responsible: '',
      okObs: '',
      done: false,
    },
    {
      id: 'p3',
      num: 3,
      step: 'Medir el alcohol etanol 96 % y mezclarlo con el aceite (palma + ricino) hasta que quede homogéneo. Aparte, preparar la lejía (KOH sobre el agua, agitar) y dejar enfriar',
      time: '',
      tempC: '',
      responsible: '',
      okObs: '',
      done: false,
    },
    {
      id: 'p4',
      num: 4,
      step: 'Agregar la lejía al aceite con alcohol (orden: aceite → alcohol → lejía, nunca la lejía antes del alcohol), agitando',
      time: '',
      tempC: '',
      responsible: '',
      okObs: '',
      done: false,
    },
    {
      id: 'p5',
      num: 5,
      step: 'Saponificar agitando hasta pasta homogénea y translúcida',
      time: '',
      tempC: '',
      responsible: '',
      okObs: '',
      done: false,
    },
    {
      id: 'p6',
      num: 6,
      step: 'Retirar el alcohol por evaporación (sin llama, ventilado) hasta que no huela a alcohol',
      time: '',
      tempC: '',
      responsible: '',
      okObs: '',
      done: false,
    },
    {
      id: 'p7',
      num: 7,
      step: 'Prueba de la cucharadita en agua caliente: sin gotas ni película de aceite = saponificó',
      time: '',
      tempC: '',
      responsible: '',
      okObs: '',
      done: false,
    },
    {
      id: 'p8',
      num: 8,
      step: 'Diluir con el agua inicial y disolver la pasta; ajustar con agua adicional (registrar gramos)',
      time: '',
      tempC: '',
      responsible: '',
      okObs: '',
      done: false,
    },
    {
      id: 'p9',
      num: 9,
      step: 'Reposar 24 horas SIN batir (la base se disuelve sola); registrar la hora de inicio',
      time: '',
      tempC: '',
      responsible: '',
      okObs: '',
      done: false,
    },
    {
      id: 'p10',
      num: 10,
      step: 'Al día siguiente: agregar fragancia y aditivos, primero el colorante matizador y después el color base (registrar gramos). Sal solo si hace falta',
      time: '',
      tempC: '',
      responsible: '',
      okObs: '',
      done: false,
    },
    {
      id: 'p11',
      num: 11,
      step: 'Control de calidad (tabla inferior)',
      time: '',
      tempC: '',
      responsible: '',
      okObs: '',
      done: false,
    },
    {
      id: 'p12',
      num: 12,
      step: 'Envasar bien tapado, etiquetar y registrar lote',
      time: '',
      tempC: '',
      responsible: '',
      okObs: '',
      done: false,
    },
  ],
  qualityParams: [
    {
      id: 'q1',
      num: 1,
      parameter: 'pH (dilución 1:10)',
      targetRange: 'Definir tras 2–3 lotes',
      measuredValue: '',
      responsible: '',
      complies: '',
    },
    {
      id: 'q2',
      num: 2,
      parameter: 'KOH libre / alcalinidad excesiva',
      targetRange: 'Debe ser mínima; definir método',
      measuredValue: '',
      responsible: '',
      complies: '',
    },
    {
      id: 'q3',
      num: 3,
      parameter: 'Aspecto (transparencia, separación)',
      targetRange: 'Homogéneo, sin separación',
      measuredValue: '',
      responsible: '',
      complies: '',
    },
    {
      id: 'q4',
      num: 4,
      parameter: 'Olor',
      targetRange: 'Sin rancidez marcada',
      measuredValue: '',
      responsible: '',
      complies: '',
    },
    {
      id: 'q5',
      num: 5,
      parameter: 'Color',
      targetRange: 'Uniforme entre lotes',
      measuredValue: '',
      responsible: '',
      complies: '',
    },
    {
      id: 'q6',
      num: 6,
      parameter: 'Viscosidad / consistencia',
      targetRange: 'Definir tras 2–3 lotes',
      measuredValue: '',
      responsible: '',
      complies: '',
    },
    {
      id: 'q7',
      num: 7,
      parameter: 'Densidad (g/mL)',
      targetRange: 'Definir; sirve para validar litros',
      measuredValue: '',
      responsible: '',
      complies: '',
    },
  ],
};

export const DEFAULT_WORKBOOK: ProductionOrderWorkbook = {
  oils: DEFAULT_ALLOWED_OILS,
  castorCostPerKg: DEFAULT_CASTOR_COST_PER_KG,
  meta: DEFAULT_ORDER_META,
  insumoCostsPerKg: DEFAULT_INSUMO_COSTS_PER_KG,
  insumoRealG: {},
  packaging: DEFAULT_PACKAGING_ITEMS,
  purchaseOrder: DEFAULT_PURCHASE_ORDER,
  processLog: DEFAULT_PROCESS_LOG,
};

export const DEFAULT_POTASSIUM_SOAP_FORMULA: Omit<MasterFormulaData, 'id' | 'ownerId'> = {
  title: 'Jabón líquido potásico (ropa y pisos)',
  baseOilName: 'Aceite de palma (oleína)',
  baseOilSap: 0.189,
  baseOilNote:
    'SAP 0,189 = valor con el que salió bien tu orden N°0002 (530 g de KOH comercial para 2.523 g de aceite); el de literatura para palma es 0,199. Más saturado: riesgo de turbidez o gel en frío; probar a 5 °C (hoja Criterios).',
  castorOilName: 'Aceite de ricino',
  castorOilSap: 0.18,
  castorOilPct: 5,
  castorOilNote:
    'Se agrega como % del aceite total (hoja Receta, columna F), no como aceite base. SAP 0,180 = valor de literatura. Costo ≈ $13.500 por 500 mL (carrito) con densidad 0,96 kg/L SUPUESTA; actualizar con tu precio por kilo.',
  baseLiters: 30,
  superfatPct: 0,
  kohPurityPct: 98,
  lyeConcPct: 30,
  finalConcPct: 20,
  soapDensity: 1.0,
  ethanolPct: 20,
  ethanolDensity: 0.8,
  initialDilutionRatio: 11 / 6,
  additives: [
    {
      id: 'bicarbonato',
      name: 'Bicarbonato de sodio',
      pct: 0.38,
      note: 'Escribe tu dosis actual. Poco soluble en frío: puede cristalizar o enturbiar. Probar a 5 °C.',
      pending: true,
    },
    {
      id: 'sal',
      name: 'Sal',
      pct: 0.58,
      note: 'Escribe tu dosis actual. Espesa hasta un punto y luego adelgaza o separa. Añadir al final, por etapas, disuelta en agua tibia (el agua de la salmuera cuenta como agua adicional).',
      pending: true,
    },
    {
      id: 'fragancia',
      name: 'Fragancia',
      pct: 0.5,
      note: 'Ejemplo de formato: 0,5 %. Dosificar por peso. Probar compatibilidad con pH alcalino.',
      pending: true,
    },
    {
      id: 'violeta',
      name: 'Colorante matizador (se agrega ANTES VIOLETA)',
      pct: 0.033,
      note: 'Va ANTES del color base. Dosis por definir: empezar MUY bajo y probar en una muestra de 1 kg.',
      pending: true,
    },
    {
      id: 'azul',
      name: 'Color AZUL',
      pct: 0.1,
      note: 'Ejemplo de formato: 0,005 %. Probar que no manche la ropa.',
      pending: true,
    },
    {
      id: 'edta',
      name: 'Conservante (definir) EDTA',
      pct: 0.25,
      note: 'El benzoato de sodio actúa poco a pH 9–10. Definir uno apto para pH alto según su ficha técnica.',
      pending: true,
    },
  ],
};

export interface MasterFormulaCalculation {
  targetLiters: number;
  scaleFactor: number;
  finalBaseMassG: number;
  soapSolidsG: number;
  baseOilPct: number;
  castorOilPct: number;
  totalOilG: number;
  baseOilG: number;
  castorOilG: number;
  kohBaseG: number;
  kohCastorG: number;
  kohPureFullG: number;
  kohPureWithSuperfatG: number;
  kohCommercialG: number;
  waterLyeG: number;
  ethanol96G: number;
  ethanol96ML: number;
  ethanol70ML: number;
  initialDilutionWaterG: number;
  additionalWaterG: number;
  totalWaterG: number;
  estimatedLiters: number;
  additivesComputed: { id: string; name: string; pct: number; grams: number; note: string; pending?: boolean }[];
}

export function calculateMasterFormula(
  formula: Omit<MasterFormulaData, 'id' | 'ownerId'>,
  overrideLiters?: number
): MasterFormulaCalculation {
  const baseL = Math.max(0.05, Number(formula.baseLiters) || 30);
  const targetLiters = Math.max(0.05, Number(overrideLiters ?? baseL) || baseL);
  const scaleFactor = targetLiters / baseL;
  const density = Math.max(0.1, Number(formula.soapDensity) || 1);
  const finalConc = Math.min(0.8, Math.max(0.01, (Number(formula.finalConcPct) || 20) / 100));
  const castorPct = Math.min(0.99, Math.max(0, (Number(formula.castorOilPct) || 0) / 100));
  const baseOilPct = 1 - castorPct;
  const superfat = Math.min(0.5, Math.max(0, (Number(formula.superfatPct) || 0) / 100));
  const kohPurity = Math.min(1, Math.max(0.01, (Number(formula.kohPurityPct) || 98) / 100));
  const lyeConc = Math.min(0.8, Math.max(0.01, (Number(formula.lyeConcPct) || 30) / 100));
  const ethanolPct = Math.max(0, (Number(formula.ethanolPct) || 0) / 100);
  const ethanolDensity = Math.max(0.1, Number(formula.ethanolDensity) || 0.8);
  const dilutionRatio = Math.max(0, Number(formula.initialDilutionRatio) || 0);

  const finalBaseMassG = targetLiters * density * 1000;
  const soapSolidsG = finalBaseMassG * finalConc;

  const weightedSap = baseOilPct * formula.baseOilSap + castorPct * formula.castorOilSap;
  const pastePerGramOil = 1 + weightedSap * (1 - superfat);

  const totalOilG = pastePerGramOil > 0 ? soapSolidsG / pastePerGramOil : 0;
  const baseOilG = totalOilG * baseOilPct;
  const castorOilG = totalOilG * castorPct;

  const kohBaseG = baseOilG * formula.baseOilSap;
  const kohCastorG = castorOilG * formula.castorOilSap;
  const kohPureFullG = kohBaseG + kohCastorG;
  const kohPureWithSuperfatG = kohPureFullG * (1 - superfat);
  const kohCommercialG = kohPureWithSuperfatG / kohPurity;

  const waterLyeG = kohCommercialG * ((1 - lyeConc) / lyeConc);

  const ethanol96G = totalOilG * ethanolPct;
  const ethanol96ML = ethanol96G / ethanolDensity;
  const ethanol70ML = ethanol96ML * (96 / 70);

  const initialDilutionWaterG = totalOilG * dilutionRatio;
  const totalWaterG = finalBaseMassG - totalOilG - kohCommercialG;
  const additionalWaterG = totalWaterG - waterLyeG - initialDilutionWaterG;

  const additivesComputed = formula.additives.map((ad) => ({
    ...ad,
    grams: (finalBaseMassG * Math.max(0, Number(ad.pct) || 0)) / 100,
  }));

  return {
    targetLiters,
    scaleFactor,
    finalBaseMassG,
    soapSolidsG,
    baseOilPct: baseOilPct * 100,
    castorOilPct: castorPct * 100,
    totalOilG,
    baseOilG,
    castorOilG,
    kohBaseG,
    kohCastorG,
    kohPureFullG,
    kohPureWithSuperfatG,
    kohCommercialG,
    waterLyeG,
    ethanol96G,
    ethanol96ML,
    ethanol70ML,
    initialDilutionWaterG,
    additionalWaterG,
    totalWaterG,
    estimatedLiters: finalBaseMassG / (density * 1000),
    additivesComputed,
  };
}

export interface OrderInsumoRow {
  key: string;
  label: string;
  unit: string;
  plannedG: number;
  actualG: number | null;
  costPerKg: number;
  cost: number;
  obs: string;
  linkedFromOils?: boolean;
  editableCost?: boolean;
}

export interface ComputedProductionOrder {
  selectedOil: AllowedOil;
  calc: MasterFormulaCalculation;
  insumos: OrderInsumoRow[];
  totalPlannedG: number;
  totalActualG: number;
  totalInsumosCost: number;
  packagingComputed: (PackagingItem & { cost: number })[];
  totalPackagingCost: number;
  grandTotalCost: number;
  costPerLiter: number;
}

export function computeProductionOrder(
  formula: Omit<MasterFormulaData, 'id' | 'ownerId'>,
  workbook: ProductionOrderWorkbook
): ComputedProductionOrder {
  const selectedOil =
    workbook.oils.find((o) => o.id === workbook.meta.selectedOilId) ||
    workbook.oils[0] ||
    DEFAULT_ALLOWED_OILS[2];

  const effectiveFormula: Omit<MasterFormulaData, 'id' | 'ownerId'> = {
    ...formula,
    baseOilName: selectedOil.name,
    baseOilSap: selectedOil.sap,
    baseOilNote: selectedOil.note,
  };

  const calc = calculateMasterFormula(effectiveFormula, workbook.meta.targetLiters);

  const mkRow = (
    key: string,
    label: string,
    plannedG: number,
    defaultCostPerKg: number,
    obs: string,
    linkedFromOils = false
  ): OrderInsumoRow => {
    const costPerKg = linkedFromOils
      ? defaultCostPerKg
      : Number(workbook.insumoCostsPerKg[key] ?? defaultCostPerKg) || 0;
    const actualRaw = workbook.insumoRealG[key];
    const actualG =
      actualRaw !== null && actualRaw !== undefined && Number.isFinite(actualRaw)
        ? actualRaw
        : null;
    const qtyForCost = actualG !== null ? actualG : plannedG;
    return {
      key,
      label,
      unit: 'g',
      plannedG,
      actualG,
      costPerKg,
      cost: (qtyForCost / 1000) * costPerKg,
      obs,
      linkedFromOils,
      editableCost: !linkedFromOils,
    };
  };

  const insumos: OrderInsumoRow[] = [
    mkRow(
      'baseOil',
      selectedOil.name,
      calc.baseOilG,
      selectedOil.costPerKg,
      'Costo tomado de la hoja Aceites',
      true
    ),
    mkRow(
      'castorOil',
      formula.castorOilName,
      calc.castorOilG,
      workbook.castorCostPerKg,
      'Costo tomado de la hoja Aceites (estimado: $13.500 por 500 mL)',
      true
    ),
    mkRow('koh', 'KOH comercial (potasa cáustica)', calc.kohCommercialG, DEFAULT_INSUMO_COSTS_PER_KG.koh, ''),
    mkRow('waterLye', 'Agua potable (lejía)', calc.waterLyeG, DEFAULT_INSUMO_COSTS_PER_KG.waterLye, ''),
    mkRow('ethanol', 'Alcohol etanol 96 %', calc.ethanol96G, DEFAULT_INSUMO_COSTS_PER_KG.ethanol, 'Se retira antes de diluir.'),
    mkRow('waterDilution', 'Agua de dilución', calc.initialDilutionWaterG, DEFAULT_INSUMO_COSTS_PER_KG.waterDilution, ''),
    mkRow('waterAdditional', 'Agua adicional', calc.additionalWaterG, DEFAULT_INSUMO_COSTS_PER_KG.waterAdditional, ''),
    ...calc.additivesComputed.map((ad) =>
      mkRow(
        ad.id,
        ad.name,
        ad.grams,
        DEFAULT_INSUMO_COSTS_PER_KG[ad.id] ?? 0,
        ad.id === 'violeta' ? 'Va ANTES del color base.' : ''
      )
    ),
  ];

  const totalPlannedG = insumos.reduce((s, r) => s + r.plannedG, 0);
  const totalActualG = insumos.reduce((s, r) => s + (r.actualG ?? 0), 0);
  const totalInsumosCost = insumos.reduce((s, r) => s + r.cost, 0);

  const packagingComputed = workbook.packaging.map((item) => {
    const qty = item.actual !== null && item.actual !== undefined ? item.actual : item.planned ?? 0;
    const uCost = item.unitCost ?? 0;
    return {
      ...item,
      cost: qty * uCost,
    };
  });
  const totalPackagingCost = packagingComputed.reduce((s, p) => s + p.cost, 0);
  const grandTotalCost = totalInsumosCost + totalPackagingCost;
  const costPerLiter = calc.targetLiters > 0 ? grandTotalCost / calc.targetLiters : 0;

  return {
    selectedOil,
    calc,
    insumos,
    totalPlannedG,
    totalActualG,
    totalInsumosCost,
    packagingComputed,
    totalPackagingCost,
    grandTotalCost,
    costPerLiter,
  };
}

export function fmtNum(value: number, decimals = 0): string {
  return new Intl.NumberFormat('es-ES', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number.isFinite(value) ? value : 0);
}

export function fmtMoney(value: number): string {
  return `$${new Intl.NumberFormat('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0)}`;
}

export function fmtMoneyRound(value: number): string {
  return `$${new Intl.NumberFormat('es-ES', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(Number.isFinite(value) ? value : 0))}`;
}

export interface PurchaseOrderRow {
  key: string;
  num: string;
  description: string;
  unit: string;
  required: number;
  inStock: number | null;
  toBuy: number;
  unitCost: number;
  hasCostOverride: boolean;
  subtotal: number;
  isExtra?: boolean;
  extraId?: string;
  lotCode?: string;
  supplierLot?: string;
  expiryDate?: string;
  materialId?: string;
  receivedInfo?: string;
}

export interface ComputedPurchaseOrder {
  insumoRows: PurchaseOrderRow[];
  empaqueRows: PurchaseOrderRow[];
  subtotalInsumos: number;
  subtotalEmpaque: number;
  totalEstimated: number;
}

export function computePurchaseOrder(
  order: ComputedProductionOrder,
  poInput?: PurchaseOrderData
): ComputedPurchaseOrder {
  const po = poInput || DEFAULT_PURCHASE_ORDER;

  const findInsumo = (key: string) => order.insumos.find((r) => r.key === key);
  const waterLye = findInsumo('waterLye');
  const waterDilution = findInsumo('waterDilution');
  const waterAdditional = findInsumo('waterAdditional');
  const combinedWaterG =
    (waterLye?.plannedG ?? 0) +
    (waterDilution?.plannedG ?? 0) +
    (waterAdditional?.plannedG ?? 0);
  const combinedWaterCost =
    waterLye?.costPerKg ?? DEFAULT_INSUMO_COSTS_PER_KG.waterLye;

  const buildInsumoRow = (
    key: string,
    num: string,
    description: string,
    plannedG: number,
    defaultUnitCost: number
  ): PurchaseOrderRow => {
    const required = plannedG / 1000;
    const rawStock = po.insumoStockKg?.[key];
    const inStock =
      rawStock !== null && rawStock !== undefined && Number.isFinite(rawStock)
        ? rawStock
        : null;
    const toBuy = Math.max(0, required - (inStock ?? 0));
    const override = po.insumoUnitCostOverride?.[key];
    const hasCostOverride =
      override !== null && override !== undefined && Number.isFinite(override);
    const unitCost = hasCostOverride ? (override as number) : defaultUnitCost;
    return {
      key,
      num,
      description,
      unit: 'kg',
      required,
      inStock,
      toBuy,
      unitCost,
      hasCostOverride,
      subtotal: toBuy * unitCost,
      lotCode: po.rowLotCodes?.[key] || '',
      supplierLot: po.rowSupplierLots?.[key] || '',
      expiryDate: po.rowExpiries?.[key] || '',
      materialId: po.rowMaterialIds?.[key] || '',
      receivedInfo: po.rowReceivedKeys?.[key] || '',
    };
  };

  const baseOilRow = findInsumo('baseOil');
  const castorRow = findInsumo('castorOil');
  const kohRow = findInsumo('koh');
  const ethanolRow = findInsumo('ethanol');
  const standardKeys = new Set([
    'baseOil',
    'castorOil',
    'koh',
    'ethanol',
    'waterLye',
    'waterDilution',
    'waterAdditional',
  ]);
  const additiveRows = order.insumos.filter((r) => !standardKeys.has(r.key));

  const insumoRows: PurchaseOrderRow[] = [
    buildInsumoRow(
      'baseOil',
      '1',
      baseOilRow?.label || order.selectedOil.name,
      baseOilRow?.plannedG ?? 0,
      baseOilRow?.costPerKg ?? 0
    ),
    buildInsumoRow(
      'castorOil',
      '',
      castorRow?.label || 'Aceite de ricino',
      castorRow?.plannedG ?? 0,
      castorRow?.costPerKg ?? 0
    ),
    buildInsumoRow(
      'koh',
      '2',
      kohRow?.label || 'KOH comercial (potasa cáustica)',
      kohRow?.plannedG ?? 0,
      kohRow?.costPerKg ?? 0
    ),
    buildInsumoRow(
      'ethanol',
      '3',
      ethanolRow?.label || 'Alcohol etanol 96 %',
      ethanolRow?.plannedG ?? 0,
      ethanolRow?.costPerKg ?? 0
    ),
    buildInsumoRow(
      'waterCombined',
      '4',
      'Agua potable (lejía, dilución y adicional)',
      combinedWaterG,
      combinedWaterCost
    ),
    ...additiveRows.map((ad, idx) =>
      buildInsumoRow(ad.key, String(idx + 5), ad.label, ad.plannedG, ad.costPerKg)
    ),
  ];

  // Add user-defined extra insumo items
  let extraInsumoNum = additiveRows.length + 5;
  for (const extra of po.extraItems || []) {
    if (extra.section !== 'insumos') continue;
    const toBuy = Math.max(0, extra.required - (extra.inStock ?? 0));
    insumoRows.push({
      key: `extra-${extra.id}`,
      num: String(extraInsumoNum++),
      description: extra.name,
      unit: extra.unit || 'kg',
      required: extra.required,
      inStock: extra.inStock,
      toBuy,
      unitCost: extra.unitCost,
      hasCostOverride: false,
      subtotal: toBuy * extra.unitCost,
      isExtra: true,
      extraId: extra.id,
      lotCode: po.rowLotCodes?.[`extra-${extra.id}`] || '',
      supplierLot: po.rowSupplierLots?.[`extra-${extra.id}`] || '',
      expiryDate: po.rowExpiries?.[`extra-${extra.id}`] || '',
      materialId: po.rowMaterialIds?.[`extra-${extra.id}`] || '',
      receivedInfo: po.rowReceivedKeys?.[`extra-${extra.id}`] || '',
    });
  }

  // Empaque items only (Envases, Tapas, Etiquetas — excluding MO and CIF)
  const packagingOnly = order.packagingComputed.filter(
    (p) => p.id !== 'mano-obra' && p.id !== 'energia'
  );
  const empaqueRows: PurchaseOrderRow[] = packagingOnly.map((p, idx) => {
    const required = p.planned ?? 0;
    const rawStock = po.packagingStock?.[p.id];
    const inStock =
      rawStock !== null && rawStock !== undefined && Number.isFinite(rawStock)
        ? rawStock
        : null;
    const toBuy = Math.max(0, required - (inStock ?? 0));
    const override = po.packagingUnitCostOverride?.[p.id];
    const hasCostOverride =
      override !== null && override !== undefined && Number.isFinite(override);
    const unitCost = hasCostOverride ? (override as number) : p.unitCost ?? 0;
    return {
      key: p.id,
      num: String(idx + 1),
      description: p.name,
      unit: p.unit,
      required,
      inStock,
      toBuy,
      unitCost,
      hasCostOverride,
      subtotal: toBuy * unitCost,
      lotCode: po.rowLotCodes?.[p.id] || '',
      supplierLot: po.rowSupplierLots?.[p.id] || '',
      expiryDate: po.rowExpiries?.[p.id] || '',
      materialId: po.rowMaterialIds?.[p.id] || '',
      receivedInfo: po.rowReceivedKeys?.[p.id] || '',
    };
  });

  let extraEmpNum = empaqueRows.length + 1;
  for (const extra of po.extraItems || []) {
    if (extra.section !== 'empaque') continue;
    const toBuy = Math.max(0, extra.required - (extra.inStock ?? 0));
    empaqueRows.push({
      key: `extra-${extra.id}`,
      num: String(extraEmpNum++),
      description: extra.name,
      unit: extra.unit || 'u',
      required: extra.required,
      inStock: extra.inStock,
      toBuy,
      unitCost: extra.unitCost,
      hasCostOverride: false,
      subtotal: toBuy * extra.unitCost,
      isExtra: true,
      extraId: extra.id,
      lotCode: po.rowLotCodes?.[`extra-${extra.id}`] || '',
      supplierLot: po.rowSupplierLots?.[`extra-${extra.id}`] || '',
      expiryDate: po.rowExpiries?.[`extra-${extra.id}`] || '',
      materialId: po.rowMaterialIds?.[`extra-${extra.id}`] || '',
      receivedInfo: po.rowReceivedKeys?.[`extra-${extra.id}`] || '',
    });
  }

  const subtotalInsumos = insumoRows.reduce((s, r) => s + r.subtotal, 0);
  const subtotalEmpaque = empaqueRows.reduce((s, r) => s + r.subtotal, 0);

  return {
    insumoRows,
    empaqueRows,
    subtotalInsumos,
    subtotalEmpaque,
    totalEstimated: subtotalInsumos + subtotalEmpaque,
  };
}

export function exportFullWorkbookExcel(
  formula: Omit<MasterFormulaData, 'id' | 'ownerId'>,
  workbook: ProductionOrderWorkbook,
  order: ComputedProductionOrder,
  workshopName: string
): void {
  const wb = XLSX.utils.book_new();
  const { meta } = workbook;

  // Sheet 1: Orden de producción
  const orderRows: (string | number)[][] = [
    [`Orden de producción – ${meta.product}`],
    ['N° de orden', meta.orderNumber, 'Aceite base', order.selectedOil.name, 'Bodega origen', meta.sourceWarehouse],
    ['Fecha', meta.date, 'Litros a producir', meta.targetLiters, 'Bodega destino', meta.destWarehouse],
    ['Producto', meta.product, 'Fecha de inicio', meta.startDate, 'Taller', workshopName],
    ['Lote', meta.lotCode, 'Fecha de fin', meta.endDate, 'Versión fórmula', meta.formulaVersion],
    ['Responsable', meta.responsible, 'Factor de escala', Number(order.calc.scaleFactor.toFixed(3)), '', ''],
    [],
    ['Insumo', 'Unidad', 'Planificado', 'Real', 'Costo unit. ($/kg)', 'Costo ($)', 'Observaciones'],
    ...order.insumos.map((r) => [
      r.label,
      r.unit,
      Math.round(r.plannedG),
      r.actualG !== null ? Math.round(r.actualG) : '',
      Number(r.costPerKg.toFixed(2)),
      Number(r.cost.toFixed(2)),
      r.obs,
    ]),
    ['Total insumos', '', Math.round(order.totalPlannedG), order.totalActualG > 0 ? Math.round(order.totalActualG) : '', '', Number(order.totalInsumosCost.toFixed(2)), ''],
    [],
    ['Empaque, mano de obra y CIF', 'Unidad', 'Planificado', 'Real', 'Costo unit. ($/u)', 'Costo ($)', 'Observaciones'],
    ...order.packagingComputed.map((p) => [
      p.name,
      p.unit,
      p.planned ?? '',
      p.actual ?? '',
      p.unitCost ?? '',
      Number(p.cost.toFixed(2)),
      p.note,
    ]),
    ['Total empaque, MO y CIF', '', '', '', '', Number(order.totalPackagingCost.toFixed(2)), ''],
    [],
    ['COSTO TOTAL DE LA ORDEN', '', '', '', '', Number(order.grandTotalCost.toFixed(2)), ''],
    ['COSTO POR LITRO', '', '', '', '', Number(order.costPerLiter.toFixed(2)), `${meta.targetLiters} L`],
    [],
    ['Cierre de la OP'],
    ['Producción estimada (L)', Number(order.calc.targetLiters.toFixed(1))],
    ['Producción real (L)', meta.realLiters !== null && meta.realLiters !== undefined ? Number(meta.realLiters.toFixed(2)) : ''],
    [
      'Rendimiento real vs. estimado',
      meta.realLiters !== null && meta.realLiters !== undefined && meta.realLiters > 0 && order.calc.targetLiters > 0
        ? `${fmtNum((meta.realLiters / order.calc.targetLiters) * 100, 1)}%`
        : '',
    ],
    [
      'Merma (L)',
      meta.realLiters !== null && meta.realLiters !== undefined
        ? Number((order.calc.targetLiters - meta.realLiters).toFixed(2))
        : '',
    ],
    ['Costo total del lote ($)', Math.round(order.grandTotalCost)],
    [
      'Costo por litro ($/L)',
      Math.round(
        meta.realLiters !== null && meta.realLiters !== undefined && meta.realLiters > 0
          ? order.grandTotalCost / meta.realLiters
          : order.costPerLiter
      ),
      'Usa la producción real si está cargada; si no, la estimada (el costo sería subestimado).',
    ],
    ['Estado', meta.status || 'Abierta'],
    ['Firma del responsable', meta.responsibleSignature ?? 'Washington'],
  ];
  const wsOrder = XLSX.utils.aoa_to_sheet(orderRows);
  wsOrder['!cols'] = [{ wch: 36 }, { wch: 16 }, { wch: 14 }, { wch: 12 }, { wch: 18 }, { wch: 16 }, { wch: 42 }];
  XLSX.utils.book_append_sheet(wb, wsOrder, 'Orden de Producción');

  // Sheet 2: Aceites permitidos
  const oilRows: (string | number)[][] = [
    ['Aceites permitidos – UNO solo por lote'],
    ['Aceite permitido', 'Índice SAP KOH (g KOH / g aceite)', 'Costo ($/kg)', 'Notas'],
    ...workbook.oils.map((o) => [o.name, o.sap, o.costPerKg, o.note]),
    [formula.castorOilName, formula.castorOilSap, workbook.castorCostPerKg, formula.castorOilNote],
    [],
    ['RESTRICCIÓN: un solo aceite BASE por lote, sin coco. El ricino se agrega aparte como % en la hoja Receta.'],
  ];
  const wsOils = XLSX.utils.aoa_to_sheet(oilRows);
  wsOils['!cols'] = [{ wch: 30 }, { wch: 24 }, { wch: 16 }, { wch: 64 }];
  XLSX.utils.book_append_sheet(wb, wsOils, 'Aceites');

  // Sheet 3: Fórmula maestra
  const c = order.calc;
  const fRows: (string | number)[][] = [
    [`Fórmula maestra – ${formula.title} – lote ${fmtNum(c.targetLiters, 1)} L`],
    ['Aceite / grasa', 'Cantidad (g)', 'SAP KOH', 'KOH puro (g)', '%'],
    [order.selectedOil.name, Math.round(c.baseOilG), order.selectedOil.sap, Number(c.kohBaseG.toFixed(1)), `${fmtNum(c.baseOilPct, 0)}%`],
    [formula.castorOilName, Math.round(c.castorOilG), formula.castorOilSap, Number(c.kohCastorG.toFixed(1)), `${fmtNum(c.castorOilPct, 0)}%`],
    ['Total aceites', Math.round(c.totalOilG), '', Number(c.kohPureFullG.toFixed(1)), '100%'],
    [],
    ['Parámetro', 'Valor'],
    ['Litros base (L)', formula.baseLiters],
    ['Superfat (%)', formula.superfatPct],
    ['Pureza KOH (%)', formula.kohPurityPct],
    ['Concentración lejía (%)', formula.lyeConcPct],
    ['Concentración final (%)', formula.finalConcPct],
    ['Densidad jabón (kg/L)', formula.soapDensity],
    ['Etanol 96% (% aceite)', formula.ethanolPct],
    ['Densidad etanol (kg/L)', formula.ethanolDensity],
    ['Agua inicial dilución (g/g)', Number(formula.initialDilutionRatio.toFixed(2))],
    [],
    ['Cálculo del lote', 'Valor', 'Unidad'],
    ['KOH comercial a pesar', Math.round(c.kohCommercialG), 'g'],
    ['Agua potable lejía', Math.round(c.waterLyeG), 'g'],
    ['Alcohol etanol 96%', Math.round(c.ethanol96G), 'g'],
    ['Alcohol etanol 96%', Math.round(c.ethanol96ML), 'mL'],
    ['Si usas alcohol 70% (aprox.)', Math.round(c.ethanol70ML), 'mL'],
    ['Agua inicial dilución', Math.round(c.initialDilutionWaterG), 'g'],
    ['Agua adicional', Math.round(c.additionalWaterG), 'g'],
    ['Masa final base', Math.round(c.finalBaseMassG), 'g'],
  ];
  const wsFormula = XLSX.utils.aoa_to_sheet(fRows);
  wsFormula['!cols'] = [{ wch: 36 }, { wch: 18 }, { wch: 14 }, { wch: 14 }, { wch: 10 }];
  XLSX.utils.book_append_sheet(wb, wsFormula, 'Fórmula Maestra');

  // Sheet 4: Orden de compra
  const po = workbook.purchaseOrder || DEFAULT_PURCHASE_ORDER;
  const computedPo = computePurchaseOrder(order, po);
  const poRows: (string | number)[][] = [
    ['ORDEN DE COMPRA'],
    [`${meta.product} · insumos y empaque de la orden de producción`],
    ['N° orden de compra', po.poNumber, 'Fecha', po.date],
    ['Proveedor', po.supplier, 'NIT / Teléfono', po.nitPhone],
    ['Fecha requerida entrega', po.requiredDeliveryDate, 'Condiciones de pago', po.paymentTerms],
    ['Orden de producción', meta.orderNumber, 'Lote', meta.lotCode],
    ['Litros a producir', `${fmtNum(meta.targetLiters, 1)} L`, 'Aceite base', order.selectedOil.name],
    [],
    ['1. INSUMOS'],
    ['#', 'Descripción', 'Unid.', 'Requerido', 'En existencia', 'A comprar', 'Costo unit. ($/kg)', 'Subtotal ($)'],
    ...computedPo.insumoRows.map((r) => [
      r.num,
      r.description,
      r.unit,
      Number(r.required.toFixed(3)),
      r.inStock !== null ? Number(r.inStock.toFixed(3)) : '',
      Number(r.toBuy.toFixed(3)),
      Number(r.unitCost.toFixed(2)),
      Math.round(r.subtotal),
    ]),
    ['', '', '', '', '', '', 'Subtotal insumos', Math.round(computedPo.subtotalInsumos)],
    [],
    ['2. EMPAQUE'],
    ['#', 'Descripción', 'Unid.', 'Requerido', 'En existencia', 'A comprar', 'Costo unit. ($/u)', 'Subtotal ($)'],
    ...computedPo.empaqueRows.map((r) => [
      r.num,
      r.description,
      r.unit,
      Number(r.required.toFixed(2)),
      r.inStock !== null ? Number(r.inStock.toFixed(2)) : '',
      Number(r.toBuy.toFixed(2)),
      Number(r.unitCost.toFixed(2)),
      Math.round(r.subtotal),
    ]),
    ['', '', '', '', '', '', 'Subtotal empaque', Math.round(computedPo.subtotalEmpaque)],
    [],
    ['TOTAL ESTIMADO DE LA COMPRA', '', '', '', '', '', '', Math.round(computedPo.totalEstimated)],
    [],
    ['Observaciones', po.observations],
  ];
  const wsPo = XLSX.utils.aoa_to_sheet(poRows);
  wsPo['!cols'] = [{ wch: 6 }, { wch: 42 }, { wch: 8 }, { wch: 12 }, { wch: 14 }, { wch: 12 }, { wch: 18 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, wsPo, 'Orden de Compra');

  // Sheet 5: Proceso y control de calidad
  const pl = workbook.processLog || DEFAULT_PROCESS_LOG;
  const plRows: (string | number)[][] = [
    ['Proceso y control de calidad'],
    [pl.safetyNote],
    ['Orden de producción', meta.orderNumber, 'Lote', meta.lotCode, 'Litros', `${fmtNum(meta.targetLiters, 1)} L`],
    [],
    ['N.º', 'Paso', 'Hora', 'Temperatura (°C)', 'Responsable', 'OK / Observaciones'],
    ...pl.steps.map((s) => [s.num, s.step, s.time, s.tempC, s.responsible, s.okObs]),
    [],
    ['N.º', 'Parámetro de calidad', 'Rango objetivo', 'Valor medido', 'Responsable', 'Cumple (Sí/No)'],
    ...pl.qualityParams.map((q) => [q.num, q.parameter, q.targetRange, q.measuredValue, q.responsible, q.complies]),
  ];
  const wsPl = XLSX.utils.aoa_to_sheet(plRows);
  wsPl['!cols'] = [{ wch: 6 }, { wch: 58 }, { wch: 16 }, { wch: 18 }, { wch: 18 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, wsPl, 'Proceso y Calidad');

  XLSX.writeFile(wb, `Orden_${meta.orderNumber.replace(/[^A-Za-z0-9\-]/g, '')}_${fmtNum(meta.targetLiters, 0)}L.xlsx`);
}

export function exportPurchaseOrderExcel(
  workbook: ProductionOrderWorkbook,
  order: ComputedProductionOrder,
  computedPo: ComputedPurchaseOrder,
  workshopName: string
): void {
  const wb = XLSX.utils.book_new();
  const { meta } = workbook;
  const po = workbook.purchaseOrder || DEFAULT_PURCHASE_ORDER;
  const rows: (string | number)[][] = [
    ['ORDEN DE COMPRA'],
    [`${meta.product} · ${workshopName}`],
    ['N° orden de compra', po.poNumber, 'Fecha', po.date],
    ['Proveedor', po.supplier, 'NIT / Teléfono', po.nitPhone],
    ['Fecha requerida entrega', po.requiredDeliveryDate, 'Condiciones de pago', po.paymentTerms],
    ['Orden de producción', meta.orderNumber, 'Lote', meta.lotCode],
    ['Litros a producir', `${fmtNum(meta.targetLiters, 1)} L`, 'Aceite base', order.selectedOil.name],
    [],
    ['1. INSUMOS'],
    ['#', 'Descripción', 'Unid.', 'Requerido', 'En existencia', 'A comprar', 'Lote int.', 'Lote prov.', 'Vence', 'Costo unit. ($/kg)', 'Subtotal ($)'],
    ...computedPo.insumoRows.map((r) => [
      r.num,
      r.description,
      r.unit,
      Number(r.required.toFixed(3)),
      r.inStock !== null ? Number(r.inStock.toFixed(3)) : '',
      Number(r.toBuy.toFixed(3)),
      r.lotCode || '',
      r.supplierLot || '',
      r.expiryDate || '',
      Number(r.unitCost.toFixed(2)),
      Math.round(r.subtotal),
    ]),
    ['', '', '', '', '', '', '', '', '', 'Subtotal insumos', Math.round(computedPo.subtotalInsumos)],
    [],
    ['2. EMPAQUE'],
    ['#', 'Descripción', 'Unid.', 'Requerido', 'En existencia', 'A comprar', 'Lote int.', 'Lote prov.', 'Vence', 'Costo unit. ($/u)', 'Subtotal ($)'],
    ...computedPo.empaqueRows.map((r) => [
      r.num,
      r.description,
      r.unit,
      Number(r.required.toFixed(2)),
      r.inStock !== null ? Number(r.inStock.toFixed(2)) : '',
      Number(r.toBuy.toFixed(2)),
      r.lotCode || '',
      r.supplierLot || '',
      r.expiryDate || '',
      Number(r.unitCost.toFixed(2)),
      Math.round(r.subtotal),
    ]),
    ['', '', '', '', '', '', '', '', '', 'Subtotal empaque', Math.round(computedPo.subtotalEmpaque)],
    [],
    ['TOTAL ESTIMADO DE LA COMPRA', '', '', '', '', '', '', '', '', '', Math.round(computedPo.totalEstimated)],
    [],
    ['Observaciones', po.observations],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 6 }, { wch: 38 }, { wch: 8 }, { wch: 11 }, { wch: 13 }, { wch: 11 }, { wch: 14 }, { wch: 14 }, { wch: 12 }, { wch: 16 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Orden de Compra');
  const tag = (po.poNumber || meta.orderNumber).replace(/[^A-Za-z0-9\-]/g, '');
  XLSX.writeFile(wb, `Orden_Compra_${tag}_${fmtNum(meta.targetLiters, 0)}L.xlsx`);
}

export function exportPurchaseOrderPdf(
  workbook: ProductionOrderWorkbook,
  order: ComputedProductionOrder,
  computedPo: ComputedPurchaseOrder,
  workshopName: string
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const { meta } = workbook;
  const po = workbook.purchaseOrder || DEFAULT_PURCHASE_ORDER;

  doc.setFillColor(15, 76, 92);
  doc.rect(0, 0, 210, 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('ORDEN DE COMPRA', 14, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`${meta.product} · ${workshopName}`, 14, 17);

  autoTable(doc, {
    startY: 26,
    body: [
      ['N° Orden compra', po.poNumber || '—', 'Fecha', po.date || '—'],
      ['Proveedor', po.supplier || '—', 'NIT / Teléfono', po.nitPhone || '—'],
      ['Fecha entrega req.', po.requiredDeliveryDate || '—', 'Cond. de pago', po.paymentTerms || '—'],
      ['Orden producción', meta.orderNumber, 'Lote', meta.lotCode],
      ['Litros a producir', `${fmtNum(meta.targetLiters, 1)} L`, 'Aceite base', order.selectedOil.name],
    ],
    theme: 'grid',
    styles: { fontSize: 8.2, cellPadding: 2 },
    columnStyles: {
      0: { fillColor: [230, 240, 242], fontStyle: 'bold', cellWidth: 34 },
      2: { fillColor: [230, 240, 242], fontStyle: 'bold', cellWidth: 32 },
    },
    margin: { left: 14, right: 14 },
  });

  let y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 60) + 5;

  autoTable(doc, {
    startY: y,
    head: [['#', '1. INSUMOS', 'Unid.', 'Req.', 'Exist.', 'Compra', 'Lote int. / prov.', '$/kg', 'Subtotal']],
    body: computedPo.insumoRows.map((r) => [
      r.num,
      r.description,
      r.unit,
      fmtNum(r.required, 3),
      r.inStock !== null ? fmtNum(r.inStock, 3) : '',
      fmtNum(r.toBuy, 3),
      [r.lotCode, r.supplierLot, r.expiryDate ? `V:${r.expiryDate}` : ''].filter(Boolean).join(' · ') || '—',
      fmtMoney(r.unitCost),
      fmtMoneyRound(r.subtotal),
    ]),
    foot: [['', '', '', '', '', '', '', 'Subtotal insumos', fmtMoneyRound(computedPo.subtotalInsumos)]],
    theme: 'grid',
    headStyles: { fillColor: [9, 42, 88], fontSize: 7.4 },
    bodyStyles: { fontSize: 7.2 },
    footStyles: { fillColor: [235, 243, 254], textColor: [9, 42, 88], fontStyle: 'bold', fontSize: 7.6 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 7 },
      2: { halign: 'center', cellWidth: 10 },
      3: { halign: 'right', cellWidth: 13 },
      4: { halign: 'right', cellWidth: 12 },
      5: { halign: 'right', cellWidth: 13 },
      6: { cellWidth: 28 },
      7: { halign: 'right', cellWidth: 18 },
      8: { halign: 'right', cellWidth: 19 },
    },
    margin: { left: 14, right: 14 },
  });

  y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 60) + 5;

  autoTable(doc, {
    startY: y,
    head: [['#', '2. EMPAQUE', 'Unid.', 'Req.', 'Exist.', 'Compra', 'Lote int. / prov.', '$/u', 'Subtotal']],
    body: computedPo.empaqueRows.map((r) => [
      r.num,
      r.description,
      r.unit,
      fmtNum(r.required, 0),
      r.inStock !== null ? fmtNum(r.inStock, 0) : '',
      fmtNum(r.toBuy, 0),
      [r.lotCode, r.supplierLot, r.expiryDate ? `V:${r.expiryDate}` : ''].filter(Boolean).join(' · ') || '—',
      r.unitCost > 0 ? fmtMoney(r.unitCost) : '—',
      r.subtotal > 0 ? fmtMoneyRound(r.subtotal) : '—',
    ]),
    foot: [['', '', '', '', '', '', '', 'Subtotal empaque', fmtMoneyRound(computedPo.subtotalEmpaque)]],
    theme: 'grid',
    headStyles: { fillColor: [9, 42, 88], fontSize: 7.4 },
    bodyStyles: { fontSize: 7.2 },
    footStyles: { fillColor: [235, 243, 254], textColor: [9, 42, 88], fontStyle: 'bold', fontSize: 7.6 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 7 },
      2: { halign: 'center', cellWidth: 10 },
      3: { halign: 'right', cellWidth: 13 },
      4: { halign: 'right', cellWidth: 12 },
      5: { halign: 'right', cellWidth: 13 },
      6: { cellWidth: 28 },
      7: { halign: 'right', cellWidth: 18 },
      8: { halign: 'right', cellWidth: 19 },
    },
    margin: { left: 14, right: 14 },
  });

  y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 35) + 5;

  autoTable(doc, {
    startY: y,
    body: [['TOTAL ESTIMADO DE LA COMPRA', fmtMoneyRound(computedPo.totalEstimated)]],
    theme: 'plain',
    styles: { fillColor: [15, 76, 92], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 10.5, cellPadding: 3 },
    columnStyles: { 1: { halign: 'right', cellWidth: 42 } },
    margin: { left: 14, right: 14 },
  });

  y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 12) + 5;
  doc.setFontSize(8.2);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(17, 24, 39);
  doc.text('Observaciones:', 14, y);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(55, 65, 81);
  doc.text(po.observations || '—', 14, y + 5, { maxWidth: 182 });

  const tag = (po.poNumber || meta.orderNumber).replace(/[^A-Za-z0-9\-]/g, '');
  doc.save(`Orden_Compra_${tag}_${fmtNum(meta.targetLiters, 0)}L.pdf`);
}

export function exportFullOrderPdf(
  workbook: ProductionOrderWorkbook,
  order: ComputedProductionOrder,
  workshopName: string
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const { meta } = workbook;

  doc.setFillColor(15, 76, 92);
  doc.rect(0, 0, 210, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(`Orden de producción – ${meta.product}`, 14, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `${meta.orderNumber}  ·  Lote: ${meta.lotCode}  ·  ${fmtNum(meta.targetLiters, 1)} L  ·  ${workshopName}`,
    14,
    18
  );
  doc.setFontSize(8.5);
  doc.text(
    `Aceite base: ${order.selectedOil.name}  ·  Factor escala: ${fmtNum(order.calc.scaleFactor, 3)}  ·  Resp.: ${meta.responsible}`,
    14,
    23
  );

  autoTable(doc, {
    startY: 32,
    head: [['[ ]', 'Insumo', 'Un.', 'Planif.', 'Real', '$/kg', 'Costo ($)']],
    body: order.insumos.map((r) => [
      '[ ]',
      r.label,
      r.unit,
      fmtNum(r.plannedG, 0),
      r.actualG !== null ? fmtNum(r.actualG, 0) : '',
      fmtMoney(r.costPerKg),
      fmtMoney(r.cost),
    ]),
    foot: [['', 'Total insumos', '', fmtNum(order.totalPlannedG, 0), order.totalActualG > 0 ? fmtNum(order.totalActualG, 0) : '-', '', fmtMoney(order.totalInsumosCost)]],
    theme: 'grid',
    headStyles: { fillColor: [15, 76, 92], fontSize: 8 },
    bodyStyles: { fontSize: 7.8 },
    footStyles: { fillColor: [230, 240, 242], textColor: [17, 24, 39], fontStyle: 'bold', fontSize: 8 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      2: { halign: 'center', cellWidth: 10 },
      3: { halign: 'right', cellWidth: 18 },
      4: { halign: 'right', cellWidth: 16 },
      5: { halign: 'right', cellWidth: 22 },
      6: { halign: 'right', cellWidth: 24 },
    },
    margin: { left: 14, right: 14 },
  });

  let y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120) + 6;

  autoTable(doc, {
    startY: y,
    head: [['Empaque, mano de obra y CIF', 'Un.', 'Planif.', 'Real', 'Costo unit.', 'Costo ($)']],
    body: order.packagingComputed.map((p) => [
      p.name,
      p.unit,
      p.planned !== null ? fmtNum(p.planned, 1) : '',
      p.actual !== null ? fmtNum(p.actual, 1) : '',
      p.unitCost !== null ? fmtMoney(p.unitCost) : '',
      fmtMoney(p.cost),
    ]),
    foot: [['Total empaque, MO y CIF', '', '', '', '', fmtMoney(order.totalPackagingCost)]],
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], fontSize: 8 },
    bodyStyles: { fontSize: 8 },
    footStyles: { fillColor: [230, 240, 242], textColor: [17, 24, 39], fontStyle: 'bold', fontSize: 8 },
    columnStyles: {
      1: { halign: 'center', cellWidth: 14 },
      2: { halign: 'right', cellWidth: 18 },
      3: { halign: 'right', cellWidth: 18 },
      4: { halign: 'right', cellWidth: 24 },
      5: { halign: 'right', cellWidth: 26 },
    },
    margin: { left: 14, right: 14 },
  });

  y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 40) + 6;

  const hasReal = meta.realLiters !== null && meta.realLiters !== undefined && meta.realLiters > 0;
  const effectiveCostPerL = hasReal
    ? order.grandTotalCost / (meta.realLiters as number)
    : order.costPerLiter;
  const yieldPct = hasReal && order.calc.targetLiters > 0
    ? `${fmtNum(((meta.realLiters as number) / order.calc.targetLiters) * 100, 1)}%`
    : '—';
  const merma = meta.realLiters !== null && meta.realLiters !== undefined
    ? `${fmtNum(order.calc.targetLiters - meta.realLiters, 1)} L`
    : '—';

  autoTable(doc, {
    startY: y,
    head: [['Cierre de la OP', 'Valor', 'Notas']],
    body: [
      ['Producción estimada (L)', fmtNum(order.calc.targetLiters, 1), 'Vinculada a Litros a producir'],
      ['Producción real (L)', meta.realLiters !== null && meta.realLiters !== undefined ? fmtNum(meta.realLiters, 1) : '—', ''],
      ['Rendimiento real vs. estimado', yieldPct, ''],
      ['Merma (L)', merma, ''],
      ['Costo total del lote ($)', fmtMoneyRound(order.grandTotalCost), 'Insumos + empaque, MO y CIF'],
      ['Costo por litro ($/L)', fmtMoneyRound(effectiveCostPerL), 'Usa la producción real si está cargada; si no, la estimada (el costo sería subestimado).'],
      ['Estado', meta.status || 'Abierta', ''],
      ['Firma del responsable', meta.responsibleSignature ?? 'Washington', ''],
    ],
    theme: 'grid',
    headStyles: { fillColor: [15, 76, 92], fontSize: 8.5 },
    bodyStyles: { fontSize: 8.2 },
    columnStyles: {
      0: { cellWidth: 58, fontStyle: 'bold' },
      1: { halign: 'right', cellWidth: 34, fontStyle: 'bold' },
      2: { fontStyle: 'italic', textColor: [75, 85, 99] },
    },
    margin: { left: 14, right: 14 },
  });

  doc.setFontSize(7.5);
  doc.setTextColor(107, 114, 128);
  doc.text(
    `Versión: ${meta.formulaVersion} · Bodega origen: ${meta.sourceWarehouse} · Bodega destino: ${meta.destWarehouse} · Receta informativa (sin descuento de stock).`,
    14,
    doc.internal.pageSize.getHeight() - 9
  );

  doc.save(`Orden_${meta.orderNumber.replace(/[^A-Za-z0-9\-]/g, '')}_${fmtNum(meta.targetLiters, 0)}L.pdf`);
}

export function exportProcessExcel(
  workbook: ProductionOrderWorkbook,
  processLog: ProcessLogData,
  workshopName: string
): void {
  const wb = XLSX.utils.book_new();
  const { meta } = workbook;
  const rows: (string | number)[][] = [
    ['Proceso y control de calidad'],
    [`${meta.product} · ${workshopName}`],
    [processLog.safetyNote],
    ['Orden de producción', meta.orderNumber, 'Lote', meta.lotCode, 'Litros', `${fmtNum(meta.targetLiters, 1)} L`],
    [],
    ['N.º', 'Paso', 'Hora', 'Temperatura (°C)', 'Responsable', 'OK / Observaciones', 'Hecho'],
    ...processLog.steps.map((s) => [s.num, s.step, s.time, s.tempC, s.responsible, s.okObs, s.done ? 'Sí' : 'No']),
    [],
    ['N.º', 'Parámetro de calidad', 'Rango objetivo', 'Valor medido', 'Responsable', 'Cumple (Sí/No)'],
    ...processLog.qualityParams.map((q) => [q.num, q.parameter, q.targetRange, q.measuredValue, q.responsible, q.complies]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 6 }, { wch: 58 }, { wch: 14 }, { wch: 18 }, { wch: 18 }, { wch: 24 }, { wch: 8 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Proceso y Calidad');
  const tag = meta.orderNumber.replace(/[^A-Za-z0-9\-]/g, '');
  XLSX.writeFile(wb, `Proceso_Calidad_${tag}_${fmtNum(meta.targetLiters, 0)}L.xlsx`);
}

export function exportProcessPdf(
  workbook: ProductionOrderWorkbook,
  processLog: ProcessLogData,
  workshopName: string
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const { meta } = workbook;

  doc.setFillColor(15, 76, 92);
  doc.rect(0, 0, 210, 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('Proceso y control de calidad', 14, 10);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.text(
    `${meta.product} · OP: ${meta.orderNumber} · Lote: ${meta.lotCode} · ${fmtNum(meta.targetLiters, 1)} L · ${workshopName}`,
    14,
    17
  );

  doc.setFontSize(7.5);
  doc.setTextColor(153, 27, 27);
  doc.setFont('helvetica', 'bold');
  doc.text(processLog.safetyNote, 14, 27, { maxWidth: 182 });

  autoTable(doc, {
    startY: 36,
    head: [['N.º', 'Paso', 'Hora', 'Temp. (°C)', 'Resp.', 'OK / Observaciones']],
    body: processLog.steps.map((s) => [
      String(s.num),
      s.step,
      s.time,
      s.tempC,
      s.responsible,
      s.okObs || (s.done ? 'OK' : ''),
    ]),
    theme: 'grid',
    headStyles: { fillColor: [15, 76, 92], fontSize: 7.5 },
    bodyStyles: { fontSize: 7.2, cellPadding: 1.8 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8 },
      1: { cellWidth: 80 },
      2: { halign: 'center', cellWidth: 15 },
      3: { halign: 'center', cellWidth: 18 },
      4: { cellWidth: 23 },
      5: { cellWidth: 38 },
    },
    margin: { left: 14, right: 14 },
  });

  const y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150) + 6;

  autoTable(doc, {
    startY: y,
    head: [['N.º', 'Parámetro de calidad', 'Rango objetivo', 'Valor medido', 'Resp.', 'Cumple']],
    body: processLog.qualityParams.map((q) => [
      String(q.num),
      q.parameter,
      q.targetRange,
      q.measuredValue,
      q.responsible,
      q.complies,
    ]),
    theme: 'grid',
    headStyles: { fillColor: [15, 76, 92], fontSize: 7.5 },
    bodyStyles: { fontSize: 7.4, cellPadding: 1.8 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8 },
      1: { cellWidth: 46 },
      2: { cellWidth: 44 },
      3: { cellWidth: 28 },
      4: { cellWidth: 30 },
      5: { halign: 'center', cellWidth: 26 },
    },
    margin: { left: 14, right: 14 },
  });

  const tag = meta.orderNumber.replace(/[^A-Za-z0-9\-]/g, '');
  doc.save(`Proceso_Calidad_${tag}_${fmtNum(meta.targetLiters, 0)}L.pdf`);
}

// Keep compatibility wrapper names
export const exportMasterFormulaExcel = (
  formula: Omit<MasterFormulaData, 'id' | 'ownerId'>,
  calc: MasterFormulaCalculation,
  workshopName: string
) => {
  const wb = {
    ...DEFAULT_WORKBOOK,
    meta: { ...DEFAULT_WORKBOOK.meta, targetLiters: calc.targetLiters },
  };
  const order = computeProductionOrder(formula, wb);
  exportFullWorkbookExcel(formula, wb, order, workshopName);
};

export const exportMasterFormulaPdf = (
  formula: Omit<MasterFormulaData, 'id' | 'ownerId'>,
  calc: MasterFormulaCalculation,
  workshopName: string
) => {
  const wb = {
    ...DEFAULT_WORKBOOK,
    meta: { ...DEFAULT_WORKBOOK.meta, targetLiters: calc.targetLiters },
  };
  const order = computeProductionOrder(formula, wb);
  exportFullOrderPdf(wb, order, workshopName);
};
