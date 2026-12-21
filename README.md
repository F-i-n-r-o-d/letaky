# Sub-Leták – Soukromý prohlížeč letáků a chytrý nákupní seznam (PWA)

Soukromá, rychlá webová aplikace (PWA) bez reklam pro prohlížení akčních letáků **Albert Hypermarket** a **Globus Pardubice** a tvorbu sdíleného nákupního „sub-letáku“ pomocí výřezů přímo z letáku.

Běží **100 % zdarma na bezplatném tarifu Firebase Spark** (jen Auth + Firestore, bez Firebase Storage, bez platební karty a bez nastavování CORS).

## Rychlý start (lokálně ihned v Demo režimu)

```bash
npm install
npm run dev
```

Bez vyplněného `.env` lze aplikaci okamžitě vyzkoušet v **Demo režimu** (obsahuje vygenerované ukázkové letáky pro Albert a Globus, plný Canvas Snipping Tool, ukládání výřezů, ruční import vlastního PDF i přeuspořádání uliček).

## Ostré nasazení (Firebase Spark + Vercel + GitHub Actions)

### 1. Firebase projekt (zdarma, bez karty)
1. Ve [Firebase Console](https://console.firebase.google.com/) založte projekt (tarif **Spark**).
2. Povolte **Build → Authentication → Sign-in method → Google**.
3. Povolte **Build → Firestore Database** (lokace `eur3 (europe-west)`, production mode).
4. Upravte e-mailový allowlist ve [`firestore.rules`](./firestore.rules) (malými písmeny) a vložte jej v **Firestore Database → Rules → Publish**.
5. V **Project settings → General → Your apps (`</>`)** zkopírujte klíče do `.env` podle [`.env.example`](./.env.example).

### 2. Frontend na Vercelu
1. Importujte GitHub repozitář na [vercel.com](https://vercel.com/) (Framework Preset: **Vite**).
2. Přidejte Environment Variables z [`.env.example`](./.env.example) a klikněte na **Deploy**.
3. Svou Vercel doménu (např. `letaky-xxx.vercel.app`) přidejte ve Firebase Console do **Authentication → Settings → Authorized domains**.

### 3. Automatické stahování letáků (GitHub Actions)
1. Ve Firebase Console → **Project settings → Service accounts → Generate new private key**.
2. V GitHub repozitáři (*Settings → Secrets and variables → Actions*) přidejte jediný secret:
   - `FIREBASE_SERVICE_ACCOUNT_JSON` – celý obsah staženého JSON klíče.
3. Workflow [`.github/workflows/scrape-flyers.yml`](./.github/workflows/scrape-flyers.yml) se spouští každé **pondělí a středu ráno** (a lze jej kdykoliv spustit ručně v záložce **Actions**).

### 4. Manuální fallback (PDF / obrázky)
- **Přímo v aplikaci:** Na domovské obrazovce klikněte na **„Nahrát PDF“** u daného obchodu – prohlížeč PDF převede na WebP stránky (`pdfjs-dist`) a uloží je přímo do Firestore.
- **Z příkazové řádky:**
  ```bash
  python scraper/run.py --stores globus-pardubice --manual-pdf ./globus.pdf --valid-from 2026-12-16 --valid-to 2026-12-22
  ```
