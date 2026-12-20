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

  // Zkusíme WebP, při nepodpoře fallback na JPEG
  const toBlobAsync = (mime: 'image/webp' | 'image/jpeg', quality: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));

  let mimeType: 'image/webp' | 'image/jpeg' = 'image/webp';
  let blob = await toBlobAsync('image/webp', 0.84);

  if (!blob || blob.type !== 'image/webp') {
    mimeType = 'image/jpeg';
    blob = await toBlobAsync('image/jpeg', 0.86);
  }

  if (!blob) {
    throw new Error(
      'Export výřezu selhal. Zkontrolujte CORS hlavičky Firebase Storage (viz firebase/cors.json).'
    );
  }

  const dataUrl = await blobToDataUrl(blob);

  return {
    blob,
    dataUrl,
    width: outW,
    height: outH,
    mimeType,
  };
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Chyba při čtení obrázku.'));
    reader.readAsDataURL(blob);
  });
}
