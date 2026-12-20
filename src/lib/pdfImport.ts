import * as pdfjsLib from 'pdfjs-dist';
import { blobToDataUrl } from './cropImage';

// Worker pro pdfjs-dist zabalený přes Vite
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export interface RenderedPageAsset {
  pageNumber: number;
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
}

/**
 * Převede lokální PDF soubor letáku na sérii ostrých WebP obrázků přímo v prohlížeči.
 * Ideální fallback, když uživatel stáhne oficiální PDF z webu Albertu nebo Globusu.
 */
export async function convertPdfToPages(
  file: File,
  onProgress?: (current: number, total: number) => void,
  targetWidth = 1350
): Promise<RenderedPageAsset[]> {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const total = pdf.numPages;
  const results: RenderedPageAsset[] = [];

  for (let pageNum = 1; pageNum <= total; pageNum++) {
    onProgress?.(pageNum, total);
    const page = await pdf.getPage(pageNum);
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = Math.min(2.2, targetWidth / baseViewport.width);
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Nelze vytvořit canvas pro render PDF.');
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport }).promise;

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', 0.82)
    );
    const finalBlob =
      blob ??
      (await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.84)));

    if (!finalBlob) {
      throw new Error(`Nepodařilo se převést stránku ${pageNum} na obrázek.`);
    }

    results.push({
      pageNumber: pageNum,
      blob: finalBlob,
      dataUrl: await blobToDataUrl(finalBlob),
      width: canvas.width,
      height: canvas.height,
    });
  }

  return results;
}

/**
 * Zpracuje sadu ručně vybraných obrázků stránek (PNG/JPG/WebP), přirozeně je seřadí podle názvu
 * a volitelně zmenší do lehkého WebP.
 */
export async function convertImageFilesToPages(
  files: File[],
  onProgress?: (current: number, total: number) => void,
  maxWidth = 1400
): Promise<RenderedPageAsset[]> {
  const sorted = [...files].sort((a, b) =>
    a.name.localeCompare(b.name, 'cs', { numeric: true, sensitivity: 'base' })
  );

  const results: RenderedPageAsset[] = [];
  for (let i = 0; i < sorted.length; i++) {
    onProgress?.(i + 1, sorted.length);
    const file = sorted[i];
    const bitmap = await createImageBitmap(file);
    const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Nelze vytvořit canvas pro optimalizaci obrázku.');

    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const blob =
      (await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.84))) ??
      file;

    results.push({
      pageNumber: i + 1,
      blob,
      dataUrl: await blobToDataUrl(blob),
      width,
      height,
    });
  }

  return results;
}
