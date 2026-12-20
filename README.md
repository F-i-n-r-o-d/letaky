# Sub-Leták – Soukromý prohlížeč letáků a chytrý nákupní seznam (PWA)

Soukromá, rychlá webová aplikace (PWA) bez reklam pro prohlížení akčních letáků **Albert Hypermarket** a **Globus Pardubice** a tvorbu sdíleného nákupního „sub-letáku“ pomocí výřezů přímo z letáku.

## Rychlý start (lokálně ihned v Demo režimu)

```bash
npm install
npm run dev
```

Bez vyplněného `.env` lze aplikaci okamžitě vyzkoušet v **Demo režimu** (obsahuje vygenerované ukázkové letáky pro Albert a Globus, plný Canvas Snipping Tool, ukládání výřezů, ruční import vlastního PDF i přeuspořádání uliček).

## Ostré nasazení (Firebase + Vercel + GitHub Actions)

### 1. Firebase projekt
1. Ve [Firebase Console](https://console.firebase.google.com/) povolte:
   - **Authentication → Sign-in method → Google**
   - **Firestore Database**
   - **Firebase Storage**
2. Upravte e-mailový allowlist v:
   - [`firestore.rules`](./firestore.rules)
   - [`storage.rules`](./storage.rules)
   - `.env` (`VITE_ALLOWED_EMAILS`, podle [`.env.example`](./.env.example))
3. Nasaďte pravidla:
   ```bash
   firebase deploy --only firestore:rules,storage
   ```
4. **Důležité pro HTML5 Canvas Snipping Tool (CORS):**
   Nastavte CORS na Firebase Storage bucketu, aby prohlížeč mohl vyříznout výřez ze stránky letáku přes `canvas.toBlob()`:
   ```bash
   gsutil cors set firebase/cors.json gs://<VAS-BUCKET>.firebasestorage.app
   ```
   *(Případně upravte doménu ve [`firebase/cors.json`](./firebase/cors.json) na vaši vlastní doménu z Vercelu.)*

### 2. Frontend na Vercelu
1. Připojte repozitář na Vercel (Framework Preset: **Vite**).
2. Nastavte Environment Variables ze souboru [`.env.example`](./.env.example).
3. `vercel.json` už obsahuje SPA rewrite pro všechny cesty.

### 3. Automatické stahování letáků (GitHub Actions)
V nastavení GitHub repozitáře (*Settings → Secrets and variables → Actions*) přidejte:
- `FIREBASE_SERVICE_ACCOUNT_JSON` – obsah JSON klíče Service Accountu z Firebase Console.
- `FIREBASE_STORAGE_BUCKET` – název vašeho bucketu (např. `moje-letaky.firebasestorage.app`).

Workflow [`.github/workflows/scrape-flyers.yml`](./.github/workflows/scrape-flyers.yml) se spouští každé **pondělí a středu ráno** a podporuje i ruční spuštění (*Run workflow*) s volitelným přímým odkazem na PDF/Publitas.

### 4. Manuální fallback (PDF / obrázky)
- **Přímo v aplikaci:** Na domovské obrazovce klikněte na **„Nahrát PDF“** u daného obchodu – prohlížeč PDF sám rozseká na lehké WebP obrázky (`pdfjs-dist`) a uloží je.
- **Z příkazové řádky:**
  ```bash
  python scraper/run.py --stores globus-pardubice --manual-pdf ./globus.pdf --valid-from 2026-12-16 --valid-to 2026-12-22
  ```
