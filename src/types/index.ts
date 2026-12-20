export type StoreId = 'albert-hypermarket' | 'globus-pardubice' | (string & {});

export interface StoreSection {
  id: string;
  name: string;
  emoji: string;
  order: number;
}

export interface FlyerPage {
  pageNumber: number;
  imageUrl: string;
  storagePath?: string;
  width: number;
  height: number;
}

export interface FlyerSummary {
  id: string;
  title: string;
  validFrom: string; // YYYY-MM-DD
  validTo: string;   // YYYY-MM-DD
  pageCount: number;
  coverUrl: string;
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
}

export interface ShoppingItem {
  id: string;
  storeId: StoreId;
  sectionId: string;
  kind: 'snip' | 'text';
  note: string;
  imageUrl: string | null;
  storagePath: string | null;
  flyerId: string | null;
  flyerPage: number | null;
  checked: boolean;
  checkedAt: number | null;
  createdAt: number;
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
