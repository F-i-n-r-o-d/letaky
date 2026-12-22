import { useState } from 'react';
import { Check, Copy, ExternalLink, FileText, Share2, X } from 'lucide-react';

interface ShareListModalProps {
  storeName: string;
  shareUrl: string;
  plainTextExport: string;
  onClose: () => void;
}

export function ShareListModal({
  storeName,
  shareUrl,
  plainTextExport,
  onClose,
}: ShareListModalProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedText, setCopiedText] = useState(false);

  const copyLink = async () => {
    await navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2200);
  };

  const copyPlainText = async () => {
    await navigator.clipboard.writeText(plainTextExport);
    setCopiedText(true);
    window.setTimeout(() => setCopiedText(false), 2200);
  };

  const nativeShare = async () => {
    if (!navigator.share) {
      await copyLink();
      return;
    }
    try {
      await navigator.share({
        title: `Nákupní sub-leták · ${storeName}`,
        text: `Nákupní seznam pro ${storeName} (bez přihlášení, lze odškrtávat):`,
        url: shareUrl,
      });
    } catch {
      // Uživatel zavřel systémové sdílení
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Share2 className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Sdílet sub-leták · {storeName}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Otevře se bez přihlášení (jen pro čtení + odškrtávání koupeného)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Odkaz pro Messenger / WhatsApp */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Odkaz na sdílení
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.target.select()}
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-xs font-mono text-slate-700 dark:text-slate-200"
              />
              <button
                type="button"
                onClick={() => void copyLink()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3.5 py-2.5 text-xs cursor-pointer transition shrink-0"
              >
                {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedLink ? 'Zkopírováno' : 'Kopírovat'}
              </button>
            </div>
          </div>

          {/* Akce: Nativní sdílení (mobil) + Náhled odkazu + Export čistého textu */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {'share' in navigator && (
              <button
                type="button"
                onClick={() => void nativeShare()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold py-2.5 px-3 text-xs cursor-pointer transition hover:opacity-90"
              >
                <Share2 className="w-4 h-4" />
                Poslat (Messenger…)
              </button>
            )}

            <button
              type="button"
              onClick={() => void copyPlainText()}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 font-semibold py-2.5 px-3 text-xs cursor-pointer transition"
            >
              {copiedText ? (
                <Check className="w-4 h-4 text-emerald-500" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
              {copiedText ? 'Text zkopírován' : 'Kopírovat jako text'}
            </button>

            <a
              href={shareUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold py-2.5 px-3 text-xs transition sm:col-span-2"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Otevřít sdílený náhled v novém okně
            </a>
          </div>

          <p className="text-[11px] text-slate-400 dark:text-slate-500 leading-relaxed">
            Příjemce může přepínat mezi zobrazením <strong>Leták</strong> (velké obrázky) a{' '}
            <strong>Text</strong> a odškrtávat koupené položky – stav košíku se synchronizuje v
            reálném čase.
          </p>
        </div>
      </div>
    </div>
  );
}
