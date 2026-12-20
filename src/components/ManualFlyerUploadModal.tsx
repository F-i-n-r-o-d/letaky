import { useState } from 'react';
import { FileUp, Image as ImageIcon, Loader2, X } from 'lucide-react';
import { getStoreDefinition } from '../config/stores';
import { uploadManualFlyer } from '../lib/dataService';
import { convertImageFilesToPages, convertPdfToPages } from '../lib/pdfImport';
import type { AppUser, FlyerDocument, StoreId } from '../types';

interface ManualFlyerUploadModalProps {
  user: AppUser;
  storeId: StoreId;
  onClose: () => void;
  onUploaded: (flyer: FlyerDocument) => void;
}

export function ManualFlyerUploadModal({
  user,
  storeId,
  onClose,
  onUploaded,
}: ManualFlyerUploadModalProps) {
  const store = getStoreDefinition(storeId);
  const today = new Date().toISOString().slice(0, 10);
  const nextWeek = new Date(Date.now() + 6 * 86400_000).toISOString().slice(0, 10);

  const [title, setTitle] = useState(`Akční leták ${store.shortName}`);
  const [validFrom, setValidFrom] = useState(today);
  const [validTo, setValidTo] = useState(nextWeek);
  const [files, setFiles] = useState<File[]>([]);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    setError(null);
    setFiles(selected);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (files.length === 0) {
      setError('Vyberte prosím PDF soubor nebo obrázky stránek letáku.');
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const isPdf = files.length === 1 && files[0].type === 'application/pdf';
      const pages = isPdf
        ? await convertPdfToPages(files[0], (cur, tot) =>
            setStatusText(`Převádím PDF stránku ${cur} z ${tot}…`)
          )
        : await convertImageFilesToPages(files, (cur, tot) =>
            setStatusText(`Optimalizuji obrázek ${cur} z ${tot}…`)
          );

      if (pages.length === 0) {
        throw new Error('Nepodařilo se extrahovat žádné stránky.');
      }

      setStatusText(`Ukládám ${pages.length} stránek…`);
      const flyer = await uploadManualFlyer({
        user,
        storeId,
        title: title.trim() || `Leták ${store.shortName}`,
        validFrom,
        validTo,
        pages,
        onUploadProgress: (done, total) => setStatusText(`Nahrávám stránku ${done} z ${total}…`),
      });

      onUploaded(flyer);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nahrávání letáku se nezdařilo.');
    } finally {
      setBusy(false);
      setStatusText(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Nahrát leták · {store.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Fallback pro PDF stažené z oficiálního webu nebo sadu obrázků stránek
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Název letáku
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={busy}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Platí od
              </label>
              <input
                type="date"
                value={validFrom}
                onChange={(e) => setValidFrom(e.target.value)}
                disabled={busy}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Platí do
              </label>
              <input
                type="date"
                value={validTo}
                onChange={(e) => setValidTo(e.target.value)}
                disabled={busy}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Soubor PDF nebo obrázky stránek (PNG / JPG / WebP)
            </label>
            <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/40 p-6 text-center cursor-pointer hover:border-emerald-500 transition">
              {files.length > 0 ? (
                <ImageIcon className="w-8 h-8 text-emerald-500 mb-2" />
              ) : (
                <FileUp className="w-8 h-8 text-slate-400 mb-2" />
              )}
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {files.length === 0
                  ? 'Klikněte pro výběr PDF nebo obrázků'
                  : files.length === 1
                    ? files[0].name
                    : `Vybráno ${files.length} obrázků`}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                PDF se převede na lehké WebP obrázky přímo v prohlížeči
              </span>
              <input
                type="file"
                accept="application/pdf,image/png,image/jpeg,image/webp"
                multiple
                disabled={busy}
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {statusText && (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{statusText}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="rounded-xl px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Zrušit
            </button>
            <button
              type="submit"
              disabled={busy || files.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold px-5 py-2.5 text-sm shadow-sm cursor-pointer transition"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              Nahrát leták
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
