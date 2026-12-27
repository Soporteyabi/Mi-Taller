import type { CurrencyCode, MaterialCategory, UnitType } from '../types/workshop';

// Mirrored verbatim from firebase-blueprint.json
export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
export const CODE_PATTERN = /^[A-Za-z0-9_\-]+$/;
export const BARCODE_PATTERN = /^[A-Za-z0-9_\-]*$/;

export const LIMITS = {
  nameMax: 120,
  codeMax: 40,
  barcodeMax: 64,
  categoryMax: 60,
  supplierMax: 100,
  locationMax: 60,
  notesMax: 400,
  instructionsMax: 2000,
  referenceMax: 120,
  workshopNameMax: 100,
  ingredientsMax: 40,
  numericMax: 100000000,
} as const;

export function sanitizeCode(value: string, maxLen: number = LIMITS.codeMax): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/[^A-Za-z0-9_\-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, maxLen);
}

export function sanitizeBarcode(value: string): string {
  return value
    .trim()
    .replace(/[^A-Za-z0-9_\-]/g, '')
    .slice(0, LIMITS.barcodeMax);
}

export function clampText(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function roundNum(value: number, decimals = 3): number {
  const factor = Math.pow(10, decimals);
  return Math.round((Number.isFinite(value) ? value : 0) * factor) / factor;
}

export function safeNonNegative(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.min(roundNum(value), LIMITS.numericMax);
}

export function validateMaterialInput(input: {
  name: string;
  sku: string;
  barcode: string;
  category: MaterialCategory;
  unit: UnitType;
  stock: number;
  minStock: number;
  unitCost: number;
  supplier: string;
  location: string;
  notes: string;
}): { ok: true; data: typeof input } | { ok: false; error: string } {
  const name = clampText(input.name, LIMITS.nameMax);
  const sku = sanitizeCode(input.sku, LIMITS.codeMax);
  const barcode = sanitizeBarcode(input.barcode);
  const supplier = clampText(input.supplier, LIMITS.supplierMax);
  const location = clampText(input.location, LIMITS.locationMax);
  const notes = clampText(input.notes, LIMITS.notesMax);

  if (!name) return { ok: false, error: 'El nombre del material es obligatorio.' };
  if (!sku || !CODE_PATTERN.test(sku)) {
    return { ok: false, error: 'El SKU debe contener solo letras, números, guiones o guiones bajos.' };
  }
  if (!BARCODE_PATTERN.test(barcode)) {
    return { ok: false, error: 'El código de barras contiene caracteres no válidos.' };
  }
  if (!Number.isFinite(input.stock) || input.stock < 0) {
    return { ok: false, error: 'El stock inicial no puede ser negativo.' };
  }
  if (!Number.isFinite(input.minStock) || input.minStock < 0) {
    return { ok: false, error: 'El stock mínimo no puede ser negativo.' };
  }
  if (!Number.isFinite(input.unitCost) || input.unitCost < 0) {
    return { ok: false, error: 'El costo unitario no puede ser negativo.' };
  }

  return {
    ok: true,
    data: {
      ...input,
      name,
      sku,
      barcode,
      supplier,
      location,
      notes,
      stock: safeNonNegative(input.stock),
      minStock: safeNonNegative(input.minStock),
      unitCost: safeNonNegative(input.unitCost),
    },
  };
}

export function validateRecipeInput(input: {
  name: string;
  code: string;
  category: string;
  yieldQty: number;
  yieldUnit: UnitType;
  outputMaterialId: string;
  estimatedLaborCost: number;
  instructions: string;
  ingredients: { materialId: string; materialName: string; quantity: number; unit: UnitType }[];
  active: boolean;
}): { ok: true; data: typeof input } | { ok: false; error: string } {
  const name = clampText(input.name, LIMITS.nameMax);
  const code = sanitizeCode(input.code, LIMITS.codeMax);
  const category = clampText(input.category, LIMITS.categoryMax) || 'Producción';
  const instructions = clampText(input.instructions, LIMITS.instructionsMax);
  const outputMaterialId = input.outputMaterialId.trim();

  if (!name) return { ok: false, error: 'El nombre de la fórmula es obligatorio.' };
  if (!code || !CODE_PATTERN.test(code)) {
    return { ok: false, error: 'El código debe contener solo letras, números o guiones.' };
  }
  if (!Number.isFinite(input.yieldQty) || input.yieldQty <= 0) {
    return { ok: false, error: 'El rendimiento debe ser mayor a cero.' };
  }
  if (outputMaterialId && !ID_PATTERN.test(outputMaterialId)) {
    return { ok: false, error: 'El producto terminado seleccionado no es válido.' };
  }
  if (input.ingredients.length === 0) {
    return { ok: false, error: 'Agrega al menos un ingrediente a la fórmula.' };
  }
  if (input.ingredients.length > LIMITS.ingredientsMax) {
    return { ok: false, error: `Máximo ${LIMITS.ingredientsMax} ingredientes por fórmula.` };
  }
  for (const ing of input.ingredients) {
    if (!ing.materialId || !Number.isFinite(ing.quantity) || ing.quantity <= 0) {
      return { ok: false, error: 'Todos los ingredientes deben tener material y cantidad mayor a cero.' };
    }
  }

  return {
    ok: true,
    data: {
      ...input,
      name,
      code,
      category,
      instructions,
      outputMaterialId,
      yieldQty: Math.max(0.001, safeNonNegative(input.yieldQty)),
      estimatedLaborCost: safeNonNegative(input.estimatedLaborCost),
      ingredients: input.ingredients.map((ing) => ({
        materialId: ing.materialId,
        materialName: clampText(ing.materialName, LIMITS.nameMax),
        quantity: Math.max(0.001, safeNonNegative(ing.quantity)),
        unit: ing.unit,
      })),
    },
  };
}

export function formatCurrency(amount: number, currency: CurrencyCode = 'MXN'): string {
  try {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number.isFinite(amount) ? amount : 0);
  } catch {
    return `$${(Number.isFinite(amount) ? amount : 0).toFixed(2)}`;
  }
}

export function formatNumber(value: number, maxDecimals = 2): string {
  return new Intl.NumberFormat('es-MX', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatDateTime(ts?: { toDate?: () => Date } | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Ahora';
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(ts.toDate());
}

export function formatShortDate(ts?: { toDate?: () => Date } | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Hoy';
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: 'short',
  }).format(ts.toDate());
}

export function generateBatchCode(): string {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `LT-${y}${m}${d}-${rand}`;
}

export function generateDocId(prefix: string): string {
  const safePrefix = sanitizeCode(prefix, 8).toLowerCase() || 'doc';
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${safePrefix}-${ts}-${rand}`;
}

export function getStockStatus(stock: number, minStock: number): 'agotado' | 'bajo' | 'optimo' {
  if (stock <= 0) return 'agotado';
  if (stock <= minStock) return 'bajo';
  return 'optimo';
}

export function calcRecipeCost(
  ingredients: { materialId: string; quantity: number }[],
  materialsMap: Map<string, { unitCost: number }>,
  laborCost: number,
  yieldQty: number
): { materialsCost: number; totalCost: number; costPerUnit: number } {
  const materialsCost = ingredients.reduce((sum, ing) => {
    const mat = materialsMap.get(ing.materialId);
    return sum + (mat ? mat.unitCost * ing.quantity : 0);
  }, 0);
  const totalCost = materialsCost + (Number.isFinite(laborCost) ? laborCost : 0);
  const costPerUnit = yieldQty > 0 ? totalCost / yieldQty : totalCost;
  return {
    materialsCost: roundNum(materialsCost, 2),
    totalCost: roundNum(totalCost, 2),
    costPerUnit: roundNum(costPerUnit, 2),
  };
}
