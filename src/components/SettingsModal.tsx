import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { updateWorkshopSettings } from '../lib/workshopService';
import { CURRENCIES, type CurrencyCode, type WorkshopSettings } from '../types/workshop';

interface SettingsModalProps {
  uid: string;
  settings: WorkshopSettings;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export function SettingsModal({ uid, settings, onClose, onSuccess }: SettingsModalProps) {
  const [workshopName, setWorkshopName] = useState(settings.workshopName || 'Mi Taller');
  const [currency, setCurrency] = useState<CurrencyCode>(settings.currency || 'MXN');
  const [stockTrackingEnabled, setStockTrackingEnabled] = useState<boolean>(
    settings.stockTrackingEnabled !== false
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await updateWorkshopSettings(
        uid,
        workshopName,
        currency,
        settings.seeded,
        stockTrackingEnabled
      );
      onSuccess(
        stockTrackingEnabled
          ? 'Configuración guardada. Control de stock habilitado.'
          : 'Configuración guardada. Modo recetas informativas (stock inhabilitado).'
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la configuración.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#092A58]/45 backdrop-blur-[3px] p-4 biorg-fade-in">
      <div
        role="dialog"
        aria-modal="true"
        className="mt-modal-in w-full max-w-md bg-white border border-[#DCE6F3] rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#DCE6F3] bg-[#F3F7FC]/70">
          <h2 className="font-display text-base font-bold text-[#092A58]">
            Configuración del taller
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#4E627E] hover:text-[#092A58] hover:bg-white rounded-lg"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
              Nombre del taller (aparece en reportes PDF y Excel)
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={workshopName}
              onChange={(e) => setWorkshopName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm text-[#092A58] border border-[#C2D4EA] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#087BFF]/25 focus:border-[#087BFF]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#092A58] mb-1.5">
              Moneda de operación
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="w-full px-3.5 py-2 text-sm text-[#092A58] border border-[#C2D4EA] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#087BFF]/25 focus:border-[#087BFF]"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="p-3.5 bg-[#F3F7FC] border border-[#DCE6F3] rounded-xl">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={stockTrackingEnabled}
                onChange={(e) => setStockTrackingEnabled(e.target.checked)}
                className="mt-0.5 rounded border-[#C2D4EA] text-[#087BFF] focus:ring-[#087BFF]"
              />
              <div>
                <div className="text-xs font-semibold text-[#092A58]">
                  Habilitar control de stock (entradas y salidas)
                </div>
                <div className="text-xs text-[#4E627E] mt-0.5 leading-snug">
                  Si lo desactivas, tus datos de inventario no se borran; simplemente
                  se ocultan las pantallas de stock, entradas, salidas, escáner y
                  alertas para usar las fórmulas en modo informativo.
                </div>
              </div>
            </label>
          </div>

          {error && <p className="text-xs text-[#B91C1C] font-medium">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#4E627E] hover:bg-[#F3F7FC] hover:text-[#092A58] rounded-xl whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-semibold mt-btn-primary disabled:opacity-60 rounded-xl whitespace-nowrap"
            >
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
