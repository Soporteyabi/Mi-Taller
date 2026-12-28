import { FileDown, FileSpreadsheet, Printer } from 'lucide-react';
import { exportManagementExcel, exportManagementPdf } from '../lib/reportExporter';
import { formatCurrency, formatDateTime, formatNumber } from '../lib/validation';
import {
  MOVEMENT_LABELS,
  type CurrencyCode,
  type Material,
  type Movement,
  type ProductionBatch,
  type Recipe,
  type WorkshopSettings,
} from '../types/workshop';

interface ReportsViewProps {
  currency: CurrencyCode;
  settings: WorkshopSettings;
  materials: Material[];
  recipes: Recipe[];
  movements: Movement[];
  batches: ProductionBatch[];
  onNotify: (message: string) => void;
}

export function ReportsView({
  currency,
  settings,
  materials,
  recipes,
  movements,
  batches,
  onNotify,
}: ReportsViewProps) {
  const payload = {
    workshopName: settings.workshopName,
    currency,
    materials,
    recipes,
    movements,
    batches,
  };

  const totalValue = materials.reduce((s, m) => s + m.stock * m.unitCost, 0);
  const alertsCount = materials.filter((m) => m.stock <= m.minStock).length;

  const handleExcel = () => {
    exportManagementExcel(payload);
    onNotify('Reporte gerencial en Excel (.xlsx) descargado.');
  };

  const handlePdf = (scope: 'completo' | 'inventario' | 'alertas' | 'recetas') => {
    exportManagementPdf(payload, scope);
    onNotify('Reporte ejecutivo en PDF descargado.');
  };

  return (
    <div className="space-y-6">
      {/* Live snapshot summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#D4D7CD] rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-[#D4D7CD]">
        <div className="p-5">
          <div className="text-xs text-[#6B7280]">Valor inventario</div>
          <div className="font-mono tabular-nums text-xl font-semibold text-[#111827] mt-1">
            {formatCurrency(totalValue, currency)}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#6B7280]">Alertas activas</div>
          <div className="font-mono tabular-nums text-xl font-semibold text-[#B45309] mt-1">
            {alertsCount}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#6B7280]">Fórmulas</div>
          <div className="font-mono tabular-nums text-xl font-semibold text-[#111827] mt-1">
            {recipes.length}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#6B7280]">Movimientos incluidos</div>
          <div className="font-mono tabular-nums text-xl font-semibold text-[#111827] mt-1">
            {movements.length}
          </div>
        </div>
      </div>

      {/* Export actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#D4D7CD] rounded-lg p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 text-[#15803D] mb-3">
              <FileSpreadsheet className="w-5 h-5" />
              <h2 className="font-display text-base font-semibold text-[#111827]">
                Libro de Excel Gerencial (.xlsx)
              </h2>
            </div>
            <p className="text-sm text-[#4B5563] leading-relaxed mb-5">
              Genera un archivo Excel multipestaña listo para análisis financiero y
              de compras en gerencia: Resumen Ejecutivo, Inventario completo,
              Alertas de stock bajo, Fórmulas y costos, e Historial de movimientos.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              onClick={handleExcel}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-md transition-colors whitespace-nowrap w-full sm:w-auto"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Descargar Excel completo
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-[#111827] bg-white border border-[#D1D5DB] hover:bg-[#F9FAFB] rounded-md transition-colors whitespace-nowrap w-full sm:w-auto"
            >
              <Printer className="w-4 h-4 text-[#3A441E]" />
              Imprimir vista
            </button>
          </div>
        </div>

        <div className="bg-white border border-[#D4D7CD] rounded-lg p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 text-[#1D4ED8] mb-3">
              <FileDown className="w-5 h-5" />
              <h2 className="font-display text-base font-semibold text-[#111827]">
                Informes Ejecutivos en PDF
              </h2>
            </div>
            <p className="text-sm text-[#4B5563] leading-relaxed mb-5">
              Exporta documentos PDF con formato limpio, encabezado corporativo
              de {settings.workshopName}, indicadores clave y tablas paginadas.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handlePdf('completo')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#3A441E] hover:bg-[#565E2E] rounded-md whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              Reporte integral
            </button>
            <button
              type="button"
              onClick={() => handlePdf('inventario')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-[#111827] border border-[#D1D5DB] hover:bg-[#F9FAFB] rounded-md whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              Solo inventario
            </button>
            <button
              type="button"
              onClick={() => handlePdf('alertas')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-[#111827] border border-[#D1D5DB] hover:bg-[#F9FAFB] rounded-md whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              Alertas y compras
            </button>
            <button
              type="button"
              onClick={() => handlePdf('recetas')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-[#111827] border border-[#D1D5DB] hover:bg-[#F9FAFB] rounded-md whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              Fórmulas y costos
            </button>
          </div>
        </div>
      </div>

      {/* Audit ledger preview */}
      <div className="bg-white border border-[#D4D7CD] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#D4D7CD]">
          <h2 className="font-display text-sm font-semibold text-[#111827]">
            Registro reciente de movimientos (incluido en reportes)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F9FAFB] border-b border-[#D4D7CD] text-[#4B5563]">
              <tr>
                <th className="text-left font-medium px-4 py-2.5">Fecha</th>
                <th className="text-left font-medium px-4 py-2.5">Tipo</th>
                <th className="text-left font-medium px-4 py-2.5">Material</th>
                <th className="text-right font-medium px-4 py-2.5">Cantidad</th>
                <th className="text-right font-medium px-4 py-2.5">Saldo</th>
                <th className="text-left font-medium px-4 py-2.5">Referencia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D4D7CD]">
              {movements.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#6B7280]">
                    Sin movimientos registrados aún.
                  </td>
                </tr>
              ) : (
                movements.slice(0, 20).map((mv) => (
                  <tr key={mv.id} className="hover:bg-[#F9FAFB]">
                    <td className="px-4 py-2.5 text-[#6B7280] whitespace-nowrap">
                      {formatDateTime(mv.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-[#111827] whitespace-nowrap">
                      {MOVEMENT_LABELS[mv.type]}
                    </td>
                    <td className="px-4 py-2.5 text-[#374151]">{mv.materialName}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#111827] whitespace-nowrap">
                      {formatNumber(mv.quantity)} {mv.unit}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#4B5563] whitespace-nowrap">
                      {formatNumber(mv.newStock)} {mv.unit}
                    </td>
                    <td className="px-4 py-2.5 text-[#6B7280] font-mono">
                      {mv.reference || '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
