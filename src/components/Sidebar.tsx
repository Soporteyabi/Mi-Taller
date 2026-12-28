import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  FileSpreadsheet,
  FlaskConical,
  HardDrive,
  History,
  LogOut,
  Package,
  ScanBarcode,
  Settings,
  ShoppingCart,
  TestTube2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AppTab, WorkshopSettings } from '../types/workshop';

interface SidebarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  alertCount: number;
  settings: WorkshopSettings;
  user: User;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenSettings: () => void;
  onToggleStock: () => void;
  onLogout: () => void;
}

const ALL_NAV_ITEMS: {
  id: AppTab;
  label: string;
  icon: typeof BarChart3;
  stockOnly?: boolean;
}[] = [
  { id: 'master', label: 'Fórmula maestra', icon: FlaskConical },
  { id: 'history', label: 'Historial', icon: History },
  { id: 'purchase', label: 'Orden de compra', icon: ShoppingCart },
  { id: 'process', label: 'Proceso y calidad', icon: ClipboardCheck },
  { id: 'lab', label: 'Criterios y ensayos', icon: TestTube2 },
  { id: 'dashboard', label: 'Panel en vivo', icon: BarChart3 },
  { id: 'recipes', label: 'Fórmulas', icon: BookOpen },
  { id: 'drive', label: 'Órdenes Drive', icon: HardDrive },
  { id: 'inventory', label: 'Inventario', icon: Package, stockOnly: true },
  { id: 'scanner', label: 'Escáner', icon: ScanBarcode, stockOnly: true },
  { id: 'alerts', label: 'Alertas', icon: AlertTriangle, stockOnly: true },
  { id: 'reports', label: 'Reportes', icon: FileSpreadsheet },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  alertCount,
  settings,
  user,
  mobileOpen,
  onCloseMobile,
  onOpenSettings,
  onToggleStock,
  onLogout,
}: SidebarProps) {
  const stockEnabled = settings.stockTrackingEnabled !== false;
  const visibleItems = ALL_NAV_ITEMS.filter(
    (item) => !item.stockOnly || stockEnabled
  );

  const navContent = (
    <div className="h-full flex flex-col bg-[#010101] text-[#EFEFEF] border-r border-white/10">
      <div className="h-16 px-6 flex items-center justify-between border-b border-white/10">
        <span className="font-display text-lg font-bold tracking-tight text-[#EFEFEF] whitespace-nowrap">
          Mi Taller
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 text-[#A9AD9D] hover:text-white rounded-md"
          aria-label="Cerrar menú"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Navegación principal">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                onCloseMobile();
              }}
              className={`group w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-md whitespace-nowrap transition-[transform,background-color,color] duration-150 ${
                isActive
                  ? 'bg-[#3A441E] text-white'
                  : 'text-[#A9AD9D] hover:bg-white/5 hover:text-[#EFEFEF] hover:translate-x-[2px]'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    isActive ? 'text-[#C8CE9E]' : 'text-[#7A8452] group-hover:text-[#EFEFEF]'
                  }`}
                />
                <span>{item.label}</span>
              </span>
              {item.id === 'alerts' && alertCount > 0 && (
                <span className="font-mono tabular-nums text-xs font-semibold text-[#FDE68A]">
                  {alertCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4 space-y-2.5">
        <button
          type="button"
          onClick={onToggleStock}
          className="w-full flex items-center justify-between px-3 py-2 text-xs rounded-md border border-white/12 bg-white/5 hover:bg-white/10 transition-colors"
        >
          <span className="text-[#EFEFEF] font-medium">Stock / E·S</span>
          <span
            className={`font-semibold ${
              stockEnabled ? 'text-[#B5BE86]' : 'text-[#A9AD9D]'
            }`}
          >
            {stockEnabled ? 'Activo' : 'Inhabilitado'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full flex items-center justify-between px-3 py-2 text-xs text-[#A9AD9D] hover:bg-white/5 hover:text-[#EFEFEF] rounded-md transition-colors"
        >
          <span className="truncate font-medium">
            {settings.workshopName} · {settings.currency}
          </span>
          <Settings className="w-3.5 h-3.5 shrink-0 ml-2" />
        </button>

        <div className="flex items-center justify-between gap-2 px-2 pt-2 border-t border-white/10">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#EFEFEF] truncate">
              {user.displayName || 'Operador'}
            </div>
            <div className="text-xs text-[#A9AD9D] truncate">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="p-2 text-[#A9AD9D] hover:text-[#FCA5A5] hover:bg-white/10 rounded-md transition-colors shrink-0"
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-60 shrink-0 h-screen sticky top-0">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="biorg-fade-in fixed inset-0 bg-black/60 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="biorg-drawer-in relative w-64 max-w-[82vw] h-full">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
