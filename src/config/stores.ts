import type { StoreDefinition, StoreId, StoreSection } from '../types';

export const DEFAULT_SECTIONS_ALBERT: StoreSection[] = [
  { id: 'ovoce-zelenina', name: 'Ovoce a zelenina', emoji: '🥦', order: 0 },
  { id: 'pecivo', name: 'Pečivo', emoji: '🥖', order: 1 },
  { id: 'maso', name: 'Maso a uzeniny', emoji: '🥩', order: 2 },
  { id: 'mlecne', name: 'Mléčné a chlazené', emoji: '🧀', order: 3 },
  { id: 'trvanlive', name: 'Trvanlivé a těstoviny', emoji: '🍝', order: 4 },
  { id: 'mrazene', name: 'Mražené', emoji: '🧊', order: 5 },
  { id: 'napoje', name: 'Nápoje', emoji: '🥤', order: 6 },
  { id: 'drogerie', name: 'Drogerie a domácnost', emoji: '🧴', order: 7 },
  { id: 'ostatni', name: 'Ostatní', emoji: '🛒', order: 8 },
];

// Výchozí pořadí přizpůsobené rozvržení Globus Pardubice (lze kdykoliv přeuspořádat v Nastavení)
export const DEFAULT_SECTIONS_GLOBUS: StoreSection[] = [
  { id: 'ovoce-zelenina', name: 'Ovoce a zelenina', emoji: '🥦', order: 0 },
  { id: 'pecivo', name: 'Pekařství Globus', emoji: '🥖', order: 1 },
  { id: 'maso', name: 'Řeznictví a uzeniny', emoji: '🥩', order: 2 },
  { id: 'mlecne', name: 'Mléčné a chlazené', emoji: '🧀', order: 3 },
  { id: 'mrazene', name: 'Mražené', emoji: '🧊', order: 4 },
  { id: 'trvanlive', name: 'Trvanlivé potraviny', emoji: '🍝', order: 5 },
  { id: 'napoje', name: 'Nápoje a pivo', emoji: '🥤', order: 6 },
  { id: 'drogerie', name: 'Drogerie a non-food', emoji: '🧴', order: 7 },
  { id: 'ostatni', name: 'Ostatní', emoji: '🛒', order: 8 },
];

export const MVP_STORES: StoreDefinition[] = [
  {
    id: 'albert-hypermarket',
    name: 'Albert Hypermarket',
    shortName: 'Albert',
    subtitle: 'Celorepublikový týdenní leták',
    brandColor: '#0085CA',
    badgeClasses: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    defaultSections: DEFAULT_SECTIONS_ALBERT,
    officialFlyerUrl: 'https://www.albert.cz/aktualni-letaky',
  },
  {
    id: 'globus-pardubice',
    name: 'Globus Pardubice',
    shortName: 'Globus',
    subtitle: 'Pardubice · Poděbradská 293',
    brandColor: '#E87722',
    badgeClasses: 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30',
    defaultSections: DEFAULT_SECTIONS_GLOBUS,
    officialFlyerUrl: 'https://www.globus.cz/pardubice/letaky/aktualni',
  },
];

export function getStoreDefinition(storeId: StoreId): StoreDefinition {
  return (
    MVP_STORES.find((s) => s.id === storeId) ?? {
      id: storeId,
      name: storeId,
      shortName: storeId,
      subtitle: 'Obchod',
      brandColor: '#10b981',
      badgeClasses: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
      defaultSections: DEFAULT_SECTIONS_ALBERT,
      officialFlyerUrl: '',
    }
  );
}
