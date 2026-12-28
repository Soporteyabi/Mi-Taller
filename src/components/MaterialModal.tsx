import { useState, type FormEvent } from 'react';
import { RefreshCw, X } from 'lucide-react';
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
  onClose: () => void;
  onSuccess: (message: string) => void;
}

const INPUT_CLASS =
  'w-full px-3.5 py-2 text-sm text-[#092A58] border border-[#C2D4EA] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#087BFF]/25 focus:border-[#087BFF]';

export function MaterialModal({
  uid,
  material,
  initialBarcode = '',
  onClose,
  onSuccess,
}: MaterialModalProps) {
  const isEditing = Boolean(material);
  const [name, setName] = useState(material?.name || '');
  const [sku, setSku] = useState(material?.sku || '');
  const [barcode, setBarcode] = useState(material?.barcode || initialBarcode);
  const [category, setCategory] = useState<MaterialCategory>(
    material?.category || 'Materia Prima'
  );
  const [unit, setUnit] = useState<UnitType>(material?.unit || 'kg');
  const [stock, setStock] = useState(material ? String(material.stock) : '0');
  const [minStock, setMinStock] = useState(material ? String(material.minStock) : '5');
  const [unitCost, setUnitCost] = useState(material ? String(material.unitCost) : '0');
  const [supplier, setSupplier] = useState(material?.supplier || '');
  const [location, setLocation] = useState(material?.location || '');
  const [notes, setNotes] = useState(material?.notes || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        onSuccess(`Material "${name.trim()}" actualizado.`);
      } else {
        await createMaterial(uid, payload);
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#092A58]/45 backdrop-blur-[3px] p-4 overflow-y-auto biorg-fade-in">
      <div
        role="dialog"
        aria-modal="true"
        className="mt-modal-in w-full max-w-2xl bg-white border border-[#DCE6F3] rounded-2xl shadow-2xl overflow-hidden my-8"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#DCE6F3] bg-[#F3F7FC]/70">
          <h2 className="font-display text-base font-bold text-[#092A58]">
            {isEditing ? 'Editar material' : 'Nuevo material'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#4E627E] hover:text-[#092A58] hover:bg-white rounded-lg"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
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
              onClick={onClose}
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
