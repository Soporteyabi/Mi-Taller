import { useState } from 'react';
import { AlertCircle, Droplets, Package } from 'lucide-react';
import { signInWithGoogleForWorkspace } from '../lib/firebase';

const HERO_IMAGE = '/src/assets/images/workshop_hero_1798315781834.jpg';

interface AuthGateProps {
  onSignedIn?: (accessToken: string) => void;
}

export function AuthGate({ onSignedIn }: AuthGateProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      const { accessToken } = await signInWithGoogleForWorkspace();
      onSignedIn?.(accessToken);
    } catch (err) {
      const msg =
        err instanceof Error && err.message.includes('popup-closed')
          ? 'Se cerró la ventana de inicio de sesión antes de completar el acceso.'
          : 'No se pudo iniciar sesión con Google. Verifica que las ventanas emergentes estén permitidas e intenta de nuevo.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen mt-canvas-bg flex items-stretch">
      <div className="biorg-enter flex-1 flex flex-col justify-between p-8 sm:p-12 lg:p-16 max-w-2xl mx-auto lg:mx-0 lg:w-1/2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#087BFF] to-[#092A58] text-white flex items-center justify-center shadow-[0_8px_20px_-10px_rgba(8,123,255,0.7)]">
            <Droplets className="w-4.5 h-4.5" />
          </div>
          <span className="font-display text-xl font-bold tracking-tight text-[#092A58]">
            Mi Taller
          </span>
        </div>

        <div className="my-12 lg:my-0 max-w-md">
          <p className="text-xs font-semibold text-[#087BFF] mb-3">
            Control operativo industrial
          </p>
          <h1
            className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#092A58] leading-tight mb-4"
            style={{ textWrap: 'balance' }}
          >
            Fórmulas de producción e inventarios en tiempo real
          </h1>
          <p className="text-base text-[#4E627E] leading-relaxed mb-8">
            Centraliza tus recetas con costeo automático, escanea códigos de barras,
            revisa tus órdenes de producción desde Google Drive y exporta reportes
            ejecutivos en Excel y PDF.
          </p>

          <button
            type="button"
            onClick={handleLogin}
            disabled={loading}
            className="inline-flex items-center justify-center gap-3 w-full sm:w-auto px-6 py-3 text-sm font-semibold text-[#092A58] bg-white border border-[#C2D4EA] hover:border-[#087BFF] hover:bg-[#EBF3FE]/70 disabled:opacity-60 rounded-xl shadow-[0_10px_28px_-18px_rgba(9,42,88,0.35)] transition-all whitespace-nowrap"
          >
            <svg
              version="1.1"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 48 48"
              className="w-4 h-4 shrink-0"
              aria-hidden="true"
            >
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
            </svg>
            <span>{loading ? 'Conectando...' : 'Sign in with Google'}</span>
          </button>

          {error && (
            <div className="mt-4 flex items-start gap-2 text-sm text-[#B91C1C]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="mt-10 pt-6 border-t border-[#DCE6F3] grid grid-cols-3 gap-4 text-xs text-[#4E627E]">
            <div>
              <div className="font-semibold text-[#092A58] mb-1">Recetas y lotes</div>
              <div>Descuento automático por insumo</div>
            </div>
            <div>
              <div className="font-semibold text-[#092A58] mb-1">Código de barras</div>
              <div>Cámara móvil o lector USB</div>
            </div>
            <div>
              <div className="font-semibold text-[#092A58] mb-1">Reportes</div>
              <div>Excel multipestaña y PDF</div>
            </div>
          </div>
        </div>

        <div className="text-xs text-[#667A96]">
          Tus datos se sincronizan en tiempo real y permanecen privados en tu cuenta.
        </div>
      </div>

      <div className="hidden lg:block lg:w-1/2 relative overflow-hidden bg-[#092A58]">
        {!imgFailed ? (
          <img
            src={HERO_IMAGE}
            alt="Taller de formulación y control de materias primas con báscula de precisión"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover opacity-90"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#092A58] via-[#0B3C7D] to-[#087BFF] text-white gap-3">
            <Package className="w-12 h-12 text-[#48C5FF]" />
            <span className="font-display text-lg font-semibold">Mi Taller</span>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#092A58]/92 via-[#092A58]/35 to-[#087BFF]/15 flex items-end p-12">
          <div className="text-white max-w-md bg-[#092A58]/45 backdrop-blur-md border border-white/15 rounded-2xl p-6">
            <p className="text-sm font-medium text-white leading-relaxed">
              &ldquo;Visibilidad exacta de cada kilo, litro y envase antes de
              lanzar el siguiente lote de producción.&rdquo;
            </p>
            <p className="text-xs text-[#48C5FF] mt-2.5 font-medium">
              Inventario · Fórmulas · Reposición · Gerencia
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
