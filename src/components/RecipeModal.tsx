import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Minus, Plus, RotateCcw, Trash2, X } from 'lucide-react';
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
  minimized?: boolean;
  onMinimize?: () => void;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

interface RecipeDraft {
  name: string;
  code: string;
  category: string;
  yieldQty: string;
  yieldUnit: UnitType;
  outputMaterialId: string;
  estimatedLaborCost: string;
  instructions: string;
  active: boolean;
  ingredients: RecipeIngredient[];
}

function getRecipeDraftKey(uid: string, recipe?: Recipe | null): string {
  return `mitaller_draft_recipe_${uid}_${recipe?.id || 'new'}`;
}

function loadRecipeDraft(key: string): RecipeDraft | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as RecipeDraft;
  } catch {
    return null;
  }
}

function clearRecipeDraft(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

const INPUT_CLASS =
  'w-full px-3.5 py-2 text-sm text-[#092A58] border border-[#C2D4EA] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#087BFF]/25 focus:border-[#087BFF]';

export function RecipeModal({
  uid,
  currency,
  materials,
  recipe,
  minimized = false,
  onMinimize,
  onClose,
  onSuccess,
}: RecipeModalProps) {
  const isEditing = Boolean(recipe);
  const draftKey = getRecipeDraftKey(uid, recipe);
  const [initialDraft] = useState<RecipeDraft | null>(() => loadRecipeDraft(draftKey));
  const [restoredFromDraft, setRestoredFromDraft] = useState<boolean>(
    Boolean(initialDraft)
  );

  const defaultIngredients = (): RecipeIngredient[] =>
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
        : [];

  const [name, setName] = useState(initialDraft?.name ?? recipe?.name ?? '');
  const [code, setCode] = useState(initialDraft?.code ?? recipe?.code ?? '');
  const [category, setCategory] = useState(
    initialDraft?.category ?? recipe?.category ?? 'Producción'
  );
  const [yieldQty, setYieldQty] = useState(
    initialDraft?.yieldQty ?? (recipe ? String(recipe.yieldQty) : '10')
  );
  const [yieldUnit, setYieldUnit] = useState<UnitType>(
    initialDraft?.yieldUnit ?? recipe?.yieldUnit ?? 'L'
  );
  const [outputMaterialId, setOutputMaterialId] = useState(
    initialDraft?.outputMaterialId ?? recipe?.outputMaterialId ?? ''
  );
  const [estimatedLaborCost, setEstimatedLaborCost] = useState(
    initialDraft?.estimatedLaborCost ??
      (recipe ? String(recipe.estimatedLaborCost) : '0')
  );
  const [instructions, setInstructions] = useState(
    initialDraft?.instructions ?? recipe?.instructions ?? ''
  );
  const [active, setActive] = useState(
    initialDraft?.active ?? (recipe ? recipe.active : true)
  );
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>(
    initialDraft?.ingredients?.length ? initialDraft.ingredients : defaultIngredients()
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Auto-save draft locally so switching tabs or accidental closes never lose work
  useEffect(() => {
    const hasContent =
      name.trim() !== '' ||
      code.trim() !== '' ||
      instructions.trim() !== '' ||
      isEditing ||
      ingredients.length > 1;
    if (!hasContent) return;
    try {
      const draft: RecipeDraft = {
        name,
        code,
        category,
        yieldQty,
        yieldUnit,
        outputMaterialId,
        estimatedLaborCost,
        instructions,
        active,
        ingredients,
      };
      window.localStorage.setItem(draftKey, JSON.stringify(draft));
    } catch {
      // Ignore storage errors
    }
  }, [
    draftKey,
    isEditing,
    name,
    code,
    category,
    yieldQty,
    yieldUnit,
    outputMaterialId,
    estimatedLaborCost,
    instructions,
    active,
    ingredients,
  ]);

  const handleDiscardDraft = () => {
    clearRecipeDraft(draftKey);
    setRestoredFromDraft(false);
    setName(recipe?.name || '');
    setCode(recipe?.code || '');
    setCategory(recipe?.category || 'Producción');
    setYieldQty(recipe ? String(recipe.yieldQty) : '10');
    setYieldUnit(recipe?.yieldUnit || 'L');
    setOutputMaterialId(recipe?.outputMaterialId || '');
    setEstimatedLaborCost(recipe ? String(recipe.estimatedLaborCost) : '0');
    setInstructions(recipe?.instructions || '');
    setActive(recipe ? recipe.active : true);
    setIngredients(defaultIngredients());
  };

  const handleCancel = () => {
    clearRecipeDraft(draftKey);
    onClose();
  };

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
        clearRecipeDraft(draftKey);
        onSuccess(`Fórmula "${name.trim()}" actualizada.`);
      } else {
        await createRecipe(uid, payload);
        clearRecipeDraft(draftKey);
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
        className="mt-modal-in w-full max-w-3xl bg-white border border-[#DCE6F3] rounded-2xl shadow-2xl overflow-hidden my-8"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#DCE6F3] bg-[#F3F7FC]/70">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-[#092A58] truncate">
              {isEditing ? 'Editar fórmula de producción' : 'Nueva fórmula de producción'}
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

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
                Nombre de la fórmula *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Recubrimiento Epóxico Blanco"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
                Código *
              </label>
              <input
                type="text"
                required
                maxLength={40}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="FRM-EPX-01"
                className={`${INPUT_CLASS} font-mono uppercase`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
                Categoría
              </label>
              <input
                type="text"
                maxLength={60}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Ej. Recubrimientos"
                className={INPUT_CLASS}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
                  Rendimiento *
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.001"
                  required
                  value={yieldQty}
                  onChange={(e) => setYieldQty(e.target.value)}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
                  Unidad
                </label>
                <select
                  value={yieldUnit}
                  onChange={(e) => setYieldUnit(e.target.value as UnitType)}
                  className={INPUT_CLASS}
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
              <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
                Mano de obra / lote
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={estimatedLaborCost}
                onChange={(e) => setEstimatedLaborCost(e.target.value)}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
                Sumar rendimiento al producto terminado (opcional)
              </label>
              <select
                value={outputMaterialId}
                onChange={(e) => setOutputMaterialId(e.target.value)}
                className={INPUT_CLASS}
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
              <label className="inline-flex items-center gap-2 text-sm text-[#092A58] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="rounded border-[#C2D4EA] text-[#087BFF] focus:ring-[#087BFF]"
                />
                Fórmula activa
              </label>
            </div>
          </div>

          {/* Ingredients section */}
          <div className="border-t border-[#DCE6F3] pt-4">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-sm font-bold text-[#092A58]">
                  Ingredientes e insumos ({ingredients.length}/40)
                </h3>
                <p className="text-xs text-[#4E627E]">
                  Las cantidades se descuentan automáticamente al ejecutar un lote.
                </p>
              </div>
              <button
                type="button"
                onClick={addIngredient}
                disabled={materials.length === 0 || ingredients.length >= 40}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#087BFF] border border-[#B9D4F5] bg-[#EBF3FE] hover:bg-[#DCEBFE] disabled:opacity-50 rounded-xl whitespace-nowrap"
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
                        className="col-span-6 px-2.5 py-2 text-xs text-[#092A58] border border-[#C2D4EA] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#087BFF]/25 focus:border-[#087BFF]"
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
                          className="w-full px-2.5 py-2 text-xs font-mono tabular-nums text-[#092A58] border border-[#C2D4EA] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#087BFF]/25 focus:border-[#087BFF]"
                        />
                        <span className="text-xs text-[#4E627E] w-7 shrink-0">{ing.unit}</span>
                      </div>
                      <div className="col-span-2 text-right font-mono tabular-nums text-xs text-[#092A58]">
                        {formatCurrency(lineCost, currency)}
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => removeIngredient(idx)}
                          disabled={ingredients.length <= 1}
                          className="p-1.5 text-[#667A96] hover:text-[#B91C1C] disabled:opacity-30 rounded-lg"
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
            <div className="mt-4 grid grid-cols-3 gap-4 px-4 py-3 bg-[#F3F7FC] border border-[#DCE6F3] rounded-xl text-xs">
              <div>
                <div className="text-[#4E627E]">Costo materiales</div>
                <div className="font-mono tabular-nums text-sm font-bold text-[#092A58] mt-0.5">
                  {formatCurrency(costs.materialsCost, currency)}
                </div>
              </div>
              <div>
                <div className="text-[#4E627E]">Costo total por lote</div>
                <div className="font-mono tabular-nums text-sm font-bold text-[#092A58] mt-0.5">
                  {formatCurrency(costs.totalCost, currency)}
                </div>
              </div>
              <div>
                <div className="text-[#4E627E]">Costo unitario ({yieldUnit})</div>
                <div className="font-mono tabular-nums text-sm font-bold text-[#087BFF] mt-0.5">
                  {formatCurrency(costs.costPerUnit, currency)}
                </div>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
              Instrucciones / procedimiento
            </label>
            <textarea
              rows={3}
              maxLength={2000}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Pasos de mezclado, temperaturas, tiempos de curado o envasado..."
              className={INPUT_CLASS}
            />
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
              disabled={saving || materials.length === 0}
              className="px-4 py-2 text-sm font-semibold mt-btn-primary disabled:opacity-60 rounded-xl whitespace-nowrap"
            >
              {saving ? 'Guardando...' : isEditing ? 'Guardar cambios' : 'Crear fórmula'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
