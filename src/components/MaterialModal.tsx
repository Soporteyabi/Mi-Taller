import { useEffect, useState, type FormEvent } from 'react';
import { Minus, RefreshCw, RotateCcw, X } from 'lucide-react';
import { BarcodeDisplay } from './BarcodeDisplay';
import { createMaterial, updateMaterial } from '../lib/workshopService';
import { sanitizeBarcode, sanitizeCode } from '../lib/validation';
import {
  MATERIAL_CATEGORIES,
  UNITS,
  type Material,
  type MaterialCategory,
  type UnitType,
} from '../types/workshop';

interface MaterialModalProps {
  uid: string;
  material?: Material | null;
  initialBarcode?: string;
  minimized?: boolean;
  onMinimize?: () => void;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

interface MaterialDraft {
  name: string;
  sku: string;
  barcode: string;
  category: MaterialCategory;
  unit: UnitType;
  stock: string;
  minStock: string;
  unitCost: string;
  supplier: string;
  location: string;
  notes: string;
}

function getMaterialDraftKey(uid: string, material?: Material | null): string {
  return `mitaller_draft_material_${uid}_${material?.id || 'new'}`;
}

function loadMaterialDraft(key: string): MaterialDraft | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as MaterialDraft;
  } catch {
    return null;
  }
}

function clearMaterialDraft(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

const INPUT_CLASS =
  'w-full px-3.5 py-2 text-sm text-[#092A58] border border-[#C2D4EA] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#087BFF]/25 focus:border-[#087BFF]';

export function MaterialModal({
  uid,
  material,
  initialBarcode = '',
  minimized = false,
  onMinimize,
  onClose,
  onSuccess,
}: MaterialModalProps) {
  const isEditing = Boolean(material);
  const draftKey = getMaterialDraftKey(uid, material);
  const [initialDraft] = useState<MaterialDraft | null>(() =>
    initialBarcode ? null : loadMaterialDraft(draftKey)
  );
  const [restoredFromDraft, setRestoredFromDraft] = useState<boolean>(
    Boolean(initialDraft)
  );

  const [name, setName] = useState(initialDraft?.name ?? material?.name ?? '');
  const [sku, setSku] = useState(initialDraft?.sku ?? material?.sku ?? '');
  const [barcode, setBarcode] = useState(
    initialDraft?.barcode ?? material?.barcode ?? initialBarcode
  );
  const [category, setCategory] = useState<MaterialCategory>(
    initialDraft?.category ?? material?.category ?? 'Materia Prima'
  );
  const [unit, setUnit] = useState<UnitType>(
    initialDraft?.unit ?? material?.unit ?? 'kg'
  );
  const [stock, setStock] = useState(
    initialDraft?.stock ?? (material ? String(material.stock) : '0')
  );
  const [minStock, setMinStock] = useState(
    initialDraft?.minStock ?? (material ? String(material.minStock) : '5')
  );
  const [unitCost, setUnitCost] = useState(
    initialDraft?.unitCost ?? (material ? String(material.unitCost) : '0')
  );
  const [supplier, setSupplier] = useState(
    initialDraft?.supplier ?? material?.supplier ?? ''
  );
  const [location, setLocation] = useState(
    initialDraft?.location ?? material?.location ?? ''
  );
  const [notes, setNotes] = useState(initialDraft?.notes ?? material?.notes ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const hasContent =
      name.trim() !== '' ||
      sku.trim() !== '' ||
      barcode.trim() !== '' ||
      supplier.trim() !== '' ||
      notes.trim() !== '' ||
      isEditing;
    if (!hasContent) return;
    try {
      const draft: MaterialDraft = {
        name,
        sku,
        barcode,
        category,
        unit,
        stock,
        minStock,
        unitCost,
        supplier,
        location,
        notes,
      };
      window.localStorage.setItem(draftKey, JSON.stringify(draft));
    } catch {
      // Ignore storage errors
    }
  }, [
    draftKey,
    isEditing,
    name,
    sku,
    barcode,
    category,
    unit,
    stock,
    minStock,
    unitCost,
    supplier,
    location,
    notes,
  ]);

  const handleDiscardDraft = () => {
    clearMaterialDraft(draftKey);
    setRestoredFromDraft(false);
    setName(material?.name || '');
    setSku(material?.sku || '');
    setBarcode(material?.barcode || initialBarcode);
    setCategory(material?.category || 'Materia Prima');
    setUnit(material?.unit || 'kg');
    setStock(material ? String(material.stock) : '0');
    setMinStock(material ? String(material.minStock) : '5');
    setUnitCost(material ? String(material.unitCost) : '0');
    setSupplier(material?.supplier || '');
    setLocation(material?.location || '');
    setNotes(material?.notes || '');
  };

  const handleCancel = () => {
    clearMaterialDraft(draftKey);
    onClose();
  };

  const generateSku = () => {
    const prefix = category === 'Producto Terminado' ? 'PT' : category === 'Envase' ? 'EV' : category === 'Aditivo' ? 'AD' : 'MP';
    const word = sanitizeCode(name.slice(0, 4), 4) || 'MAT';
    const rand = String(Math.floor(100 + Math.random() * 900));
    setSku(`${prefix}-${word}-${rand}`);
  };

  const generateBarcode = () => {
    const digits = `750${Math.floor(100000000 + Math.random() * 899999999)}`;
    setBarcode(digits);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = {
        name,
        sku,
        barcode: sanitizeBarcode(barcode),
        category,
        unit,
        stock: Number(stock),
        minStock: Number(minStock),
        unitCost: Number(unitCost),
        supplier,
        location,
        notes,
      };
      if (isEditing && material) {
        await updateMaterial(material.id, payload);
        clearMaterialDraft(draftKey);
        onSuccess(`Material "${name.trim()}" actualizado.`);
      } else {
        await createMaterial(uid, payload);
        clearMaterialDraft(draftKey);
        onSuccess(`Material "${name.trim()}" registrado en inventario.`);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el material.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={
        minimized
          ? 'hidden'
          : 'fixed inset-0 z-50 flex items-center justify-center bg-[#092A58]/45 backdrop-blur-[3px] p-4 overflow-y-auto biorg-fade-in'
      }
    >
      <div
        role="dialog"
        aria-modal="true"
        className="mt-modal-in w-full max-w-2xl bg-white border border-[#DCE6F3] rounded-2xl shadow-2xl overflow-hidden my-8"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#DCE6F3] bg-[#F3F7FC]/70">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-[#092A58] truncate">
              {isEditing ? 'Editar material' : 'Nuevo material'}
            </h2>
            <p className="text-[11px] text-[#667A96] mt-0.5">
              Borrador automático activo · puedes minimizar para consultar otro módulo
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0 ml-3">
            {onMinimize && (
              <button
                type="button"
                onClick={onMinimize}
                className="p-1.5 text-[#4E627E] hover:text-[#087BFF] hover:bg-white rounded-lg transition-colors"
                title="Minimizar para consultar otro módulo"
                aria-label="Minimizar"
              >
                <Minus className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-[#4E627E] hover:text-[#092A58] hover:bg-white rounded-lg transition-colors"
              title="Cerrar (conserva borrador)"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {restoredFromDraft && (
            <div className="flex items-center justify-between gap-3 px-3.5 py-2 bg-[#EBF3FE] border border-[#B9D4F5] rounded-xl text-xs text-[#092A58]">
              <span>Borrador recuperado automáticamente.</span>
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="inline-flex items-center gap-1 font-semibold text-[#087BFF] hover:underline whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                Descartar borrador
              </button>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
                Nombre del material o producto *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Resina Epóxica Base A"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-[#092A58]">SKU *</label>
                <button
                  type="button"
                  onClick={generateSku}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#087BFF] hover:underline"
                >
                  <RefreshCw className="w-3 h-3" />
                  Generar
                </button>
              </div>
              <input
                type="text"
                required
                maxLength={40}
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="MP-RES-001"
                className={`${INPUT_CLASS} font-mono uppercase`}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-[#092A58]">Código de barras</label>
                <button
                  type="button"
                  onClick={generateBarcode}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#087BFF] hover:underline"
                >
                  <RefreshCw className="w-3 h-3" />
                  Generar
                </button>
              </div>
              <input
                type="text"
                maxLength={64}
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="7501000100012"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
                Categoría
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as MaterialCategory)}
                className={INPUT_CLASS}
              >
                {MATERIAL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
                Unidad de medida
              </label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as UnitType)}
                className={INPUT_CLASS}
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-3 sm:col-span-2">
              <div>
                <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
                  Stock actual
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
                  Stock mínimo
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={minStock}
                  onChange={(e) => setMinStock(e.target.value)}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
                  Costo unitario
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={unitCost}
                  onChange={(e) => setUnitCost(e.target.value)}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
                Proveedor
              </label>
              <input
                type="text"
                maxLength={100}
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                placeholder="Nombre del proveedor"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
                Ubicación en almacén
              </label>
              <input
                type="text"
                maxLength={60}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Ej. Rack A2 / Estante 3"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
                Notas
              </label>
              <input
                type="text"
                maxLength={400}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Instrucciones de manejo, almacenamiento o caducidad"
                className={INPUT_CLASS}
              />
            </div>

            {barcode.trim() && (
              <div className="sm:col-span-2 flex items-center justify-between px-4 py-3 bg-[#F3F7FC] border border-[#DCE6F3] rounded-xl">
                <div>
                  <div className="text-xs font-semibold text-[#092A58]">Vista previa de etiqueta</div>
                  <div className="text-xs text-[#4E627E] mt-0.5">Formato Code 128</div>
                </div>
                <BarcodeDisplay value={sanitizeBarcode(barcode)} height={40} width={1.4} />
              </div>
            )}
          </div>

          {error && <p className="text-xs text-[#B91C1C] font-medium">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#DCE6F3]">
            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-2 text-sm font-medium text-[#4E627E] hover:bg-[#F3F7FC] hover:text-[#092A58] rounded-xl whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-semibold mt-btn-primary disabled:opacity-60 rounded-xl whitespace-nowrap"
            >
              {saving ? 'Guardando...' : isEditing ? 'Guardar cambios' : 'Registrar material'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
