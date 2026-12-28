import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  ChevronDown,
  ClipboardCheck,
  Droplets,
  ExternalLink,
  FileSpreadsheet,
  FlaskConical,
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

type CategoryId = 'produccion' | 'calidad' | 'inventario' | 'analisis';

interface NavItem {
  id: AppTab;
  label: string;
  icon: typeof BarChart3;
  stockOnly?: boolean;
}

interface NavCategory {
  id: CategoryId;
  label: string;
  items: NavItem[];
}

const NAV_CATEGORIES: NavCategory[] = [
  {
    id: 'produccion',
    label: 'Producción',
    items: [
      { id: 'master', label: 'Fórmula maestra', icon: FlaskConical },
      { id: 'history', label: 'Historial', icon: History },
      { id: 'purchase', label: 'Orden de compra', icon: ShoppingCart },
      { id: 'recipes', label: 'Fórmulas', icon: BookOpen },
    ],
  },
  {
    id: 'calidad',
    label: 'Calidad y laboratorio',
    items: [
      { id: 'process', label: 'Proceso y calidad', icon: ClipboardCheck },
      { id: 'lab', label: 'Criterios y ensayos', icon: TestTube2 },
    ],
  },
  {
    id: 'inventario',
    label: 'Inventario',
    items: [
      { id: 'inventory', label: 'Inventario', icon: Package, stockOnly: true },
      { id: 'scanner', label: 'Escáner', icon: ScanBarcode, stockOnly: true },
      { id: 'alerts', label: 'Alertas', icon: AlertTriangle, stockOnly: true },
    ],
  },
  {
    id: 'analisis',
    label: 'Análisis y reportes',
    items: [
      { id: 'dashboard', label: 'Panel en vivo', icon: BarChart3 },
      { id: 'reports', label: 'Reportes', icon: FileSpreadsheet },
    ],
  },
];

const STORAGE_KEY = 'mitaller_sidebar_open_cats';

const DEFAULT_OPEN: Record<CategoryId, boolean> = {
  produccion: true,
  calidad: false,
  inventario: false,
  analisis: false,
};

function findCategoryForTab(tab: AppTab): CategoryId | null {
  for (const cat of NAV_CATEGORIES) {
    if (cat.items.some((i) => i.id === tab)) return cat.id;
  }
  return null;
}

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

  const [openCategories, setOpenCategories] = useState<Record<CategoryId, boolean>>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<Record<CategoryId, boolean>>;
        return { ...DEFAULT_OPEN, ...parsed };
      }
    } catch {
      // Ignore storage access errors
    }
    return DEFAULT_OPEN;
  });

  // Always expand the category containing the active module
  useEffect(() => {
    const activeCat = findCategoryForTab(activeTab);
    if (!activeCat) return;
    setOpenCategories((prev) => {
      if (prev[activeCat]) return prev;
      const next = { ...prev, [activeCat]: true };
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage access errors
      }
      return next;
    });
  }, [activeTab]);

  const toggleCategory = (id: CategoryId) => {
    setOpenCategories((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage access errors
      }
      return next;
    });
  };

  const visibleCategories = NAV_CATEGORIES.map((cat) => ({
    ...cat,
    items: cat.items.filter((item) => !item.stockOnly || stockEnabled),
  })).filter((cat) => cat.items.length > 0);

  const navContent = (
    <div className="h-full flex flex-col mt-sidebar-bg text-white border-r border-white/10">
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#48C5FF] to-[#087BFF] flex items-center justify-center shadow-[0_6px_16px_-6px_rgba(72,197,255,0.65)] shrink-0">
            <Droplets className="w-4 h-4 text-[#092A58]" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap truncate">
            Mi Taller
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 text-[#9CC0E8] hover:text-white rounded-lg hover:bg-white/10"
          aria-label="Cerrar menú"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav
        className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto mt-sidebar-scroll"
        aria-label="Navegación principal"
      >
        {visibleCategories.map((cat) => {
          const isOpen = Boolean(openCategories[cat.id]);
          const hasActiveItem = cat.items.some((i) => i.id === activeTab);
          const showAlertSum = cat.id === 'inventario' && alertCount > 0 && !isOpen;
          return (
            <div key={cat.id} className="space-y-0.5">
              <button
                type="button"
                onClick={() => toggleCategory(cat.id)}
                aria-expanded={isOpen}
                className={`w-full flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  hasActiveItem && !isOpen
                    ? 'bg-white/10 text-white'
                    : 'text-[#8AB4E2] hover:bg-white/6 hover:text-white'
                }`}
              >
                <span className="truncate">{cat.label}</span>
                <span className="flex items-center gap-2 shrink-0 ml-2">
                  {showAlertSum && (
                    <span className="font-mono tabular-nums text-[11px] font-bold text-[#FCD34D]">
                      {alertCount}
                    </span>
                  )}
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-[#48C5FF]' : 'text-[#6FA5E0]'
                    }`}
                  />
                </span>
              </button>

              <div className="mt-accordion" data-open={isOpen ? 'true' : 'false'}>
                <div className="mt-accordion-inner">
                  <div className="space-y-0.5 pt-0.5 pb-1.5 pl-1.5">
                    {cat.items.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeTab === item.id;
                      return (
                        <div key={item.id} className="group/row relative flex items-center">
                          <button
                            type="button"
                            onClick={() => {
                              onSelectTab(item.id);
                              onCloseMobile();
                            }}
                            className={`group flex-1 min-w-0 flex items-center justify-between pl-3 pr-8 py-2 text-sm font-medium rounded-xl whitespace-nowrap transition-[transform,background-color,color,box-shadow] duration-150 ${
                              isActive
                                ? 'bg-gradient-to-r from-[#087BFF] to-[#0A6CE6] text-white shadow-[0_8px_20px_-10px_rgba(8,123,255,0.9)]'
                                : 'text-[#C2D6ED] hover:bg-white/8 hover:text-white hover:translate-x-[2px]'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <Icon
                                className={`w-4 h-4 shrink-0 transition-colors ${
                                  isActive
                                    ? 'text-[#CBE9FF]'
                                    : 'text-[#6FA5E0] group-hover:text-[#48C5FF]'
                                }`}
                              />
                              <span className="truncate">{item.label}</span>
                            </span>
                            {item.id === 'alerts' && alertCount > 0 && (
                              <span
                                className={`font-mono tabular-nums text-xs font-semibold ml-2 ${
                                  isActive ? 'text-white' : 'text-[#FCD34D]'
                                }`}
                              >
                                {alertCount}
                              </span>
                            )}
                          </button>
                          <a
                            href={`#${item.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            title={`Abrir ${item.label} en otra pestaña`}
                            aria-label={`Abrir ${item.label} en otra pestaña`}
                            className={`absolute right-1.5 p-1 rounded-lg transition-opacity ${
                              isActive
                                ? 'text-white/75 hover:text-white hover:bg-white/15 opacity-75 hover:opacity-100'
                                : 'text-[#8AB4E2] hover:text-white hover:bg-white/15 opacity-0 group-hover/row:opacity-100 focus:opacity-100'
                            }`}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4 space-y-2.5 shrink-0">
        <button
          type="button"
          onClick={onToggleStock}
          className="w-full flex items-center justify-between px-3 py-2 text-xs rounded-xl border border-white/12 bg-white/6 hover:bg-white/12 transition-colors"
        >
          <span className="text-white/95 font-medium">Stock / E·S</span>
          <span
            className={`font-semibold ${
              stockEnabled ? 'text-[#48C5FF]' : 'text-[#9CC0E8]'
            }`}
          >
            {stockEnabled ? 'Activo' : 'Inhabilitado'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full flex items-center justify-between px-3 py-2 text-xs text-[#B5CBE6] hover:bg-white/8 hover:text-white rounded-xl transition-colors"
        >
          <span className="truncate font-medium">
            {settings.workshopName} · {settings.currency}
          </span>
          <Settings className="w-3.5 h-3.5 shrink-0 ml-2" />
        </button>

        <div className="flex items-center justify-between gap-2 px-2 pt-2 border-t border-white/10">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate">
              {user.displayName || 'Operador'}
            </div>
            <div className="text-xs text-[#9CC0E8] truncate">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="p-2 text-[#9CC0E8] hover:text-[#FCA5A5] hover:bg-white/10 rounded-lg transition-colors shrink-0"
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
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="biorg-fade-in fixed inset-0 bg-[#092A58]/55 backdrop-blur-[3px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="biorg-drawer-in relative w-68 max-w-[84vw] h-full shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
