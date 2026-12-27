import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Barcode,
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { BarcodeDisplay } from '../components/BarcodeDisplay';
import { deleteMaterial } from '../lib/workshopService';
import { formatCurrency, formatNumber, getStockStatus } from '../lib/validation';
import {
  MATERIAL_CATEGORIES,
  type CurrencyCode,
  type Material,
} from '../types/workshop';

interface InventoryViewProps {
  currency: CurrencyCode;
  materials: Material[];
  onNewMaterial: () => void;
  onEditMaterial: (material: Material) => void;
  onAdjustStock: (material: Material) => void;
  onNotify: (message: string) => void;
}

export function InventoryView({
  currency,
  materials,
  onNewMaterial,
  onEditMaterial,
  onAdjustStock,
  onNotify,
}: InventoryViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('Todas');
  const [statusFilter, setStatusFilter] = useState<'todos' | 'optimo' | 'bajo' | 'agotado'>('todos');
  const [barcodePreview, setBarcodePreview] = useState<Material | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return materials.filter((m) => {
      if (categoryFilter !== 'Todas' && m.category !== categoryFilter) return false;
      const st = getStockStatus(m.stock, m.minStock);
      if (statusFilter !== 'todos' && st !== statusFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q) ||
        m.barcode.toLowerCase().includes(q) ||
        m.supplier.toLowerCase().includes(q) ||
        m.location.toLowerCase().includes(q)
      );
    });
  }, [materials, search, categoryFilter, statusFilter]);

  const handleDelete = async (mat: Material) => {
    setDeleting(true);
    try {
      await deleteMaterial(mat.id);
      setConfirmDeleteId(null);
      onNotify(`Material "${mat.name}" eliminado del inventario.`);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-[#E4E7EC] rounded-lg p-4 flex flex-col lg:flex-row lg:items-center gap-3 justify-between">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar nombre, SKU, código o proveedor..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-[#D1D5DB] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-[#D1D5DB] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
          >
            <option value="Todas">Todas las categorías</option>
            {MATERIAL_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-[#F3F4F6] rounded-md overflow-x-auto">
            {(
              [
                { id: 'todos', label: 'Todos' },
                { id: 'optimo', label: 'Óptimo' },
                { id: 'bajo', label: 'Bajo' },
                { id: 'agotado', label: 'Agotado' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === tab.id
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onNewMaterial}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Nuevo material
        </button>
      </div>

      {/* Data table */}
      <div className="bg-white border border-[#E4E7EC] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F9FAFB] border-b border-[#E4E7EC] text-xs text-[#4B5563]">
              <tr>
                <th className="text-left font-medium px-4 py-3">Material / SKU</th>
                <th className="text-left font-medium px-4 py-3">Categoría</th>
                <th className="text-right font-medium px-4 py-3">Stock / Mín.</th>
                <th className="text-right font-medium px-4 py-3">Costo unit.</th>
                <th className="text-right font-medium px-4 py-3">Valor total</th>
                <th className="text-left font-medium px-4 py-3">Estado</th>
                <th className="text-right font-medium px-4 py-3">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-sm text-[#6B7280]">
                    {materials.length === 0
                      ? 'No hay materiales registrados todavía. Crea tu primer material para iniciar el inventario.'
                      : 'Ningún material coincide con los filtros actuales.'}
                  </td>
                </tr>
              ) : (
                filtered.map((mat) => {
                  const status = getStockStatus(mat.stock, mat.minStock);
                  return (
                    <tr key={mat.id} className="hover:bg-[#F9FAFB]">
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#111827]">{mat.name}</div>
                        <div className="text-xs text-[#6B7280] font-mono mt-0.5">
                          {mat.sku}
                          {mat.barcode ? ` · ${mat.barcode}` : ''}
                          {mat.location ? ` · ${mat.location}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#4B5563] whitespace-nowrap">
                        {mat.category}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                        <span className="font-semibold text-[#111827]">
                          {formatNumber(mat.stock)}
                        </span>
                        <span className="text-[#6B7280]">
                          {' '}/ {formatNumber(mat.minStock)} {mat.unit}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-[#374151] whitespace-nowrap">
                        {formatCurrency(mat.unitCost, currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs font-medium text-[#111827] whitespace-nowrap">
                        {formatCurrency(mat.stock * mat.unitCost, currency)}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        {status === 'agotado' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-[#B91C1C]">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Agotado
                          </span>
                        ) : status === 'bajo' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-[#B45309]">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Stock bajo
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-[#15803D]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Óptimo
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {confirmDeleteId === mat.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deleting}
                              onClick={() => handleDelete(mat)}
                              className="px-2 py-1 text-xs font-medium text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-xs text-[#4B5563] hover:bg-[#F3F4F6] rounded"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onAdjustStock(mat)}
                              className="p-1.5 text-[#4B5563] hover:text-[#1D4ED8] hover:bg-[#EFF6FF] rounded"
                              title="Entrada / Salida / Ajuste"
                              aria-label={`Ajustar stock de ${mat.name}`}
                            >
                              <ArrowLeftRight className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setBarcodePreview(mat)}
                              className="p-1.5 text-[#4B5563] hover:text-[#111827] hover:bg-[#F3F4F6] rounded"
                              title="Ver código de barras"
                              aria-label={`Ver código de barras de ${mat.name}`}
                            >
                              <Barcode className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditMaterial(mat)}
                              className="p-1.5 text-[#4B5563] hover:text-[#111827] hover:bg-[#F3F4F6] rounded"
                              title="Editar"
                              aria-label={`Editar ${mat.name}`}
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(mat.id)}
                              className="p-1.5 text-[#4B5563] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded"
                              title="Eliminar"
                              aria-label={`Eliminar ${mat.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Barcode label preview modal */}
      {barcodePreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm bg-white border border-[#E4E7EC] rounded-lg p-6">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="font-display text-base font-semibold text-[#111827]">
                  Etiqueta de código de barras
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">{barcodePreview.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setBarcodePreview(null)}
                className="p-1 text-[#6B7280] hover:text-[#111827] rounded"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="py-6 px-4 bg-[#F9FAFB] border border-[#E4E7EC] rounded-md flex flex-col items-center gap-2">
              <div className="text-xs font-semibold text-[#111827] text-center">
                {barcodePreview.name}
              </div>
              <BarcodeDisplay
                value={barcodePreview.barcode || barcodePreview.sku}
                height={60}
                width={2}
              />
              <div className="text-xs font-mono text-[#6B7280]">
                SKU: {barcodePreview.sku} · {barcodePreview.location || 'Almacén general'}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 mt-4">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md whitespace-nowrap"
              >
                Imprimir etiqueta
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
