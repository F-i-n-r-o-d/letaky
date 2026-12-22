import { useEffect, useMemo, useState } from 'react';
import {
  AlignJustify,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  LayoutGrid,
  Loader2,
  Moon,
  Scissors,
  ShoppingBasket,
  Sun,
  X,
  ZoomIn,
} from 'lucide-react';
import { subscribeSharedSubFlyer, toggleSharedSubFlyerItem } from '../lib/dataService';
import type { SharedListItem, SharedListMeta, StoreSection } from '../types';

interface SharedListViewProps {
  shareId: string;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

type SharedViewMode = 'flyer' | 'text';

export function SharedListView({ shareId, theme, onToggleTheme }: SharedListViewProps) {
  const [meta, setMeta] = useState<SharedListMeta | null>(null);
  const [items, setItems] = useState<SharedListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<SharedViewMode>('flyer');
  const [basketExpanded, setBasketExpanded] = useState(true);
  const [lightboxItem, setLightboxItem] = useState<SharedListItem | null>(null);

  useEffect(() => {
    setLoading(true);
    return subscribeSharedSubFlyer(shareId, (state) => {
      setMeta(state.meta);
      setItems(state.items);
      setLoading(state.loading);
      setError(state.error);
    });
  }, [shareId]);

  const checkedSet = useMemo(() => new Set(meta?.checkedIds ?? []), [meta?.checkedIds]);

  const uncheckedItems = useMemo(
    () => items.filter((it) => !checkedSet.has(it.id)),
    [items, checkedSet]
  );

  const checkedItems = useMemo(
    () => items.filter((it) => checkedSet.has(it.id)),
    [items, checkedSet]
  );

  const groupedUnchecked = useMemo(() => {
    const sections = [...(meta?.sections ?? [])].sort((a, b) => a.order - b.order);
    const groups: { section: StoreSection; items: SharedListItem[] }[] = [];
    const knownIds = new Set(sections.map((s) => s.id));

    for (const sec of sections) {
      const secItems = uncheckedItems.filter((it) => it.sectionId === sec.id);
      if (secItems.length > 0) {
        groups.push({ section: sec, items: secItems });
      }
    }

    const orphans = uncheckedItems.filter((it) => !knownIds.has(it.sectionId));
    if (orphans.length > 0) {
      groups.push({
        section: { id: '_orphan', name: 'Ostatní', emoji: '🛒', order: 999 },
        items: orphans,
      });
    }
    return groups;
  }, [meta?.sections, uncheckedItems]);

  const handleToggle = (itemId: string) => {
    if (!meta) return;
    void toggleSharedSubFlyerItem(shareId, itemId, meta.checkedIds);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Jednoduchá čistá hlavička sdíleného sub-letáku */}
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-sky-600 text-white shadow-sm shrink-0">
              <Scissors className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {meta && (
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: meta.brandColor }}
                  />
                )}
                <h1 className="font-bold text-sm sm:text-base truncate">
                  {meta ? meta.storeName : 'Sdílený sub-leták'}
                </h1>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Sdílený nákupní seznam · lze odškrtávat
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {meta && (
              <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('flyer')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                    viewMode === 'flyer'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Leták</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('text')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                    viewMode === 'text'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <AlignJustify className="w-3.5 h-3.5" />
                  <span>Text</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Přepnout režim"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-6 pb-16">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-emerald-500 mb-3" />
            <p className="text-sm font-medium">Načítám sdílený nákupní seznam…</p>
          </div>
        ) : error || !meta ? (
          <div className="max-w-md mx-auto my-12 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
            <ShoppingBasket className="w-10 h-10 mx-auto text-slate-400 mb-3" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Odkaz se nepodařilo otevřít
            </h2>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
              {error ?? 'Sdílený seznam nebyl nalezen.'}
            </p>
          </div>
        ) : (
          <>
            {/* Aktivní nekoupené položky */}
            {groupedUnchecked.length === 0 ? (
              <div className="rounded-3xl border border-emerald-500/30 bg-emerald-500/10 p-8 text-center">
                <Check className="w-10 h-10 mx-auto text-emerald-500 mb-2" />
                <p className="text-base font-bold text-emerald-800 dark:text-emerald-200">
                  Všechno je v košíku!
                </p>
              </div>
            ) : (
              <div className="space-y-7">
                {groupedUnchecked.map(({ section, items: secItems }) => (
                  <section key={section.id}>
                    <div className="flex items-center gap-2 mb-3 px-1">
                      <span className="text-lg">{section.emoji}</span>
                      <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                        {section.name}
                      </h2>
                      <span className="text-xs font-semibold text-slate-400">
                        ({secItems.length})
                      </span>
                    </div>

                    <div
                      className={
                        viewMode === 'flyer'
                          ? 'grid grid-cols-1 md:grid-cols-2 gap-4'
                          : 'space-y-2.5'
                      }
                    >
                      {secItems.map((item) => (
                        <SharedItemCard
                          key={item.id}
                          item={item}
                          checked={false}
                          viewMode={viewMode}
                          onToggle={() => handleToggle(item.id)}
                          onInspectImage={() => item.imageUrl && setLightboxItem(item)}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}

            {/* Sekce "V košíku" dole i pro sdílený textový i letákový seznam */}
            {checkedItems.length > 0 && (
              <div className="mt-8 rounded-3xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/60 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setBasketExpanded((v) => !v)}
                  className="w-full flex items-center justify-between px-4 py-3 border-b border-slate-200/70 dark:border-slate-800 text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-500" />
                    <span>V košíku ({checkedItems.length})</span>
                  </span>
                  {basketExpanded ? (
                    <ChevronUp className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </button>

                {basketExpanded && (
                  <div className="p-3 space-y-2">
                    {checkedItems.map((item) => (
                      <SharedItemCard
                        key={item.id}
                        item={item}
                        checked={true}
                        viewMode="text"
                        onToggle={() => handleToggle(item.id)}
                        onInspectImage={() => item.imageUrl && setLightboxItem(item)}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* Lightbox pro detail výřezu */}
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
            alt={lightboxItem.note || 'Výřez z letáku'}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[78vh] max-w-[94vw] rounded-2xl shadow-2xl object-contain bg-white"
          />
        </div>
      )}
    </div>
  );
}

function SharedItemCard({
  item,
  checked,
  viewMode,
  onToggle,
  onInspectImage,
}: {
  item: SharedListItem;
  checked: boolean;
  viewMode: SharedViewMode;
  onToggle: () => void;
  onInspectImage: () => void;
}) {
  const hasImage = item.kind === 'snip' && Boolean(item.imageUrl);
  const hasName = Boolean(item.note.trim());

  // Velký vizuální režim "Leták"
  if (viewMode === 'flyer' && hasImage && item.imageUrl && !checked) {
    return (
      <article className="flex flex-col overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
        <button
          type="button"
          onClick={onInspectImage}
          className="relative group w-full bg-slate-50 dark:bg-slate-950 p-2 flex items-center justify-center cursor-zoom-in border-b border-slate-100 dark:border-slate-800"
        >
          <img
            src={item.imageUrl}
            alt={item.note || 'Výřez z letáku'}
            className="w-full max-h-[380px] object-contain rounded-xl"
            loading="lazy"
          />
          <span className="absolute bottom-3 right-3 rounded-xl bg-slate-950/65 p-1.5 text-white opacity-75 group-hover:opacity-100 transition">
            <ZoomIn className="w-4 h-4" />
          </span>
        </button>

        <div className="p-3.5 flex items-center gap-3">
          <div className="flex-1 min-w-0">
            {hasName ? (
              <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white break-words">
                {item.note}
              </p>
            ) : (
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Výřez z letáku {item.flyerPage ? `· str. ${item.flyerPage}` : ''}
              </p>
            )}
            {(item.price || item.discount) && (
              <div className="mt-1 flex flex-wrap gap-1.5">
                {item.price && (
                  <span className="inline-flex rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 text-xs font-bold">
                    {item.price}
                  </span>
                )}
                {item.discount && (
                  <span className="inline-flex rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-300 px-2 py-0.5 text-xs font-bold">
                    {item.discount}
                  </span>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            onClick={onToggle}
            className="flex items-center justify-center w-12 h-12 rounded-2xl border-2 border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 hover:border-emerald-500 text-transparent transition cursor-pointer shrink-0"
            aria-label="Označit jako koupené"
          >
            <Check className="w-6 h-6 stroke-[3]" />
          </button>
        </div>
      </article>
    );
  }

  // Režim "Text" (položka bez názvu ale vždy nechá zobrazený svůj výřez!) nebo odškrtnutá položka v košíku
  const showFallbackImage = hasImage && !hasName;

  return (
    <div
      className={`flex items-center gap-3 rounded-2xl border p-3 transition ${
        checked
          ? 'border-slate-200/80 dark:border-slate-800/80 bg-white/60 dark:bg-slate-900/40 opacity-65'
          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs'
      }`}
    >
      {showFallbackImage && item.imageUrl && (
        <button
          type="button"
          onClick={onInspectImage}
          className="relative shrink-0 w-28 sm:w-36 h-24 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 cursor-zoom-in"
        >
          <img
            src={item.imageUrl}
            alt="Výřez z letáku"
            className="w-full h-full object-contain"
            loading="lazy"
          />
        </button>
      )}

      <div className="flex-1 min-w-0">
        {hasName ? (
          <p
            className={`text-sm sm:text-base font-semibold leading-snug break-words ${
              checked
                ? 'line-through text-slate-500 dark:text-slate-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {item.note}
          </p>
        ) : (
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Výřez z letáku {item.flyerPage ? `· str. ${item.flyerPage}` : ''}
          </p>
        )}

        {(item.price || item.discount) && (
          <div className="mt-1 flex flex-wrap gap-1.5">
            {item.price && (
              <span className="inline-flex rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5 text-xs font-bold">
                {item.price}
              </span>
            )}
            {item.discount && (
              <span className="inline-flex rounded-md bg-rose-500/15 text-rose-700 dark:text-rose-300 px-1.5 py-0.5 text-xs font-bold">
                {item.discount}
              </span>
            )}
          </div>
        )}
      </div>

      {hasImage && hasName && (
        <button
          type="button"
          onClick={onInspectImage}
          className="p-2 rounded-xl text-slate-400 hover:text-emerald-500 hover:bg-emerald-500/10 transition cursor-pointer shrink-0"
          title="Zobrazit výřez z letáku"
        >
          <Eye className="w-4 h-4" />
        </button>
      )}

      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        onClick={onToggle}
        className={`flex items-center justify-center w-12 h-12 rounded-2xl border-2 transition cursor-pointer shrink-0 ${
          checked
            ? 'border-emerald-500 bg-emerald-500 text-white shadow-sm'
            : 'border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 hover:border-emerald-500 text-transparent'
        }`}
        aria-label={checked ? 'Vrátit do seznamu' : 'Označit jako koupené'}
      >
        <Check className="w-6 h-6 stroke-[3]" />
      </button>
    </div>
  );
}
