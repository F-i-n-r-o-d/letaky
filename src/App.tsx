import { useEffect, useState } from 'react';
import {
  BookOpen,
  Loader2,
  LogOut,
  Moon,
  Scissors,
  ShoppingBag,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { FlyerViewer } from './components/FlyerViewer';
import { HomeStores } from './components/HomeStores';
import { LoginScreen } from './components/LoginScreen';
import { ManualFlyerUploadModal } from './components/ManualFlyerUploadModal';
import { SectionOrderSettings } from './components/SectionOrderSettings';
import { SharedListView } from './components/SharedListView';
import { ShoppingListView } from './components/ShoppingListView';
import { MVP_STORES } from './config/stores';
import { useAuth } from './hooks/useAuth';
import { useTheme } from './hooks/useTheme';
import {
  subscribeShoppingItems,
  subscribeStores,
  subscribeStoreSections,
} from './lib/dataService';
import type { AppTab, ShoppingItem, StoreId, StoreRecord, StoreSection } from './types';

export function App() {
  const { theme, toggleTheme } = useTheme();

  // Sdílený sub-leták (?share=<token>) se otevírá rovnou bez přihlášení
  const shareId =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('share')?.trim() || null
      : null;

  if (shareId) {
    return <SharedListView shareId={shareId} theme={theme} onToggleTheme={toggleTheme} />;
  }

  return <AuthenticatedApp theme={theme} toggleTheme={toggleTheme} />;
}

function AuthenticatedApp({
  theme,
  toggleTheme,
}: {
  theme: 'light' | 'dark';
  toggleTheme: () => void;
}) {
  const auth = useAuth();

  const [activeTab, setActiveTab] = useState<AppTab>('flyers');
  const [openFlyerStoreId, setOpenFlyerStoreId] = useState<StoreId | null>(null);
  const [selectedStoreId, setSelectedStoreId] = useState<StoreId>('albert-hypermarket');
  const [uploadStoreId, setUploadStoreId] = useState<StoreId | null>(null);
  const [flyerReloadToken, setFlyerReloadToken] = useState(0);

  const [stores, setStores] = useState<StoreRecord[]>(() =>
    MVP_STORES.map((s) => ({ ...s, activeFlyer: null }))
  );
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [sectionsByStore, setSectionsByStore] = useState<Record<string, StoreSection[]>>(() =>
    Object.fromEntries(MVP_STORES.map((s) => [s.id, s.defaultSections]))
  );

  const user = auth.user;

  useEffect(() => {
    if (!user) return;
    const unsubStores = subscribeStores(user, setStores);
    const unsubItems = subscribeShoppingItems(user, setItems);
    const unsubSections = subscribeStoreSections(user, setSectionsByStore);
    return () => {
      unsubStores();
      unsubItems();
      unsubSections();
    };
  }, [user]);

  if (auth.loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-500">
        <Loader2 className="w-7 h-7 animate-spin text-emerald-500" />
      </div>
    );
  }

  if (!user) {
    return <LoginScreen auth={auth} />;
  }

  const totalUnchecked = items.filter((i) => !i.checked).length;
  const openStoreRecord = openFlyerStoreId
    ? stores.find((s) => s.id === openFlyerStoreId)
    : null;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Horní navigace */}
      <header className="sticky top-0 z-40 h-[3.75rem] border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-full px-3 sm:px-4 flex items-center justify-between gap-2">
          {/* Logo */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('flyers');
              setOpenFlyerStoreId(null);
            }}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-sky-600 text-white shadow-sm">
              <Scissors className="w-4 h-4" />
            </span>
            <div className="text-left leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm sm:text-base tracking-tight">
                  Sub-Leták
                </span>
                <span
                  className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-500 dark:text-slate-400 leading-none"
                  title={`Verze aplikace v${__APP_VERSION__}`}
                >
                  v{__APP_VERSION__}
                </span>
              </div>
              {user.isDemo && (
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Demo režim
                </span>
              )}
            </div>
          </button>

          {/* Desktop taby */}
          <nav className="hidden sm:flex items-center gap-1 rounded-2xl bg-slate-100 dark:bg-slate-800/80 p-1">
            <NavTabButton
              active={activeTab === 'flyers'}
              icon={<BookOpen className="w-4 h-4" />}
              label="Letáky"
              onClick={() => setActiveTab('flyers')}
            />
            <NavTabButton
              active={activeTab === 'list'}
              icon={<ShoppingBag className="w-4 h-4" />}
              label="Nákupní seznam"
              badge={totalUnchecked > 0 ? totalUnchecked : undefined}
              onClick={() => setActiveTab('list')}
            />
            <NavTabButton
              active={activeTab === 'settings'}
              icon={<SlidersHorizontal className="w-4 h-4" />}
              label="Pořadí uliček"
              onClick={() => setActiveTab('settings')}
            />
          </nav>

          {/* Pravá část: Téma + uživatel + odhlášení */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition"
              title={theme === 'dark' ? 'Přepnout na světlý režim' : 'Přepnout na tmavý režim'}
              aria-label="Přepnout barevný režim"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <span className="hidden md:inline-block text-xs font-medium text-slate-500 dark:text-slate-400 max-w-[140px] truncate px-1">
              {user.displayName}
            </span>

            <button
              type="button"
              onClick={() => void auth.logout()}
              className="p-2 rounded-xl text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer transition"
              title="Odhlásit se"
              aria-label="Odhlásit se"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Hlavní obsah */}
      <main className="flex-1">
        {activeTab === 'flyers' &&
          (openFlyerStoreId ? (
            <FlyerViewer
              user={user}
              storeId={openFlyerStoreId}
              activeFlyerId={openStoreRecord?.activeFlyer?.id}
              sectionsByStore={sectionsByStore}
              listCountForStore={
                items.filter((i) => i.storeId === openFlyerStoreId && !i.checked).length
              }
              onBack={() => setOpenFlyerStoreId(null)}
              onOpenList={(storeId) => {
                setSelectedStoreId(storeId);
                setActiveTab('list');
              }}
              onUploadManual={(storeId) => setUploadStoreId(storeId)}
              flyerReloadToken={flyerReloadToken}
            />
          ) : (
            <HomeStores
              stores={stores}
              items={items}
              onOpenFlyer={(storeId) => {
                setSelectedStoreId(storeId);
                setOpenFlyerStoreId(storeId);
              }}
              onOpenList={(storeId) => {
                setSelectedStoreId(storeId);
                setActiveTab('list');
              }}
              onUploadManual={(storeId) => setUploadStoreId(storeId)}
            />
          ))}

        {activeTab === 'list' && (
          <ShoppingListView
            user={user}
            selectedStoreId={selectedStoreId}
            onSelectStore={setSelectedStoreId}
            items={items}
            sectionsByStore={sectionsByStore}
            onOpenSectionSettings={(storeId) => {
              setSelectedStoreId(storeId);
              setActiveTab('settings');
            }}
          />
        )}

        {activeTab === 'settings' && (
          <SectionOrderSettings
            user={user}
            stores={stores}
            selectedStoreId={selectedStoreId}
            onSelectStore={setSelectedStoreId}
            sectionsByStore={sectionsByStore}
          />
        )}
      </main>

      {/* Mobilní spodní navigace (palcem snadno dosažitelná) */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-2 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-3 gap-1">
          <MobileNavButton
            active={activeTab === 'flyers'}
            icon={<BookOpen className="w-5 h-5" />}
            label="Letáky"
            onClick={() => setActiveTab('flyers')}
          />
          <MobileNavButton
            active={activeTab === 'list'}
            icon={<ShoppingBag className="w-5 h-5" />}
            label="Seznam"
            badge={totalUnchecked > 0 ? totalUnchecked : undefined}
            onClick={() => setActiveTab('list')}
          />
          <MobileNavButton
            active={activeTab === 'settings'}
            icon={<SlidersHorizontal className="w-5 h-5" />}
            label="Uličky"
            onClick={() => setActiveTab('settings')}
          />
        </div>
      </nav>

      {/* Modální nahrání vlastního PDF / obrázků letáku */}
      {uploadStoreId && (
        <ManualFlyerUploadModal
          user={user}
          storeId={uploadStoreId}
          onClose={() => setUploadStoreId(null)}
          onUploaded={(flyer) => {
            setUploadStoreId(null);
            setFlyerReloadToken((n) => n + 1);
            setSelectedStoreId(flyer.storeId);
            setOpenFlyerStoreId(flyer.storeId);
            setActiveTab('flyers');
          }}
        />
      )}
    </div>
  );
}

function NavTabButton({
  active,
  icon,
  label,
  badge,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  badge?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
        active
          ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
      }`}
    >
      {icon}
      <span>{label}</span>
      {badge !== undefined && (
        <span className="rounded-full bg-emerald-600 text-white px-1.5 py-0.5 text-[10px] leading-none tabular-nums">
          {badge}
        </span>
      )}
    </button>
  );
}

function MobileNavButton({
  active,
  icon,
  label,
  badge,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  badge?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-bold transition cursor-pointer ${
        active ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
      }`}
    >
      <span className="relative">
        {icon}
        {badge !== undefined && (
          <span className="absolute -top-1.5 -right-2.5 rounded-full bg-emerald-600 text-white px-1.5 py-0.5 text-[9px] leading-none tabular-nums">
            {badge}
          </span>
        )}
      </span>
      <span>{label}</span>
    </button>
  );
}
export default App;
