import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Camera,
  CameraOff,
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BarcodeDisplay } from '../components/BarcodeDisplay';
import { formatCurrency, formatNumber, getStockStatus } from '../lib/validation';
import type { CurrencyCode, Material } from '../types/workshop';

interface ScannerViewProps {
  currency: CurrencyCode;
  materials: Material[];
  onAdjustStock: (material: Material, type: 'entrada' | 'salida', reference: string) => void;
  onEditMaterial: (material: Material) => void;
  onCreateWithBarcode: (barcode: string) => void;
}

interface ScanLogItem {
  code: string;
  foundName: string | null;
  time: string;
}

function playBeep(found: boolean) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = found ? 880 : 320;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch {
    // Ignore autoplay errors
  }
}

export function ScannerView({
  currency,
  materials,
  onAdjustStock,
  onEditMaterial,
  onCreateWithBarcode,
}: ScannerViewProps) {
  const [manualCode, setManualCode] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lastCode, setLastCode] = useState<string | null>(null);
  const [matchedMaterialId, setMatchedMaterialId] = useState<string | null>(null);
  const [scanLog, setScanLog] = useState<ScanLogItem[]>([]);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastDecodedRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const materialsRef = useRef<Material[]>(materials);
  materialsRef.current = materials;

  const matchedMaterial = matchedMaterialId
    ? materials.find((m) => m.id === matchedMaterialId) || null
    : null;

  const handleLookup = useCallback(
    (rawCode: string) => {
      const code = rawCode.trim();
      if (!code) return;
      const lower = code.toLowerCase();
      const found = materialsRef.current.find(
        (m) => m.barcode.toLowerCase() === lower || m.sku.toLowerCase() === lower
      );

      setLastCode(code);
      setMatchedMaterialId(found ? found.id : null);
      if (soundEnabled) playBeep(Boolean(found));

      const nowStr = new Intl.DateTimeFormat('es-MX', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(new Date());
      setScanLog((prev) =>
        [{ code, foundName: found?.name || null, time: nowStr }, ...prev].slice(0, 8)
      );
    },
    [soundEnabled]
  );

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        instance.clear();
      } catch {
        // Ignore teardown errors
      }
    }
    setCameraActive(false);
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    await stopCamera();
    try {
      const instance = new Html5Qrcode('tallerbase-qr-reader');
      scannerRef.current = instance;
      await instance.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 250, height: 150 },
        },
        (decodedText) => {
          const now = Date.now();
          if (
            decodedText === lastDecodedRef.current.code &&
            now - lastDecodedRef.current.at < 2000
          ) {
            return;
          }
          lastDecodedRef.current = { code: decodedText, at: now };
          handleLookup(decodedText);
        },
        () => {
          // Ignore non-detection frame callbacks
        }
      );
      setCameraActive(true);
    } catch {
      setCameraError(
        'No se pudo acceder a la cámara. Concede el permiso en tu navegador o usa el lector USB / búsqueda manual.'
      );
      setCameraActive(false);
    }
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, [stopCamera]);

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    handleLookup(manualCode);
    setManualCode('');
    inputRef.current?.focus();
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Scanner column */}
      <div className="xl:col-span-7 space-y-6">
        <div className="bg-white border border-[#DCE6F3] rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#092A58]">
                Escáner de cámara y lector USB
              </h2>
              <p className="text-xs text-[#667A96] mt-0.5">
                Compatible con EAN-13, EAN-8, UPC, Code 128, Code 39 y QR
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSoundEnabled((v) => !v)}
                className="p-2 text-[#4E627E] hover:text-[#092A58] border border-[#C2D4EA] rounded-md"
                title={soundEnabled ? 'Silenciar aviso' : 'Activar sonido'}
                aria-label={soundEnabled ? 'Silenciar aviso' : 'Activar sonido'}
              >
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4" />
                ) : (
                  <VolumeX className="w-4 h-4" />
                )}
              </button>
              {cameraActive ? (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#B91C1C] border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] rounded-md whitespace-nowrap"
                >
                  <CameraOff className="w-4 h-4" />
                  Detener cámara
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startCamera}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#092A58] hover:bg-[#0066DB] rounded-md whitespace-nowrap"
                >
                  <Camera className="w-4 h-4" />
                  Activar cámara
                </button>
              )}
            </div>
          </div>

          <div
            className={`relative rounded-md overflow-hidden border border-[#DCE6F3] bg-[#092A58] ${
              cameraActive ? 'min-h-[260px]' : 'h-48 flex items-center justify-center'
            }`}
          >
            <div id="tallerbase-qr-reader" className="w-full" />
            {!cameraActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-white/75 px-6 text-center pointer-events-none">
                <Camera className="w-8 h-8 mb-2 opacity-70" />
                <p className="text-sm font-medium text-white">Cámara en espera</p>
                <p className="text-xs text-white/65 mt-1">
                  Presiona &ldquo;Activar cámara&rdquo; o escanea directamente con un lector de código de barras USB.
                </p>
              </div>
            )}
          </div>

          {cameraError && (
            <p className="text-xs text-[#B91C1C] font-medium">{cameraError}</p>
          )}

          {/* USB HID / Manual lookup */}
          <form onSubmit={handleManualSubmit} className="flex gap-2 pt-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#667A96] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Escanea con lector USB o escribe código / SKU y presiona Enter..."
                className="w-full pl-9 pr-3 py-2.5 text-sm font-mono border border-[#C2D4EA] rounded-md focus:outline-none focus:ring-2 focus:ring-[#087BFF]/25 focus:border-[#092A58]"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 text-sm font-medium text-[#092A58] bg-white border border-[#C2D4EA] hover:bg-[#F3F7FC] rounded-md whitespace-nowrap"
            >
              Buscar
            </button>
          </form>

          {materials.length > 0 && (
            <div className="pt-2 border-t border-[#DCE6F3]">
              <div className="text-xs text-[#667A96] mb-2">
                Prueba rápida con un código de tu inventario:
              </div>
              <div className="flex flex-wrap gap-2">
                {materials.slice(0, 4).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleLookup(m.barcode || m.sku)}
                    className="px-2.5 py-1 text-xs font-mono text-[#1E3A5F] bg-[#EBF3FE] hover:bg-[#DCE6F3] rounded transition-colors whitespace-nowrap"
                  >
                    {m.barcode || m.sku}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Result & recent scans column */}
      <div className="xl:col-span-5 space-y-6">
        <div className="bg-white border border-[#DCE6F3] rounded-lg p-5">
          <h2 className="font-display text-sm font-semibold text-[#092A58] mb-4">
            Resultado del escaneo
          </h2>

          {!lastCode ? (
            <div className="py-10 text-center text-sm text-[#667A96]">
              Escanea o ingresa un código de barras para consultar existencias y
              registrar entradas o salidas al instante.
            </div>
          ) : matchedMaterial ? (
            <div className="space-y-4">
              <div>
                <div className="text-xs text-[#667A96] font-mono">
                  {matchedMaterial.sku} · {matchedMaterial.category}
                </div>
                <h3 className="font-display text-lg font-semibold text-[#092A58] mt-0.5">
                  {matchedMaterial.name}
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-3 py-3 px-4 bg-[#F3F7FC] border border-[#DCE6F3] rounded-md text-xs">
                <div>
                  <div className="text-[#667A96]">Stock actual</div>
                  <div className="font-mono tabular-nums text-lg font-semibold text-[#092A58] mt-0.5">
                    {formatNumber(matchedMaterial.stock)} {matchedMaterial.unit}
                  </div>
                </div>
                <div>
                  <div className="text-[#667A96]">Estado</div>
                  <div className="mt-1">
                    {(() => {
                      const st = getStockStatus(
                        matchedMaterial.stock,
                        matchedMaterial.minStock
                      );
                      return st === 'agotado' ? (
                        <span className="inline-flex items-center gap-1 text-sm font-semibold text-[#B91C1C]">
                          <AlertTriangle className="w-4 h-4" />
                          Agotado
                        </span>
                      ) : st === 'bajo' ? (
                        <span className="inline-flex items-center gap-1 text-sm font-semibold text-[#B45309]">
                          <AlertTriangle className="w-4 h-4" />
                          Stock bajo
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-sm font-semibold text-[#15803D]">
                          <CheckCircle2 className="w-4 h-4" />
                          Óptimo
                        </span>
                      );
                    })()}
                  </div>
                </div>
              </div>

              <div className="text-xs text-[#4E627E] space-y-1">
                <div>
                  Costo unitario:{' '}
                  <span className="font-mono tabular-nums font-medium text-[#092A58]">
                    {formatCurrency(matchedMaterial.unitCost, currency)}
                  </span>
                </div>
                <div>Ubicación: {matchedMaterial.location || 'Sin asignar'}</div>
                <div>Proveedor: {matchedMaterial.supplier || 'Sin especificar'}</div>
              </div>

              <div className="py-3 bg-[#F3F7FC] border border-[#DCE6F3] rounded-md flex justify-center">
                <BarcodeDisplay
                  value={matchedMaterial.barcode || matchedMaterial.sku}
                  height={44}
                  width={1.6}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onAdjustStock(matchedMaterial, 'entrada', `Escaneo ${lastCode}`)
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-md whitespace-nowrap"
                >
                  <ArrowUpRight className="w-4 h-4" />
                  Entrada
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAdjustStock(matchedMaterial, 'salida', `Escaneo ${lastCode}`)
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-sm font-medium text-[#092A58] bg-white border border-[#C2D4EA] hover:bg-[#F3F7FC] rounded-md whitespace-nowrap"
                >
                  <ArrowDownRight className="w-4 h-4" />
                  Salida
                </button>
              </div>
              <button
                type="button"
                onClick={() => onEditMaterial(matchedMaterial)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#4E627E] hover:text-[#092A58] hover:bg-[#EBF3FE] rounded-md"
              >
                <Pencil className="w-3.5 h-3.5" />
                Editar ficha del material
              </button>
            </div>
          ) : (
            <div className="space-y-4 py-4">
              <div className="flex items-start gap-2.5 text-[#B45309]">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-[#092A58]">
                    Código no registrado
                  </div>
                  <div className="text-xs text-[#4E627E] mt-1">
                    No se encontró ningún material con código{' '}
                    <span className="font-mono font-semibold text-[#092A58]">
                      {lastCode}
                    </span>
                    .
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onCreateWithBarcode(lastCode)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#092A58] hover:bg-[#0066DB] rounded-md whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Registrar material con este código
              </button>
            </div>
          )}
        </div>

        {/* Session scan log */}
        <div className="bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
          <div className="px-5 py-3.5 border-b border-[#DCE6F3]">
            <h3 className="font-display text-sm font-semibold text-[#092A58]">
              Últimos escaneos
            </h3>
          </div>
          {scanLog.length === 0 ? (
            <div className="px-5 py-6 text-center text-xs text-[#667A96]">
              Sin lecturas en esta sesión.
            </div>
          ) : (
            <div className="divide-y divide-[#DCE6F3]">
              {scanLog.map((item, idx) => (
                <button
                  key={`${item.code}-${idx}`}
                  type="button"
                  onClick={() => handleLookup(item.code)}
                  className="w-full px-5 py-2.5 text-left flex items-center justify-between gap-3 hover:bg-[#F3F7FC] text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-medium text-[#092A58]">
                      {item.code}
                    </div>
                    <div className={item.foundName ? 'text-[#4E627E] truncate' : 'text-[#B45309]'}>
                      {item.foundName || 'No encontrado'}
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-[#667A96] shrink-0">
                    {item.time}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
