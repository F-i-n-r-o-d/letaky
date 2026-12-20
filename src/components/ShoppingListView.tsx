import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Plus,
  ShoppingBasket,
  SlidersHorizontal,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import { MVP_STORES } from '../config/stores';
import {
  addTextItem,
  clearCheckedItems,
  deleteShoppingItem,
  toggleShoppingItem,
} from '../lib/dataService';
import type { AppUser, ShoppingItem, StoreId, StoreSection } from '../types';
import { AddTextItemModal } from './AddTextItemModal';

interface ShoppingListViewProps {
  user: AppUser;
  selectedStoreId: StoreId;
  onSelectStore: (storeId: StoreId) => void;
  items: ShoppingItem[];
  sectionsByStore: Record<StoreId, StoreSection[]>;
  onOpenSectionSettings: (storeId: StoreId) => void;
}

export function ShoppingListView({
  user,
  selectedStoreId,
  onSelectStore,
  items,
  sectionsByStore,
  onOpenSectionSettings,
}: ShoppingListViewProps) {
  const [showAddText, setShowAddText] = useState(false);
  const [basketExpanded, setBasketExpanded] = useState(true);
  const [lightboxItem, setLightboxItem] = useState<ShoppingItem | null>(null);
  const [clearing, setClearing] = useState(false);

  const storeItems = useMemo(
    () => items.filter((it) => it.storeId === selectedStoreId),
    [items, selectedStoreId]
  );

  const uncheckedItems = useMemo(
    () => storeItems.filter((it) => !it.checked),
    [storeItems]
  );

  const checkedItems = useMemo(
    () =>
      storeItems
        .filter((it) => it.checked)
        .sort((a, b) => (b.checkedAt ?? 0) - (a.checkedAt ?? 0)),
    [storeItems]
  );

  const orderedSections = useMemo(
    () => [...(sectionsByStore[selectedStoreId] ?? [])].sort((a, b) => a.order - b.order),
    [sectionsByStore, selectedStoreId]
  );

  // Seskupení nekoupených položek podle vlastního pořadí sekcí (uliček) daného obchodu
  const groupedUnchecked = useMemo(() => {
    const groups: { section: StoreSection; items: ShoppingItem[] }[] = [];
    const knownIds = new Set(orderedSections.map((s) => s.id));

    for (const sec of orderedSections) {
      const secItems = uncheckedItems.filter((it) => it.sectionId === sec.id);
      if (secItems.length > 0) {
        groups.push({ section: sec, items: secItems });
      }
    }

    // Případné položky ze smazaných sekcí zařadíme nakonec
    const orphans = uncheckedItems.filter((it) => !knownIds.has(it.sectionId));
    if (orphans.length > 0) {
      groups.push({
        section: { id: '_orphan', name: 'Nezařazené', emoji: '📦', order: 999 },
        items: orphans,
      });
    }

    return groups;
  }, [orderedSections, uncheckedItems]);

  const handleClearChecked = async () => {
    if (checkedItems.length === 0 || clearing) return;
    setClearing(true);
    try {
      await clearCheckedItems(user, selectedStoreId, checkedItems);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 pb-28 sm:pb-12">
      {/* Hlavička + akce */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Nákupní sub-leták
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Seřazeno přesně podle pořadí uliček v obchodě.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenSectionSettings(selectedStoreId)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 cursor-pointer transition"
            title="Upravit pořadí sekcí pro tento obchod"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Pořadí uliček</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAddText(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-2 text-xs sm:text-sm font-bold shadow-sm cursor-pointer transition"
          >
            <Plus className="w-4 h-4" />
            <span>Přidat textovou položku</span>
          </button>
        </div>
      </div>

      {/* Přepínač obchodů */}
      <div className="grid grid-cols-2 gap-2.5 p-1.5 rounded-2xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 mb-6">
        {MVP_STORES.map((store) => {
          const active = store.id === selectedStoreId;
          const count = items.filter((i) => i.storeId === store.id && !i.checked).length;
          return (
            <button
              key={store.id}
              type="button"
              onClick={() => onSelectStore(store.id)}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 px-3 text-sm font-bold transition cursor-pointer ${
                active
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: store.brandColor }}
              />
              <span className="truncate">{store.name}</span>
              <span
                className={`ml-0.5 rounded-full px-2 py-0.5 text-[11px] tabular-nums ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-slate-300/60 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Aktivní položky seskupené po uličkách */}
      {groupedUnchecked.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/60 dark:bg-slate-900/40 p-10 text-center">
          <ShoppingBasket className="w-10 h-10 mx-auto text-slate-400 mb-3" />
          <p className="text-base font-semibold text-slate-700 dark:text-slate-200">
            Seznam pro tento obchod je prázdný
          </p>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Vystřihněte si akční položky přímo z letáku, nebo přidejte běžnou textovou položku.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedUnchecked.map(({ section, items: secItems }) => (
            <section key={section.id}>
              <div className="flex items-center gap-2 mb-2.5 px-1">
                <span className="text-lg">{section.emoji}</span>
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  {section.name}
                </h2>
                <span className="text-xs font-semibold text-slate-400 dark:text-slate-500">
                  ({secItems.length})
                </span>
              </div>

              <div className="space-y-2.5">
                {secItems.map((item) => (
                  <ShoppingItemCard
                    key={item.id}
                    item={item}
                    onToggle={() => void toggleShoppingItem(user, item)}
                    onDelete={() => void deleteShoppingItem(user, item)}
                    onInspectImage={() => item.imageUrl && setLightboxItem(item)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Sekce "V košíku" */}
      {checkedItems.length > 0 && (
        <div className="mt-8 rounded-3xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/60 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200/70 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setBasketExpanded((v) => !v)}
              className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Check className="w-4 h-4 text-emerald-500" />
              <span>V košíku ({checkedItems.length})</span>
              {basketExpanded ? (
                <ChevronUp className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              )}
            </button>

            <button
              type="button"
              onClick={handleClearChecked}
              disabled={clearing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 px-3 py-1.5 text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Vymazat koupené
            </button>
          </div>

          {basketExpanded && (
            <div className="p-3 space-y-2">
              {checkedItems.map((item) => (
                <ShoppingItemCard
                  key={item.id}
                  item={item}
                  onToggle={() => void toggleShoppingItem(user, item)}
                  onDelete={() => void deleteShoppingItem(user, item)}
                  onInspectImage={() => item.imageUrl && setLightboxItem(item)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modální přidání textové položky */}
      {showAddText && (
        <AddTextItemModal
          defaultStoreId={selectedStoreId}
          sectionsByStore={sectionsByStore}
          onClose={() => setShowAddText(false)}
          onAdd={async (payload) => {
            await addTextItem({ user, ...payload });
            if (payload.storeId !== selectedStoreId) {
              onSelectStore(payload.storeId);
            }
          }}
        />
      )}

      {/* Lightbox pro zvětšení výřezu v obchodě */}
      {lightboxItem?.imageUrl && (
        <div
          onClick={() => setLightboxItem(null)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/90 backdrop-blur-sm p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxItem(null)}
            className="absolute top-4 right-4 p-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            aria-label="Zavřít náhled"
          >
            <X className="w-6 h-6" />
          </button>

          <img
            src={lightboxItem.imageUrl}
            alt={lightboxItem.note || 'Detail výřezu z letáku'}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[78vh] max-w-[94vw] rounded-2xl shadow-2xl object-contain bg-white"
          />

          {(lightboxItem.note || lightboxItem.flyerPage) && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="mt-4 rounded-2xl bg-slate-900/90 border border-slate-700 px-4 py-2.5 text-center text-sm text-white max-w-md"
            >
              {lightboxItem.note && <p className="font-semibold">{lightboxItem.note}</p>}
              {lightboxItem.flyerPage && (
                <p className="text-xs text-slate-400 mt-0.5">
                  Z letáku · strana {lightboxItem.flyerPage}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface ShoppingItemCardProps {
  item: ShoppingItem;
  onToggle: () => void;
  onDelete: () => void;
  onInspectImage: () => void;
}

function ShoppingItemCard({
  item,
  onToggle,
  onDelete,
  onInspectImage,
}: ShoppingItemCardProps) {
  const isSnip = item.kind === 'snip' && Boolean(item.imageUrl);

  return (
    <div
      className={`flex items-center gap-3 rounded-2xl border p-3 transition ${
        item.checked
          ? 'border-slate-200/80 dark:border-slate-800/80 bg-white/60 dark:bg-slate-900/40 opacity-65'
          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs'
      }`}
    >
      {/* Náhled výřezu z letáku (kliknutím se zvětší) */}
      {isSnip && item.imageUrl && (
        <button
          type="button"
          onClick={onInspectImage}
          className="relative group shrink-0 w-28 sm:w-36 h-24 sm:h-28 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 cursor-zoom-in"
          title="Kliknutím zvětšíte výřez"
        >
          <img
            src={item.imageUrl}
            alt={item.note || 'Výřez z letáku'}
            className="w-full h-full object-contain"
            loading="lazy"
          />
          <span className="absolute bottom-1.5 right-1.5 rounded-lg bg-slate-950/65 p-1 text-white opacity-80 group-hover:opacity-100 transition">
            <ZoomIn className="w-3.5 h-3.5" />
          </span>
        </button>
      )}

      {/* Text / poznámka / metadata */}
      <div className="flex-1 min-w-0">
        {item.note ? (
          <p
            className={`text-sm sm:text-base font-semibold leading-snug break-words ${
              item.checked
                ? 'line-through text-slate-500 dark:text-slate-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {item.note}
          </p>
        ) : (
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Výřez z letáku
          </p>
        )}

        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400 dark:text-slate-500">
          {item.flyerPage && <span>Str. {item.flyerPage}</span>}
          {item.createdBy && <span>· {item.createdBy}</span>}
        </div>
      </div>

      {/* Smazání položky */}
      <button
        type="button"
        onClick={onDelete}
        className="p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer shrink-0"
        title="Smazat položku"
        aria-label="Smazat položku"
      >
        <Trash2 className="w-4 h-4" />
      </button>

      {/* Velký checkbox pro pohodlné odškrtnutí jednou rukou v obchodě */}
      <button
        type="button"
        role="checkbox"
        aria-checked={item.checked}
        onClick={onToggle}
        className={`flex items-center justify-center w-12 h-12 rounded-2xl border-2 transition cursor-pointer shrink-0 ${
          item.checked
            ? 'border-emerald-500 bg-emerald-500 text-white shadow-sm'
            : 'border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 hover:border-emerald-500 text-transparent'
        }`}
        aria-label={item.checked ? 'Vrátit do seznamu' : 'Označit jako koupené'}
      >
        <Check className="w-6 h-6 stroke-[3]" />
      </button>
    </div>
  );
}
