import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  clampText,
  generateBatchCode,
  generateDocId,
  LIMITS,
  roundNum,
  safeNonNegative,
  validateMaterialInput,
  validateRecipeInput,
} from './validation';
import type {
  CurrencyCode,
  Material,
  MaterialCategory,
  MaterialLot,
  MovementType,
  Recipe,
  UnitType,
} from '../types/workshop';

export async function ensureWorkshopSettings(uid: string): Promise<void> {
  const path = `settings/${uid}`;
  try {
    const ref = doc(db, 'settings', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        workshopName: 'Mi Taller',
        currency: 'MXN' as CurrencyCode,
        seeded: false,
        stockTrackingEnabled: true,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateWorkshopSettings(
  uid: string,
  workshopName: string,
  currency: CurrencyCode,
  seeded: boolean,
  stockTrackingEnabled = true
): Promise<void> {
  const path = `settings/${uid}`;
  try {
    await updateDoc(doc(db, 'settings', uid), {
      workshopName: clampText(workshopName, LIMITS.workshopNameMax) || 'Mi Taller',
      currency,
      seeded,
      stockTrackingEnabled,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveMasterFormula(
  uid: string,
  formula: {
    id: string;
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
    additives: { id: string; name: string; pct: number; note: string; pending?: boolean }[];
  }
): Promise<void> {
  const path = `masterFormulas/${formula.id}`;
  try {
    await setDoc(doc(db, 'masterFormulas', formula.id), {
      ownerId: uid,
      title: clampText(formula.title, 140) || 'Fórmula maestra',
      baseOilName: clampText(formula.baseOilName, 100) || 'Aceite base',
      baseOilSap: Math.max(0.01, Math.min(1, Number(formula.baseOilSap) || 0.189)),
      baseOilNote: clampText(formula.baseOilNote, 600),
      castorOilName: clampText(formula.castorOilName, 100) || 'Aceite de ricino',
      castorOilSap: Math.max(0.01, Math.min(1, Number(formula.castorOilSap) || 0.18)),
      castorOilPct: Math.max(0, Math.min(99, Number(formula.castorOilPct) || 0)),
      castorOilNote: clampText(formula.castorOilNote, 600),
      baseLiters: Math.max(0.1, Math.min(100000, Number(formula.baseLiters) || 30)),
      superfatPct: Math.max(0, Math.min(50, Number(formula.superfatPct) || 0)),
      kohPurityPct: Math.max(1, Math.min(100, Number(formula.kohPurityPct) || 98)),
      lyeConcPct: Math.max(1, Math.min(80, Number(formula.lyeConcPct) || 30)),
      finalConcPct: Math.max(1, Math.min(80, Number(formula.finalConcPct) || 20)),
      soapDensity: Math.max(0.1, Math.min(5, Number(formula.soapDensity) || 1)),
      ethanolPct: Math.max(0, Math.min(200, Number(formula.ethanolPct) || 0)),
      ethanolDensity: Math.max(0.1, Math.min(2, Number(formula.ethanolDensity) || 0.8)),
      initialDilutionRatio: Math.max(0, Math.min(20, Number(formula.initialDilutionRatio) || 0)),
      additives: formula.additives.slice(0, 25).map((a) => ({
        id: clampText(a.id, 40) || 'ad',
        name: clampText(a.name, 100) || 'Aditivo',
        pct: Math.max(0, Math.min(100, Number(a.pct) || 0)),
        note: clampText(a.note, 400),
        pending: Boolean(a.pending),
      })),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveProductionOrderWorkbook(
  uid: string,
  orderId: string,
  workbook: import('./masterFormula').ProductionOrderWorkbook
): Promise<void> {
  const path = `productionOrders/${orderId}`;
  try {
    await setDoc(doc(db, 'productionOrders', orderId), {
      ownerId: uid,
      castorCostPerKg: safeNonNegative(workbook.castorCostPerKg),
      oils: workbook.oils.slice(0, 12).map((o) => ({
        id: clampText(o.id, 40),
        name: clampText(o.name, 100),
        sap: Math.max(0.01, Math.min(1, Number(o.sap) || 0.189)),
        costPerKg: safeNonNegative(o.costPerKg),
        note: clampText(o.note, 600),
        pendingCost: Boolean(o.pendingCost),
      })),
      meta: {
        orderNumber: clampText(workbook.meta.orderNumber, 40),
        date: clampText(workbook.meta.date, 20),
        product: clampText(workbook.meta.product, 140),
        lotCode: clampText(workbook.meta.lotCode, 60),
        responsible: clampText(workbook.meta.responsible, 80),
        sourceWarehouse: clampText(workbook.meta.sourceWarehouse, 60),
        destWarehouse: clampText(workbook.meta.destWarehouse, 60),
        startDate: clampText(workbook.meta.startDate, 20),
        endDate: clampText(workbook.meta.endDate, 20),
        formulaVersion: clampText(workbook.meta.formulaVersion, 80),
        targetLiters: Math.max(0.05, Math.min(100000, Number(workbook.meta.targetLiters) || 30)),
        selectedOilId: clampText(workbook.meta.selectedOilId, 40) || 'palma',
        realLiters:
          workbook.meta.realLiters !== null &&
          workbook.meta.realLiters !== undefined &&
          Number.isFinite(Number(workbook.meta.realLiters))
            ? Math.min(100000, safeNonNegative(Number(workbook.meta.realLiters)))
            : null,
        status:
          workbook.meta.status === 'Abierta' ||
          workbook.meta.status === 'En proceso' ||
          workbook.meta.status === 'Cerrada' ||
          workbook.meta.status === 'Anulada'
            ? workbook.meta.status
            : 'Abierta',
        responsibleSignature: clampText(
          workbook.meta.responsibleSignature ?? 'Washington',
          100
        ),
      },
      insumoCostsPerKg: Object.fromEntries(
        Object.entries(workbook.insumoCostsPerKg || {})
          .slice(0, 40)
          .map(([k, v]) => [clampText(k, 40), safeNonNegative(Number(v) || 0)])
      ),
      insumoRealG: Object.fromEntries(
        Object.entries(workbook.insumoRealG || {})
          .slice(0, 40)
          .map(([k, v]) => [
            clampText(k, 40),
            v !== null && v !== undefined && Number.isFinite(Number(v))
              ? safeNonNegative(Number(v))
              : null,
          ])
      ),
      packaging: workbook.packaging.slice(0, 20).map((p) => ({
        id: clampText(p.id, 40),
        name: clampText(p.name, 80),
        unit: clampText(p.unit, 20),
        planned: p.planned !== null && Number.isFinite(p.planned) ? safeNonNegative(p.planned) : null,
        actual: p.actual !== null && Number.isFinite(p.actual) ? safeNonNegative(p.actual) : null,
        unitCost: p.unitCost !== null && Number.isFinite(p.unitCost) ? safeNonNegative(p.unitCost) : null,
        note: clampText(p.note, 200),
      })),
      ...(workbook.purchaseOrder
        ? {
            purchaseOrder: {
              poNumber: clampText(workbook.purchaseOrder.poNumber, 40),
              date: clampText(workbook.purchaseOrder.date, 20),
              supplier: clampText(workbook.purchaseOrder.supplier, 140),
              nitPhone: clampText(workbook.purchaseOrder.nitPhone, 80),
              requiredDeliveryDate: clampText(workbook.purchaseOrder.requiredDeliveryDate, 20),
              paymentTerms: clampText(workbook.purchaseOrder.paymentTerms, 120),
              observations: clampText(workbook.purchaseOrder.observations, 1200),
              insumoStockKg: Object.fromEntries(
                Object.entries(workbook.purchaseOrder.insumoStockKg || {})
                  .slice(0, 40)
                  .map(([k, v]) => [
                    clampText(k, 40),
                    v !== null && v !== undefined && Number.isFinite(Number(v))
                      ? safeNonNegative(Number(v))
                      : null,
                  ])
              ),
              insumoUnitCostOverride: Object.fromEntries(
                Object.entries(workbook.purchaseOrder.insumoUnitCostOverride || {})
                  .slice(0, 40)
                  .map(([k, v]) => [
                    clampText(k, 40),
                    v !== null && v !== undefined && Number.isFinite(Number(v))
                      ? safeNonNegative(Number(v))
                      : null,
                  ])
              ),
              packagingStock: Object.fromEntries(
                Object.entries(workbook.purchaseOrder.packagingStock || {})
                  .slice(0, 20)
                  .map(([k, v]) => [
                    clampText(k, 40),
                    v !== null && v !== undefined && Number.isFinite(Number(v))
                      ? safeNonNegative(Number(v))
                      : null,
                  ])
              ),
              packagingUnitCostOverride: Object.fromEntries(
                Object.entries(workbook.purchaseOrder.packagingUnitCostOverride || {})
                  .slice(0, 20)
                  .map(([k, v]) => [
                    clampText(k, 40),
                    v !== null && v !== undefined && Number.isFinite(Number(v))
                      ? safeNonNegative(Number(v))
                      : null,
                  ])
              ),
              extraItems: (workbook.purchaseOrder.extraItems || []).slice(0, 30).map((ex) => ({
                id: clampText(ex.id, 40),
                section: ex.section === 'empaque' ? 'empaque' : 'insumos',
                name: clampText(ex.name, 120),
                unit: clampText(ex.unit, 20) || 'u',
                required: safeNonNegative(Number(ex.required) || 0),
                inStock:
                  ex.inStock !== null && ex.inStock !== undefined && Number.isFinite(Number(ex.inStock))
                    ? safeNonNegative(Number(ex.inStock))
                    : null,
                unitCost: safeNonNegative(Number(ex.unitCost) || 0),
              })),
              rowLotCodes: Object.fromEntries(
                Object.entries(workbook.purchaseOrder.rowLotCodes || {})
                  .slice(0, 60)
                  .map(([k, v]) => [clampText(k, 40), clampText(String(v || ''), 60)])
              ),
              rowSupplierLots: Object.fromEntries(
                Object.entries(workbook.purchaseOrder.rowSupplierLots || {})
                  .slice(0, 60)
                  .map(([k, v]) => [clampText(k, 40), clampText(String(v || ''), 60)])
              ),
              rowExpiries: Object.fromEntries(
                Object.entries(workbook.purchaseOrder.rowExpiries || {})
                  .slice(0, 60)
                  .map(([k, v]) => [clampText(k, 40), clampText(String(v || ''), 20)])
              ),
              rowMaterialIds: Object.fromEntries(
                Object.entries(workbook.purchaseOrder.rowMaterialIds || {})
                  .slice(0, 60)
                  .map(([k, v]) => [clampText(k, 40), clampText(String(v || ''), 128)])
              ),
              rowReceivedKeys: Object.fromEntries(
                Object.entries(workbook.purchaseOrder.rowReceivedKeys || {})
                  .slice(0, 60)
                  .map(([k, v]) => [clampText(k, 40), clampText(String(v || ''), 80)])
              ),
            },
          }
        : {}),
      ...(workbook.processLog
        ? {
            processLog: {
              safetyNote: clampText(workbook.processLog.safetyNote, 800),
              steps: (workbook.processLog.steps || []).slice(0, 40).map((s, idx) => ({
                id: clampText(s.id, 40) || `p${idx + 1}`,
                num: Math.max(1, Math.min(999, Number(s.num) || idx + 1)),
                step: clampText(s.step, 500),
                time: clampText(s.time, 20),
                tempC: clampText(s.tempC, 20),
                responsible: clampText(s.responsible, 80),
                okObs: clampText(s.okObs, 300),
                done: Boolean(s.done),
              })),
              qualityParams: (workbook.processLog.qualityParams || []).slice(0, 30).map((q, idx) => ({
                id: clampText(q.id, 40) || `q${idx + 1}`,
                num: Math.max(1, Math.min(999, Number(q.num) || idx + 1)),
                parameter: clampText(q.parameter, 140),
                targetRange: clampText(q.targetRange, 200),
                measuredValue: clampText(q.measuredValue, 120),
                responsible: clampText(q.responsible, 80),
                complies:
                  q.complies === 'Sí' || q.complies === 'No' || q.complies === 'En revisión'
                    ? q.complies
                    : '',
              })),
            },
          }
        : {}),
      ...(workbook.labData
        ? {
            labData: {
              trialOilMassG: Math.max(1, Math.min(100000, Number(workbook.labData.trialOilMassG) || 600)),
              criteria: (workbook.labData.criteria || []).slice(0, 40).map((c, idx) => ({
                id: clampText(c.id, 40) || `c${idx + 1}`,
                criterion: clampText(c.criterion, 160),
                minMax: clampText(c.minMax, 120),
                method: clampText(c.method, 160),
                howToMeasure: clampText(c.howToMeasure, 240),
                notes: clampText(c.notes, 300),
                isExample: Boolean(c.isExample),
              })),
              trials: (workbook.labData.trials || []).slice(0, 40).map((t, idx) => ({
                id: clampText(t.id, 40) || `t${idx + 1}`,
                code: clampText(t.code, 20) || `E${idx + 1}`,
                roundVariable: clampText(t.roundVariable, 80),
                oilId: clampText(t.oilId, 40) || 'girasol',
                superfatPct: Math.max(0, Math.min(50, Number(t.superfatPct) || 0)),
                ethanolPct: Math.max(0, Math.min(200, Number(t.ethanolPct) || 0)),
                finalConcPct: Math.max(1, Math.min(80, Number(t.finalConcPct) || 20)),
                observations: clampText(t.observations, 300),
              })),
              measurements: (workbook.labData.measurements || []).slice(0, 40).map((m, idx) => ({
                trialId: clampText(m.trialId, 40) || `t${idx + 1}`,
                code: clampText(m.code, 20) || `E${idx + 1}`,
                ph: clampText(m.ph, 40),
                freeAlkali: clampText(m.freeAlkali, 60),
                viscosityCp: clampText(m.viscosityCp, 60),
                appearance: clampText(m.appearance, 100),
                hardWater: clampText(m.hardWater, 100),
                foamMm: clampText(m.foamMm, 40),
                washScore: clampText(m.washScore, 40),
                stability5C: clampText(m.stability5C, 80),
                stability40C: clampText(m.stability40C, 80),
                doseMl: clampText(m.doseMl, 40),
                costPerWash: clampText(m.costPerWash, 60),
                complies:
                  m.complies === 'Sí' || m.complies === 'No' || m.complies === 'Parcial'
                    ? m.complies
                    : '',
                decisionNotes: clampText(m.decisionNotes, 240),
              })),
              washingGuide: {
                title: clampText(workbook.labData.washingGuide?.title || '', 160),
                rows: (workbook.labData.washingGuide?.rows || []).slice(0, 20).map((r, idx) => ({
                  id: clampText(r.id, 40) || `w${idx + 1}`,
                  loadTitle: clampText(r.loadTitle, 160),
                  instruction: clampText(r.instruction, 500),
                })),
                tipTitle: clampText(workbook.labData.washingGuide?.tipTitle || '', 180),
                tipBody: clampText(workbook.labData.washingGuide?.tipBody || '', 1000),
              },
            },
          }
        : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;

export async function archiveProductionOrder(
  uid: string,
  formula: Omit<import('./masterFormula').MasterFormulaData, 'id' | 'ownerId'>,
  workbook: import('./masterFormula').ProductionOrderWorkbook,
  order: import('./masterFormula').ComputedProductionOrder
): Promise<string> {
  const id = generateDocId('ord');
  const path = `orderHistory/${id}`;
  const realLiters =
    workbook.meta.realLiters !== null &&
    workbook.meta.realLiters !== undefined &&
    Number.isFinite(Number(workbook.meta.realLiters))
      ? Math.min(100000, safeNonNegative(Number(workbook.meta.realLiters)))
      : null;
  const effectiveCostPerL =
    realLiters !== null && realLiters > 0
      ? order.grandTotalCost / realLiters
      : order.costPerLiter;
  const expiresAt = Timestamp.fromMillis(Date.now() + ONE_YEAR_MS);

  // Clean plain JSON snapshot (strip undefined values)
  const cleanFormula = JSON.parse(JSON.stringify(formula)) as Record<string, unknown>;
  const cleanWorkbook = JSON.parse(JSON.stringify(workbook)) as Record<string, unknown>;

  try {
    await setDoc(doc(db, 'orderHistory', id), {
      ownerId: uid,
      orderNumber: clampText(workbook.meta.orderNumber || 'S/N', 40),
      lotCode: clampText(workbook.meta.lotCode || '', 60),
      date: clampText(workbook.meta.date || '', 20),
      product: clampText(workbook.meta.product || '', 140),
      baseOilName: clampText(order.selectedOil.name || '', 100),
      targetLiters: Math.max(0.05, Math.min(100000, Number(workbook.meta.targetLiters) || 30)),
      realLiters,
      status:
        workbook.meta.status === 'Abierta' ||
        workbook.meta.status === 'En proceso' ||
        workbook.meta.status === 'Cerrada' ||
        workbook.meta.status === 'Anulada'
          ? workbook.meta.status
          : 'Abierta',
      responsible: clampText(workbook.meta.responsible || '', 80),
      grandTotalCost: Math.min(1000000000, safeNonNegative(order.grandTotalCost)),
      costPerLiter: Math.min(100000000, safeNonNegative(effectiveCostPerL)),
      formulaSnapshot: cleanFormula,
      workbookSnapshot: cleanWorkbook,
      createdAt: serverTimestamp(),
      expiresAt,
    });
    void purgeExpiredOrderHistory(uid);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteOrderHistoryEntry(id: string): Promise<void> {
  const path = `orderHistory/${id}`;
  try {
    await deleteDoc(doc(db, 'orderHistory', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function purgeExpiredOrderHistory(uid: string): Promise<number> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'orderHistory'),
        where('ownerId', '==', uid),
        where('expiresAt', '<=', Timestamp.now())
      )
    );
    if (snap.empty) return 0;
    const batch = writeBatch(db);
    snap.docs.slice(0, 100).forEach((d) => batch.delete(d.ref));
    await batch.commit();
    return snap.docs.length;
  } catch {
    // Non-blocking cleanup; native Firestore TTL on expiresAt handles server-side expiration too.
    return 0;
  }
}

export async function createMaterial(
  uid: string,
  input: {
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
  }
): Promise<string> {
  const check = validateMaterialInput(input);
  if (!check.ok) throw new Error(check.error);

  const id = generateDocId('mat');
  const matRef = doc(db, 'materials', id);
  const path = `materials/${id}`;

  try {
    const batch = writeBatch(db);
    batch.set(matRef, {
      ownerId: uid,
      ...check.data,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (check.data.stock > 0) {
      const movId = generateDocId('mov');
      batch.set(doc(db, 'movements', movId), {
        ownerId: uid,
        materialId: id,
        materialName: check.data.name,
        sku: check.data.sku,
        type: 'entrada' as MovementType,
        quantity: check.data.stock,
        unit: check.data.unit,
        previousStock: 0,
        newStock: check.data.stock,
        unitCost: check.data.unitCost,
        reference: 'Stock inicial',
        notes: 'Alta de material en inventario',
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateMaterial(
  id: string,
  input: {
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
  }
): Promise<void> {
  const check = validateMaterialInput(input);
  if (!check.ok) throw new Error(check.error);

  const path = `materials/${id}`;
  try {
    await updateDoc(doc(db, 'materials', id), {
      ...check.data,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMaterial(id: string): Promise<void> {
  const path = `materials/${id}`;
  try {
    await deleteDoc(doc(db, 'materials', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function generateNextMaterialLotCode(
  existingLotCodes: string[],
  offset = 0,
  date: Date = new Date()
): string {
  const yy = String(date.getFullYear()).slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const prefix = `MP-${yy}${mm}-`;
  let maxSeq = 0;
  for (const code of existingLotCodes) {
    const clean = (code || '').trim().toUpperCase();
    if (clean.startsWith(prefix)) {
      const num = parseInt(clean.slice(prefix.length), 10);
      if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
    }
  }
  const next = maxSeq + 1 + offset;
  return `${prefix}${String(next).padStart(2, '0')}`;
}

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function adjustMaterialStock(
  uid: string,
  material: Material,
  type: 'entrada' | 'salida' | 'ajuste',
  quantityInput: number,
  reference: string,
  notes: string,
  lotOptions?: {
    lotCode?: string;
    supplierLot?: string;
    expiryDate?: string;
    supplier?: string;
    selectedLot?: MaterialLot | null;
  }
): Promise<number> {
  const qty = roundNum(Number(quantityInput), 3);
  if (!Number.isFinite(qty) || qty < 0) {
    throw new Error('La cantidad no puede ser negativa.');
  }
  if (type !== 'ajuste' && qty <= 0) {
    throw new Error('La cantidad debe ser mayor a cero.');
  }

  let newStock = material.stock;
  let movedQty = qty;
  if (type === 'entrada') {
    newStock = safeNonNegative(material.stock + qty);
  } else if (type === 'salida') {
    if (qty > material.stock) {
      throw new Error(
        `Stock insuficiente. Disponible: ${material.stock} ${material.unit}.`
      );
    }
    if (lotOptions?.selectedLot && qty > lotOptions.selectedLot.availableQty) {
      throw new Error(
        `Saldo insuficiente en el lote ${lotOptions.selectedLot.lotCode}. Disponible en lote: ${lotOptions.selectedLot.availableQty} ${material.unit}.`
      );
    }
    newStock = safeNonNegative(material.stock - qty);
  } else {
    newStock = safeNonNegative(qty);
    movedQty = Math.max(0.001, roundNum(Math.abs(newStock - material.stock), 3));
  }

  const batch = writeBatch(db);
  const matRef = doc(db, 'materials', material.id);
  const movId = generateDocId('mov');
  const movRef = doc(db, 'movements', movId);

  let movementLotId = '';
  let movementLotCode = '';

  batch.update(matRef, {
    stock: newStock,
    updatedAt: serverTimestamp(),
  });

  if (type === 'entrada' && (lotOptions?.lotCode?.trim() || lotOptions?.supplierLot?.trim())) {
    const lotId = generateDocId('mlot');
    const cleanLotCode =
      clampText(lotOptions.lotCode || lotOptions.supplierLot || '', 60) || 'MP-SIN-LOTE';
    movementLotId = lotId;
    movementLotCode = cleanLotCode;
    batch.set(doc(db, 'materialLots', lotId), {
      ownerId: uid,
      materialId: material.id,
      materialName: clampText(material.name, 120),
      sku: clampText(material.sku, 40),
      lotCode: cleanLotCode,
      supplierLot: clampText(lotOptions.supplierLot || '', 60),
      supplier: clampText(lotOptions.supplier || material.supplier || '', 100),
      poNumber: clampText(reference || '', 40),
      unit: clampText(material.unit, 20),
      initialQty: Math.max(0.001, safeNonNegative(movedQty)),
      availableQty: Math.max(0.001, safeNonNegative(movedQty)),
      unitCost: safeNonNegative(material.unitCost),
      receivedDate: todayIso(),
      expiryDate: clampText(lotOptions.expiryDate || '', 20),
      notes: clampText(notes || '', 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else if (type === 'salida' && lotOptions?.selectedLot) {
    movementLotId = lotOptions.selectedLot.id;
    movementLotCode = lotOptions.selectedLot.lotCode;
    batch.update(doc(db, 'materialLots', lotOptions.selectedLot.id), {
      availableQty: safeNonNegative(lotOptions.selectedLot.availableQty - qty),
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(movRef, {
    ownerId: uid,
    materialId: material.id,
    materialName: material.name,
    sku: material.sku,
    type,
    quantity: Math.max(0.001, safeNonNegative(movedQty)),
    unit: material.unit,
    previousStock: safeNonNegative(material.stock),
    newStock,
    unitCost: safeNonNegative(material.unitCost),
    reference: clampText(reference || 'Ajuste manual', LIMITS.referenceMax),
    notes: clampText(notes, LIMITS.notesMax),
    ...(movementLotId ? { lotId: movementLotId } : {}),
    ...(movementLotCode ? { lotCode: movementLotCode } : {}),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return newStock;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `materials/${material.id}`);
  }
}

export interface PurchaseReceiptItemInput {
  rowKey: string;
  materialId: string; // '__new__' to create material on the fly
  newMaterialName: string;
  newMaterialCategory: MaterialCategory;
  newMaterialUnit: UnitType;
  qty: number;
  unitCost: number;
  lotCode: string;
  supplierLot: string;
  expiryDate: string;
  updateUnitCost: boolean;
}

export async function receivePurchaseOrderItems(
  uid: string,
  poNumber: string,
  supplier: string,
  receivedDate: string,
  items: PurchaseReceiptItemInput[],
  materials: Material[]
): Promise<{ receivedKeys: Record<string, string>; createdCount: number; lotCount: number }> {
  if (items.length === 0) {
    throw new Error('Selecciona al menos un renglón para recibir en inventario.');
  }
  const materialsMap = new Map(materials.map((m) => [m.id, m]));
  const batch = writeBatch(db);
  const receivedKeys: Record<string, string> = {};
  let createdCount = 0;
  let lotCount = 0;
  const cleanDate = clampText(receivedDate || todayIso(), 20);
  const cleanPo = clampText(poNumber || 'Compra directa', 40);
  const cleanSupplier = clampText(supplier || '', 100);

  for (const item of items) {
    const qty = roundNum(Number(item.qty), 3);
    if (!Number.isFinite(qty) || qty <= 0) continue;
    const cost = safeNonNegative(Number(item.unitCost) || 0);
    const cleanLotCode = clampText(item.lotCode || item.supplierLot || '', 60);
    if (!cleanLotCode) {
      throw new Error(`El renglón "${item.newMaterialName}" requiere un lote interno o del proveedor.`);
    }

    let matId = item.materialId;
    let matName = item.newMaterialName;
    let matSku = '';
    let matUnit: string = item.newMaterialUnit;
    let prevStock = 0;
    let nextStock = qty;
    let nextUnitCost = cost;

    if (matId === '__new__' || !materialsMap.has(matId)) {
      matId = generateDocId('mat');
      createdCount += 1;
      const prefix =
        item.newMaterialCategory === 'Envase'
          ? 'EV'
          : item.newMaterialCategory === 'Aditivo'
            ? 'AD'
            : item.newMaterialCategory === 'Insumo'
              ? 'IN'
              : 'MP';
      const slug = (item.newMaterialName || 'MAT')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^A-Za-z0-9]/g, '')
        .toUpperCase()
        .slice(0, 4) || 'MAT';
      matSku = `${prefix}-${slug}-${Math.floor(100 + Math.random() * 899)}`;
      matName = clampText(item.newMaterialName || 'Materia prima', 120);
      matUnit = item.newMaterialUnit || 'kg';
      prevStock = 0;
      nextStock = safeNonNegative(qty);
      nextUnitCost = cost;

      batch.set(doc(db, 'materials', matId), {
        ownerId: uid,
        name: matName,
        sku: matSku,
        barcode: '',
        category: item.newMaterialCategory,
        unit: matUnit,
        stock: nextStock,
        minStock: 0,
        unitCost: nextUnitCost,
        supplier: cleanSupplier,
        location: '',
        notes: `Creado desde ${cleanPo}`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = materialsMap.get(matId)!;
      matName = existing.name;
      matSku = existing.sku;
      matUnit = existing.unit;
      prevStock = safeNonNegative(existing.stock);
      nextStock = safeNonNegative(existing.stock + qty);
      nextUnitCost = item.updateUnitCost && cost > 0 ? cost : existing.unitCost;

      batch.update(doc(db, 'materials', matId), {
        stock: nextStock,
        ...(item.updateUnitCost && cost > 0 ? { unitCost: nextUnitCost } : {}),
        updatedAt: serverTimestamp(),
      });
    }

    const lotId = generateDocId('mlot');
    lotCount += 1;
    batch.set(doc(db, 'materialLots', lotId), {
      ownerId: uid,
      materialId: matId,
      materialName: clampText(matName, 120),
      sku: clampText(matSku, 40),
      lotCode: cleanLotCode,
      supplierLot: clampText(item.supplierLot || '', 60),
      supplier: cleanSupplier,
      poNumber: cleanPo,
      unit: clampText(matUnit, 20),
      initialQty: Math.max(0.001, safeNonNegative(qty)),
      availableQty: Math.max(0.001, safeNonNegative(qty)),
      unitCost: cost,
      receivedDate: cleanDate,
      expiryDate: clampText(item.expiryDate || '', 20),
      notes: clampText(`Ingreso desde ${cleanPo}`, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const movId = generateDocId('mov');
    batch.set(doc(db, 'movements', movId), {
      ownerId: uid,
      materialId: matId,
      materialName: clampText(matName, 120),
      sku: clampText(matSku, 40),
      type: 'entrada' as MovementType,
      quantity: Math.max(0.001, safeNonNegative(qty)),
      unit: clampText(matUnit, 20),
      previousStock: prevStock,
      newStock: nextStock,
      unitCost: cost,
      reference: clampText(cleanPo, LIMITS.referenceMax),
      notes: clampText(
        `Lote ${cleanLotCode}${item.supplierLot ? ` (Prov: ${item.supplierLot})` : ''}`,
        LIMITS.notesMax
      ),
      lotId,
      lotCode: cleanLotCode,
      createdAt: serverTimestamp(),
    });

    receivedKeys[item.rowKey] = `${cleanLotCode} · ${cleanDate}`;
  }

  if (lotCount === 0) {
    throw new Error('Ingresa cantidades mayores a cero en al menos un renglón.');
  }

  try {
    await batch.commit();
    return { receivedKeys, createdCount, lotCount };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'materialLots');
  }
}

export async function updateMaterialLot(
  id: string,
  patch: {
    supplierLot?: string;
    expiryDate?: string;
    notes?: string;
    availableQty?: number;
  }
): Promise<void> {
  const path = `materialLots/${id}`;
  try {
    await updateDoc(doc(db, 'materialLots', id), {
      ...(patch.supplierLot !== undefined ? { supplierLot: clampText(patch.supplierLot, 60) } : {}),
      ...(patch.expiryDate !== undefined ? { expiryDate: clampText(patch.expiryDate, 20) } : {}),
      ...(patch.notes !== undefined ? { notes: clampText(patch.notes, 400) } : {}),
      ...(patch.availableQty !== undefined ? { availableQty: safeNonNegative(patch.availableQty) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMaterialLot(id: string): Promise<void> {
  const path = `materialLots/${id}`;
  try {
    await deleteDoc(doc(db, 'materialLots', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createRecipe(
  uid: string,
  input: {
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
  }
): Promise<string> {
  const check = validateRecipeInput(input);
  if (!check.ok) throw new Error(check.error);

  const id = generateDocId('rec');
  const path = `recipes/${id}`;
  try {
    await setDoc(doc(db, 'recipes', id), {
      ownerId: uid,
      ...check.data,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateRecipe(
  id: string,
  input: {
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
  }
): Promise<void> {
  const check = validateRecipeInput(input);
  if (!check.ok) throw new Error(check.error);

  const path = `recipes/${id}`;
  try {
    await updateDoc(doc(db, 'recipes', id), {
      ...check.data,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function toggleRecipeActive(id: string, active: boolean): Promise<void> {
  const path = `recipes/${id}`;
  try {
    await updateDoc(doc(db, 'recipes', id), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteRecipe(id: string): Promise<void> {
  const path = `recipes/${id}`;
  try {
    await deleteDoc(doc(db, 'recipes', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function executeProductionBatch(
  uid: string,
  recipe: Recipe,
  materials: Material[],
  multiplierInput: number,
  notes: string
): Promise<string> {
  const multiplier = roundNum(Number(multiplierInput), 3);
  if (!Number.isFinite(multiplier) || multiplier <= 0) {
    throw new Error('El multiplicador de lote debe ser mayor a cero.');
  }

  const materialsMap = new Map(materials.map((m) => [m.id, m]));
  // Aggregate duplicate ingredients by materialId to avoid double-updating same doc
  const requiredByMaterial = new Map<string, number>();
  for (const ing of recipe.ingredients) {
    const prev = requiredByMaterial.get(ing.materialId) || 0;
    requiredByMaterial.set(ing.materialId, roundNum(prev + ing.quantity * multiplier, 3));
  }

  // Validate availability
  for (const [materialId, needed] of requiredByMaterial.entries()) {
    const mat = materialsMap.get(materialId);
    if (!mat) {
      throw new Error(`Un ingrediente de la fórmula ya no existe en inventario.`);
    }
    if (mat.stock < needed) {
      throw new Error(
        `Stock insuficiente de "${mat.name}". Requerido: ${needed} ${mat.unit}, disponible: ${mat.stock} ${mat.unit}.`
      );
    }
  }

  const batch = writeBatch(db);
  const batchCode = generateBatchCode();
  const batchId = generateDocId('lot');
  let materialsCost = 0;

  for (const [materialId, needed] of requiredByMaterial.entries()) {
    const mat = materialsMap.get(materialId)!;
    const newStock = safeNonNegative(mat.stock - needed);
    materialsCost += mat.unitCost * needed;

    batch.update(doc(db, 'materials', mat.id), {
      stock: newStock,
      updatedAt: serverTimestamp(),
    });

    const movId = generateDocId('mov');
    batch.set(doc(db, 'movements', movId), {
      ownerId: uid,
      materialId: mat.id,
      materialName: mat.name,
      sku: mat.sku,
      type: 'produccion_consumo' as MovementType,
      quantity: Math.max(0.001, safeNonNegative(needed)),
      unit: mat.unit,
      previousStock: safeNonNegative(mat.stock),
      newStock,
      unitCost: safeNonNegative(mat.unitCost),
      reference: batchCode,
      notes: clampText(`Consumo para fórmula ${recipe.name}`, LIMITS.notesMax),
      createdAt: serverTimestamp(),
    });
  }

  const producedQty = safeNonNegative(recipe.yieldQty * multiplier);
  const laborCost = safeNonNegative(recipe.estimatedLaborCost * multiplier);
  const totalMaterialsCost = safeNonNegative(roundNum(materialsCost, 2));
  const totalCost = safeNonNegative(roundNum(totalMaterialsCost + laborCost, 2));
  const costPerUnit = producedQty > 0 ? safeNonNegative(roundNum(totalCost / producedQty, 2)) : totalCost;

  // Optional output finished good increment
  if (recipe.outputMaterialId) {
    const outputMat = materialsMap.get(recipe.outputMaterialId);
    if (outputMat && !requiredByMaterial.has(outputMat.id)) {
      const outNewStock = safeNonNegative(outputMat.stock + producedQty);
      batch.update(doc(db, 'materials', outputMat.id), {
        stock: outNewStock,
        updatedAt: serverTimestamp(),
      });
      const movId = generateDocId('mov');
      batch.set(doc(db, 'movements', movId), {
        ownerId: uid,
        materialId: outputMat.id,
        materialName: outputMat.name,
        sku: outputMat.sku,
        type: 'produccion_alta' as MovementType,
        quantity: Math.max(0.001, producedQty),
        unit: outputMat.unit,
        previousStock: safeNonNegative(outputMat.stock),
        newStock: outNewStock,
        unitCost: costPerUnit,
        reference: batchCode,
        notes: clampText(`Alta por lote de ${recipe.name}`, LIMITS.notesMax),
        createdAt: serverTimestamp(),
      });
    }
  }

  batch.set(doc(db, 'batches', batchId), {
    ownerId: uid,
    batchCode,
    recipeId: recipe.id,
    recipeName: recipe.name,
    multiplier,
    producedQty: Math.max(0.001, producedQty),
    producedUnit: recipe.yieldUnit,
    materialsCost: totalMaterialsCost,
    laborCost,
    totalCost,
    costPerUnit,
    notes: clampText(notes, LIMITS.notesMax),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return batchCode;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `batches/${batchId}`);
  }
}

export async function seedDemoWorkshopData(uid: string): Promise<void> {
  // Guarded to run once (<= 10 docs total: 7 materials + 2 recipes + 1 settings doc)
  const settingsRef = doc(db, 'settings', uid);
  const settingsSnap = await getDoc(settingsRef);
  if (settingsSnap.exists() && settingsSnap.data().seeded === true) {
    return;
  }

  const demoMaterials: {
    id: string;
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
  }[] = [
    {
      id: generateDocId('mat'),
      name: 'Resina Epóxica Base A',
      sku: 'MP-RES-001',
      barcode: '7501000100012',
      category: 'Materia Prima',
      unit: 'kg',
      stock: 42.5,
      minStock: 15,
      unitCost: 185,
      supplier: 'Química Industrial Norte',
      location: 'Rack A1',
      notes: 'Mantener entre 18°C y 25°C',
    },
    {
      id: generateDocId('mat'),
      name: 'Endurecedor Epóxico B',
      sku: 'MP-END-002',
      barcode: '7501000100029',
      category: 'Aditivo',
      unit: 'kg',
      stock: 6.2,
      minStock: 10,
      unitCost: 240,
      supplier: 'Química Industrial Norte',
      location: 'Rack A2',
      notes: 'Prioridad de compra esta semana',
    },
    {
      id: generateDocId('mat'),
      name: 'Pigmento Blanco Titanio',
      sku: 'AD-PIG-003',
      barcode: '7501000100036',
      category: 'Aditivo',
      unit: 'kg',
      stock: 18,
      minStock: 8,
      unitCost: 160,
      supplier: 'Colorantes del Valle',
      location: 'Rack B1',
      notes: 'Grado industrial de alta dispersión',
    },
    {
      id: generateDocId('mat'),
      name: 'Solvente Mineral Purificado',
      sku: 'IN-SOL-004',
      barcode: '7501000100043',
      category: 'Insumo',
      unit: 'L',
      stock: 0,
      minStock: 20,
      unitCost: 68,
      supplier: 'Solventes del Bajío',
      location: 'Jaula C1',
      notes: 'Producto inflamable, área ventilada',
    },
    {
      id: generateDocId('mat'),
      name: 'Envase Metálico 4L',
      sku: 'EV-LAT-005',
      barcode: '7501000100050',
      category: 'Envase',
      unit: 'pz',
      stock: 32,
      minStock: 40,
      unitCost: 34.5,
      supplier: 'Envases Metálicos SA',
      location: 'Tarima D2',
      notes: 'Incluye tapa de presión',
    },
    {
      id: generateDocId('mat'),
      name: 'Recubrimiento Epóxico Blanco',
      sku: 'PT-REC-101',
      barcode: '7501000200019',
      category: 'Producto Terminado',
      unit: 'L',
      stock: 28,
      minStock: 12,
      unitCost: 310,
      supplier: 'Producción interna',
      location: 'Zona Despacho 1',
      notes: 'Lote listo para entrega a clientes',
    },
    {
      id: generateDocId('mat'),
      name: 'Sellador Acrílico Transparente',
      sku: 'PT-SEL-102',
      barcode: '7501000200026',
      category: 'Producto Terminado',
      unit: 'L',
      stock: 15,
      minStock: 10,
      unitCost: 195,
      supplier: 'Producción interna',
      location: 'Zona Despacho 2',
      notes: 'Secado rápido para pisos y muros',
    },
  ];

  const batch = writeBatch(db);
  for (const m of demoMaterials) {
    batch.set(doc(db, 'materials', m.id), {
      ownerId: uid,
      name: m.name,
      sku: m.sku,
      barcode: m.barcode,
      category: m.category,
      unit: m.unit,
      stock: m.stock,
      minStock: m.minStock,
      unitCost: m.unitCost,
      supplier: m.supplier,
      location: m.location,
      notes: m.notes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'recipes', generateDocId('rec')), {
    ownerId: uid,
    name: 'Recubrimiento Epóxico Blanco',
    code: 'FRM-EPX-01',
    category: 'Recubrimientos',
    yieldQty: 20,
    yieldUnit: 'L',
    outputMaterialId: demoMaterials[5].id,
    estimatedLaborCost: 420,
    instructions:
      '1. Mezclar Resina Epóxica Base A con Pigmento Blanco Titanio por 8 minutos a velocidad media.\n2. Incorporar Endurecedor Epóxico B gradualmente.\n3. Filtrar y envasar en latas de 4L debidamente etiquetadas.',
    ingredients: [
      {
        materialId: demoMaterials[0].id,
        materialName: demoMaterials[0].name,
        quantity: 12,
        unit: 'kg',
      },
      {
        materialId: demoMaterials[1].id,
        materialName: demoMaterials[1].name,
        quantity: 3,
        unit: 'kg',
      },
      {
        materialId: demoMaterials[2].id,
        materialName: demoMaterials[2].name,
        quantity: 2,
        unit: 'kg',
      },
      {
        materialId: demoMaterials[4].id,
        materialName: demoMaterials[4].name,
        quantity: 5,
        unit: 'pz',
      },
    ],
    active: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'recipes', generateDocId('rec')), {
    ownerId: uid,
    name: 'Base Protectora Alta Densidad',
    code: 'FRM-BAS-02',
    category: 'Selladores',
    yieldQty: 10,
    yieldUnit: 'L',
    outputMaterialId: demoMaterials[6].id,
    estimatedLaborCost: 260,
    instructions:
      '1. Verter Resina Epóxica Base A en reactor limpio.\n2. Agregar Endurecedor lentamente evitando aireación.\n3. Reposar 10 minutos antes de envasar.',
    ingredients: [
      {
        materialId: demoMaterials[0].id,
        materialName: demoMaterials[0].name,
        quantity: 6.5,
        unit: 'kg',
      },
      {
        materialId: demoMaterials[1].id,
        materialName: demoMaterials[1].name,
        quantity: 1.5,
        unit: 'kg',
      },
    ],
    active: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(settingsRef, {
    ownerId: uid,
    workshopName: settingsSnap.exists()
      ? settingsSnap.data().workshopName || 'Mi Taller'
      : 'Mi Taller',
    currency: (settingsSnap.exists() ? settingsSnap.data().currency : 'MXN') as CurrencyCode,
    seeded: true,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'materials');
  }
}

export { collection };
