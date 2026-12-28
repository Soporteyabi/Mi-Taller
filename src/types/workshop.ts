import type { Timestamp } from 'firebase/firestore';

export type UnitType = 'kg' | 'g' | 'oz' | 'L' | 'mL' | 'Und' | 'pz' | 'm' | 'caja';

export type MaterialCategory =
  | 'Materia Prima'
  | 'Insumo'
  | 'Envase'
  | 'Aditivo'
  | 'Producto Terminado'
  | 'Repuesto';

export type MovementType =
  | 'entrada'
  | 'salida'
  | 'ajuste'
  | 'produccion_consumo'
  | 'produccion_alta';

export type CurrencyCode = 'MXN' | 'USD' | 'EUR' | 'COP' | 'ARS' | 'CLP' | 'PEN';

export interface Material {
  id: string;
  ownerId: string;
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
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface RecipeIngredient {
  materialId: string;
  materialName: string;
  quantity: number;
  unit: UnitType;
}

export interface Recipe {
  id: string;
  ownerId: string;
  name: string;
  code: string;
  category: string;
  yieldQty: number;
  yieldUnit: UnitType;
  outputMaterialId: string;
  estimatedLaborCost: number;
  instructions: string;
  ingredients: RecipeIngredient[];
  active: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Movement {
  id: string;
  ownerId: string;
  materialId: string;
  materialName: string;
  sku: string;
  type: MovementType;
  quantity: number;
  unit: string;
  previousStock: number;
  newStock: number;
  unitCost: number;
  reference: string;
  notes: string;
  lotId?: string;
  lotCode?: string;
  createdAt?: Timestamp | null;
}

export interface MaterialLot {
  id: string;
  ownerId: string;
  materialId: string;
  materialName: string;
  sku: string;
  lotCode: string;
  supplierLot: string;
  supplier: string;
  poNumber: string;
  unit: string;
  initialQty: number;
  availableQty: number;
  unitCost: number;
  receivedDate: string;
  expiryDate: string;
  notes: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ProductionBatch {
  id: string;
  ownerId: string;
  batchCode: string;
  recipeId: string;
  recipeName: string;
  multiplier: number;
  producedQty: number;
  producedUnit: string;
  materialsCost: number;
  laborCost: number;
  totalCost: number;
  costPerUnit: number;
  notes: string;
  createdAt?: Timestamp | null;
}

export interface WorkshopSettings {
  ownerId: string;
  workshopName: string;
  currency: CurrencyCode;
  seeded: boolean;
  stockTrackingEnabled?: boolean;
  updatedAt?: Timestamp | null;
}

export type AppTab =
  | 'dashboard'
  | 'master'
  | 'history'
  | 'purchase'
  | 'process'
  | 'lab'
  | 'recipes'
  | 'inventory'
  | 'drive'
  | 'scanner'
  | 'alerts'
  | 'reports';

export interface OrderHistoryEntry {
  id: string;
  ownerId: string;
  orderNumber: string;
  lotCode: string;
  date: string;
  product: string;
  baseOilName: string;
  targetLiters: number;
  realLiters: number | null;
  status: 'Abierta' | 'En proceso' | 'Cerrada' | 'Anulada';
  responsible: string;
  grandTotalCost: number;
  costPerLiter: number;
  formulaSnapshot: Record<string, unknown>;
  workbookSnapshot: Record<string, unknown>;
  createdAt?: Timestamp | null;
  expiresAt?: Timestamp | null;
}

export const MATERIAL_CATEGORIES: MaterialCategory[] = [
  'Materia Prima',
  'Insumo',
  'Envase',
  'Aditivo',
  'Producto Terminado',
  'Repuesto',
];

export const UNITS: UnitType[] = ['kg', 'g', 'oz', 'L', 'mL', 'Und', 'pz', 'm', 'caja'];

export const CURRENCIES: { code: CurrencyCode; label: string }[] = [
  { code: 'MXN', label: 'MXN ($)' },
  { code: 'USD', label: 'USD ($)' },
  { code: 'EUR', label: 'EUR (€)' },
  { code: 'COP', label: 'COP ($)' },
  { code: 'ARS', label: 'ARS ($)' },
  { code: 'CLP', label: 'CLP ($)' },
  { code: 'PEN', label: 'PEN (S/)' },
];

export const MOVEMENT_LABELS: Record<MovementType, string> = {
  entrada: 'Entrada',
  salida: 'Salida',
  ajuste: 'Ajuste',
  produccion_consumo: 'Consumo producción',
  produccion_alta: 'Alta producción',
};
