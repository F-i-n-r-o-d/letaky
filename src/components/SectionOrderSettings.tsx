import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  GripVertical,
  Link2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { getStoreDefinition, MVP_STORES } from '../config/stores';
import { saveStoreScraperUrl, saveStoreSections } from '../lib/dataService';
import type { AppUser, StoreId, StoreRecord, StoreSection } from '../types';

interface SectionOrderSettingsProps {
  user: AppUser;
  stores: StoreRecord[];
  selectedStoreId: StoreId;
  onSelectStore: (storeId: StoreId) => void;
  sectionsByStore: Record<StoreId, StoreSection[]>;
}

const QUICK_EMOJIS = ['🥦', '🥖', '🥩', '🧀', '🍝', '🧊', '🥤', '🧴', '🍫', '🐾', '☕', '🛒'];

export function SectionOrderSettings({
  user,
  stores,
  selectedStoreId,
  onSelectStore,
  sectionsByStore,
}: SectionOrderSettingsProps) {
  const sections = sectionsByStore[selectedStoreId] ?? [];
  const activeStore = stores.find((s) => s.id === selectedStoreId) ?? getStoreDefinition(selectedStoreId);
  const currentSavedUrl =
    (stores.find((s) => s.id === selectedStoreId)?.scraperUrl ?? '') || activeStore.officialFlyerUrl;

  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [newName, setNewName] = useState('');
  const [newEmoji, setNewEmoji] = useState('🛒');
  const [savedNotice, setSavedNotice] = useState(false);
  const [scraperUrlInput, setScraperUrlInput] = useState(currentSavedUrl);
  const [savingUrl, setSavingUrl] = useState(false);

  useEffect(() => {
    setScraperUrlInput(currentSavedUrl);
  }, [selectedStoreId, currentSavedUrl]);

  const persist = async (next: StoreSection[]) => {
    await saveStoreSections(user, selectedStoreId, next);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const moveItem = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= sections.length || fromIdx === toIdx) return;
    const copy = [...sections];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    void persist(copy);
  };

  const handleAddSection = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    const slug =
      trimmed
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || `sec-${Date.now()}`;
    const uniqueId = sections.some((s) => s.id === slug) ? `${slug}-${Date.now().toString(36)}` : slug;

    const next: StoreSection[] = [
      ...sections,
      { id: uniqueId, name: trimmed, emoji: newEmoji, order: sections.length },
    ];
    setNewName('');
    void persist(next);
  };

  const handleDeleteSection = (id: string) => {
    if (sections.length <= 1) return;
    void persist(sections.filter((s) => s.id !== id));
  };

  const handleResetDefaults = () => {
    const def = getStoreDefinition(selectedStoreId);
    void persist(def.defaultSections);
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 pb-28 sm:pb-12">
      <div className="flex items-start justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Pořadí sekcí v obchodě
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Přetáhněte myší nebo použijte šipky, aby sekce přesně odpovídaly trase, kterou v
            obchodě chodíte.
          </p>
        </div>

        {savedNotice && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-3 py-1 text-xs font-semibold shrink-0">
            <Check className="w-3.5 h-3.5" />
            Uloženo
          </span>
        )}
      </div>

      {/* Výběr obchodu */}
      <div className="grid grid-cols-2 gap-2.5 p-1.5 rounded-2xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 mb-6">
        {MVP_STORES.map((store) => {
          const active = store.id === selectedStoreId;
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
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: store.brandColor }}
              />
              <span>{store.name}</span>
            </button>
          );
        })}
      </div>

      {/* Seznam sekcí s Drag & Drop + šipkami nahoru/dolů */}
      <div className="space-y-2">
        {sections.map((sec, idx) => {
          const isDragging = dragIndex === idx;
          const isOver = dragOverIndex === idx && dragIndex !== idx;

          return (
            <div
              key={sec.id}
              draggable
              onDragStart={(e) => {
                setDragIndex(idx);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', String(idx));
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverIndex !== idx) setDragOverIndex(idx);
              }}
              onDragLeave={() => {
                if (dragOverIndex === idx) setDragOverIndex(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragIndex !== null && dragIndex !== idx) {
                  moveItem(dragIndex, idx);
                }
                setDragIndex(null);
                setDragOverIndex(null);
              }}
              onDragEnd={() => {
                setDragIndex(null);
                setDragOverIndex(null);
              }}
              className={`flex items-center gap-3 rounded-2xl border px-3.5 py-3 transition select-none ${
                isDragging
                  ? 'opacity-45 border-emerald-500 bg-emerald-500/5'
                  : isOver
                    ? 'border-emerald-500 ring-2 ring-emerald-500/30 bg-emerald-500/5'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs'
              }`}
            >
              <span
                className="text-slate-400 dark:text-slate-500 cursor-grab active:cursor-grabbing"
                title="Přetáhněte pro změnu pořadí"
              >
                <GripVertical className="w-5 h-5" />
              </span>

              <span className="w-6 text-center text-xs font-bold tabular-nums text-slate-400">
                {idx + 1}.
              </span>

              <span className="text-xl">{sec.emoji}</span>

              <span className="flex-1 text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                {sec.name}
              </span>

              {/* Šipky nahoru / dolů pro pohodlné řazení na mobilu */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => moveItem(idx, idx - 1)}
                  disabled={idx === 0}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                  aria-label="Posunout nahoru"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => moveItem(idx, idx + 1)}
                  disabled={idx === sections.length - 1}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                  aria-label="Posunout dolů"
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSection(sec.id)}
                  disabled={sections.length <= 1}
                  className="p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 disabled:opacity-30 cursor-pointer ml-0.5"
                  aria-label="Smazat sekci"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Přidání nové vlastní sekce */}
      <form
        onSubmit={handleAddSection}
        className="mt-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
      >
        <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Přidat vlastní sekci
        </p>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_EMOJIS.map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => setNewEmoji(em)}
              className={`w-9 h-9 rounded-xl text-lg flex items-center justify-center transition cursor-pointer ${
                newEmoji === em
                  ? 'bg-emerald-500/20 ring-2 ring-emerald-500'
                  : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {em}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Např. Lahůdky, Káva a čaj, Zvířata…"
            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <button
            type="submit"
            disabled={!newName.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold px-4 py-2.5 text-sm cursor-pointer transition"
          >
            <Plus className="w-4 h-4" />
            Přidat
          </button>
        </div>
      </form>

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={handleResetDefaults}
          className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Obnovit výchozí pořadí
        </button>
      </div>

      {/* Zdrojová URL letáku uložená ve Firestore (sdílená pro všechny + čte ji GitHub Actions scraper) */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSavingUrl(true);
          try {
            await saveStoreScraperUrl(user, selectedStoreId, scraperUrlInput);
            setSavedNotice(true);
            window.setTimeout(() => setSavedNotice(false), 1800);
          } finally {
            setSavingUrl(false);
          }
        }}
        className="mt-8 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
      >
        <div className="flex items-center gap-2">
          <Link2 className="w-4 h-4 text-emerald-500 shrink-0" />
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Zdrojová URL pro automatické stahování ({activeStore.shortName})
          </p>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          Když obchod změní adresu letáků (nebo sem vložíš přímý odkaz na PDF / Publitas), stačí ji
          změnit tady – GitHub Actions scraper si ji načte přímo z Firestore bez zásahu do kódu.
        </p>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="url"
            value={scraperUrlInput}
            onChange={(e) => setScraperUrlInput(e.target.value)}
            placeholder={activeStore.officialFlyerUrl}
            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <button
            type="submit"
            disabled={savingUrl}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-50 font-bold px-4 py-2.5 text-sm cursor-pointer transition shrink-0"
          >
            <Save className="w-4 h-4" />
            Uložit URL
          </button>
        </div>

        {scraperUrlInput !== activeStore.officialFlyerUrl && (
          <button
            type="button"
            onClick={() => {
              setScraperUrlInput(activeStore.officialFlyerUrl);
              void saveStoreScraperUrl(user, selectedStoreId, '');
            }}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
          >
            Vrátit výchozí ({activeStore.officialFlyerUrl})
          </button>
        )}
      </form>
    </div>
  );
}
