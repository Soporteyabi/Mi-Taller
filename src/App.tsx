import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { ExternalLink, FileDown, FileSpreadsheet, Menu, Printer, X } from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MaterialModal } from './components/MaterialModal';
import { RecipeModal } from './components/RecipeModal';
import { RunBatchModal } from './components/RunBatchModal';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { StockAdjustModal } from './components/StockAdjustModal';
import { AlertsView } from './views/AlertsView';
import { DashboardView } from './views/DashboardView';
import { DriveView } from './views/DriveView';
import { InventoryView } from './views/InventoryView';
import { LabGuideView } from './views/LabGuideView';
import { MasterFormulaView } from './views/MasterFormulaView';
import { OrderHistoryView } from './views/OrderHistoryView';
import { ProcessView } from './views/ProcessView';
import { PurchaseOrderView } from './views/PurchaseOrderView';
import { RecipesView } from './views/RecipesView';
import { ReportsView } from './views/ReportsView';
import { ScannerView } from './views/ScannerView';
import {
  auth,
  clearDriveToken,
  db,
  getCachedDriveToken,
  handleFirestoreError,
  OperationType,
  signInWithGoogleForWorkspace,
  testConnection,
} from './lib/firebase';
import { exportManagementExcel, exportManagementPdf } from './lib/reportExporter';
import type { MasterFormulaData, ProductionOrderWorkbook } from './lib/masterFormula';
import {
  ensureWorkshopSettings,
  purgeExpiredOrderHistory,
  saveMasterFormula,
  saveProductionOrderWorkbook,
  seedDemoWorkshopData,
  updateWorkshopSettings,
} from './lib/workshopService';
import type {
  AppTab,
  Material,
  MaterialLot,
  Movement,
  OrderHistoryEntry,
  ProductionBatch,
  Recipe,
  WorkshopSettings,
} from './types/workshop';

const PAGE_TITLES: Record<AppTab, string> = {
  dashboard: 'Panel en vivo',
  master: 'Fórmula maestra',
  history: 'Historial de órdenes',
  purchase: 'Orden de compra',
  process: 'Proceso y control de calidad',
  lab: 'Criterios, ensayos, mediciones y guía',
  inventory: 'Control de inventarios',
  recipes: 'Fórmulas de producción',
  drive: 'Órdenes en Google Drive',
  scanner: 'Escáner de códigos de barras',
  alerts: 'Alertas de stock bajo',
  reports: 'Reportes para gerencia',
};

const SHORT_LABELS: Record<AppTab, string> = {
  dashboard: 'Panel en vivo',
  master: 'Fórmula maestra',
  history: 'Historial',
  purchase: 'Orden de compra',
  process: 'Proceso y calidad',
  lab: 'Criterios y ensayos',
  inventory: 'Inventario',
  recipes: 'Fórmulas',
  drive: 'Órdenes Drive',
  scanner: 'Escáner',
  alerts: 'Alertas',
  reports: 'Reportes',
};

const VALID_TABS: AppTab[] = [
  'dashboard',
  'master',
  'history',
  'purchase',
  'process',
  'lab',
  'inventory',
  'recipes',
  'drive',
  'scanner',
  'alerts',
  'reports',
];

const STOCK_ONLY_TABS: AppTab[] = ['inventory', 'scanner', 'alerts'];

function readTabFromHash(): AppTab {
  try {
    const raw = window.location.hash.replace(/^#/, '').trim() as AppTab;
    return VALID_TABS.includes(raw) ? raw : 'master';
  } catch {
    return 'master';
  }
}

function WorkshopApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [driveToken, setDriveToken] = useState<string | null>(() => getCachedDriveToken());
  const [activeTab, setActiveTabState] = useState<AppTab>(() => readTabFromHash());
  const [visitedTabs, setVisitedTabs] = useState<AppTab[]>(() => [readTabFromHash()]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const setActiveTab = (tab: AppTab) => {
    setActiveTabState(tab);
    setVisitedTabs((prev) => (prev.includes(tab) ? prev : [...prev, tab]));
    try {
      const targetHash = `#${tab}`;
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, '', targetHash);
      }
    } catch {
      // Ignore history errors
    }
  };

  const closeVisitedTab = (tab: AppTab) => {
    setVisitedTabs((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((t) => t !== tab);
      if (activeTab === tab) {
        const fallback = next[next.length - 1] || 'master';
        setActiveTabState(fallback);
        try {
          window.history.replaceState(null, '', `#${fallback}`);
        } catch {
          // Ignore history errors
        }
      }
      return next;
    });
  };

  useEffect(() => {
    const onHashChange = () => {
      const tab = readTabFromHash();
      setActiveTabState(tab);
      setVisitedTabs((prev) => (prev.includes(tab) ? prev : [...prev, tab]));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const [materials, setMaterials] = useState<Material[]>([]);
  const [materialLots, setMaterialLots] = useState<MaterialLot[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [savedMasterFormula, setSavedMasterFormula] = useState<MasterFormulaData | null>(null);
  const [savedWorkbook, setSavedWorkbook] = useState<ProductionOrderWorkbook | null>(null);
  const [orderHistory, setOrderHistory] = useState<OrderHistoryEntry[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [batches, setBatches] = useState<ProductionBatch[]>([]);
  const [settings, setSettings] = useState<WorkshopSettings>({
    ownerId: '',
    workshopName: 'Mi Taller',
    currency: 'MXN',
    seeded: false,
    stockTrackingEnabled: true,
  });
  const [loadingData, setLoadingData] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Modals state
  const [materialModal, setMaterialModal] = useState<{
    open: boolean;
    material?: Material | null;
    initialBarcode?: string;
    minimized?: boolean;
  }>({ open: false });
  const [recipeModal, setRecipeModal] = useState<{
    open: boolean;
    recipe?: Recipe | null;
    minimized?: boolean;
  }>({ open: false });
  const [stockModal, setStockModal] = useState<{
    material: Material;
    defaultType?: 'entrada' | 'salida' | 'ajuste';
    defaultQty?: number;
    defaultReference?: string;
  } | null>(null);
  const [runBatchRecipe, setRunBatchRecipe] = useState<Recipe | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const showToast = (message: string) => {
    setToast(message);
  };

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Test Firestore connectivity once on boot
  useEffect(() => {
    void testConnection();
  }, []);

  // Auth gate listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (current) => {
      setUser(current);
      if (!current) {
        clearDriveToken();
        setDriveToken(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const uid = user?.uid;

  // Real-time Firestore listeners scoped strictly by ownerId
  useEffect(() => {
    if (!authReady || !uid) {
      setMaterials([]);
      setMaterialLots([]);
      setRecipes([]);
      setMovements([]);
      setBatches([]);
      setSavedMasterFormula(null);
      setSavedWorkbook(null);
      setOrderHistory([]);
      return;
    }

    setLoadingData(true);
    void ensureWorkshopSettings(uid);
    void purgeExpiredOrderHistory(uid);

    const unsubSettings = onSnapshot(
      doc(db, 'settings', uid),
      (snap) => {
        if (snap.exists()) {
          setSettings(snap.data() as WorkshopSettings);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `settings/${uid}`);
      }
    );

    const unsubMaterials = onSnapshot(
      query(
        collection(db, 'materials'),
        where('ownerId', '==', uid),
        limit(200)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as Material))
          .sort((a, b) => a.name.localeCompare(b.name, 'es'));
        setMaterials(list);
        setLoadingData(false);
      },
      (err) => {
        setLoadingData(false);
        handleFirestoreError(err, OperationType.LIST, 'materials');
      }
    );

    const unsubMaterialLots = onSnapshot(
      query(
        collection(db, 'materialLots'),
        where('ownerId', '==', uid),
        limit(300)
      ),
      (snap) => {
        setMaterialLots(
          snap.docs
            .map((d) => ({ id: d.id, ...d.data() } as MaterialLot))
            .sort((a, b) => {
              const ae = a.expiryDate || '9999-12-31';
              const be = b.expiryDate || '9999-12-31';
              if (ae !== be) return ae.localeCompare(be);
              return (b.receivedDate || '').localeCompare(a.receivedDate || '');
            })
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'materialLots');
      }
    );

    const unsubRecipes = onSnapshot(
      query(
        collection(db, 'recipes'),
        where('ownerId', '==', uid),
        limit(100)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as Recipe))
          .sort((a, b) => a.name.localeCompare(b.name, 'es'));
        setRecipes(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'recipes');
      }
    );

    const unsubMovements = onSnapshot(
      query(
        collection(db, 'movements'),
        where('ownerId', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(50)
      ),
      (snap) => {
        setMovements(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Movement)));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'movements');
      }
    );

    const unsubMaster = onSnapshot(
      query(
        collection(db, 'masterFormulas'),
        where('ownerId', '==', uid),
        limit(10)
      ),
      (snap) => {
        if (snap.empty) {
          setSavedMasterFormula(null);
        } else {
          const d = snap.docs[0];
          setSavedMasterFormula({ id: d.id, ...d.data() } as MasterFormulaData);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'masterFormulas');
      }
    );

    const unsubOrders = onSnapshot(
      query(
        collection(db, 'productionOrders'),
        where('ownerId', '==', uid),
        limit(10)
      ),
      (snap) => {
        if (snap.empty) {
          setSavedWorkbook(null);
        } else {
          const data = snap.docs[0].data();
          setSavedWorkbook({
            oils: data.oils,
            castorCostPerKg: data.castorCostPerKg,
            meta: data.meta,
            insumoCostsPerKg: data.insumoCostsPerKg,
            insumoRealG: data.insumoRealG,
            packaging: data.packaging,
            purchaseOrder: data.purchaseOrder,
            processLog: data.processLog,
            labData: data.labData,
          } as ProductionOrderWorkbook);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'productionOrders');
      }
    );

    const unsubOrderHistory = onSnapshot(
      query(
        collection(db, 'orderHistory'),
        where('ownerId', '==', uid),
        limit(200)
      ),
      (snap) => {
        const nowMs = Date.now();
        setOrderHistory(
          snap.docs
            .map((d) => ({ id: d.id, ...d.data() } as OrderHistoryEntry))
            .filter((entry) => !entry.expiresAt || entry.expiresAt.toMillis() > nowMs)
            .sort((a, b) => {
              const am = a.createdAt ? a.createdAt.toMillis() : 0;
              const bm = b.createdAt ? b.createdAt.toMillis() : 0;
              return bm - am;
            })
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'orderHistory');
      }
    );

    const unsubBatches = onSnapshot(
      query(
        collection(db, 'batches'),
        where('ownerId', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(50)
      ),
      (snap) => {
        setBatches(
          snap.docs.map((d) => ({ id: d.id, ...d.data() } as ProductionBatch))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'batches');
      }
    );

    return () => {
      unsubSettings();
      unsubMaterials();
      unsubMaterialLots();
      unsubRecipes();
      unsubMovements();
      unsubBatches();
      unsubMaster();
      unsubOrders();
      unsubOrderHistory();
    };
  }, [authReady, uid]);

  const alertCount = useMemo(
    () => materials.filter((m) => m.stock <= m.minStock).length,
    [materials]
  );

  useEffect(() => {
    if (settings.ownerId && settings.stockTrackingEnabled === false) {
      if (STOCK_ONLY_TABS.includes(activeTab)) {
        setActiveTab('master');
      }
      setVisitedTabs((prev) => prev.filter((t) => !STOCK_ONLY_TABS.includes(t)));
    }
  }, [settings.ownerId, settings.stockTrackingEnabled, activeTab]);

  const handleSeedDemo = async () => {
    if (!uid) return;
    setSeeding(true);
    try {
      await seedDemoWorkshopData(uid);
      showToast('Datos de demostración cargados correctamente.');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'No se pudieron cargar los datos de ejemplo.'
      );
    } finally {
      setSeeding(false);
    }
  };

  const handleConnectDrive = async () => {
    const { user: signedInUser, accessToken } = await signInWithGoogleForWorkspace();
    setUser(signedInUser);
    setDriveToken(accessToken);
    showToast('Google Drive y Google Sheets conectados.');
  };

  const handleLogout = async () => {
    clearDriveToken();
    setDriveToken(null);
    await signOut(auth);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen mt-canvas-bg flex items-center justify-center text-sm font-medium text-[#4E627E]">
        Cargando Mi Taller...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        onSignedIn={(token) => {
          setDriveToken(token);
        }}
      />
    );
  }

  const reportPayload = {
    workshopName: settings.workshopName || 'Mi Taller',
    currency: settings.currency || 'MXN',
    materials,
    recipes,
    movements,
    batches,
  };

  const stockTrackingEnabled = settings.stockTrackingEnabled !== false;

  const handleToggleStock = async () => {
    if (!uid) return;
    const next = !stockTrackingEnabled;
    try {
      await updateWorkshopSettings(
        uid,
        settings.workshopName || 'Mi Taller',
        settings.currency || 'MXN',
        settings.seeded,
        next
      );
      if (!next && STOCK_ONLY_TABS.includes(activeTab)) {
        setActiveTab('master');
      }
      if (!next) {
        setVisitedTabs((prev) => prev.filter((t) => !STOCK_ONLY_TABS.includes(t)));
      }
      showToast(
        next
          ? 'Control de stock, entradas y salidas habilitado.'
          : 'Control de stock inhabilitado (tus datos siguen guardados).'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo cambiar la opción.');
    }
  };

  return (
    <div className="min-h-screen mt-canvas-bg flex">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        alertCount={stockTrackingEnabled ? alertCount : 0}
        settings={settings}
        user={user}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onOpenSettings={() => setSettingsOpen(true)}
        onToggleStock={handleToggleStock}
        onLogout={handleLogout}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top bar */}
        <header className="h-16 mt-glass-header border-b border-[#DCE6F3] px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#4E627E] hover:text-[#092A58] hover:bg-[#EBF3FE] rounded-lg"
              aria-label="Abrir menú"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display text-base sm:text-lg font-bold tracking-tight text-[#092A58] truncate">
              {PAGE_TITLES[activeTab]}
            </h1>
            <a
              href={`#${activeTab}`}
              target="_blank"
              rel="noopener noreferrer"
              title="Abrir este módulo en una nueva pestaña del navegador"
              aria-label="Abrir este módulo en una nueva pestaña"
              className="p-1.5 text-[#667A96] hover:text-[#087BFF] hover:bg-[#EBF3FE] rounded-lg transition-colors shrink-0 no-print"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#092A58] bg-white border border-[#C2D4EA] hover:border-[#087BFF] hover:bg-[#EBF3FE] rounded-lg whitespace-nowrap"
              title="Imprimir el documento actual"
            >
              <Printer className="w-3.5 h-3.5 text-[#087BFF]" />
              Imprimir
            </button>
            <button
              type="button"
              onClick={() => {
                exportManagementExcel(reportPayload);
                showToast('Excel gerencial descargado.');
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#092A58] bg-white border border-[#C2D4EA] hover:border-[#087BFF] hover:bg-[#EBF3FE] rounded-lg whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#087BFF]" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => {
                exportManagementPdf(reportPayload, 'completo');
                showToast('PDF gerencial descargado.');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold mt-btn-primary rounded-lg whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              Exportar PDF
            </button>
          </div>
        </header>

        {/* Open modules strip (keeps visited views mounted so you never lose progress) */}
        {visitedTabs.length > 1 && (
          <div className="no-print border-b border-[#DCE6F3] bg-white/80 backdrop-blur-xs px-4 sm:px-8 flex items-center gap-1.5 overflow-x-auto py-1.5">
            {visitedTabs.map((tab) => {
              const isCurrent = tab === activeTab;
              return (
                <div
                  key={tab}
                  className={`inline-flex items-center rounded-lg border text-xs transition-all shrink-0 ${
                    isCurrent
                      ? 'bg-[#EBF3FE] border-[#087BFF]/45 text-[#092A58] font-semibold'
                      : 'bg-white border-[#DCE6F3] text-[#4E627E] hover:border-[#C2D4EA] hover:text-[#092A58]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    className="pl-2.5 pr-1.5 py-1 whitespace-nowrap"
                  >
                    {SHORT_LABELS[tab]}
                  </button>
                  <button
                    type="button"
                    onClick={() => closeVisitedTab(tab)}
                    className="pr-1.5 pl-0.5 py-1 text-[#8FA3BC] hover:text-[#B91C1C]"
                    title={`Cerrar pestaña ${SHORT_LABELS[tab]}`}
                    aria-label={`Cerrar pestaña ${SHORT_LABELS[tab]}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Main workspace */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1420px] w-full">
          {loadingData && materials.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-28 mt-card animate-pulse"
                />
              ))}
            </div>
          ) : (
            <>
              {visitedTabs.includes('master') && (
                <div className={activeTab === 'master' ? 'biorg-enter' : 'hidden'}>
                  <MasterFormulaView
                    uid={user.uid}
                    workshopName={settings.workshopName || 'Mi Taller'}
                    savedFormula={savedMasterFormula}
                    savedWorkbook={savedWorkbook}
                    onNotify={showToast}
                  />
                </div>
              )}
              {visitedTabs.includes('history') && (
                <div className={activeTab === 'history' ? 'biorg-enter' : 'hidden'}>
                  <OrderHistoryView
                    workshopName={settings.workshopName || 'Mi Taller'}
                    entries={orderHistory}
                    onGoToMaster={() => setActiveTab('master')}
                    onRestoreOrder={async (formula, workbook, label) => {
                      await Promise.all([
                        saveMasterFormula(user.uid, {
                          id: savedMasterFormula?.id || 'jabon-liquido-potasico',
                          ...formula,
                        }),
                        saveProductionOrderWorkbook(user.uid, 'orden-activa', workbook),
                      ]);
                      showToast(`Orden ${label} cargada como orden activa.`);
                      setActiveTab('master');
                    }}
                    onNotify={showToast}
                  />
                </div>
              )}
              {visitedTabs.includes('purchase') && (
                <div className={activeTab === 'purchase' ? 'biorg-enter' : 'hidden'}>
                  <PurchaseOrderView
                    uid={user.uid}
                    workshopName={settings.workshopName || 'Mi Taller'}
                    savedFormula={savedMasterFormula}
                    savedWorkbook={savedWorkbook}
                    materials={materials}
                    materialLots={materialLots}
                    onNotify={showToast}
                  />
                </div>
              )}
              {visitedTabs.includes('process') && (
                <div className={activeTab === 'process' ? 'biorg-enter' : 'hidden'}>
                  <ProcessView
                    uid={user.uid}
                    workshopName={settings.workshopName || 'Mi Taller'}
                    savedWorkbook={savedWorkbook}
                    onNotify={showToast}
                  />
                </div>
              )}
              {visitedTabs.includes('lab') && (
                <div className={activeTab === 'lab' ? 'biorg-enter' : 'hidden'}>
                  <LabGuideView
                    uid={user.uid}
                    workshopName={settings.workshopName || 'Mi Taller'}
                    savedFormula={savedMasterFormula}
                    savedWorkbook={savedWorkbook}
                    onNotify={showToast}
                  />
                </div>
              )}
              {visitedTabs.includes('dashboard') && (
                <div className={activeTab === 'dashboard' ? 'biorg-enter' : 'hidden'}>
                  <DashboardView
                    currency={settings.currency}
                    settings={settings}
                    materials={materials}
                    recipes={recipes}
                    movements={movements}
                    batches={batches}
                    orderHistory={orderHistory}
                    activeOrderMeta={savedWorkbook?.meta ?? null}
                    seeding={seeding}
                    onSeedDemo={handleSeedDemo}
                    onNewMaterial={() => setMaterialModal({ open: true, minimized: false })}
                    onNavigate={setActiveTab}
                    onAdjustStock={(mat, suggestedQty) =>
                      setStockModal({
                        material: mat,
                        defaultType: 'entrada',
                        defaultQty: suggestedQty,
                        defaultReference: 'Reposición alerta',
                      })
                    }
                  />
                </div>
              )}
              {visitedTabs.includes('inventory') && (
                <div className={activeTab === 'inventory' ? 'biorg-enter' : 'hidden'}>
                  <InventoryView
                    currency={settings.currency}
                    materials={materials}
                    materialLots={materialLots}
                    onNewMaterial={() => setMaterialModal({ open: true, minimized: false })}
                    onEditMaterial={(mat) =>
                      setMaterialModal({ open: true, material: mat, minimized: false })
                    }
                    onAdjustStock={(mat) =>
                      setStockModal({ material: mat, defaultType: 'entrada' })
                    }
                    onNotify={showToast}
                  />
                </div>
              )}
              {visitedTabs.includes('recipes') && (
                <div className={activeTab === 'recipes' ? 'biorg-enter' : 'hidden'}>
                  <RecipesView
                    currency={settings.currency}
                    materials={materials}
                    recipes={recipes}
                    batches={batches}
                    stockTrackingEnabled={stockTrackingEnabled}
                    onNewRecipe={() => setRecipeModal({ open: true, minimized: false })}
                    onEditRecipe={(rec) =>
                      setRecipeModal({ open: true, recipe: rec, minimized: false })
                    }
                    onRunBatch={(rec) => setRunBatchRecipe(rec)}
                    onNotify={showToast}
                  />
                </div>
              )}
              {visitedTabs.includes('drive') && (
                <div className={activeTab === 'drive' ? 'biorg-enter' : 'hidden'}>
                  <DriveView
                    driveToken={driveToken}
                    onConnectDrive={handleConnectDrive}
                    onTokenExpired={() => {
                      clearDriveToken();
                      setDriveToken(null);
                    }}
                  />
                </div>
              )}
              {/* Scanner unmounts when inactive so camera stream stops cleanly */}
              {activeTab === 'scanner' && (
                <div className="biorg-enter">
                  <ScannerView
                    currency={settings.currency}
                    materials={materials}
                    onAdjustStock={(mat, type, reference) =>
                      setStockModal({
                        material: mat,
                        defaultType: type,
                        defaultReference: reference,
                      })
                    }
                    onEditMaterial={(mat) =>
                      setMaterialModal({ open: true, material: mat, minimized: false })
                    }
                    onCreateWithBarcode={(barcode) =>
                      setMaterialModal({
                        open: true,
                        initialBarcode: barcode,
                        minimized: false,
                      })
                    }
                  />
                </div>
              )}
              {visitedTabs.includes('alerts') && (
                <div className={activeTab === 'alerts' ? 'biorg-enter' : 'hidden'}>
                  <AlertsView
                    currency={settings.currency}
                    settings={settings}
                    materials={materials}
                    recipes={recipes}
                    movements={movements}
                    batches={batches}
                    onAdjustStock={(mat, suggestedQty) =>
                      setStockModal({
                        material: mat,
                        defaultType: 'entrada',
                        defaultQty: suggestedQty,
                        defaultReference: 'Reposición sugerida',
                      })
                    }
                  />
                </div>
              )}
              {visitedTabs.includes('reports') && (
                <div className={activeTab === 'reports' ? 'biorg-enter' : 'hidden'}>
                  <ReportsView
                    currency={settings.currency}
                    settings={settings}
                    materials={materials}
                    recipes={recipes}
                    movements={movements}
                    batches={batches}
                    onNotify={showToast}
                  />
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Modals */}
      {materialModal.open && (
        <MaterialModal
          key={materialModal.material?.id || materialModal.initialBarcode || 'new-mat'}
          uid={user.uid}
          material={materialModal.material}
          initialBarcode={materialModal.initialBarcode}
          minimized={materialModal.minimized}
          onMinimize={() => setMaterialModal((prev) => ({ ...prev, minimized: true }))}
          onClose={() => setMaterialModal({ open: false })}
          onSuccess={showToast}
        />
      )}

      {recipeModal.open && (
        <RecipeModal
          key={recipeModal.recipe?.id || 'new-rec'}
          uid={user.uid}
          currency={settings.currency}
          materials={materials}
          recipe={recipeModal.recipe}
          minimized={recipeModal.minimized}
          onMinimize={() => setRecipeModal((prev) => ({ ...prev, minimized: true }))}
          onClose={() => setRecipeModal({ open: false })}
          onSuccess={showToast}
        />
      )}

      {/* Minimized form drafts dock */}
      {((recipeModal.open && recipeModal.minimized) ||
        (materialModal.open && materialModal.minimized)) && (
        <div className="no-print fixed bottom-5 left-4 lg:left-72 z-40 flex flex-wrap items-center gap-2 max-w-[calc(100vw-2rem)]">
          {recipeModal.open && recipeModal.minimized && (
            <div className="inline-flex items-center bg-[#092A58] text-white border border-[#48C5FF]/40 rounded-xl shadow-[0_12px_28px_-10px_rgba(9,42,88,0.55)] overflow-hidden">
              <button
                type="button"
                onClick={() => setRecipeModal((prev) => ({ ...prev, minimized: false }))}
                className="px-3.5 py-2 text-xs font-semibold hover:bg-white/10 transition-colors flex items-center gap-2 whitespace-nowrap"
              >
                <span className="w-2 h-2 rounded-full bg-[#48C5FF]" />
                {recipeModal.recipe ? `Editando: ${recipeModal.recipe.name}` : 'Nueva fórmula (en curso)'}
              </button>
              <button
                type="button"
                onClick={() => setRecipeModal({ open: false })}
                className="px-2 py-2 text-white/70 hover:text-[#FCA5A5] hover:bg-white/10 transition-colors border-l border-white/15"
                title="Cerrar (borrador guardado)"
                aria-label="Cerrar borrador de fórmula"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {materialModal.open && materialModal.minimized && (
            <div className="inline-flex items-center bg-[#092A58] text-white border border-[#48C5FF]/40 rounded-xl shadow-[0_12px_28px_-10px_rgba(9,42,88,0.55)] overflow-hidden">
              <button
                type="button"
                onClick={() => setMaterialModal((prev) => ({ ...prev, minimized: false }))}
                className="px-3.5 py-2 text-xs font-semibold hover:bg-white/10 transition-colors flex items-center gap-2 whitespace-nowrap"
              >
                <span className="w-2 h-2 rounded-full bg-[#48C5FF]" />
                {materialModal.material ? `Editando: ${materialModal.material.name}` : 'Nuevo material (en curso)'}
              </button>
              <button
                type="button"
                onClick={() => setMaterialModal({ open: false })}
                className="px-2 py-2 text-white/70 hover:text-[#FCA5A5] hover:bg-white/10 transition-colors border-l border-white/15"
                title="Cerrar (borrador guardado)"
                aria-label="Cerrar borrador de material"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {stockModal && (
        <StockAdjustModal
          uid={user.uid}
          material={stockModal.material}
          materialLots={materialLots}
          defaultType={stockModal.defaultType}
          defaultQty={stockModal.defaultQty}
          defaultReference={stockModal.defaultReference}
          onClose={() => setStockModal(null)}
          onSuccess={showToast}
        />
      )}

      {runBatchRecipe && (
        <RunBatchModal
          uid={user.uid}
          currency={settings.currency}
          recipe={runBatchRecipe}
          materials={materials}
          onClose={() => setRunBatchRecipe(null)}
          onSuccess={showToast}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          uid={user.uid}
          settings={settings}
          onClose={() => setSettingsOpen(false)}
          onSuccess={showToast}
        />
      )}

      {/* Toast notification */}
      {toast && (
        <div
          role="status"
          className="biorg-toast-in fixed bottom-5 right-5 z-50 bg-[#092A58]/95 backdrop-blur-md text-white border border-[#48C5FF]/35 text-sm font-medium px-4 py-3 rounded-xl shadow-[0_14px_32px_-10px_rgba(9,42,88,0.55)] max-w-sm"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkshopApp />
    </ErrorBoundary>
  );
}
