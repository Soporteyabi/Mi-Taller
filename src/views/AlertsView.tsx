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
      <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-[#DCE6F3] rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-[#DCE6F3]">
        <div className="p-5">
          <div className="text-xs text-[#667A96] mb-1.5">Materiales agotados (stock 0)</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#B91C1C]">
            {outItems.length}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#667A96] mb-1.5">En nivel de stock bajo</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#B45309]">
            {lowItems.length}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#667A96] mb-1.5">Inversión sugerida de compra</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#092A58]">
            {formatCurrency(totalReorderCost, currency)}
          </div>
        </div>
      </div>

      {/* Filter & Export toolbar */}
      <div className="bg-white border border-[#DCE6F3] rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#EBF3FE] rounded-md w-fit">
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
                  ? 'bg-white text-[#092A58] shadow-xs'
                  : 'text-[#4E627E] hover:text-[#092A58]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleExportPdf}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-[#092A58] bg-white border border-[#C2D4EA] hover:bg-[#F3F7FC] rounded-md whitespace-nowrap"
        >
          <FileDown className="w-4 h-4" />
          Exportar reposición PDF
        </button>
      </div>

      {/* Alerts table */}
      <div className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
        {visibleItems.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <CheckCircle2 className="w-8 h-8 text-[#15803D] mx-auto mb-3" />
            <div className="font-display text-base font-semibold text-[#092A58]">
              Inventario sin alertas pendientes
            </div>
            <p className="text-sm text-[#667A96] mt-1">
              Todos los materiales cumplen con su nivel mínimo configurado.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F3F7FC] border-b border-[#DCE6F3] text-xs text-[#4E627E]">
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
              <tbody className="divide-y divide-[#DCE6F3]">
                {visibleItems.map((m) => {
                  const isOut = m.stock <= 0;
                  const suggested = Math.max(m.minStock * 2 - m.stock, m.minStock);
                  return (
                    <tr key={m.id} className="hover:bg-[#F3F7FC]">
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
                        <div className="font-medium text-[#092A58]">{m.name}</div>
                        <div className="text-xs font-mono text-[#667A96]">{m.sku}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#4E627E]">
                        {m.supplier || 'Sin proveedor'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                        <span className={isOut ? 'text-[#B91C1C] font-semibold' : 'text-[#B45309] font-semibold'}>
                          {formatNumber(m.stock)}
                        </span>
                        <span className="text-[#667A96]">
                          {' '}/ {formatNumber(m.minStock)} {m.unit}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs font-semibold text-[#092A58] whitespace-nowrap">
                        {formatNumber(suggested)} {m.unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-[#1E3A5F] whitespace-nowrap">
                        {formatCurrency(suggested * m.unitCost, currency)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onAdjustStock(m, suggested)}
                          className="px-3 py-1.5 text-xs font-medium text-white bg-[#092A58] hover:bg-[#0066DB] rounded-md whitespace-nowrap"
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
