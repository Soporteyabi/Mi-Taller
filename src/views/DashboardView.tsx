import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ClipboardCheck,
  Database,
  FileSpreadsheet,
  FlaskConical,
  History,
  Layers,
  Package,
  Plus,
  ScanBarcode,
  ShoppingCart,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import type { ProductionOrderMeta } from '../lib/masterFormula';
import {
  MOVEMENT_LABELS,
  type AppTab,
  type CurrencyCode,
  type Material,
  type Movement,
  type OrderHistoryEntry,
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
  orderHistory: OrderHistoryEntry[];
  activeOrderMeta: ProductionOrderMeta | null;
  seeding: boolean;
  onSeedDemo: () => void;
  onNewMaterial: () => void;
  onNavigate: (tab: AppTab) => void;
  onAdjustStock: (material: Material, suggestedQty?: number) => void;
}

function useAnimatedValue(target: number, duration = 560): number {
  const [value, setValue] = useState(target);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !Number.isFinite(target)) {
      setValue(target);
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const from = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(from + (target - from) * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setValue(target);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, duration]);

  return value;
}

function AnimatedCurrency({ value, currency }: { value: number; currency: CurrencyCode }) {
  const animated = useAnimatedValue(value);
  return <>{formatCurrency(animated, currency)}</>;
}

function AnimatedInt({ value }: { value: number }) {
  const animated = useAnimatedValue(value, 480);
  return <>{Math.round(animated)}</>;
}

const ORDER_STATUS_META: {
  key: 'Abierta' | 'En proceso' | 'Cerrada' | 'Anulada';
  label: string;
  barColor: string;
  textColor: string;
}[] = [
  { key: 'Abierta', label: 'Abiertas', barColor: '#087BFF', textColor: 'text-[#087BFF]' },
  { key: 'En proceso', label: 'En proceso', barColor: '#48C5FF', textColor: 'text-[#0284C7]' },
  { key: 'Cerrada', label: 'Cerradas', barColor: '#092A58', textColor: 'text-[#092A58]' },
  { key: 'Anulada', label: 'Anuladas', barColor: '#94A3B8', textColor: 'text-[#64748B]' },
];

export function DashboardView({
  currency,
  settings,
  materials,
  recipes,
  movements,
  batches,
  orderHistory,
  activeOrderMeta,
  seeding,
  onSeedDemo,
  onNewMaterial,
  onNavigate,
  onAdjustStock,
}: DashboardViewProps) {
  const stockEnabled = settings.stockTrackingEnabled !== false;

  const stats = useMemo(() => {
    const totalValue = materials.reduce((s, m) => s + m.stock * m.unitCost, 0);
    const outItems = materials.filter((m) => m.stock <= 0);
    const lowItems = materials.filter((m) => m.stock > 0 && m.stock <= m.minStock);
    const healthyCount = Math.max(0, materials.length - outItems.length - lowItems.length);
    const healthPct = materials.length > 0 ? Math.round((healthyCount / materials.length) * 100) : 100;
    const activeRecipes = recipes.filter((r) => r.active).length;
    const totalProducedCost = batches.reduce((s, b) => s + b.totalCost, 0);
    return {
      totalValue,
      outItems,
      lowItems,
      healthyCount,
      healthPct,
      activeRecipes,
      totalProducedCost,
    };
  }, [materials, recipes, batches]);

  const orderSummary = useMemo(() => {
    const counts: Record<'Abierta' | 'En proceso' | 'Cerrada' | 'Anulada', number> = {
      Abierta: 0,
      'En proceso': 0,
      Cerrada: 0,
      Anulada: 0,
    };
    for (const entry of orderHistory) {
      const st = entry.status in counts ? entry.status : 'Abierta';
      counts[st] += 1;
    }
    const totalArchived = orderHistory.length;
    const totalVolumeL = orderHistory.reduce(
      (sum, e) => sum + (e.realLiters !== null && e.realLiters > 0 ? e.realLiters : e.targetLiters),
      0
    );
    return { counts, totalArchived, totalVolumeL };
  }, [orderHistory]);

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
      name: m.name.length > 15 ? `${m.name.slice(0, 14)}…` : m.name,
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

  const quickActions: {
    id: AppTab;
    label: string;
    detail: string;
    icon: typeof FlaskConical;
  }[] = [
    { id: 'master', label: 'Fórmula maestra', detail: 'Orden activa', icon: FlaskConical },
    { id: 'history', label: 'Historial', detail: `${orderSummary.totalArchived} órdenes`, icon: History },
    { id: 'purchase', label: 'Orden de compra', detail: 'Abastecimiento', icon: ShoppingCart },
    { id: 'process', label: 'Proceso y calidad', detail: 'Control técnico', icon: ClipboardCheck },
    ...(stockEnabled
      ? [{ id: 'scanner' as AppTab, label: 'Escáner', detail: 'Entradas y salidas', icon: ScanBarcode }]
      : []),
    { id: 'reports', label: 'Reportes', detail: 'Excel y PDF', icon: FileSpreadsheet },
  ];

  const categoryColors = ['#092A58', '#087BFF', '#1E8FFF', '#48C5FF', '#68B4F2', '#90C9F7'];

  if (materials.length === 0) {
    return (
      <div className="space-y-6">
        <div className="mt-card p-8 sm:p-10 max-w-2xl">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#087BFF] to-[#48C5FF] text-white flex items-center justify-center mb-5 shadow-[0_8px_20px_-10px_rgba(8,123,255,0.65)]">
            <Package className="w-5 h-5" />
          </div>
          <h2 className="font-display text-xl font-bold text-[#092A58] mb-2">
            Comienza a configurar {settings.workshopName}
          </h2>
          <p className="text-sm text-[#4E627E] leading-relaxed mb-6">
            Aún no hay materias primas ni fórmulas registradas. Puedes crear tu
            primer material manualmente o cargar un conjunto de ejemplo con
            insumos, alertas de stock bajo y 2 recetas listas para probar lotes y
            reportes.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onNewMaterial}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold mt-btn-primary rounded-xl whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Registrar primer material
            </button>
            {!settings.seeded && (
              <button
                type="button"
                onClick={onSeedDemo}
                disabled={seeding}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#092A58] bg-white border border-[#C2D4EA] hover:border-[#087BFF] hover:bg-[#EBF3FE] disabled:opacity-60 rounded-xl whitespace-nowrap"
              >
                <Database className="w-4 h-4 text-[#087BFF]" />
                {seeding ? 'Cargando ejemplo...' : 'Cargar datos de demostración'}
              </button>
            )}
          </div>
        </div>

        {/* Quick access stays available even without inventory records */}
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
          {quickActions.map((qa) => {
            const Icon = qa.icon;
            return (
              <button
                key={qa.id}
                type="button"
                onClick={() => onNavigate(qa.id)}
                className="mt-card mt-card-hover p-4 text-left flex flex-col gap-2.5"
              >
                <div className="w-8 h-8 rounded-lg bg-[#EBF3FE] text-[#087BFF] flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#092A58] truncate">{qa.label}</div>
                  <div className="text-xs text-[#667A96] truncate">{qa.detail}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI cards row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="biorg-enter mt-stagger-1 mt-card mt-card-hover p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-[#4E627E]">Valor del inventario</span>
            <div className="w-8 h-8 rounded-lg bg-[#EBF3FE] text-[#087BFF] flex items-center justify-center">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <div className="font-mono tabular-nums text-2xl font-bold text-[#092A58]">
            <AnimatedCurrency value={stats.totalValue} currency={currency} />
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-[#667A96]">
            <span>{materials.length} SKUs registrados</span>
            <span className="font-mono tabular-nums font-semibold text-[#087BFF]">
              {stats.healthPct}% sano
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-[#EBF3FE] overflow-hidden">
            <div
              className="mt-bar-enter h-full rounded-full bg-gradient-to-r from-[#087BFF] to-[#48C5FF]"
              style={{ width: `${stats.healthPct}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('alerts')}
          className="biorg-enter mt-stagger-2 mt-card mt-card-hover p-5 text-left flex flex-col justify-between"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-[#4E627E]">Alertas de stock bajo</span>
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                stats.outItems.length > 0
                  ? 'bg-red-50 text-[#B91C1C]'
                  : stats.lowItems.length > 0
                    ? 'bg-amber-50 text-[#B45309]'
                    : 'bg-emerald-50 text-[#15803D]'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div
            className={`font-mono tabular-nums text-2xl font-bold ${
              stats.outItems.length > 0
                ? 'text-[#B91C1C]'
                : stats.lowItems.length > 0
                  ? 'text-[#B45309]'
                  : 'text-[#15803D]'
            }`}
          >
            <AnimatedInt value={alertItems.length} />
          </div>
          <div className="mt-3 text-xs text-[#667A96] flex items-center justify-between">
            <span>
              {stats.outItems.length} agotados · {stats.lowItems.length} bajos
            </span>
            <span className="text-[#087BFF] font-semibold">Revisar</span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-[#EBF3FE] overflow-hidden">
            <div
              className="mt-bar-enter h-full rounded-full"
              style={{
                width: `${materials.length > 0 ? Math.min(100, Math.round((alertItems.length / materials.length) * 100)) : 0}%`,
                background:
                  stats.outItems.length > 0
                    ? 'linear-gradient(90deg, #DC2626, #F59E0B)'
                    : 'linear-gradient(90deg, #087BFF, #48C5FF)',
              }}
            />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('recipes')}
          className="biorg-enter mt-stagger-3 mt-card mt-card-hover p-5 text-left flex flex-col justify-between"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-[#4E627E]">Fórmulas activas</span>
            <div className="w-8 h-8 rounded-lg bg-[#EBF3FE] text-[#092A58] flex items-center justify-center">
              <BookOpen className="w-4 h-4" />
            </div>
          </div>
          <div className="font-mono tabular-nums text-2xl font-bold text-[#092A58]">
            <AnimatedInt value={stats.activeRecipes} />
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-[#667A96]">
            <span>De {recipes.length} recetas totales</span>
            <span className="font-semibold text-[#087BFF]">Abrir</span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-[#EBF3FE] overflow-hidden">
            <div
              className="mt-bar-enter h-full rounded-full bg-gradient-to-r from-[#092A58] to-[#087BFF]"
              style={{
                width: `${recipes.length > 0 ? Math.round((stats.activeRecipes / recipes.length) * 100) : 0}%`,
              }}
            />
          </div>
        </button>

        <div className="biorg-enter mt-stagger-4 mt-card mt-card-hover p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-[#4E627E]">Lotes producidos</span>
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#092A58] to-[#087BFF] text-white flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="font-mono tabular-nums text-2xl font-bold text-[#092A58]">
            <AnimatedInt value={batches.length} />
          </div>
          <div className="mt-3 text-xs text-[#667A96] font-mono tabular-nums truncate">
            {formatCurrency(stats.totalProducedCost, currency)} costo acumulado
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-[#EBF3FE] overflow-hidden">
            <div
              className="mt-bar-enter h-full rounded-full bg-gradient-to-r from-[#087BFF] to-[#48C5FF]"
              style={{ width: batches.length > 0 ? '100%' : '8%' }}
            />
          </div>
        </div>
      </div>

      {/* Production orders status banner */}
      <div className="biorg-enter mt-stagger-4 grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-5 rounded-2xl p-6 text-white bg-gradient-to-br from-[#092A58] via-[#0B397A] to-[#087BFF] shadow-[0_18px_40px_-20px_rgba(9,42,88,0.55)] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 text-xs text-[#BFE3FF] mb-3">
              <span className="font-semibold">Orden de producción activa</span>
              <span className="font-mono tabular-nums">
                {activeOrderMeta?.status || 'Abierta'}
              </span>
            </div>
            <div className="font-display text-lg font-bold leading-snug">
              {activeOrderMeta?.product || 'Fórmula maestra en preparación'}
            </div>
            <div className="mt-2 text-xs text-[#D6EBFF] flex flex-wrap items-center gap-2 font-mono tabular-nums">
              <span>{activeOrderMeta?.orderNumber || 'Sin asignar'}</span>
              <span aria-hidden="true">·</span>
              <span>{activeOrderMeta?.lotCode || 'Sin lote'}</span>
              <span aria-hidden="true">·</span>
              <span>{formatNumber(activeOrderMeta?.targetLiters || 30, 1)} L</span>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('master')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-white text-[#092A58] hover:bg-[#EBF3FE] rounded-xl whitespace-nowrap"
            >
              Abrir orden activa
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-white/12 hover:bg-white/20 border border-white/20 rounded-xl whitespace-nowrap"
            >
              Ver historial ({orderSummary.totalArchived})
            </button>
          </div>
        </div>

        <div className="xl:col-span-7 mt-card p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-sm font-bold text-[#092A58]">
                Estado de órdenes archivadas
              </h2>
              <p className="text-xs text-[#667A96] mt-0.5 font-mono tabular-nums">
                {orderSummary.totalArchived} órdenes registradas · {formatNumber(orderSummary.totalVolumeL, 1)} L acumulados
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-semibold text-[#087BFF] hover:underline whitespace-nowrap"
            >
              Gestionar historial
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {ORDER_STATUS_META.map((item) => {
              const count = orderSummary.counts[item.key];
              const pct =
                orderSummary.totalArchived > 0
                  ? Math.round((count / orderSummary.totalArchived) * 100)
                  : 0;
              return (
                <div key={item.key} className="space-y-1.5">
                  <div className="text-xs text-[#4E627E] font-medium">{item.label}</div>
                  <div className={`font-mono tabular-nums text-xl font-bold ${item.textColor}`}>
                    {count}
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#EBF3FE] overflow-hidden">
                    <div
                      className="mt-bar-enter h-full rounded-full"
                      style={{
                        width: `${orderSummary.totalArchived > 0 ? Math.max(pct, count > 0 ? 8 : 0) : 0}%`,
                        backgroundColor: item.barColor,
                      }}
                    />
                  </div>
                  <div className="text-xs text-[#667A96] font-mono tabular-nums">
                    {pct}% del total
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Quick access modules */}
      <div className="biorg-enter mt-stagger-5 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        {quickActions.map((qa) => {
          const Icon = qa.icon;
          return (
            <button
              key={qa.id}
              type="button"
              onClick={() => onNavigate(qa.id)}
              className="mt-card mt-card-hover p-3.5 text-left flex items-center gap-3 group"
            >
              <div className="w-9 h-9 rounded-xl bg-[#EBF3FE] text-[#087BFF] group-hover:bg-[#087BFF] group-hover:text-white flex items-center justify-center transition-colors shrink-0">
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#092A58] truncate">{qa.label}</div>
                <div className="text-xs text-[#667A96] truncate">{qa.detail}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Charts row */}
      <div className="biorg-enter mt-stagger-5 grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="mt-card p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-sm font-bold text-[#092A58]">
                Stock actual vs. mínimo requerido
              </h2>
              <p className="text-xs text-[#667A96] mt-0.5">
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
                <CartesianGrid strokeDasharray="3 3" stroke="#DCE6F3" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#4E627E', fontSize: 11 }}
                  axisLine={{ stroke: '#DCE6F3' }}
                  tickLine={false}
                  angle={-18}
                  textAnchor="end"
                  height={48}
                />
                <YAxis
                  tick={{ fill: '#667A96', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #C2D4EA',
                    backgroundColor: 'rgba(255,255,255,0.96)',
                    boxShadow: '0 10px 28px -12px rgba(9,42,88,0.25)',
                    fontSize: '12px',
                    color: '#092A58',
                  }}
                />
                <Bar
                  dataKey="Stock"
                  fill="#087BFF"
                  radius={[6, 6, 0, 0]}
                  animationDuration={650}
                />
                <Bar
                  dataKey="Mínimo"
                  fill="#48C5FF"
                  radius={[6, 6, 0, 0]}
                  animationDuration={750}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="mt-card p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-sm font-bold text-[#092A58]">
                Valor del inventario por categoría
              </h2>
              <p className="text-xs text-[#667A96] mt-0.5">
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
                <CartesianGrid strokeDasharray="3 3" stroke="#DCE6F3" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fill: '#667A96', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => formatNumber(Number(v), 0)}
                />
                <YAxis
                  dataKey="category"
                  type="category"
                  width={116}
                  tick={{ fill: '#092A58', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value), currency)}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #C2D4EA',
                    backgroundColor: 'rgba(255,255,255,0.96)',
                    boxShadow: '0 10px 28px -12px rgba(9,42,88,0.25)',
                    fontSize: '12px',
                    color: '#092A58',
                  }}
                />
                <Bar dataKey="Valor" radius={[0, 6, 6, 0]} animationDuration={680}>
                  {categoryChartData.map((entry, idx) => (
                    <Cell
                      key={entry.category}
                      fill={categoryColors[idx % categoryColors.length]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Lower operational grid */}
      <div className="biorg-enter mt-stagger-6 grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Priority alerts */}
        <div className="mt-card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#DCE6F3] bg-[#F3F7FC]/60">
            <h2 className="font-display text-sm font-bold text-[#092A58]">
              Alertas prioritarias de reposición
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="text-xs font-semibold text-[#087BFF] hover:underline whitespace-nowrap"
            >
              Ver todas
            </button>
          </div>
          {alertItems.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-[#4E627E]">
              Todos los materiales se encuentran por encima de su stock mínimo.
            </div>
          ) : (
            <div className="divide-y divide-[#DCE6F3]">
              {alertItems.slice(0, 5).map((mat) => {
                const status = getStockStatus(mat.stock, mat.minStock);
                const suggested = Math.max(mat.minStock * 2 - mat.stock, mat.minStock);
                const ratio =
                  mat.minStock > 0
                    ? Math.max(0, Math.min(100, Math.round((mat.stock / mat.minStock) * 100)))
                    : 0;
                return (
                  <div
                    key={mat.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[#F3F7FC]/65 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-[#092A58] truncate">
                        {mat.name}
                      </div>
                      <div className="text-xs text-[#667A96] mt-0.5 flex items-center gap-1.5">
                        <span
                          className={`font-semibold ${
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
                      <div className="mt-1.5 h-1 w-full max-w-[200px] rounded-full bg-[#EBF3FE] overflow-hidden">
                        <div
                          className="mt-bar-enter h-full rounded-full"
                          style={{
                            width: `${ratio}%`,
                            backgroundColor: status === 'agotado' ? '#DC2626' : '#F59E0B',
                          }}
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAdjustStock(mat, suggested)}
                      className="px-3 py-1.5 text-xs font-semibold text-[#087BFF] border border-[#B9D4F5] bg-[#EBF3FE] hover:bg-[#087BFF] hover:text-white rounded-lg whitespace-nowrap shrink-0"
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
        <div className="mt-card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#DCE6F3] bg-[#F3F7FC]/60">
            <h2 className="font-display text-sm font-bold text-[#092A58]">
              Actividad reciente
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('scanner')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#087BFF] hover:underline whitespace-nowrap"
            >
              <ScanBarcode className="w-3.5 h-3.5" />
              Escanear
            </button>
          </div>
          {movements.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-[#4E627E]">
              Los movimientos de entrada, salida y producción aparecerán aquí en tiempo real.
            </div>
          ) : (
            <div className="divide-y divide-[#DCE6F3]">
              {movements.slice(0, 6).map((mv) => {
                const isIncoming = mv.type === 'entrada' || mv.type === 'produccion_alta';
                const isOutgoing = mv.type === 'salida' || mv.type === 'produccion_consumo';
                return (
                  <div
                    key={mv.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[#F3F7FC]/65 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#092A58] truncate">
                        {mv.materialName}
                      </div>
                      <div className="text-xs text-[#667A96] mt-0.5 flex items-center gap-1.5">
                        <span>{MOVEMENT_LABELS[mv.type]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDateTime(mv.createdAt)}</span>
                      </div>
                    </div>
                    <div
                      className={`font-mono tabular-nums text-xs font-bold flex items-center gap-1 shrink-0 ${
                        isIncoming
                          ? 'text-[#15803D]'
                          : isOutgoing
                            ? 'text-[#B91C1C]'
                            : 'text-[#092A58]'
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
