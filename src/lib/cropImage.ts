export interface NormalizedRect {
  x: number; // 0..1
  y: number; // 0..1
  width: number; // 0..1
  height: number; // 0..1
}

export interface CroppedResult {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  mimeType: 'image/webp' | 'image/jpeg';
}

// Bezpečný limit pro binární obrázek před Base64 zakódováním,
// aby výsledný Firestore dokument nikdy nepřesáhl 1 MiB.
export const MAX_FIRESTORE_IMAGE_BYTES = 600_000;

/**
 * Zakóduje HTMLCanvasElement do WebP (fallback JPEG) tak, aby výsledek
 * nepřesáhl `maxBytes` (zaručuje bezpečné uložení přímo do Firestore).
 */
export async function encodeCanvasWithinLimit(
  canvas: HTMLCanvasElement,
  maxBytes = MAX_FIRESTORE_IMAGE_BYTES,
  initialQuality = 0.82
): Promise<CroppedResult> {
  const toBlobAsync = (
    targetCanvas: HTMLCanvasElement,
    mime: 'image/webp' | 'image/jpeg',
    quality: number
  ) => new Promise<Blob | null>((resolve) => targetCanvas.toBlob(resolve, mime, quality));

  const tryEncode = async (
    targetCanvas: HTMLCanvasElement,
    quality: number
  ): Promise<{ blob: Blob; mimeType: 'image/webp' | 'image/jpeg' }> => {
    let mimeType: 'image/webp' | 'image/jpeg' = 'image/webp';
    let blob = await toBlobAsync(targetCanvas, 'image/webp', quality);
    if (!blob || blob.type !== 'image/webp') {
      mimeType = 'image/jpeg';
      blob = await toBlobAsync(targetCanvas, 'image/jpeg', quality);
    }
    if (!blob) {
      throw new Error('Export obrázku z HTML5 Canvas selhal.');
    }
    return { blob, mimeType };
  };

  let workingCanvas = canvas;
  const qualities = [initialQuality, 0.7, 0.56];

  for (const q of qualities) {
    const encoded = await tryEncode(workingCanvas, q);
    if (encoded.blob.size <= maxBytes) {
      return {
        blob: encoded.blob,
        dataUrl: await blobToDataUrl(encoded.blob),
        width: workingCanvas.width,
        height: workingCanvas.height,
        mimeType: encoded.mimeType,
      };
    }
  }

  // Pokud je obrázek stále větší (velmi hustý scan), lehce jej zmenšíme
  const ratio = Math.sqrt(maxBytes / (workingCanvas.width * workingCanvas.height * 0.45));
  const scale = Math.min(0.8, Math.max(0.45, ratio));
  const resized = document.createElement('canvas');
  resized.width = Math.max(1, Math.round(workingCanvas.width * scale));
  resized.height = Math.max(1, Math.round(workingCanvas.height * scale));
  const rCtx = resized.getContext('2d');
  if (rCtx) {
    rCtx.imageSmoothingEnabled = true;
    rCtx.imageSmoothingQuality = 'high';
    rCtx.drawImage(workingCanvas, 0, 0, resized.width, resized.height);
    workingCanvas = resized;
  }

  const finalEncoded = await tryEncode(workingCanvas, 0.62);
  return {
    blob: finalEncoded.blob,
    dataUrl: await blobToDataUrl(finalEncoded.blob),
    width: workingCanvas.width,
    height: workingCanvas.height,
    mimeType: finalEncoded.mimeType,
  };
}

/**
 * Vyřízne zadaný normalizovaný obdélník z načteného obrázku letáku pomocí HTML5 Canvas.
 * Výsledný obrázek omezí na rozumnou šířku (max 760 px) a zkomprimuje do WebP (fallback JPEG).
 */
export async function cropImageFromElement(
  img: HTMLImageElement,
  rect: NormalizedRect,
  maxOutputWidth = 760
): Promise<CroppedResult> {
  const natW = img.naturalWidth;
  const natH = img.naturalHeight;

  if (!natW || !natH) {
    throw new Error('Obrázek letáku ještě není načtený.');
  }

  const sx = Math.max(0, Math.round(rect.x * natW));
  const sy = Math.max(0, Math.round(rect.y * natH));
  const sw = Math.max(12, Math.min(natW - sx, Math.round(rect.width * natW)));
  const sh = Math.max(12, Math.min(natH - sy, Math.round(rect.height * natH)));

  const scale = sw > maxOutputWidth ? maxOutputWidth / sw : 1;
  const outW = Math.max(1, Math.round(sw * scale));
  const outH = Math.max(1, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Nelze inicializovat 2D kontext HTML5 Canvas.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

  return encodeCanvasWithinLimit(canvas, 350_000, 0.84);
}

/**
 * Vytvoří malý náhled titulní strany letáku (~15–30 KB) pro rychlé načítání domovské obrazovky.
 */
export async function createThumbnailDataUrl(blob: Blob, maxWidth = 440): Promise<string> {
  const bitmap = await createImageBitmap(blob);
  const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    return blobToDataUrl(blob);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const encoded = await encodeCanvasWithinLimit(canvas, 90_000, 0.74);
  return encoded.dataUrl;
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Chyba při čtení obrázku.'));
    reader.readAsDataURL(blob);
  });
}
