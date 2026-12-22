import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Columns2,
  GalleryVertical,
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

type ReadingMode = 'scroll' | 'paged';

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
  // Výchozí zobrazení: všechny stránky pod sebou (continuous scroll)
  const [readingMode, setReadingMode] = useState<ReadingMode>('scroll');
  const [pageIndex, setPageIndex] = useState(0);
  const [spreadMode, setSpreadMode] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : false
  );
  const [zoom, setZoom] = useState(1);
  const [snipMode, setSnipMode] = useState(false);

  // Sledování pozice ve scroll režimu
  const [scrollProgress, setScrollProgress] = useState(0);
  const [visiblePageNum, setVisiblePageNum] = useState(1);
  const pagesContainerRef = useRef<HTMLDivElement>(null);
  const paginationStripRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const paginationBtnRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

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
        setVisiblePageNum(1);
        setScrollProgress(0);
        window.scrollTo({ top: 0 });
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
  const effectiveTwoCol = spreadMode && zoom === 1;
  const step = effectiveTwoCol ? 2 : 1;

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

  const jumpToPage = useCallback(
    (zeroBasedIndex: number) => {
      if (totalPages === 0) return;
      const clamped = Math.max(0, Math.min(totalPages - 1, zeroBasedIndex));
      setPageIndex(clamped);
      setVisiblePageNum(clamped + 1);

      if (readingMode === 'scroll') {
        const el = pageRefs.current.get(clamped + 1);
        if (el) {
          const y = el.getBoundingClientRect().top + window.scrollY - 140;
          window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
        }
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [readingMode, totalPages]
  );

  // Sledování scroll progress baru a aktuálně viditelné stránky v režimu "Vše"
  useEffect(() => {
    if (readingMode !== 'scroll' || totalPages === 0) return;

    let rafId = 0;
    const updateScrollState = () => {
      rafId = 0;
      const container = pagesContainerRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      const totalScrollable = Math.max(1, container.scrollHeight - window.innerHeight + 160);
      const scrolled = Math.max(0, -(rect.top - 130));
      const pct = Math.min(100, Math.max(0, (scrolled / totalScrollable) * 100));
      setScrollProgress(pct);

      // Najdeme stránku nejblíž horní třetině viewportu
      const targetY = window.innerHeight * 0.35;
      let closestPage = 1;
      let minDist = Infinity;
      pageRefs.current.forEach((node, pNum) => {
        const r = node.getBoundingClientRect();
        const center = r.top + r.height * 0.35;
        const dist = Math.abs(center - targetY);
        if (dist < minDist) {
          minDist = dist;
          closestPage = pNum;
        }
      });
      setVisiblePageNum(closestPage);
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateScrollState);
      }
    };

    updateScrollState();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [readingMode, totalPages, effectiveTwoCol, zoom]);

  // Klávesové zkratky (šipky pro listování ve stránkovaném režimu, Esc pro ukončení výřezu)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (pendingCrop) return;
      if (readingMode === 'paged') {
        if (e.key === 'ArrowLeft') goPrev();
        else if (e.key === 'ArrowRight') goNext();
      }
      if (e.key === 'Escape' && snipMode) {
        setSnipMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goPrev, goNext, snipMode, pendingCrop, readingMode]);

  // Aktivní tlačítko stránkování dole posuneme JEN horizontálně uvnitř lišty
  // (scrollIntoView by totiž scrolloval celé okno až dolů na lištu!)
  const activePageNumber = readingMode === 'scroll' ? visiblePageNum : pageIndex + 1;
  useEffect(() => {
    const strip = paginationStripRef.current;
    const btn = paginationBtnRefs.current.get(activePageNumber);
    if (!strip || !btn) return;
    const targetLeft = btn.offsetLeft - strip.clientWidth / 2 + btn.clientWidth / 2;
    strip.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }, [activePageNumber]);

  const renderedPages = flyer
    ? readingMode === 'scroll'
      ? flyer.pages
      : flyer.pages.slice(pageIndex, pageIndex + (effectiveTwoCol ? 2 : 1))
    : [];

  const progressPercent =
    totalPages === 0
      ? 0
      : readingMode === 'scroll'
        ? Math.round(scrollProgress)
        : Math.round(((Math.min(totalPages, pageIndex + renderedPages.length)) / totalPages) * 100);

  const handleSaveSnip = async (payload: {
    storeId: StoreId;
    sectionId: string;
    note: string;
    price: string;
    discount: string;
  }) => {
    if (!pendingCrop) return;
    await addSnipItem({
      user,
      storeId: payload.storeId,
      sectionId: payload.sectionId,
      note: payload.note,
      price: payload.price,
      discount: payload.discount,
      dataUrl: pendingCrop.result.dataUrl,
      flyerId: flyer?.id ?? null,
      flyerPage: pendingCrop.pageNumber,
    });
    const secName =
      sectionsByStore[payload.storeId]?.find((s) => s.id === payload.sectionId)?.name ?? 'Seznam';
    setPendingCrop(null);
    showToast('ok', `Výřez přidán do „${secName}“`);
  };

  const switchReadingMode = (next: ReadingMode) => {
    if (next === readingMode) return;
    if (next === 'paged') {
      setPageIndex(Math.max(0, visiblePageNum - 1));
      window.scrollTo({ top: 0 });
    } else {
      // Při přepnutí zpět na Vše zkusíme po vyrenderování skočit na aktuální stranu
      const targetPage = pageIndex + 1;
      setVisiblePageNum(targetPage);
      window.requestAnimationFrame(() => {
        const el = pageRefs.current.get(targetPage);
        if (el) {
          const y = el.getBoundingClientRect().top + window.scrollY - 140;
          window.scrollTo({ top: Math.max(0, y) });
        }
      });
    }
    setReadingMode(next);
  };

  return (
    <div className="flex flex-col min-h-[calc(100vh-3.75rem)]">
      {/* Sticky ovládací lišta prohlížeče */}
      <div className="sticky top-[3.75rem] z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          {/* Levá část: Zpět + název obchodu + aktuální strana & % */}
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
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                  Strana {activePageNumber}
                  {readingMode === 'paged' && renderedPages.length === 2
                    ? `–${pageIndex + 2}`
                    : ''}{' '}
                  z {totalPages} · {progressPercent}%
                </p>
              )}
            </div>
          </div>

          {/* Pravá část: Snipping Tool + Vše/Stránky + 1/2 str. + Zoom + Seznam */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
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
              <span>{snipMode ? 'Vystřihování ZAP' : 'Vystřihnout'}</span>
            </button>

            {/* Přepínač režimu: Všechny stránky najednou (default) vs Stránkování */}
            <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5">
              <button
                type="button"
                onClick={() => switchReadingMode('scroll')}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  readingMode === 'scroll'
                    ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Zobrazit všechny stránky pod sebou"
              >
                <GalleryVertical className="w-3.5 h-3.5" />
                <span>Vše</span>
              </button>
              <button
                type="button"
                onClick={() => switchReadingMode('paged')}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  readingMode === 'paged'
                    ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Listovat po stránkách"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Stránky</span>
              </button>
            </div>

            {/* Přepínač 1 / 2 stránky vedle sebe (funguje v obou režimech) */}
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setSpreadMode((v) => !v);
              }}
              className="hidden md:inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title={
                spreadMode
                  ? 'Přepnout na 1 stránku v řadě'
                  : 'Přepnout na 2 stránky vedle sebe'
              }
            >
              {spreadMode ? <Columns2 className="w-4 h-4 text-emerald-500" /> : <Square className="w-4 h-4" />}
              <span>{spreadMode ? '2 str.' : '1 str.'}</span>
            </button>

            {/* Zoom ovládání na desktopu */}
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

        {/* Mobilní lišta: zoom + přepínač 1/2 str. + šipky (ve stránkování) */}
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
              <span className="w-10 text-center font-semibold tabular-nums">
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

            {readingMode === 'paged' ? (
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
                  disabled={pageIndex + renderedPages.length >= totalPages}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 font-semibold disabled:opacity-40"
                >
                  Další
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <label htmlFor="mobile-page-jump" className="text-slate-500 dark:text-slate-400">
                  Skok:
                </label>
                <select
                  id="mobile-page-jump"
                  value={activePageNumber}
                  onChange={(e) => jumpToPage(Number(e.target.value) - 1)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  {flyer.pages.map((pg) => (
                    <option key={pg.pageNumber} value={pg.pageNumber}>
                      Str. {pg.pageNumber} / {totalPages}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {/* Viditelný progress bar průběhu letákem */}
        {flyer && totalPages > 0 && (
          <div
            className="w-full h-1.5 bg-slate-200/80 dark:bg-slate-800 overflow-hidden"
            role="progressbar"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Průběh letákem"
          >
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-sky-500 transition-[width] duration-150 ease-out"
              style={{ width: `${Math.max(2, progressPercent)}%` }}
            />
          </div>
        )}
      </div>

      {/* Plátno prohlížeče letáku */}
      <div className="flex-1 bg-slate-100/80 dark:bg-slate-950 px-3 sm:px-6 py-5 pb-28 sm:pb-12">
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
            {/* Hlavní stránky + postranní šipky v režimu Stránky */}
            <div className="relative w-full flex items-center justify-center">
              {readingMode === 'paged' && (
                <button
                  type="button"
                  onClick={goPrev}
                  disabled={pageIndex === 0}
                  className="hidden md:inline-flex items-center justify-center w-11 h-11 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-30 shadow-md cursor-pointer shrink-0 mr-4"
                  title="Předchozí stránka (←)"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}

              <div
                ref={pagesContainerRef}
                className="overflow-x-auto max-w-full rounded-2xl"
                style={{ WebkitOverflowScrolling: 'touch' }}
              >
                <div
                  className={`grid gap-4 items-start mx-auto transition-all duration-150 ${
                    effectiveTwoCol && renderedPages.length > 1 ? 'grid-cols-2' : 'grid-cols-1'
                  }`}
                  style={{
                    width:
                      effectiveTwoCol && renderedPages.length > 1
                        ? 'min(100%, 1080px)'
                        : `calc(min(100%, 660px) * ${zoom})`,
                  }}
                >
                  {renderedPages.map((pg) => (
                    <div
                      key={`${flyer.id}-${pg.pageNumber}`}
                      ref={(node) => {
                        if (node) pageRefs.current.set(pg.pageNumber, node);
                        else pageRefs.current.delete(pg.pageNumber);
                      }}
                    >
                      <FlyerPageCropper
                        page={pg}
                        snipMode={snipMode}
                        onCropComplete={(result, pageNumber) =>
                          setPendingCrop({ result, pageNumber })
                        }
                        onCropError={(msg) => showToast('err', msg)}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {readingMode === 'paged' && (
                <button
                  type="button"
                  onClick={goNext}
                  disabled={pageIndex + renderedPages.length >= totalPages}
                  className="hidden md:inline-flex items-center justify-center w-11 h-11 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-30 shadow-md cursor-pointer shrink-0 ml-4"
                  title="Další stránka (→)"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
            </div>

            {/* Spodní navigace všech stránek 1..N (opravené horizontální scrollování + rychlý select) */}
            <div className="mt-6 w-full max-w-4xl flex flex-col sm:flex-row items-center gap-3">
              <div ref={paginationStripRef} className="w-full flex-1 overflow-x-auto pb-2">
                <div className="flex items-center justify-start gap-1.5 w-max px-1">
                  {flyer.pages.map((pg, idx) => {
                    const isActive =
                      readingMode === 'scroll'
                        ? pg.pageNumber === visiblePageNum
                        : idx === pageIndex || (renderedPages.length === 2 && idx === pageIndex + 1);
                    return (
                      <button
                        key={pg.pageNumber}
                        ref={(node) => {
                          if (node) paginationBtnRefs.current.set(pg.pageNumber, node);
                          else paginationBtnRefs.current.delete(pg.pageNumber);
                        }}
                        type="button"
                        onClick={() => jumpToPage(idx)}
                        className={`h-9 min-w-9 px-2.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 tabular-nums ${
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

              {/* Rychlý výběr strany pro dlouhé 50stránkové letáky */}
              <div className="hidden sm:flex items-center gap-1.5 shrink-0 pb-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">Strana:</span>
                <select
                  aria-label="Přejít na stranu"
                  value={activePageNumber}
                  onChange={(e) => jumpToPage(Number(e.target.value) - 1)}
                  className="h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {flyer.pages.map((pg) => (
                    <option key={pg.pageNumber} value={pg.pageNumber}>
                      {pg.pageNumber} / {totalPages}
                    </option>
                  ))}
                </select>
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
          isDemo={user.isDemo}
          onCancel={() => setPendingCrop(null)}
          onSave={handleSaveSnip}
        />
      )}
    </div>
  );
}
