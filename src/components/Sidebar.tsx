import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  FileSpreadsheet,
  FlaskConical,
  HardDrive,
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
    <div className="h-full flex flex-col bg-white border-r border-[#E4E7EC]">
      <div className="h-16 px-6 flex items-center justify-between border-b border-[#E4E7EC]">
        <span className="font-display text-lg font-bold tracking-tight text-[#111827] whitespace-nowrap">
          TallerBase
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 text-[#6B7280] hover:text-[#111827] rounded-md"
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
              className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.id === 'alerts' && alertCount > 0 && (
                <span className="font-mono tabular-nums text-xs font-semibold text-[#B45309]">
                  {alertCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-[#E4E7EC] p-4 space-y-2.5">
        <button
          type="button"
          onClick={onToggleStock}
          className="w-full flex items-center justify-between px-3 py-2 text-xs rounded-md border border-[#E4E7EC] bg-[#F9FAFB] hover:bg-[#F3F4F6] transition-colors"
        >
          <span className="text-[#374151] font-medium">Stock / E·S</span>
          <span
            className={`font-semibold ${
              stockEnabled ? 'text-[#15803D]' : 'text-[#6B7280]'
            }`}
          >
            {stockEnabled ? 'Activo' : 'Inhabilitado'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full flex items-center justify-between px-3 py-2 text-xs text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827] rounded-md transition-colors"
        >
          <span className="truncate font-medium">{settings.workshopName} · {settings.currency}</span>
          <Settings className="w-3.5 h-3.5 shrink-0 ml-2" />
        </button>

        <div className="flex items-center justify-between gap-2 px-2 pt-2 border-t border-[#E4E7EC]">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#111827] truncate">
              {user.displayName || 'Operador'}
            </div>
            <div className="text-xs text-[#6B7280] truncate">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="p-2 text-[#6B7280] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md transition-colors shrink-0"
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
            className="fixed inset-0 bg-black/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[82vw] h-full">{navContent}</aside>
        </div>
      )}
    </>
  );
}
