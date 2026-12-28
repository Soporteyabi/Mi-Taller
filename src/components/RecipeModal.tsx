import { useMemo, useState, type FormEvent } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { createRecipe, updateRecipe } from '../lib/workshopService';
import { calcRecipeCost, formatCurrency, sanitizeCode } from '../lib/validation';
import {
  UNITS,
  type CurrencyCode,
  type Material,
  type Recipe,
  type RecipeIngredient,
  type UnitType,
} from '../types/workshop';

interface RecipeModalProps {
  uid: string;
  currency: CurrencyCode;
  materials: Material[];
  recipe?: Recipe | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export function RecipeModal({
  uid,
  currency,
  materials,
  recipe,
  onClose,
  onSuccess,
}: RecipeModalProps) {
  const isEditing = Boolean(recipe);
  const [name, setName] = useState(recipe?.name || '');
  const [code, setCode] = useState(recipe?.code || '');
  const [category, setCategory] = useState(recipe?.category || 'Producción');
  const [yieldQty, setYieldQty] = useState(recipe ? String(recipe.yieldQty) : '10');
  const [yieldUnit, setYieldUnit] = useState<UnitType>(recipe?.yieldUnit || 'L');
  const [outputMaterialId, setOutputMaterialId] = useState(recipe?.outputMaterialId || '');
  const [estimatedLaborCost, setEstimatedLaborCost] = useState(
    recipe ? String(recipe.estimatedLaborCost) : '0'
  );
  const [instructions, setInstructions] = useState(recipe?.instructions || '');
  const [active, setActive] = useState(recipe ? recipe.active : true);
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>(
    recipe?.ingredients?.length
      ? recipe.ingredients
      : materials.length > 0
        ? [
            {
              materialId: materials[0].id,
              materialName: materials[0].name,
              quantity: 1,
              unit: materials[0].unit,
            },
          ]
        : []
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const materialsMap = useMemo(
    () => new Map(materials.map((m) => [m.id, m])),
    [materials]
  );

  const costs = useMemo(
    () =>
      calcRecipeCost(
        ingredients,
        materialsMap,
        Number(estimatedLaborCost) || 0,
        Number(yieldQty) || 1
      ),
    [ingredients, materialsMap, estimatedLaborCost, yieldQty]
  );

  const finishedCandidates = useMemo(
    () => materials.filter((m) => m.category === 'Producto Terminado'),
    [materials]
  );

  const addIngredient = () => {
    if (materials.length === 0 || ingredients.length >= 40) return;
    const firstUnused =
      materials.find((m) => !ingredients.some((i) => i.materialId === m.id)) ||
      materials[0];
    setIngredients((prev) => [
      ...prev,
      {
        materialId: firstUnused.id,
        materialName: firstUnused.name,
        quantity: 1,
        unit: firstUnused.unit,
      },
    ]);
  };

  const updateIngredient = (
    idx: number,
    patch: Partial<{ materialId: string; quantity: number }>
  ) => {
    setIngredients((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        if (patch.materialId) {
          const found = materialsMap.get(patch.materialId);
          return found
            ? {
                ...row,
                materialId: found.id,
                materialName: found.name,
                unit: found.unit,
              }
            : row;
        }
        return { ...row, ...patch };
      })
    );
  };

  const removeIngredient = (idx: number) => {
    setIngredients((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = {
        name,
        code: sanitizeCode(code || `FRM-${Date.now().toString().slice(-4)}`),
        category,
        yieldQty: Number(yieldQty),
        yieldUnit,
        outputMaterialId,
        estimatedLaborCost: Number(estimatedLaborCost) || 0,
        instructions,
        ingredients,
        active,
      };
      if (isEditing && recipe) {
        await updateRecipe(recipe.id, payload);
        onSuccess(`Fórmula "${name.trim()}" actualizada.`);
      } else {
        await createRecipe(uid, payload);
        onSuccess(`Fórmula "${name.trim()}" guardada.`);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la fórmula.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-3xl bg-white border border-[#D4D7CD] rounded-lg my-8"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#D4D7CD]">
          <h2 className="font-display text-base font-semibold text-[#111827]">
            {isEditing ? 'Editar fórmula de producción' : 'Nueva fórmula de producción'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#6B7280] hover:text-[#111827] rounded-md"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#374151] mb-1.5">
                Nombre de la fórmula *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Recubrimiento Epóxico Blanco"
                className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-md focus:outline-none focus:ring-2 focus:ring-[#7A8452]/25 focus:border-[#3A441E]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#374151] mb-1.5">
                Código *
              </label>
              <input
                type="text"
                required
                maxLength={40}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="FRM-EPX-01"
                className="w-full px-3 py-2 text-sm font-mono uppercase border border-[#D1D5DB] rounded-md focus:outline-none focus:ring-2 focus:ring-[#7A8452]/25 focus:border-[#3A441E]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#374151] mb-1.5">
                Categoría
              </label>
              <input
                type="text"
                maxLength={60}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Ej. Recubrimientos"
                className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-md focus:outline-none focus:ring-2 focus:ring-[#7A8452]/25 focus:border-[#3A441E]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1.5">
                  Rendimiento *
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.001"
                  required
                  value={yieldQty}
                  onChange={(e) => setYieldQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#D1D5DB] rounded-md focus:outline-none focus:ring-2 focus:ring-[#7A8452]/25 focus:border-[#3A441E]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1.5">
                  Unidad
                </label>
                <select
                  value={yieldUnit}
                  onChange={(e) => setYieldUnit(e.target.value as UnitType)}
                  className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#7A8452]/25 focus:border-[#3A441E]"
                >
                  {UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#374151] mb-1.5">
                Mano de obra / lote
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={estimatedLaborCost}
                onChange={(e) => setEstimatedLaborCost(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#D1D5DB] rounded-md focus:outline-none focus:ring-2 focus:ring-[#7A8452]/25 focus:border-[#3A441E]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#374151] mb-1.5">
                Sumar rendimiento al producto terminado (opcional)
              </label>
              <select
                value={outputMaterialId}
                onChange={(e) => setOutputMaterialId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#7A8452]/25 focus:border-[#3A441E]"
              >
                <option value="">No vincular a un SKU de producto terminado</option>
                {(finishedCandidates.length > 0 ? finishedCandidates : materials).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.sku} · {m.name} ({m.unit})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-sm text-[#374151] cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="rounded border-[#D1D5DB] text-[#1D4ED8]"
                />
                Fórmula activa
              </label>
            </div>
          </div>

          {/* Ingredients section */}
          <div className="border-t border-[#D4D7CD] pt-4">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-sm font-semibold text-[#111827]">
                  Ingredientes e insumos ({ingredients.length}/40)
                </h3>
                <p className="text-xs text-[#6B7280]">
                  Las cantidades se descuentan automáticamente al ejecutar un lote.
                </p>
              </div>
              <button
                type="button"
                onClick={addIngredient}
                disabled={materials.length === 0 || ingredients.length >= 40}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1D4ED8] border border-[#A9AD9D] bg-[#ECEFE6] hover:bg-[#DCE0D3] disabled:opacity-50 rounded-md whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar ingrediente
              </button>
            </div>

            {materials.length === 0 ? (
              <p className="text-xs text-[#B45309] py-3">
                Primero registra al menos un material en el inventario para crear fórmulas.
              </p>
            ) : (
              <div className="space-y-2">
                {ingredients.map((ing, idx) => {
                  const mat = materialsMap.get(ing.materialId);
                  const lineCost = mat ? mat.unitCost * ing.quantity : 0;
                  return (
                    <div
                      key={`${ing.materialId}-${idx}`}
                      className="grid grid-cols-12 gap-2 items-center"
                    >
                      <select
                        value={ing.materialId}
                        onChange={(e) => updateIngredient(idx, { materialId: e.target.value })}
                        className="col-span-6 px-2.5 py-2 text-xs border border-[#D1D5DB] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#7A8452]/25 focus:border-[#3A441E]"
                      >
                        {materials.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.sku} · {m.name} ({formatCurrency(m.unitCost, currency)}/{m.unit})
                          </option>
                        ))}
                      </select>
                      <div className="col-span-3 flex items-center gap-1.5">
                        <input
                          type="number"
                          step="any"
                          min="0.001"
                          required
                          value={ing.quantity}
                          onChange={(e) =>
                            updateIngredient(idx, { quantity: Number(e.target.value) })
                          }
                          className="w-full px-2.5 py-2 text-xs font-mono tabular-nums border border-[#D1D5DB] rounded-md focus:outline-none focus:ring-2 focus:ring-[#7A8452]/25 focus:border-[#3A441E]"
                        />
                        <span className="text-xs text-[#6B7280] w-7 shrink-0">{ing.unit}</span>
                      </div>
                      <div className="col-span-2 text-right font-mono tabular-nums text-xs text-[#374151]">
                        {formatCurrency(lineCost, currency)}
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => removeIngredient(idx)}
                          disabled={ingredients.length <= 1}
                          className="p-1.5 text-[#6B7280] hover:text-[#B91C1C] disabled:opacity-30 rounded"
                          aria-label="Quitar ingrediente"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Live costing strip */}
            <div className="mt-4 grid grid-cols-3 gap-4 px-4 py-3 bg-[#F9FAFB] border border-[#D4D7CD] rounded-md text-xs">
              <div>
                <div className="text-[#6B7280]">Costo materiales</div>
                <div className="font-mono tabular-nums text-sm font-semibold text-[#111827] mt-0.5">
                  {formatCurrency(costs.materialsCost, currency)}
                </div>
              </div>
              <div>
                <div className="text-[#6B7280]">Costo total por lote</div>
                <div className="font-mono tabular-nums text-sm font-semibold text-[#111827] mt-0.5">
                  {formatCurrency(costs.totalCost, currency)}
                </div>
              </div>
              <div>
                <div className="text-[#6B7280]">Costo unitario ({yieldUnit})</div>
                <div className="font-mono tabular-nums text-sm font-semibold text-[#1D4ED8] mt-0.5">
                  {formatCurrency(costs.costPerUnit, currency)}
                </div>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151] mb-1.5">
              Instrucciones / procedimiento
            </label>
            <textarea
              rows={3}
              maxLength={2000}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Pasos de mezclado, temperaturas, tiempos de curado o envasado..."
              className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-md focus:outline-none focus:ring-2 focus:ring-[#7A8452]/25 focus:border-[#3A441E]"
            />
          </div>

          {error && <p className="text-xs text-[#B91C1C] font-medium">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#D4D7CD]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#374151] hover:bg-[#F3F4F6] rounded-md whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || materials.length === 0}
              className="px-4 py-2 text-sm font-medium text-white bg-[#3A441E] hover:bg-[#565E2E] disabled:opacity-60 rounded-md whitespace-nowrap"
            >
              {saving ? 'Guardando...' : isEditing ? 'Guardar cambios' : 'Crear fórmula'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
