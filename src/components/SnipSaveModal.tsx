import { useEffect, useState } from 'react';
import { Check, Loader2, Scissors, X } from 'lucide-react';
import { MVP_STORES } from '../config/stores';
import type { CroppedResult } from '../lib/cropImage';
import type { StoreId, StoreSection } from '../types';

interface SnipSaveModalProps {
  cropped: CroppedResult;
  defaultStoreId: StoreId;
  pageNumber: number;
  sectionsByStore: Record<StoreId, StoreSection[]>;
  onCancel: () => void;
  onSave: (payload: {
    storeId: StoreId;
    sectionId: string;
    note: string;
  }) => Promise<void>;
}

export function SnipSaveModal({
  cropped,
  defaultStoreId,
  pageNumber,
  sectionsByStore,
  onCancel,
  onSave,
}: SnipSaveModalProps) {
  const [storeId, setStoreId] = useState<StoreId>(defaultStoreId);
  const storeSections = sectionsByStore[storeId] ?? [];
  const [sectionId, setSectionId] = useState<string>(storeSections[0]?.id ?? 'ostatni');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  // Když uživatel přepne obchod, zkontrolujeme že vybraná sekce existuje
  useEffect(() => {
    const nextSections = sectionsByStore[storeId] ?? [];
    if (nextSections.length > 0 && !nextSections.some((s) => s.id === sectionId)) {
      setSectionId(nextSections[0].id);
    }
  }, [storeId, sectionsByStore, sectionId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await onSave({ storeId, sectionId, note });
    } finally {
      setSaving(false);
    }
  };

  const sizeKb = Math.max(1, Math.round(cropped.blob.size / 1024));

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-xs p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
      >
        {/* Hlavička */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Scissors className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Přidat výřez do seznamu
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Stránka {pageNumber} · {cropped.width}×{cropped.height} px · {sizeKb} KB
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Obsah */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Náhled výřezu */}
          <div className="flex justify-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-2.5">
            <img
              src={cropped.dataUrl}
              alt="Náhled výřezu"
              className="max-h-44 w-auto rounded-xl object-contain shadow-xs"
            />
          </div>

          {/* 1. Obchod */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
              1. Obchod
            </label>
            <div className="grid grid-cols-2 gap-2">
              {MVP_STORES.map((s) => {
                const active = s.id === storeId;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStoreId(s.id)}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition cursor-pointer ${
                      active
                        ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/40'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: s.brandColor }}
                    />
                    <span className="truncate">{s.shortName}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Sekce obchodu jedním kliknutím */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
              2. Sekce / ulička v obchodě
            </label>
            <div className="flex flex-wrap gap-1.5">
              {storeSections.map((sec) => {
                const active = sec.id === sectionId;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setSectionId(sec.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'border-emerald-500 bg-emerald-600 text-white shadow-sm'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <span>{sec.emoji}</span>
                    <span>{sec.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Volitelná poznámka */}
          <div>
            <label
              htmlFor="snip-note-input"
              className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5"
            >
              3. Poznámka (volitelné)
            </label>
            <input
              id="snip-note-input"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder='Např. "2 ks", "jen červené", "do mrazáku"'
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        {/* Akční patička */}
        <div className="flex items-center gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-3 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition"
          >
            Zrušit
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-[2] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold py-3 text-sm shadow-md shadow-emerald-600/20 cursor-pointer transition"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            Uložit do seznamu
          </button>
        </div>
      </form>
    </div>
  );
}
