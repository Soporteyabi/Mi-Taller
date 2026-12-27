import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  Database,
  Layers,
  Package,
  Plus,
  ScanBarcode,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  formatCurrency,
  formatDateTime,
  formatNumber,
  getStockStatus,
} from '../lib/validation';
import {
  MOVEMENT_LABELS,
  type AppTab,
  type CurrencyCode,
  type Material,
  type Movement,
  type ProductionBatch,
  type Recipe,
  type WorkshopSettings,
} from '../types/workshop';

interface DashboardViewProps {
  currency: CurrencyCode;
  settings: WorkshopSettings;
  materials: Material[];
  recipes: Recipe[];
  movements: Movement[];
  batches: ProductionBatch[];
  seeding: boolean;
  onSeedDemo: () => void;
  onNewMaterial: () => void;
  onNavigate: (tab: AppTab) => void;
  onAdjustStock: (material: Material, suggestedQty?: number) => void;
}

export function DashboardView({
  currency,
  settings,
  materials,
  recipes,
  movements,
  batches,
  seeding,
  onSeedDemo,
  onNewMaterial,
  onNavigate,
  onAdjustStock,
}: DashboardViewProps) {
  const stats = useMemo(() => {
    const totalValue = materials.reduce((s, m) => s + m.stock * m.unitCost, 0);
    const outItems = materials.filter((m) => m.stock <= 0);
    const lowItems = materials.filter((m) => m.stock > 0 && m.stock <= m.minStock);
    const activeRecipes = recipes.filter((r) => r.active).length;
    const totalProducedCost = batches.reduce((s, b) => s + b.totalCost, 0);
    return { totalValue, outItems, lowItems, activeRecipes, totalProducedCost };
  }, [materials, recipes, batches]);

  const alertItems = useMemo(
    () =>
      [...stats.outItems, ...stats.lowItems].sort(
        (a, b) => a.stock - a.minStock - (b.stock - b.minStock)
      ),
    [stats.outItems, stats.lowItems]
  );

  const stockChartData = useMemo(() => {
    const prioritized = [...materials]
      .sort((a, b) => {
        const ra = a.minStock > 0 ? a.stock / a.minStock : 99;
        const rb = b.minStock > 0 ? b.stock / b.minStock : 99;
        return ra - rb;
      })
      .slice(0, 7);
    return prioritized.map((m) => ({
      name: m.name.length > 16 ? `${m.name.slice(0, 15)}…` : m.name,
      Stock: Number(m.stock.toFixed(2)),
      Mínimo: Number(m.minStock.toFixed(2)),
      unit: m.unit,
    }));
  }, [materials]);

  const categoryChartData = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of materials) {
      map.set(m.category, (map.get(m.category) || 0) + m.stock * m.unitCost);
    }
    return Array.from(map.entries())
      .map(([category, value]) => ({
        category: category.length > 16 ? `${category.slice(0, 15)}…` : category,
        Valor: Number(value.toFixed(2)),
      }))
      .sort((a, b) => b.Valor - a.Valor);
  }, [materials]);

  if (materials.length === 0) {
    return (
      <div className="bg-white border border-[#E4E7EC] rounded-lg p-10 max-w-2xl">
        <div className="w-10 h-10 rounded-md bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center mb-5">
          <Package className="w-5 h-5" />
        </div>
        <h2 className="font-display text-xl font-semibold text-[#111827] mb-2">
          Comienza a configurar {settings.workshopName}
        </h2>
        <p className="text-sm text-[#4B5563] leading-relaxed mb-6">
          Aún no hay materias primas ni fórmulas registradas. Puedes crear tu
          primer material manualmente o cargar un conjunto de ejemplo con
          insumos, alertas de stock bajo y 2 recetas listas para probar lotes y
          reportes.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onNewMaterial}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Registrar primer material
          </button>
          {!settings.seeded && (
            <button
              type="button"
              onClick={onSeedDemo}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#111827] bg-white border border-[#D1D5DB] hover:bg-[#F9FAFB] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap"
            >
              <Database className="w-4 h-4" />
              {seeding ? 'Cargando ejemplo...' : 'Cargar datos de demostración'}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white border border-[#E4E7EC] rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-[#E4E7EC]">
        <div className="p-5">
          <div className="flex items-center justify-between text-xs text-[#6B7280] mb-2">
            <span>Valor del inventario</span>
            <Package className="w-4 h-4 text-[#6B7280]" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#111827]">
            {formatCurrency(stats.totalValue, currency)}
          </div>
          <div className="text-xs text-[#6B7280] mt-1">
            {materials.length} SKUs registrados
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('alerts')}
          className="p-5 text-left hover:bg-[#F9FAFB] transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[#6B7280] mb-2">
            <span>Alertas de stock bajo</span>
            <AlertTriangle
              className={`w-4 h-4 ${
                alertItems.length > 0 ? 'text-[#B45309]' : 'text-[#6B7280]'
              }`}
            />
          </div>
          <div
            className={`font-mono tabular-nums text-2xl font-semibold ${
              stats.outItems.length > 0
                ? 'text-[#B91C1C]'
                : stats.lowItems.length > 0
                  ? 'text-[#B45309]'
                  : 'text-[#15803D]'
            }`}
          >
            {alertItems.length}
          </div>
          <div className="text-xs text-[#6B7280] mt-1">
            {stats.outItems.length} agotados · {stats.lowItems.length} bajos
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('recipes')}
          className="p-5 text-left hover:bg-[#F9FAFB] transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[#6B7280] mb-2">
            <span>Fórmulas activas</span>
            <BookOpen className="w-4 h-4 text-[#6B7280]" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#111827]">
            {stats.activeRecipes}
          </div>
          <div className="text-xs text-[#6B7280] mt-1">
            De {recipes.length} recetas totales
          </div>
        </button>

        <div className="p-5">
          <div className="flex items-center justify-between text-xs text-[#6B7280] mb-2">
            <span>Lotes producidos</span>
            <Layers className="w-4 h-4 text-[#6B7280]" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#111827]">
            {batches.length}
          </div>
          <div className="text-xs text-[#6B7280] mt-1 font-mono tabular-nums">
            {formatCurrency(stats.totalProducedCost, currency)} costo acumulado
          </div>
        </div>
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E4E7EC] rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#111827]">
                Stock actual vs. mínimo requerido
              </h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Materiales más cercanos o debajo del umbral de reposición
              </p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stockChartData}
                margin={{ top: 8, right: 8, left: -12, bottom: 20 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#4B5563', fontSize: 11 }}
                  angle={-18}
                  textAnchor="end"
                  height={48}
                />
                <YAxis tick={{ fill: '#6B7280', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '6px',
                    border: '1px solid #E4E7EC',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="Stock" fill="#1D4ED8" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Mínimo" fill="#D97706" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#E4E7EC] rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#111827]">
                Valor del inventario por categoría
              </h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Distribución monetaria en {currency}
              </p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryChartData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fill: '#6B7280', fontSize: 11 }}
                  tickFormatter={(v) => formatNumber(Number(v), 0)}
                />
                <YAxis
                  dataKey="category"
                  type="category"
                  width={110}
                  tick={{ fill: '#374151', fontSize: 11 }}
                />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value), currency)}
                  contentStyle={{
                    borderRadius: '6px',
                    border: '1px solid #E4E7EC',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="Valor" fill="#334155" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Lower operational grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Priority alerts */}
        <div className="bg-white border border-[#E4E7EC] rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#E4E7EC]">
            <h2 className="font-display text-sm font-semibold text-[#111827]">
              Alertas prioritarias de reposición
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap"
            >
              Ver todas
            </button>
          </div>
          {alertItems.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-[#6B7280]">
              Todos los materiales se encuentran por encima de su stock mínimo.
            </div>
          ) : (
            <div className="divide-y divide-[#E4E7EC]">
              {alertItems.slice(0, 5).map((mat) => {
                const status = getStockStatus(mat.stock, mat.minStock);
                const suggested = Math.max(mat.minStock * 2 - mat.stock, mat.minStock);
                return (
                  <div
                    key={mat.id}
                    className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-[#F9FAFB]"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#111827] truncate">
                        {mat.name}
                      </div>
                      <div className="text-xs text-[#6B7280] mt-0.5 flex items-center gap-1.5">
                        <span
                          className={`font-medium ${
                            status === 'agotado' ? 'text-[#B91C1C]' : 'text-[#B45309]'
                          }`}
                        >
                          {status === 'agotado' ? 'Agotado' : 'Stock bajo'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatNumber(mat.stock)} / {formatNumber(mat.minStock)} {mat.unit}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAdjustStock(mat, suggested)}
                      className="px-3 py-1.5 text-xs font-medium text-[#1D4ED8] border border-[#BFDBFE] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-md whitespace-nowrap shrink-0"
                    >
                      Reponer
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent movements */}
        <div className="bg-white border border-[#E4E7EC] rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#E4E7EC]">
            <h2 className="font-display text-sm font-semibold text-[#111827]">
              Movimientos recientes
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('scanner')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap"
            >
              <ScanBarcode className="w-3.5 h-3.5" />
              Escanear
            </button>
          </div>
          {movements.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-[#6B7280]">
              Los movimientos de entrada, salida y producción aparecerán aquí en tiempo real.
            </div>
          ) : (
            <div className="divide-y divide-[#E4E7EC]">
              {movements.slice(0, 6).map((mv) => {
                const isIncoming = mv.type === 'entrada' || mv.type === 'produccion_alta';
                const isOutgoing = mv.type === 'salida' || mv.type === 'produccion_consumo';
                return (
                  <div
                    key={mv.id}
                    className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-[#F9FAFB]"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#111827] truncate">
                        {mv.materialName}
                      </div>
                      <div className="text-xs text-[#6B7280] mt-0.5 flex items-center gap-1.5">
                        <span>{MOVEMENT_LABELS[mv.type]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDateTime(mv.createdAt)}</span>
                      </div>
                    </div>
                    <div
                      className={`font-mono tabular-nums text-xs font-semibold flex items-center gap-1 shrink-0 ${
                        isIncoming
                          ? 'text-[#15803D]'
                          : isOutgoing
                            ? 'text-[#B91C1C]'
                            : 'text-[#374151]'
                      }`}
                    >
                      {isIncoming ? (
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      ) : isOutgoing ? (
                        <ArrowDownRight className="w-3.5 h-3.5" />
                      ) : null}
                      {isIncoming ? '+' : isOutgoing ? '-' : '='}
                      {formatNumber(mv.quantity)} {mv.unit}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
