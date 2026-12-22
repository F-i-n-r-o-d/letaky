export type StoreId = 'albert-hypermarket' | 'globus-pardubice' | (string & {});

export interface StoreSection {
  id: string;
  name: string;
  emoji: string;
  order: number;
}

export interface FlyerPage {
  pageNumber: number;
  imageUrl: string; // Data URL (data:image/webp;base64,...) uložený ve Firestore podkolekci pages
  width: number;
  height: number;
}

export interface FlyerSummary {
  id: string;
  title: string;
  validFrom: string; // YYYY-MM-DD
  validTo: string;   // YYYY-MM-DD
  pageCount: number;
  coverUrl: string;  // Malý WebP náhled titulní strany (~15–30 KB)
  source: 'scraper' | 'manual' | 'demo';
  updatedAt: number;
}

export interface FlyerDocument extends FlyerSummary {
  storeId: StoreId;
  sourceUrl?: string | null;
  pages: FlyerPage[];
  createdAt: number;
}

export interface StoreDefinition {
  id: StoreId;
  name: string;
  shortName: string;
  subtitle: string;
  brandColor: string;
  badgeClasses: string;
  defaultSections: StoreSection[];
  officialFlyerUrl: string;
}

export interface StoreRecord extends StoreDefinition {
  activeFlyer: FlyerSummary | null;
  scraperUrl?: string;
}

export interface ShoppingItem {
  id: string;
  storeId: StoreId;
  sectionId: string;
  kind: 'snip' | 'text';
  note: string;
  price?: string | null;    // Volitelná cena, např. "44,90 Kč"
  discount?: string | null; // Volitelná sleva, např. "-31 %"
  imageUrl: string | null;  // Data URL výřezu uložený přímo ve Firestore dokumentu
  flyerId: string | null;
  flyerPage: number | null;
  checked: boolean;
  checkedAt: number | null;
  createdAt: number;
  createdBy: string;
}

export interface SharedListItem {
  id: string;
  sectionId: string;
  kind: 'snip' | 'text';
  note: string;
  price?: string | null;
  discount?: string | null;
  imageUrl: string | null;
  flyerPage: number | null;
  order: number;
}

export interface SharedListMeta {
  id: string;
  storeId: StoreId;
  storeName: string;
  brandColor: string;
  sections: StoreSection[];
  checkedIds: string[];
  itemCount: number;
  createdAt: number;
  updatedAt: number;
  createdBy: string;
}

export interface AppUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  isDemo: boolean;
}

export type AppTab = 'flyers' | 'list' | 'settings';
export type SubFlyerViewMode = 'flyer' | 'compact' | 'text';
