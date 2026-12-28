import { useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { executeProductionBatch } from '../lib/workshopService';
import { formatCurrency, formatNumber, roundNum } from '../lib/validation';
import type { CurrencyCode, Material, Recipe } from '../types/workshop';

interface RunBatchModalProps {
  uid: string;
  currency: CurrencyCode;
  recipe: Recipe;
  materials: Material[];
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export function RunBatchModal({
  uid,
  currency,
  recipe,
  materials,
  onClose,
  onSuccess,
}: RunBatchModalProps) {
  const [multiplier, setMultiplier] = useState('1');
  const [notes, setNotes] = useState('');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mult = Math.max(0, Number(multiplier) || 0);
  const materialsMap = useMemo(
    () => new Map(materials.map((m) => [m.id, m])),
    [materials]
  );

  const requirements = useMemo(() => {
    const grouped = new Map<string, number>();
    for (const ing of recipe.ingredients) {
      grouped.set(ing.materialId, roundNum((grouped.get(ing.materialId) || 0) + ing.quantity * mult, 3));
    }
    return Array.from(grouped.entries()).map(([materialId, needed]) => {
      const mat = materialsMap.get(materialId);
      const available = mat?.stock ?? 0;
      const missing = !mat;
      const enough = !missing && available >= needed;
      return {
        materialId,
        name: mat?.name || 'Material eliminado',
        sku: mat?.sku || '-',
        unit: mat?.unit || 'pz',
        needed,
        available,
        unitCost: mat?.unitCost ?? 0,
        lineCost: roundNum(needed * (mat?.unitCost ?? 0), 2),
        missing,
        enough,
      };
    });
  }, [recipe.ingredients, materialsMap, mult]);

  const canRun = mult > 0 && requirements.every((r) => r.enough);
  const totalMaterialsCost = requirements.reduce((s, r) => s + r.lineCost, 0);
  const laborCost = roundNum(recipe.estimatedLaborCost * mult, 2);
  const totalCost = roundNum(totalMaterialsCost + laborCost, 2);
  const producedQty = roundNum(recipe.yieldQty * mult, 3);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setRunning(true);
    try {
      const batchCode = await executeProductionBatch(uid, recipe, materials, mult, notes);
      onSuccess(
        `Lote ${batchCode} ejecutado: ${formatNumber(producedQty)} ${recipe.yieldUnit} de ${recipe.name}.`
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo ejecutar el lote.');
    } finally {
      setRunning(false);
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
          <div>
            <h2 className="font-display text-base font-bold text-[#092A58]">
              Ejecutar lote de producción
            </h2>
            <p className="text-xs text-[#4E627E] mt-0.5">
              {recipe.code} · {recipe.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#4E627E] hover:text-[#092A58] hover:bg-white rounded-lg"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div>
              <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
                Número de lotes (multiplicador)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="any"
                  min="0.1"
                  required
                  value={multiplier}
                  onChange={(e) => setMultiplier(e.target.value)}
                  className="w-28 px-3 py-2 text-sm font-mono tabular-nums text-[#092A58] border border-[#C2D4EA] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#087BFF]/25 focus:border-[#087BFF]"
                />
                <div className="flex items-center gap-1">
                  {['0.5', '1', '2', '5'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setMultiplier(preset)}
                      className={`px-2.5 py-1.5 text-xs font-mono font-semibold rounded-lg border transition-colors ${
                        multiplier === preset
                          ? 'bg-[#087BFF] text-white border-[#087BFF]'
                          : 'bg-white text-[#4E627E] border-[#C2D4EA] hover:bg-[#EBF3FE] hover:text-[#092A58]'
                      }`}
                    >
                      {preset}×
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-4 py-2.5 bg-[#F3F7FC] border border-[#DCE6F3] rounded-xl text-xs flex items-center justify-between">
              <span className="text-[#4E627E]">Rendimiento estimado</span>
              <span className="font-mono tabular-nums text-sm font-bold text-[#092A58]">
                {formatNumber(producedQty)} {recipe.yieldUnit}
              </span>
            </div>
          </div>

          <div className="border border-[#DCE6F3] rounded-xl overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-[#092A58] text-white">
                <tr>
                  <th className="text-left font-semibold px-3 py-2.5">Insumo</th>
                  <th className="text-right font-semibold px-3 py-2.5">Requerido</th>
                  <th className="text-right font-semibold px-3 py-2.5">Disponible</th>
                  <th className="text-right font-semibold px-3 py-2.5">Costo</th>
                  <th className="text-right font-semibold px-3 py-2.5">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE6F3]">
                {requirements.map((row) => (
                  <tr key={row.materialId} className="hover:bg-[#F3F7FC]/60">
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-[#092A58]">{row.name}</div>
                      <div className="font-mono text-[#667A96]">{row.sku}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#092A58]">
                      {formatNumber(row.needed)} {row.unit}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#4E627E]">
                      {formatNumber(row.available)} {row.unit}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#092A58]">
                      {formatCurrency(row.lineCost, currency)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {row.enough ? (
                        <span className="inline-flex items-center gap-1 text-[#15803D] font-semibold whitespace-nowrap">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          OK
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#B91C1C] font-semibold whitespace-nowrap">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Falta stock
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-3 gap-4 px-4 py-3 bg-[#F3F7FC] border border-[#DCE6F3] rounded-xl text-xs">
            <div>
              <div className="text-[#4E627E]">Materiales</div>
              <div className="font-mono tabular-nums text-sm font-bold text-[#092A58] mt-0.5">
                {formatCurrency(totalMaterialsCost, currency)}
              </div>
            </div>
            <div>
              <div className="text-[#4E627E]">Mano de obra</div>
              <div className="font-mono tabular-nums text-sm font-bold text-[#092A58] mt-0.5">
                {formatCurrency(laborCost, currency)}
              </div>
            </div>
            <div>
              <div className="text-[#4E627E]">Costo total lote</div>
              <div className="font-mono tabular-nums text-sm font-bold text-[#087BFF] mt-0.5">
                {formatCurrency(totalCost, currency)}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
              Notas del lote (opcional)
            </label>
            <input
              type="text"
              maxLength={400}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Orden de cliente #402, turno mañana"
              className="w-full px-3.5 py-2 text-sm text-[#092A58] border border-[#C2D4EA] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#087BFF]/25 focus:border-[#087BFF]"
            />
          </div>

          {!canRun && mult > 0 && (
            <p className="text-xs text-[#B91C1C] font-medium">
              No hay suficiente stock para cubrir todos los insumos de este lote. Registra una entrada primero o reduce el multiplicador.
            </p>
          )}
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
              disabled={running || !canRun}
              className="px-4 py-2 text-sm font-semibold mt-btn-primary disabled:opacity-50 rounded-xl whitespace-nowrap"
            >
              {running ? 'Procesando...' : 'Ejecutar lote y descontar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
