import { useEffect, useState } from 'react';
import { Check, Loader2, Pencil, Sparkles, X } from 'lucide-react';
import { MVP_STORES } from '../config/stores';
import { analyzeSnipImage } from '../lib/aiAnalyze';
import type { ShoppingItem, StoreId, StoreSection } from '../types';

interface EditShoppingItemModalProps {
  item: ShoppingItem;
  sectionsByStore: Record<StoreId, StoreSection[]>;
  isDemo?: boolean;
  onClose: () => void;
  onSave: (updates: {
    storeId: StoreId;
    sectionId: string;
    note: string;
    price: string;
    discount: string;
  }) => Promise<void>;
}

export function EditShoppingItemModal({
  item,
  sectionsByStore,
  isDemo = false,
  onClose,
  onSave,
}: EditShoppingItemModalProps) {
  const [storeId, setStoreId] = useState<StoreId>(item.storeId);
  const sections = sectionsByStore[storeId] ?? [];
  const [sectionId, setSectionId] = useState<string>(item.sectionId);
  const [note, setNote] = useState(item.note);
  const [price, setPrice] = useState(item.price ?? '');
  const [discount, setDiscount] = useState(item.discount ?? '');
  const [saving, setSaving] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [aiMessage, setAiMessage] = useState<string | null>(null);

  const handleAnalyzeExisting = async () => {
    if (!item.imageUrl || analyzing) return;
    setAnalyzing(true);
    setAiMessage(null);
    try {
      const res = await analyzeSnipImage({
        dataUrl: item.imageUrl,
        sections: sectionsByStore[storeId] ?? [],
      });
      if (!res.ok || !res.data) {
        setAiMessage(res.error || 'AI rozpoznání se nezdařilo.');
        return;
      }
      if (res.data.name) setNote(res.data.name);
      if (res.data.price) setPrice(res.data.price);
      if (res.data.discount) setDiscount(res.data.discount);
      if (
        res.data.sectionId &&
        (sectionsByStore[storeId] ?? []).some((s) => s.id === res.data!.sectionId)
      ) {
        setSectionId(res.data.sectionId);
      }
      setAiMessage('Údaje byly doplněny pomocí AI.');
    } finally {
      setAnalyzing(false);
    }
  };

  useEffect(() => {
    const next = sectionsByStore[storeId] ?? [];
    if (next.length > 0 && !next.some((s) => s.id === sectionId)) {
      setSectionId(next[0].id);
    }
  }, [storeId, sectionsByStore, sectionId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (item.kind === 'text' && !note.trim()) return;
    setSaving(true);
    try {
      await onSave({ storeId, sectionId, note, price, discount });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-xs p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400">
              <Pencil className="w-4 h-4" />
            </span>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Upravit položku</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {item.imageUrl && (
            <div className="space-y-2">
              <div className="flex justify-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-2.5">
                <img
                  src={item.imageUrl}
                  alt={item.note || 'Výřez'}
                  className="max-h-40 w-auto rounded-xl object-contain"
                />
              </div>
              {!isDemo && (
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={() => void handleAnalyzeExisting()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50 transition"
                  >
                    {analyzing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    {analyzing ? 'Rozpoznávám…' : 'Rozpoznat název a cenu (AI)'}
                  </button>
                  {aiMessage && (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {aiMessage}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Název / poznámka + cena + sleva */}
          <div className="space-y-2.5">
            <div>
              <label
                htmlFor="edit-item-note"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5"
              >
                Název / poznámka {item.kind === 'snip' ? '(volitelné)' : ''}
              </label>
              <input
                id="edit-item-note"
                type="text"
                required={item.kind === 'text'}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder='Např. "Máslo Madeta 2 ks"'
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="Cena (např. 44,90 Kč)"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <input
                type="text"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                placeholder="Sleva (např. -31 %)"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Obchod */}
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

          {/* Sekce / ulička */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Sekce / ulička v obchodě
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
            disabled={saving}
            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-3 text-sm font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            Zrušit
          </button>
          <button
            type="submit"
            disabled={saving || (item.kind === 'text' && !note.trim())}
            className="flex-[2] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold py-3 text-sm cursor-pointer transition"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            Uložit změny
          </button>
        </div>
      </form>
    </div>
  );
}
