import { BookOpen, Calendar, ExternalLink, ShoppingBag, Upload } from 'lucide-react';
import type { ShoppingItem, StoreId, StoreRecord } from '../types';

interface HomeStoresProps {
  stores: StoreRecord[];
  items: ShoppingItem[];
  onOpenFlyer: (storeId: StoreId) => void;
  onOpenList: (storeId: StoreId) => void;
  onUploadManual: (storeId: StoreId) => void;
}

function formatCzechDate(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${Number(parts[2])}. ${Number(parts[1])}.`;
}

function getValidityBadge(validFrom: string, validTo: string): {
  label: string;
  classes: string;
} {
  const today = new Date().toISOString().slice(0, 10);
  if (today < validFrom) {
    return {
      label: `Od ${formatCzechDate(validFrom)}`,
      classes: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    };
  }
  if (today > validTo) {
    return {
      label: 'Platnost vypršela',
      classes: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
    };
  }
  return {
    label: `Platí ${formatCzechDate(validFrom)} – ${formatCzechDate(validTo)}`,
    classes: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  };
}

export function HomeStores({
  stores,
  items,
  onOpenFlyer,
  onOpenList,
  onUploadManual,
}: HomeStoresProps) {
  return (
    <div className="max-w-4xl mx-auto px-4 py-6 sm:py-8">
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Moje letáky
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Čisté prohlížení bez reklam. Vyberte obchod a vystřihněte si jen to, co chcete koupit.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {stores.map((store) => {
          const activeCount = items.filter((i) => i.storeId === store.id && !i.checked).length;
          const flyer = store.activeFlyer;
          const validity = flyer ? getValidityBadge(flyer.validFrom, flyer.validTo) : null;

          return (
            <article
              key={store.id}
              className="group relative flex flex-col overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm hover:shadow-lg transition-shadow"
            >
              {/* Barevný horní pruh značky */}
              <div className="h-2 w-full" style={{ backgroundColor: store.brandColor }} />

              <div className="p-5 flex-1 flex flex-col">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                      {store.name}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {store.subtitle}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenList(store.id)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 transition cursor-pointer shrink-0"
                    title="Otevřít nákupní seznam pro tento obchod"
                  >
                    <ShoppingBag className="w-3.5 h-3.5 text-emerald-500" />
                    <span>{activeCount} v seznamu</span>
                  </button>
                </div>

                {/* Náhled titulní strany letáku */}
                <button
                  type="button"
                  onClick={() => (flyer ? onOpenFlyer(store.id) : onUploadManual(store.id))}
                  className="mt-4 relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 text-left cursor-pointer group/cover"
                >
                  {flyer?.coverUrl ? (
                    <>
                      <img
                        src={flyer.coverUrl}
                        alt={`Titulní strana ${store.name}`}
                        className="w-full h-full object-cover object-top transition-transform duration-300 group-hover/cover:scale-[1.03]"
                        loading="lazy"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent p-3.5 flex items-end justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate">
                            {flyer.title}
                          </p>
                          <p className="text-xs text-slate-200/90">
                            {flyer.pageCount}{' '}
                            {flyer.pageCount === 1
                              ? 'stránka'
                              : flyer.pageCount < 5
                                ? 'stránky'
                                : 'stránek'}
                            {flyer.source === 'demo' && ' · Ukázka'}
                            {flyer.source === 'manual' && ' · Ručně nahráno'}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-xl bg-white/95 text-slate-900 px-3 py-1.5 text-xs font-bold shadow">
                          <BookOpen className="w-3.5 h-3.5" />
                          Otevřít
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-slate-500 dark:text-slate-400">
                      <Upload className="w-8 h-8 mb-2 opacity-60" />
                      <p className="text-sm font-medium">Zatím není nahraný žádný leták</p>
                      <p className="text-xs mt-1 opacity-80">
                        Kliknutím nahrajete PDF nebo obrázky stránek
                      </p>
                    </div>
                  )}
                </button>

                {/* Platnost + akce */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  {validity ? (
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${validity.classes}`}
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      {validity.label}
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400">Čeká na synchronizaci</span>
                  )}

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onUploadManual(store.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                      title="Nahrát vlastní PDF nebo obrázky letáku"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Nahrát PDF
                    </button>

                    {(store.scraperUrl || store.officialFlyerUrl) && (
                      <a
                        href={store.scraperUrl || store.officialFlyerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                        title="Otevřít oficiální web letáků"
                      >
                        Web
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
