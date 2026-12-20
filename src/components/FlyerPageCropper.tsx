import { useRef, useState } from 'react';
import { cropImageFromElement, type CroppedResult, type NormalizedRect } from '../lib/cropImage';
import type { FlyerPage } from '../types';

interface FlyerPageCropperProps {
  page: FlyerPage;
  snipMode: boolean;
  onCropComplete: (result: CroppedResult, pageNumber: number) => void;
  onCropError: (message: string) => void;
}

interface Point {
  x: number;
  y: number;
}

const MIN_SELECTION_PX = 24;

export function FlyerPageCropper({
  page,
  snipMode,
  onCropComplete,
  onCropError,
}: FlyerPageCropperProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const activePointerId = useRef<number | null>(null);

  const [startPt, setStartPt] = useState<Point | null>(null);
  const [currentPt, setCurrentPt] = useState<Point | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  const getRelativePoint = (clientX: number, clientY: number): Point | null => {
    const el = containerRef.current;
    if (!el) return null;
    const bounds = el.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return null;
    return {
      x: Math.max(0, Math.min(bounds.width, clientX - bounds.left)),
      y: Math.max(0, Math.min(bounds.height, clientY - bounds.top)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!snipMode || !isLoaded) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    const pt = getRelativePoint(e.clientX, e.clientY);
    if (!pt) return;

    activePointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setStartPt(pt);
    setCurrentPt(pt);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!snipMode || activePointerId.current !== e.pointerId) return;
    const pt = getRelativePoint(e.clientX, e.clientY);
    if (pt) {
      setCurrentPt(pt);
    }
  };

  const finishSelection = async (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    if (activePointerId.current !== e.pointerId) return;
    activePointerId.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const s = startPt;
    const c = currentPt;
    setStartPt(null);
    setCurrentPt(null);

    if (cancelled || !s || !c || !containerRef.current || !imgRef.current) return;

    const bounds = containerRef.current.getBoundingClientRect();
    const left = Math.min(s.x, c.x);
    const top = Math.min(s.y, c.y);
    const width = Math.abs(c.x - s.x);
    const height = Math.abs(c.y - s.y);

    if (width < MIN_SELECTION_PX || height < MIN_SELECTION_PX) {
      return;
    }

    const normalized: NormalizedRect = {
      x: left / bounds.width,
      y: top / bounds.height,
      width: width / bounds.width,
      height: height / bounds.height,
    };

    try {
      const cropped = await cropImageFromElement(imgRef.current, normalized);
      onCropComplete(cropped, page.pageNumber);
    } catch (err) {
      onCropError(err instanceof Error ? err.message : 'Nepodařilo se vytvořit výřez.');
    }
  };

  const selectionBox =
    startPt && currentPt
      ? {
          left: Math.min(startPt.x, currentPt.x),
          top: Math.min(startPt.y, currentPt.y),
          width: Math.abs(currentPt.x - startPt.x),
          height: Math.abs(currentPt.y - startPt.y),
        }
      : null;

  const isCrossOriginUrl =
    page.imageUrl.startsWith('http://') || page.imageUrl.startsWith('https://');

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => void finishSelection(e, false)}
      onPointerCancel={(e) => void finishSelection(e, true)}
      className={`relative inline-block overflow-hidden rounded-2xl bg-white shadow-xl shadow-slate-900/15 dark:shadow-black/50 select-none ${
        snipMode
          ? 'cursor-crosshair touch-none ring-2 ring-emerald-500/80'
          : 'ring-1 ring-slate-200 dark:ring-slate-800'
      }`}
    >
      <img
        ref={imgRef}
        src={page.imageUrl}
        alt={`Stránka letáku ${page.pageNumber}`}
        crossOrigin={isCrossOriginUrl ? 'anonymous' : undefined}
        draggable={false}
        onLoad={() => setIsLoaded(true)}
        className="block w-full h-auto max-w-full pointer-events-none select-none"
      />

      {/* Číslo stránky v rohu */}
      <div className="pointer-events-none absolute top-2.5 right-2.5 rounded-full bg-slate-950/65 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-xs">
        Str. {page.pageNumber}
      </div>

      {/* Jemná indikace režimu vystřihování, když uživatel ještě netáhne */}
      {snipMode && !selectionBox && (
        <div className="pointer-events-none absolute inset-0 bg-emerald-500/[0.04] flex items-end justify-center p-3">
          <span className="rounded-full bg-emerald-600/90 text-white px-3 py-1 text-xs font-semibold shadow-lg backdrop-blur-xs">
            Táhněte obdélník přes produkt a cenu
          </span>
        </div>
      )}

      {/* Aktivní výřez se ztmaveným okolím */}
      {selectionBox && (
        <div
          className="pointer-events-none absolute border-2 border-emerald-400 rounded-md"
          style={{
            left: selectionBox.left,
            top: selectionBox.top,
            width: selectionBox.width,
            height: selectionBox.height,
            boxShadow: '0 0 0 9999px rgba(2, 6, 23, 0.58)',
          }}
        >
          {/* Rohové úchyty */}
          <span className="absolute -top-1.5 -left-1.5 w-3 h-3 rounded-xs bg-emerald-400 shadow" />
          <span className="absolute -top-1.5 -right-1.5 w-3 h-3 rounded-xs bg-emerald-400 shadow" />
          <span className="absolute -bottom-1.5 -left-1.5 w-3 h-3 rounded-xs bg-emerald-400 shadow" />
          <span className="absolute -bottom-1.5 -right-1.5 w-3 h-3 rounded-xs bg-emerald-400 shadow" />
        </div>
      )}
    </div>
  );
}
