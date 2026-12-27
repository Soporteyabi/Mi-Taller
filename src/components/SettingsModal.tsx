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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md bg-white border border-[#E4E7EC] rounded-lg"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E4E7EC]">
          <h2 className="font-display text-base font-semibold text-[#111827]">
            Configuración del taller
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#374151] mb-1.5">
              Nombre del taller (aparece en reportes PDF y Excel)
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={workshopName}
              onChange={(e) => setWorkshopName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151] mb-1.5">
              Moneda de operación
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="w-full px-3 py-2 text-sm border border-[#D1D5DB] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="p-3.5 bg-[#F9FAFB] border border-[#E4E7EC] rounded-md">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={stockTrackingEnabled}
                onChange={(e) => setStockTrackingEnabled(e.target.checked)}
                className="mt-0.5 rounded border-[#D1D5DB] text-[#1D4ED8]"
              />
              <div>
                <div className="text-xs font-semibold text-[#111827]">
                  Habilitar control de stock (entradas y salidas)
                </div>
                <div className="text-xs text-[#6B7280] mt-0.5 leading-snug">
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
              className="px-4 py-2 text-sm font-medium text-[#374151] hover:bg-[#F3F4F6] rounded-md whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-md whitespace-nowrap"
            >
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
