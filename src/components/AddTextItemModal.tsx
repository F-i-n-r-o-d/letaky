import { useEffect, useState } from 'react';
import { Loader2, Plus, X } from 'lucide-react';
import { MVP_STORES } from '../config/stores';
import type { StoreId, StoreSection } from '../types';

interface AddTextItemModalProps {
  defaultStoreId: StoreId;
  sectionsByStore: Record<StoreId, StoreSection[]>;
  onClose: () => void;
  onAdd: (payload: {
    storeId: StoreId;
    sectionId: string;
    note: string;
    price?: string;
  }) => Promise<void>;
}

export function AddTextItemModal({
  defaultStoreId,
  sectionsByStore,
  onClose,
  onAdd,
}: AddTextItemModalProps) {
  const [storeId, setStoreId] = useState<StoreId>(defaultStoreId);
  const sections = sectionsByStore[storeId] ?? [];
  const [sectionId, setSectionId] = useState<string>(sections[0]?.id ?? 'ostatni');
  const [note, setNote] = useState('');
  const [price, setPrice] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const next = sectionsByStore[storeId] ?? [];
    if (next.length > 0 && !next.some((s) => s.id === sectionId)) {
      setSectionId(next[0].id);
    }
  }, [storeId, sectionsByStore, sectionId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim() || saving) return;
    setSaving(true);
    try {
      await onAdd({ storeId, sectionId, note: note.trim(), price: price.trim() || undefined });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-xs p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Přidat textovou položku
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-2">
            <label
              htmlFor="text-item-note"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Co koupit
            </label>
            <input
              id="text-item-note"
              type="text"
              autoFocus
              required
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Např. 10 rohlíků, Máslo, Mléko…"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <input
              type="text"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="Cena (volitelné, např. 29,90 Kč)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Obchod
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
                        ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: s.brandColor }}
                    />
                    <span>{s.shortName}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Sekce obchodu
            </label>
            <div className="flex flex-wrap gap-1.5">
              {sections.map((sec) => {
                const active = sec.id === sectionId;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setSectionId(sec.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'border-emerald-500 bg-emerald-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <span>{sec.emoji}</span>
                    <span>{sec.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-3 text-sm font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            Zrušit
          </button>
          <button
            type="submit"
            disabled={!note.trim() || saving}
            className="flex-[2] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold py-3 text-sm cursor-pointer transition"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Přidat do seznamu
          </button>
        </div>
      </form>
    </div>
  );
}
