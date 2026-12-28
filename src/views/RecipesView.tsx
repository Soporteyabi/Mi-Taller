import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Pencil,
  Play,
  Plus,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import { deleteRecipe, toggleRecipeActive } from '../lib/workshopService';
import {
  calcRecipeCost,
  formatCurrency,
  formatDateTime,
  formatNumber,
} from '../lib/validation';
import type {
  CurrencyCode,
  Material,
  ProductionBatch,
  Recipe,
} from '../types/workshop';

interface RecipesViewProps {
  currency: CurrencyCode;
  materials: Material[];
  recipes: Recipe[];
  batches: ProductionBatch[];
  stockTrackingEnabled: boolean;
  onNewRecipe: () => void;
  onEditRecipe: (recipe: Recipe) => void;
  onRunBatch: (recipe: Recipe) => void;
  onNotify: (message: string) => void;
}

export function RecipesView({
  currency,
  materials,
  recipes,
  batches,
  stockTrackingEnabled,
  onNewRecipe,
  onEditRecipe,
  onRunBatch,
  onNotify,
}: RecipesViewProps) {
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const materialsMap = useMemo(
    () => new Map(materials.map((m) => [m.id, m])),
    [materials]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return recipes;
    return recipes.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
    );
  }, [recipes, search]);

  const handleToggle = async (recipe: Recipe) => {
    await toggleRecipeActive(recipe.id, !recipe.active);
    onNotify(
      `Fórmula "${recipe.name}" marcada como ${!recipe.active ? 'activa' : 'inactiva'}.`
    );
  };

  const handleDelete = async (recipe: Recipe) => {
    await deleteRecipe(recipe.id);
    setConfirmDeleteId(null);
    onNotify(`Fórmula "${recipe.name}" eliminada.`);
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-[#DCE6F3] rounded-lg p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#667A96] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar fórmula, código o categoría..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-[#C2D4EA] rounded-md focus:outline-none focus:ring-2 focus:ring-[#087BFF]/25 focus:border-[#092A58]"
          />
        </div>
        <div className="flex items-center gap-2 shrink-0 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium text-[#092A58] bg-white border border-[#C2D4EA] hover:bg-[#F3F7FC] rounded-md transition-colors whitespace-nowrap"
          >
            <Printer className="w-4 h-4 text-[#092A58]" />
            Imprimir
          </button>
          <button
            type="button"
            onClick={onNewRecipe}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#092A58] hover:bg-[#0066DB] rounded-md transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Nueva fórmula
          </button>
        </div>
      </div>

      {/* Recipes list */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#DCE6F3] rounded-lg p-12 text-center text-sm text-[#667A96]">
          {recipes.length === 0
            ? 'Aún no hay fórmulas de producción. Crea una receta para calcular costos automáticamente y descontar insumos por lote.'
            : 'Ninguna fórmula coincide con tu búsqueda.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filtered.map((recipe) => {
            const cost = calcRecipeCost(
              recipe.ingredients,
              materialsMap,
              recipe.estimatedLaborCost,
              recipe.yieldQty
            );
            const isExpanded = expandedId === recipe.id;
            const maxBatches = recipe.ingredients.reduce((min, ing) => {
              const mat = materialsMap.get(ing.materialId);
              if (!mat || ing.quantity <= 0) return 0;
              return Math.min(min, Math.floor(mat.stock / ing.quantity));
            }, Infinity);
            const producible = Number.isFinite(maxBatches) ? maxBatches : 0;

            return (
              <div
                key={recipe.id}
                className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]"
              >
                <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#667A96] mb-1">
                      <span className="font-mono font-medium text-[#1E3A5F]">{recipe.code}</span>
                      <span aria-hidden="true">·</span>
                      <span>{recipe.category}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={recipe.active ? 'text-[#15803D] font-medium' : 'text-[#667A96]'}
                      >
                        {recipe.active ? 'Activa' : 'Inactiva'}
                      </span>
                    </div>
                    <h3 className="font-display text-base font-semibold text-[#092A58]">
                      {recipe.name}
                    </h3>
                    <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#4E627E]">
                      <span>
                        Rendimiento:{' '}
                        <strong className="font-mono tabular-nums text-[#092A58]">
                          {formatNumber(recipe.yieldQty)} {recipe.yieldUnit}
                        </strong>
                      </span>
                      <span>
                        Costo lote:{' '}
                        <strong className="font-mono tabular-nums text-[#092A58]">
                          {formatCurrency(cost.totalCost, currency)}
                        </strong>
                      </span>
                      <span>
                        Costo/{recipe.yieldUnit}:{' '}
                        <strong className="font-mono tabular-nums text-[#1D4ED8]">
                          {formatCurrency(cost.costPerUnit, currency)}
                        </strong>
                      </span>
                      {stockTrackingEnabled && (
                        <span>
                          Stock actual permite:{' '}
                          <strong
                            className={`font-mono tabular-nums ${
                              producible > 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                            }`}
                          >
                            {producible} {producible === 1 ? 'lote' : 'lotes'}
                          </strong>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {stockTrackingEnabled && (
                      <button
                        type="button"
                        onClick={() => onRunBatch(recipe)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#092A58] hover:bg-[#0066DB] rounded-md transition-colors whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Ejecutar lote
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : recipe.id)}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#1E3A5F] border border-[#C2D4EA] hover:bg-[#F3F7FC] rounded-md whitespace-nowrap"
                    >
                      Ingredientes ({recipe.ingredients.length})
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditRecipe(recipe)}
                      className="p-2 text-[#4E627E] hover:text-[#092A58] hover:bg-[#EBF3FE] rounded-md"
                      title="Editar fórmula"
                      aria-label={`Editar ${recipe.name}`}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    {confirmDeleteId === recipe.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDelete(recipe)}
                          className="px-2 py-1 text-xs font-medium text-white bg-[#B91C1C] rounded"
                        >
                          Borrar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 text-xs text-[#4E627E] hover:bg-[#EBF3FE] rounded"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(recipe.id)}
                        className="p-2 text-[#4E627E] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md"
                        title="Eliminar fórmula"
                        aria-label={`Eliminar ${recipe.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-[#DCE6F3] bg-[#F3F7FC] px-5 py-4 space-y-4">
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="text-[#667A96] border-b border-[#DCE6F3]">
                          <tr>
                            <th className="text-left font-medium py-2">Ingrediente</th>
                            <th className="text-right font-medium py-2">Cantidad / lote</th>
                            <th className="text-right font-medium py-2">Stock disponible</th>
                            <th className="text-right font-medium py-2">Costo en fórmula</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#DCE6F3]">
                          {recipe.ingredients.map((ing, i) => {
                            const mat = materialsMap.get(ing.materialId);
                            const lineCost = mat ? mat.unitCost * ing.quantity : 0;
                            const low = !mat || mat.stock < ing.quantity;
                            return (
                              <tr key={`${ing.materialId}-${i}`}>
                                <td className="py-2 font-medium text-[#092A58]">
                                  {mat?.name || ing.materialName}
                                </td>
                                <td className="py-2 text-right font-mono tabular-nums text-[#1E3A5F]">
                                  {formatNumber(ing.quantity)} {ing.unit}
                                </td>
                                <td
                                  className={`py-2 text-right font-mono tabular-nums ${
                                    low ? 'text-[#B91C1C] font-semibold' : 'text-[#15803D]'
                                  }`}
                                >
                                  {mat ? `${formatNumber(mat.stock)} ${mat.unit}` : 'No existe'}
                                </td>
                                <td className="py-2 text-right font-mono tabular-nums text-[#092A58]">
                                  {formatCurrency(lineCost, currency)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {recipe.instructions && (
                      <div>
                        <div className="text-xs font-semibold text-[#1E3A5F] mb-1">
                          Procedimiento
                        </div>
                        <p className="text-xs text-[#4E627E] whitespace-pre-line leading-relaxed">
                          {recipe.instructions}
                        </p>
                      </div>
                    )}

                    <div className="flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => handleToggle(recipe)}
                        className="text-xs font-medium text-[#4E627E] hover:text-[#092A58] underline"
                      >
                        {recipe.active ? 'Marcar como inactiva' : 'Reactivar fórmula'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Batch execution history */}
      <div className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
        <div className="px-5 py-4 border-b border-[#DCE6F3]">
          <h2 className="font-display text-sm font-semibold text-[#092A58]">
            Historial de lotes ejecutados
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F3F7FC] border-b border-[#DCE6F3] text-[#4E627E]">
              <tr>
                <th className="text-left font-medium px-4 py-2.5">Lote</th>
                <th className="text-left font-medium px-4 py-2.5">Fórmula</th>
                <th className="text-right font-medium px-4 py-2.5">Producción</th>
                <th className="text-right font-medium px-4 py-2.5">Costo total</th>
                <th className="text-right font-medium px-4 py-2.5">Costo unit.</th>
                <th className="text-right font-medium px-4 py-2.5">Fecha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE6F3]">
              {batches.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#667A96]">
                    Aún no se han ejecutado lotes de producción.
                  </td>
                </tr>
              ) : (
                batches.slice(0, 15).map((b) => (
                  <tr key={b.id} className="hover:bg-[#F3F7FC]">
                    <td className="px-4 py-2.5 font-mono font-medium text-[#092A58]">
                      {b.batchCode}
                    </td>
                    <td className="px-4 py-2.5 text-[#1E3A5F]">{b.recipeName}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#092A58]">
                      {formatNumber(b.producedQty)} {b.producedUnit}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#092A58]">
                      {formatCurrency(b.totalCost, currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#1D4ED8]">
                      {formatCurrency(b.costPerUnit, currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-[#667A96] whitespace-nowrap">
                      {formatDateTime(b.createdAt)}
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
