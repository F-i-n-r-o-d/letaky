import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Loader2,
  RotateCcw,
  Scissors,
  ShoppingBag,
  Square,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getStoreDefinition } from '../config/stores';
import type { CroppedResult } from '../lib/cropImage';
import { addSnipItem, fetchActiveFlyer } from '../lib/dataService';
import type { AppUser, FlyerDocument, StoreId, StoreSection } from '../types';
import { FlyerPageCropper } from './FlyerPageCropper';
import { SnipSaveModal } from './SnipSaveModal';

interface FlyerViewerProps {
  user: AppUser;
  storeId: StoreId;
  activeFlyerId?: string | null;
  sectionsByStore: Record<StoreId, StoreSection[]>;
  listCountForStore: number;
  onBack: () => void;
  onOpenList: (storeId: StoreId) => void;
  onUploadManual: (storeId: StoreId) => void;
  flyerReloadToken: number;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.25;

export function FlyerViewer({
  user,
  storeId,
  activeFlyerId,
  sectionsByStore,
  listCountForStore,
  onBack,
  onOpenList,
  onUploadManual,
  flyerReloadToken,
}: FlyerViewerProps) {
  const store = getStoreDefinition(storeId);

  const [flyer, setFlyer] = useState<FlyerDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageIndex, setPageIndex] = useState(0);
  const [spreadMode, setSpreadMode] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : false
  );
  const [zoom, setZoom] = useState(1);
  const [snipMode, setSnipMode] = useState(false);

  const [pendingCrop, setPendingCrop] = useState<{
    result: CroppedResult;
    pageNumber: number;
  } | null>(null);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const showToast = useCallback((kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3200);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchActiveFlyer(user, storeId, activeFlyerId)
      .then((doc) => {
        if (!active) return;
        setFlyer(doc);
        setPageIndex(0);
      })
      .catch((err) => {
        if (!active) return;
        console.error(err);
        showToast('err', 'Nepodařilo se načíst leták.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, storeId, activeFlyerId, flyerReloadToken, showToast]);

  const totalPages = flyer?.pages.length ?? 0;
  const step = spreadMode && zoom === 1 ? 2 : 1;

  const goPrev = useCallback(() => {
    setPageIndex((i) => Math.max(0, i - step));
  }, [step]);

  const goNext = useCallback(() => {
    setPageIndex((i) => {
      if (totalPages === 0) return 0;
      const maxStart = Math.max(0, totalPages - step);
      return Math.min(maxStart, i + step);
    });
  }, [step, totalPages]);

  // Klávesové zkratky (šipky pro listování, Esc pro ukončení výřezu)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (pendingCrop) return;
      if (e.key === 'ArrowLeft') {
        goPrev();
      } else if (e.key === 'ArrowRight') {
        goNext();
      } else if (e.key === 'Escape' && snipMode) {
        setSnipMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goPrev, goNext, snipMode, pendingCrop]);

  const visiblePages = flyer
    ? flyer.pages.slice(pageIndex, pageIndex + (spreadMode && zoom === 1 ? 2 : 1))
    : [];

  const handleSaveSnip = async (payload: {
    storeId: StoreId;
    sectionId: string;
    note: string;
  }) => {
    if (!pendingCrop) return;
    await addSnipItem({
      user,
      storeId: payload.storeId,
      sectionId: payload.sectionId,
      note: payload.note,
      blob: pendingCrop.result.blob,
      dataUrl: pendingCrop.result.dataUrl,
      mimeType: pendingCrop.result.mimeType,
      flyerId: flyer?.id ?? null,
      flyerPage: pendingCrop.pageNumber,
    });
    const secName =
      sectionsByStore[payload.storeId]?.find((s) => s.id === payload.sectionId)?.name ?? 'Seznam';
    setPendingCrop(null);
    showToast('ok', `Výřez přidán do „${secName}“`);
  };

  return (
    <div className="flex flex-col min-h-[calc(100vh-3.75rem)]">
      {/* Sticky ovládací lišta prohlížeče */}
      <div className="sticky top-[3.75rem] z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          {/* Levá část: Zpět + název obchodu */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              title="Zpět na obchody"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: store.brandColor }}
                />
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                  {store.name}
                </h2>
              </div>
              {flyer && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Strana {pageIndex + 1}
                  {visiblePages.length === 2 ? `–${pageIndex + 2}` : ''} z {totalPages} ·{' '}
                  {flyer.title}
                </p>
              )}
            </div>
          </div>

          {/* Pravá část: Snipping Tool + Zoom + 1/2 str. + Seznam */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Hlavní tlačítko Snipping Tool */}
            <button
              type="button"
              disabled={!flyer}
              onClick={() => setSnipMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 sm:px-3.5 py-2 text-xs sm:text-sm font-bold transition cursor-pointer shadow-xs ${
                snipMode
                  ? 'bg-emerald-600 text-white ring-2 ring-emerald-400/60 shadow-emerald-600/25'
                  : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90'
              }`}
            >
              <Scissors className="w-4 h-4" />
              <span>{snipMode ? 'Vystřihování ZAP' : 'Vystřihnout položku'}</span>
            </button>

            {/* Zoom ovládání */}
            <div className="hidden sm:flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(MIN_ZOOM, +(z - ZOOM_STEP).toFixed(2)))}
                disabled={zoom <= MIN_ZOOM}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                title="Oddálit"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="px-2 text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200 cursor-pointer"
                title="Obnovit 100 %"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(MAX_ZOOM, +(z + ZOOM_STEP).toFixed(2)))}
                disabled={zoom >= MAX_ZOOM}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                title="Přiblížit"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>

            {/* Přepínač 1 / 2 stránky na desktopu */}
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setSpreadMode((v) => !v);
              }}
              className="hidden lg:inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title={spreadMode ? 'Přepnout na 1 stránku' : 'Přepnout na dvoustranu'}
            >
              {spreadMode ? <Square className="w-4 h-4" /> : <Columns2 className="w-4 h-4" />}
              <span>{spreadMode ? '1 str.' : '2 str.'}</span>
            </button>

            {/* Rychlý skok do nákupního seznamu obchodu */}
            <button
              type="button"
              onClick={() => onOpenList(storeId)}
              className="relative inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500 cursor-pointer"
              title="Nákupní seznam tohoto obchodu"
            >
              <ShoppingBag className="w-4 h-4 text-emerald-500" />
              <span className="tabular-nums">{listCountForStore}</span>
            </button>
          </div>
        </div>

        {/* Mobilní zoom bar */}
        {flyer && (
          <div className="sm:hidden flex items-center justify-between px-3 pb-2 gap-2 text-xs">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(MIN_ZOOM, +(z - ZOOM_STEP).toFixed(2)))}
                disabled={zoom <= MIN_ZOOM}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                aria-label="Oddálit"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="w-11 text-center font-semibold tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(MAX_ZOOM, +(z + ZOOM_STEP).toFixed(2)))}
                disabled={zoom >= MAX_ZOOM}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                aria-label="Přiblížit"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              {zoom > 1 && (
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="p-1.5 rounded-lg text-slate-500"
                  aria-label="Reset zoom"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={goPrev}
                disabled={pageIndex === 0}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 font-semibold disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Předch.
              </button>
              <button
                type="button"
                onClick={goNext}
                disabled={pageIndex + visiblePages.length >= totalPages}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 font-semibold disabled:opacity-40"
              >
                Další
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Plátno prohlížeče letáku */}
      <div className="flex-1 bg-slate-100/80 dark:bg-slate-950 px-3 sm:px-6 py-5 overflow-auto">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin mb-3 text-emerald-500" />
            <p className="text-sm font-medium">Načítám stránky letáku…</p>
          </div>
        ) : !flyer || flyer.pages.length === 0 ? (
          <div className="max-w-md mx-auto my-16 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
            <Upload className="w-10 h-10 mx-auto text-slate-400 mb-3" />
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Pro {store.name} zatím není nahraný leták
            </h3>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
              Nahrajte stažené PDF nebo obrázky stránek, případně spusťte GitHub Actions scraper.
            </p>
            <button
              type="button"
              onClick={() => onUploadManual(storeId)}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-5 py-2.5 text-sm cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Nahrát PDF / obrázky
            </button>
          </div>
        ) : (
          <div className="max-w-6xl mx-auto flex flex-col items-center">
            {/* Hlavní stránky + postranní šipky na desktopu */}
            <div className="relative w-full flex items-center justify-center">
              <button
                type="button"
                onClick={goPrev}
                disabled={pageIndex === 0}
                className="hidden md:inline-flex items-center justify-center w-11 h-11 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-30 shadow-md cursor-pointer shrink-0 mr-4"
                title="Předchozí stránka (←)"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <div
                className="overflow-auto max-w-full rounded-2xl"
                style={{ WebkitOverflowScrolling: 'touch' }}
              >
                <div
                  className={`grid gap-4 items-start mx-auto transition-all duration-150 ${
                    visiblePages.length === 2 ? 'grid-cols-2' : 'grid-cols-1'
                  }`}
                  style={{
                    width:
                      visiblePages.length === 2
                        ? 'min(100%, 1040px)'
                        : `calc(min(100%, 620px) * ${zoom})`,
                  }}
                >
                  {visiblePages.map((pg) => (
                    <FlyerPageCropper
                      key={`${flyer.id}-${pg.pageNumber}`}
                      page={pg}
                      snipMode={snipMode}
                      onCropComplete={(result, pageNumber) =>
                        setPendingCrop({ result, pageNumber })
                      }
                      onCropError={(msg) => showToast('err', msg)}
                    />
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={goNext}
                disabled={pageIndex + visiblePages.length >= totalPages}
                className="hidden md:inline-flex items-center justify-center w-11 h-11 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-30 shadow-md cursor-pointer shrink-0 ml-4"
                title="Další stránka (→)"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Spodní strip rychlé navigace po stránkách */}
            <div className="mt-6 w-full max-w-2xl overflow-x-auto no-scrollbar pb-2">
              <div className="flex items-center justify-center gap-1.5 min-w-max mx-auto px-2">
                {flyer.pages.map((pg, idx) => {
                  const isActive =
                    idx === pageIndex || (visiblePages.length === 2 && idx === pageIndex + 1);
                  return (
                    <button
                      key={pg.pageNumber}
                      type="button"
                      onClick={() => setPageIndex(idx)}
                      className={`h-9 min-w-9 px-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                        isActive
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-emerald-500/50'
                      }`}
                    >
                      {pg.pageNumber}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Toast notifikace */}
      {toast && (
        <div
          className={`fixed bottom-20 sm:bottom-6 left-1/2 -translate-x-1/2 z-40 rounded-2xl px-4 py-2.5 text-sm font-semibold shadow-xl border backdrop-blur-md ${
            toast.kind === 'ok'
              ? 'bg-emerald-600/95 border-emerald-400/40 text-white'
              : 'bg-rose-600/95 border-rose-400/40 text-white'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Mini-dialog pro uložení výřezu */}
      {pendingCrop && (
        <SnipSaveModal
          cropped={pendingCrop.result}
          defaultStoreId={storeId}
          pageNumber={pendingCrop.pageNumber}
          sectionsByStore={sectionsByStore}
          onCancel={() => setPendingCrop(null)}
          onSave={handleSaveSnip}
        />
      )}
    </div>
  );
}
