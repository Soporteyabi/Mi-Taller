import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileDown } from 'lucide-react';
import { exportManagementPdf } from '../lib/reportExporter';
import { formatCurrency, formatNumber } from '../lib/validation';
import type {
  CurrencyCode,
  Material,
  Movement,
  ProductionBatch,
  Recipe,
  WorkshopSettings,
} from '../types/workshop';

interface AlertsViewProps {
  currency: CurrencyCode;
  settings: WorkshopSettings;
  materials: Material[];
  recipes: Recipe[];
  movements: Movement[];
  batches: ProductionBatch[];
  onAdjustStock: (material: Material, suggestedQty: number) => void;
}

export function AlertsView({
  currency,
  settings,
  materials,
  recipes,
  movements,
  batches,
  onAdjustStock,
}: AlertsViewProps) {
  const [filter, setFilter] = useState<'todas' | 'critico' | 'bajo'>('todas');

  const outItems = useMemo(
    () => materials.filter((m) => m.stock <= 0),
    [materials]
  );
  const lowItems = useMemo(
    () => materials.filter((m) => m.stock > 0 && m.stock <= m.minStock),
    [materials]
  );

  const visibleItems = useMemo(() => {
    const combined =
      filter === 'critico'
        ? outItems
        : filter === 'bajo'
          ? lowItems
          : [...outItems, ...lowItems];
    return combined.sort((a, b) => a.stock - a.minStock - (b.stock - b.minStock));
  }, [filter, outItems, lowItems]);

  const totalReorderCost = useMemo(() => {
    return [...outItems, ...lowItems].reduce((sum, m) => {
      const suggested = Math.max(m.minStock * 2 - m.stock, m.minStock);
      return sum + suggested * m.unitCost;
    }, 0);
  }, [outItems, lowItems]);

  const handleExportPdf = () => {
    exportManagementPdf(
      {
        workshopName: settings.workshopName,
        currency,
        materials,
        recipes,
        movements,
        batches,
      },
      'alertas'
    );
  };

  return (
    <div className="space-y-6">
      {/* KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-[#E4E7EC] rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-[#E4E7EC]">
        <div className="p-5">
          <div className="text-xs text-[#6B7280] mb-1.5">Materiales agotados (stock 0)</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#B91C1C]">
            {outItems.length}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#6B7280] mb-1.5">En nivel de stock bajo</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#B45309]">
            {lowItems.length}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#6B7280] mb-1.5">Inversión sugerida de compra</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#111827]">
            {formatCurrency(totalReorderCost, currency)}
          </div>
        </div>
      </div>

      {/* Filter & Export toolbar */}
      <div className="bg-white border border-[#E4E7EC] rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#F3F4F6] rounded-md w-fit">
          {(
            [
              { id: 'todas', label: `Todas (${outItems.length + lowItems.length})` },
              { id: 'critico', label: `Agotados (${outItems.length})` },
              { id: 'bajo', label: `Stock bajo (${lowItems.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                filter === t.id
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleExportPdf}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-[#111827] bg-white border border-[#D1D5DB] hover:bg-[#F9FAFB] rounded-md whitespace-nowrap"
        >
          <FileDown className="w-4 h-4" />
          Exportar reposición PDF
        </button>
      </div>

      {/* Alerts table */}
      <div className="bg-white border border-[#E4E7EC] rounded-lg overflow-hidden">
        {visibleItems.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <CheckCircle2 className="w-8 h-8 text-[#15803D] mx-auto mb-3" />
            <div className="font-display text-base font-semibold text-[#111827]">
              Inventario sin alertas pendientes
            </div>
            <p className="text-sm text-[#6B7280] mt-1">
              Todos los materiales cumplen con su nivel mínimo configurado.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F9FAFB] border-b border-[#E4E7EC] text-xs text-[#4B5563]">
                <tr>
                  <th className="text-left font-medium px-4 py-3">Prioridad</th>
                  <th className="text-left font-medium px-4 py-3">Material / SKU</th>
                  <th className="text-left font-medium px-4 py-3">Proveedor</th>
                  <th className="text-right font-medium px-4 py-3">Actual / Mín.</th>
                  <th className="text-right font-medium px-4 py-3">Compra sugerida</th>
                  <th className="text-right font-medium px-4 py-3">Costo est.</th>
                  <th className="text-right font-medium px-4 py-3">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {visibleItems.map((m) => {
                  const isOut = m.stock <= 0;
                  const suggested = Math.max(m.minStock * 2 - m.stock, m.minStock);
                  return (
                    <tr key={m.id} className="hover:bg-[#F9FAFB]">
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            isOut ? 'text-[#B91C1C]' : 'text-[#B45309]'
                          }`}
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {isOut ? 'Crítico' : 'Bajo'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#111827]">{m.name}</div>
                        <div className="text-xs font-mono text-[#6B7280]">{m.sku}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#4B5563]">
                        {m.supplier || 'Sin proveedor'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                        <span className={isOut ? 'text-[#B91C1C] font-semibold' : 'text-[#B45309] font-semibold'}>
                          {formatNumber(m.stock)}
                        </span>
                        <span className="text-[#6B7280]">
                          {' '}/ {formatNumber(m.minStock)} {m.unit}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs font-semibold text-[#111827] whitespace-nowrap">
                        {formatNumber(suggested)} {m.unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-[#374151] whitespace-nowrap">
                        {formatCurrency(suggested * m.unitCost, currency)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onAdjustStock(m, suggested)}
                          className="px-3 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md whitespace-nowrap"
                        >
                          Registrar entrada
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
