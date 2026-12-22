import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { MVP_STORES, getStoreDefinition } from '../config/stores';
import type {
  AppUser,
  FlyerDocument,
  FlyerPage,
  FlyerSummary,
  SharedListItem,
  SharedListMeta,
  ShoppingItem,
  StoreId,
  StoreRecord,
  StoreSection,
} from '../types';
import { createThumbnailDataUrl } from './cropImage';
import { getDemoFlyer } from './demoFlyers';
import { db, HOUSEHOLD_ID } from './firebase';
import type { RenderedPageAsset } from './pdfImport';

// ============================================================================
// Lokální Demo úložiště (localStorage + in-memory cache pro nahrané letáky)
// ============================================================================
const DEMO_ITEMS_KEY = 'letaky-demo-items-v1';
const DEMO_SECTIONS_KEY = 'letaky-demo-sections-v1';
const DEMO_URLS_KEY = 'letaky-demo-urls-v1';
const DEMO_SHARED_KEY = 'letaky-demo-shared-v1';
const DEMO_EVENT = 'letaky-demo-update';

const demoUploadedFlyers = new Map<StoreId, FlyerDocument>();

function emitDemoChange() {
  window.dispatchEvent(new CustomEvent(DEMO_EVENT));
}

function readDemoItems(): ShoppingItem[] {
  try {
    const raw = window.localStorage.getItem(DEMO_ITEMS_KEY);
    return raw ? (JSON.parse(raw) as ShoppingItem[]) : [];
  } catch {
    return [];
  }
}

function writeDemoItems(items: ShoppingItem[]) {
  window.localStorage.setItem(DEMO_ITEMS_KEY, JSON.stringify(items));
  emitDemoChange();
}

function readDemoSectionsMap(): Record<string, StoreSection[]> {
  try {
    const raw = window.localStorage.getItem(DEMO_SECTIONS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, StoreSection[]>) : {};
  } catch {
    return {};
  }
}

function writeDemoSectionsMap(map: Record<string, StoreSection[]>) {
  window.localStorage.setItem(DEMO_SECTIONS_KEY, JSON.stringify(map));
  emitDemoChange();
}

function readDemoUrlsMap(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(DEMO_URLS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writeDemoUrlsMap(map: Record<string, string>) {
  window.localStorage.setItem(DEMO_URLS_KEY, JSON.stringify(map));
  emitDemoChange();
}

interface DemoSharedEntry {
  meta: SharedListMeta;
  items: SharedListItem[];
}

function readDemoSharedMap(): Record<string, DemoSharedEntry> {
  try {
    const raw = window.localStorage.getItem(DEMO_SHARED_KEY);
    return raw ? (JSON.parse(raw) as Record<string, DemoSharedEntry>) : {};
  } catch {
    return {};
  }
}

function writeDemoSharedMap(map: Record<string, DemoSharedEntry>) {
  window.localStorage.setItem(DEMO_SHARED_KEY, JSON.stringify(map));
  emitDemoChange();
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function makeShareToken(): string {
  if (typeof crypto !== 'undefined' && 'getRandomValues' in crypto) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

// ============================================================================
// Obchody a letáky (100 % Firestore bez Firebase Storage)
// ============================================================================

export function subscribeStores(
  user: AppUser,
  onChange: (stores: StoreRecord[]) => void
): () => void {
  const buildDemoStores = (): StoreRecord[] => {
    const urlMap = readDemoUrlsMap();
    return MVP_STORES.map((def) => {
      const flyer = demoUploadedFlyers.get(def.id) ?? getDemoFlyer(def.id);
      const summary: FlyerSummary = {
        id: flyer.id,
        title: flyer.title,
        validFrom: flyer.validFrom,
        validTo: flyer.validTo,
        pageCount: flyer.pageCount,
        coverUrl: flyer.coverUrl,
        source: flyer.source,
        updatedAt: flyer.updatedAt,
      };
      return { ...def, activeFlyer: summary, scraperUrl: urlMap[def.id] || undefined };
    });
  };

  if (user.isDemo || !db) {
    onChange(buildDemoStores());
    const handler = () => onChange(buildDemoStores());
    window.addEventListener(DEMO_EVENT, handler);
    return () => window.removeEventListener(DEMO_EVENT, handler);
  }

  return onSnapshot(
    collection(db, 'stores'),
    (snap) => {
      const remoteById = new Map<string, Partial<StoreRecord>>();
      snap.forEach((docSnap) => {
        remoteById.set(docSnap.id, docSnap.data() as Partial<StoreRecord>);
      });

      const merged: StoreRecord[] = MVP_STORES.map((def) => {
        const remote = remoteById.get(def.id);
        return {
          ...def,
          activeFlyer: remote?.activeFlyer ?? null,
          scraperUrl: remote?.scraperUrl || undefined,
        };
      });
      onChange(merged);
    },
    (err) => {
      console.error('Chyba při načítání obchodů z Firestore:', err);
      onChange(MVP_STORES.map((def) => ({ ...def, activeFlyer: null })));
    }
  );
}

export async function saveStoreScraperUrl(
  user: AppUser,
  storeId: StoreId,
  scraperUrl: string
): Promise<void> {
  const cleaned = scraperUrl.trim();
  if (user.isDemo || !db) {
    const current = readDemoUrlsMap();
    if (cleaned) {
      current[storeId] = cleaned;
    } else {
      delete current[storeId];
    }
    writeDemoUrlsMap(current);
    return;
  }

  const storeDef = getStoreDefinition(storeId);
  await setDoc(
    doc(db, 'stores', storeId),
    {
      id: storeDef.id,
      name: storeDef.name,
      subtitle: storeDef.subtitle,
      brandColor: storeDef.brandColor,
      scraperUrl: cleaned || null,
      updatedAt: Date.now(),
    },
    { merge: true }
  );
}

export async function fetchActiveFlyer(
  user: AppUser,
  storeId: StoreId,
  flyerId?: string | null
): Promise<FlyerDocument | null> {
  if (user.isDemo || !db) {
    return demoUploadedFlyers.get(storeId) ?? getDemoFlyer(storeId);
  }

  let resolvedFlyerId = flyerId ?? null;
  if (!resolvedFlyerId) {
    const storeSnap = await getDoc(doc(db, 'stores', storeId));
    const storeData = storeSnap.data() as Partial<StoreRecord> | undefined;
    resolvedFlyerId = storeData?.activeFlyer?.id ?? null;
  }

  if (!resolvedFlyerId) return null;

  const flyerRef = doc(db, 'stores', storeId, 'flyers', resolvedFlyerId);
  const flyerSnap = await getDoc(flyerRef);
  if (!flyerSnap.exists()) return null;

  const meta = flyerSnap.data() as Omit<FlyerDocument, 'pages'> & { pages?: FlyerPage[] };

  const pagesSnap = await getDocs(
    query(collection(flyerRef, 'pages'), orderBy('pageNumber', 'asc'))
  );

  const pages: FlyerPage[] = [];
  pagesSnap.forEach((pDoc) => {
    pages.push(pDoc.data() as FlyerPage);
  });

  return {
    ...meta,
    pages: pages.length > 0 ? pages : meta.pages ?? [],
  };
}

async function deleteFlyerWithPages(storeId: StoreId, oldFlyerId: string): Promise<void> {
  if (!db) return;
  const oldFlyerRef = doc(db, 'stores', storeId, 'flyers', oldFlyerId);
  const pagesSnap = await getDocs(collection(oldFlyerRef, 'pages'));
  const docsToDelete = pagesSnap.docs.map((d) => d.ref);

  for (let i = 0; i < docsToDelete.length; i += 450) {
    const batch = writeBatch(db);
    docsToDelete.slice(i, i + 450).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
  await deleteDoc(oldFlyerRef);
}

export async function uploadManualFlyer(params: {
  user: AppUser;
  storeId: StoreId;
  title: string;
  validFrom: string;
  validTo: string;
  pages: RenderedPageAsset[];
  onUploadProgress?: (done: number, total: number) => void;
}): Promise<FlyerDocument> {
  const { user, storeId, title, validFrom, validTo, pages, onUploadProgress } = params;
  const flyerId = makeId('manual');
  const now = Date.now();
  const coverUrl = pages[0] ? await createThumbnailDataUrl(pages[0].blob) : '';

  if (user.isDemo || !db) {
    const flyerPages: FlyerPage[] = pages.map((p, idx) => {
      onUploadProgress?.(idx + 1, pages.length);
      return {
        pageNumber: p.pageNumber,
        imageUrl: p.dataUrl,
        width: p.width,
        height: p.height,
      };
    });

    const flyerDoc: FlyerDocument = {
      id: flyerId,
      storeId,
      title,
      validFrom,
      validTo,
      pageCount: flyerPages.length,
      coverUrl: coverUrl || flyerPages[0]?.imageUrl || '',
      source: 'manual',
      sourceUrl: null,
      pages: flyerPages,
      createdAt: now,
      updatedAt: now,
    };
    demoUploadedFlyers.set(storeId, flyerDoc);
    emitDemoChange();
    return flyerDoc;
  }

  const storeRef = doc(db, 'stores', storeId);
  const prevStoreSnap = await getDoc(storeRef);
  const prevFlyerId = (prevStoreSnap.data() as Partial<StoreRecord> | undefined)?.activeFlyer?.id;

  const summary: FlyerSummary = {
    id: flyerId,
    title,
    validFrom,
    validTo,
    pageCount: pages.length,
    coverUrl,
    source: 'manual',
    updatedAt: now,
  };

  const flyerRef = doc(db, 'stores', storeId, 'flyers', flyerId);
  await setDoc(flyerRef, {
    ...summary,
    storeId,
    sourceUrl: null,
    createdAt: now,
  });

  const savedPages: FlyerPage[] = [];
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    const padded = String(p.pageNumber).padStart(3, '0');
    const pageObj: FlyerPage = {
      pageNumber: p.pageNumber,
      imageUrl: p.dataUrl,
      width: p.width,
      height: p.height,
    };
    await setDoc(doc(flyerRef, 'pages', padded), pageObj);
    savedPages.push(pageObj);
    onUploadProgress?.(i + 1, pages.length);
  }

  const storeDef = getStoreDefinition(storeId);
  await setDoc(
    storeRef,
    {
      id: storeDef.id,
      name: storeDef.name,
      subtitle: storeDef.subtitle,
      brandColor: storeDef.brandColor,
      activeFlyer: summary,
      updatedAt: now,
    },
    { merge: true }
  );

  if (prevFlyerId && prevFlyerId !== flyerId) {
    try {
      await deleteFlyerWithPages(storeId, prevFlyerId);
    } catch {
      // Nevadí, nový leták je již aktivní
    }
  }

  return {
    ...summary,
    storeId,
    sourceUrl: null,
    pages: savedPages,
    createdAt: now,
  };
}

// ============================================================================
// Sekce (uličky) pro jednotlivé obchody
// ============================================================================

export function subscribeStoreSections(
  user: AppUser,
  onChange: (sectionsByStore: Record<string, StoreSection[]>) => void
): () => void {
  const buildDefaults = (
    overrides: Record<string, StoreSection[]>
  ): Record<string, StoreSection[]> => {
    const result: Record<string, StoreSection[]> = {};
    for (const store of MVP_STORES) {
      const custom = overrides[store.id];
      const list = custom && custom.length > 0 ? custom : store.defaultSections;
      result[store.id] = [...list].sort((a, b) => a.order - b.order);
    }
    return result;
  };

  if (user.isDemo || !db) {
    onChange(buildDefaults(readDemoSectionsMap()));
    const handler = () => onChange(buildDefaults(readDemoSectionsMap()));
    window.addEventListener(DEMO_EVENT, handler);
    return () => window.removeEventListener(DEMO_EVENT, handler);
  }

  return onSnapshot(
    collection(db, 'households', HOUSEHOLD_ID, 'storeConfigs'),
    (snap) => {
      const overrides: Record<string, StoreSection[]> = {};
      snap.forEach((docSnap) => {
        const data = docSnap.data() as { sections?: StoreSection[] };
        if (Array.isArray(data.sections)) {
          overrides[docSnap.id] = data.sections;
        }
      });
      onChange(buildDefaults(overrides));
    },
    (err) => {
      console.error('Chyba při načítání pořadí sekcí:', err);
      onChange(buildDefaults({}));
    }
  );
}

export async function saveStoreSections(
  user: AppUser,
  storeId: StoreId,
  sections: StoreSection[]
): Promise<void> {
  const normalized = sections.map((s, idx) => ({ ...s, order: idx }));

  if (user.isDemo || !db) {
    const current = readDemoSectionsMap();
    current[storeId] = normalized;
    writeDemoSectionsMap(current);
    return;
  }

  await setDoc(
    doc(db, 'households', HOUSEHOLD_ID, 'storeConfigs', storeId),
    {
      storeId,
      sections: normalized,
      updatedAt: Date.now(),
      updatedBy: user.email,
    },
    { merge: true }
  );
}

// ============================================================================
// Nákupní seznam (real-time synchronizace)
// ============================================================================

export function subscribeShoppingItems(
  user: AppUser,
  onChange: (items: ShoppingItem[]) => void
): () => void {
  if (user.isDemo || !db) {
    onChange(readDemoItems());
    const handler = () => onChange(readDemoItems());
    window.addEventListener(DEMO_EVENT, handler);
    return () => window.removeEventListener(DEMO_EVENT, handler);
  }

  const q = query(
    collection(db, 'households', HOUSEHOLD_ID, 'shoppingItems'),
    orderBy('createdAt', 'desc')
  );

  return onSnapshot(
    q,
    (snap) => {
      const items: ShoppingItem[] = [];
      snap.forEach((docSnap) => {
        items.push({ ...(docSnap.data() as ShoppingItem), id: docSnap.id });
      });
      onChange(items);
    },
    (err) => {
      console.error('Chyba při synchronizaci nákupního seznamu:', err);
    }
  );
}

export async function addSnipItem(params: {
  user: AppUser;
  storeId: StoreId;
  sectionId: string;
  note: string;
  price?: string;
  discount?: string;
  dataUrl: string;
  flyerId: string | null;
  flyerPage: number | null;
}): Promise<ShoppingItem> {
  const { user, storeId, sectionId, note, price, discount, dataUrl, flyerId, flyerPage } = params;
  const itemId = makeId('snip');
  const now = Date.now();

  const item: ShoppingItem = {
    id: itemId,
    storeId,
    sectionId,
    kind: 'snip',
    note: note.trim(),
    price: price?.trim() || null,
    discount: discount?.trim() || null,
    imageUrl: dataUrl,
    flyerId,
    flyerPage,
    checked: false,
    checkedAt: null,
    createdAt: now,
    createdBy: user.displayName || user.email,
  };

  if (user.isDemo || !db) {
    writeDemoItems([item, ...readDemoItems()]);
    return item;
  }

  await setDoc(doc(db, 'households', HOUSEHOLD_ID, 'shoppingItems', itemId), item);
  return item;
}

export async function addTextItem(params: {
  user: AppUser;
  storeId: StoreId;
  sectionId: string;
  note: string;
  price?: string;
}): Promise<ShoppingItem> {
  const { user, storeId, sectionId, note, price } = params;
  const itemId = makeId('txt');
  const now = Date.now();

  const item: ShoppingItem = {
    id: itemId,
    storeId,
    sectionId,
    kind: 'text',
    note: note.trim(),
    price: price?.trim() || null,
    discount: null,
    imageUrl: null,
    flyerId: null,
    flyerPage: null,
    checked: false,
    checkedAt: null,
    createdAt: now,
    createdBy: user.displayName || user.email,
  };

  if (user.isDemo || !db) {
    writeDemoItems([item, ...readDemoItems()]);
    return item;
  }

  await setDoc(doc(db, 'households', HOUSEHOLD_ID, 'shoppingItems', itemId), item);
  return item;
}

export async function updateShoppingItem(
  user: AppUser,
  itemId: string,
  updates: {
    storeId: StoreId;
    sectionId: string;
    note: string;
    price?: string;
    discount?: string;
  }
): Promise<void> {
  const cleanPayload = {
    storeId: updates.storeId,
    sectionId: updates.sectionId,
    note: updates.note.trim(),
    price: updates.price?.trim() || null,
    discount: updates.discount?.trim() || null,
  };

  if (user.isDemo || !db) {
    const updated = readDemoItems().map((it) =>
      it.id === itemId ? { ...it, ...cleanPayload } : it
    );
    writeDemoItems(updated);
    return;
  }

  await updateDoc(doc(db, 'households', HOUSEHOLD_ID, 'shoppingItems', itemId), cleanPayload);
}

export async function toggleShoppingItem(user: AppUser, item: ShoppingItem): Promise<void> {
  const nextChecked = !item.checked;
  const nextCheckedAt = nextChecked ? Date.now() : null;

  if (user.isDemo || !db) {
    const updated = readDemoItems().map((it) =>
      it.id === item.id ? { ...it, checked: nextChecked, checkedAt: nextCheckedAt } : it
    );
    writeDemoItems(updated);
    return;
  }

  await updateDoc(doc(db, 'households', HOUSEHOLD_ID, 'shoppingItems', item.id), {
    checked: nextChecked,
    checkedAt: nextCheckedAt,
  });
}

export async function deleteShoppingItem(user: AppUser, item: ShoppingItem): Promise<void> {
  if (user.isDemo || !db) {
    writeDemoItems(readDemoItems().filter((it) => it.id !== item.id));
    return;
  }

  await deleteDoc(doc(db, 'households', HOUSEHOLD_ID, 'shoppingItems', item.id));
}

export async function clearCheckedItems(
  user: AppUser,
  storeId: StoreId,
  checkedItems: ShoppingItem[]
): Promise<void> {
  const targets = checkedItems.filter((it) => it.storeId === storeId && it.checked);
  if (targets.length === 0) return;

  if (user.isDemo || !db) {
    const ids = new Set(targets.map((t) => t.id));
    writeDemoItems(readDemoItems().filter((it) => !ids.has(it.id)));
    return;
  }

  const batch = writeBatch(db);
  for (const item of targets) {
    batch.delete(doc(db, 'households', HOUSEHOLD_ID, 'shoppingItems', item.id));
  }
  await batch.commit();
}

// ============================================================================
// Sdílený sub-leták bez přihlášení (read-only položky + zaškrtávání koupeného)
// ============================================================================

export async function createSharedSubFlyer(params: {
  user: AppUser;
  storeId: StoreId;
  sections: StoreSection[];
  items: ShoppingItem[];
}): Promise<{ shareId: string; shareUrl: string }> {
  const { user, storeId, sections, items } = params;
  const storeDef = getStoreDefinition(storeId);
  const shareId = makeShareToken();
  const now = Date.now();

  const storeItems = items.filter((it) => it.storeId === storeId);
  const sharedItems: SharedListItem[] = storeItems.map((it, idx) => ({
    id: it.id,
    sectionId: it.sectionId,
    kind: it.kind,
    note: it.note,
    price: it.price ?? null,
    discount: it.discount ?? null,
    imageUrl: it.imageUrl,
    flyerPage: it.flyerPage,
    order: idx,
  }));

  const meta: SharedListMeta = {
    id: shareId,
    storeId,
    storeName: storeDef.name,
    brandColor: storeDef.brandColor,
    sections: [...sections].sort((a, b) => a.order - b.order),
    checkedIds: storeItems.filter((it) => it.checked).map((it) => it.id),
    itemCount: sharedItems.length,
    createdAt: now,
    updatedAt: now,
    createdBy: user.displayName || user.email,
  };

  if (user.isDemo || !db) {
    const current = readDemoSharedMap();
    current[shareId] = { meta, items: sharedItems };
    writeDemoSharedMap(current);
  } else {
    const shareRef = doc(db, 'sharedLists', shareId);
    await setDoc(shareRef, meta);
    // Každá položka má vlastní dokument v podkolekci `items`, takže nikdy nenarazíme na 1 MiB limit
    for (const sItem of sharedItems) {
      await setDoc(doc(shareRef, 'items', sItem.id), sItem);
    }
  }

  const shareUrl = `${window.location.origin}/?share=${shareId}`;
  return { shareId, shareUrl };
}

export function subscribeSharedSubFlyer(
  shareId: string,
  onChange: (data: {
    meta: SharedListMeta | null;
    items: SharedListItem[];
    loading: boolean;
    error: string | null;
  }) => void
): () => void {
  // Demo fallback (když není připojen Firebase nebo link pochází z lokálního dema)
  const demoEntry = readDemoSharedMap()[shareId];
  if (!db || demoEntry) {
    const emitDemo = () => {
      const entry = readDemoSharedMap()[shareId];
      if (!entry) {
        onChange({ meta: null, items: [], loading: false, error: 'Sdílený seznam nebyl nalezen.' });
      } else {
        onChange({ meta: entry.meta, items: entry.items, loading: false, error: null });
      }
    };
    emitDemo();
    const handler = () => emitDemo();
    window.addEventListener(DEMO_EVENT, handler);
    return () => window.removeEventListener(DEMO_EVENT, handler);
  }

  let active = true;
  let loadedItems: SharedListItem[] = [];
  let itemsReady = false;
  let latestMeta: SharedListMeta | null = null;
  let metaReady = false;

  const emitIfReady = () => {
    if (!active || !itemsReady || !metaReady) return;
    if (!latestMeta) {
      onChange({
        meta: null,
        items: [],
        loading: false,
        error: 'Sdílený sub-leták neexistuje nebo byl smazán.',
      });
      return;
    }
    onChange({ meta: latestMeta, items: loadedItems, loading: false, error: null });
  };

  const shareRef = doc(db, 'sharedLists', shareId);

  getDocs(query(collection(shareRef, 'items'), orderBy('order', 'asc')))
    .then((snap) => {
      loadedItems = snap.docs.map((d) => d.data() as SharedListItem);
      itemsReady = true;
      emitIfReady();
    })
    .catch((err) => {
      console.error('Chyba při načítání položek sdíleného seznamu:', err);
      if (active) {
        onChange({
          meta: null,
          items: [],
          loading: false,
          error: 'Nepodařilo se načíst sdílený sub-leták.',
        });
      }
    });

  const unsubMeta = onSnapshot(
    shareRef,
    (snap) => {
      latestMeta = snap.exists() ? (snap.data() as SharedListMeta) : null;
      metaReady = true;
      emitIfReady();
    },
    (err) => {
      console.error('Chyba při čtení sdíleného seznamu:', err);
      if (active) {
        onChange({
          meta: null,
          items: [],
          loading: false,
          error: 'Nepodařilo se otevřít sdílený odkaz.',
        });
      }
    }
  );

  return () => {
    active = false;
    unsubMeta();
  };
}

export async function toggleSharedSubFlyerItem(
  shareId: string,
  itemId: string,
  currentCheckedIds: string[]
): Promise<void> {
  const exists = currentCheckedIds.includes(itemId);
  const nextCheckedIds = exists
    ? currentCheckedIds.filter((id) => id !== itemId)
    : [...currentCheckedIds, itemId];

  const demoMap = readDemoSharedMap();
  if (!db || demoMap[shareId]) {
    if (demoMap[shareId]) {
      demoMap[shareId] = {
        ...demoMap[shareId],
        meta: {
          ...demoMap[shareId].meta,
          checkedIds: nextCheckedIds,
          updatedAt: Date.now(),
        },
      };
      writeDemoSharedMap(demoMap);
    }
    return;
  }

  await updateDoc(doc(db, 'sharedLists', shareId), {
    checkedIds: nextCheckedIds,
    updatedAt: Date.now(),
  });
}
