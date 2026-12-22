import { auth } from './firebase';
import type { StoreSection } from '../types';

export interface SnipAnalysisResult {
  name: string;
  price: string;
  discount: string;
  sectionId: string;
  model?: string;
}

export interface SnipAnalysisResponse {
  ok: boolean;
  configured?: boolean;
  data?: SnipAnalysisResult;
  error?: string;
}

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], base64: match[2] };
}

/**
 * Odešle výřez obrázku do Vercel Serverless endpointu `/api/analyze-snip` (Gemini Vision Free Tier)
 * pro automatické rozpoznání názvu, ceny, slevy a vhodné sekce obchodu.
 */
export async function analyzeSnipImage(params: {
  dataUrl: string;
  sections: StoreSection[];
  signal?: AbortSignal;
}): Promise<SnipAnalysisResponse> {
  const parsed = parseDataUrl(params.dataUrl);
  if (!parsed) {
    return { ok: false, error: 'Nepodporovaný formát obrázku.' };
  }

  const idToken = auth?.currentUser ? await auth.currentUser.getIdToken() : '';
  if (!idToken) {
    return {
      ok: false,
      configured: false,
      error: 'AI rozpoznávání funguje po přihlášení k Firebase (na Vercelu).',
    };
  }

  try {
    const resp = await fetch('/api/analyze-snip', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      signal: params.signal,
      body: JSON.stringify({
        imageBase64: parsed.base64,
        mimeType: parsed.mimeType,
        sections: params.sections.map((s) => ({ id: s.id, name: s.name })),
      }),
    });

    const contentType = resp.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        configured: false,
        error: 'Endpoint /api/analyze-snip není na tomto prostředí dostupný (běží až na Vercelu).',
      };
    }

    const json = (await resp.json()) as Partial<SnipAnalysisResult> & {
      error?: string;
      configured?: boolean;
    };

    if (!resp.ok) {
      return {
        ok: false,
        configured: json.configured,
        error: json.error || `AI analýza vrátila chybu (${resp.status}).`,
      };
    }

    return {
      ok: true,
      configured: true,
      data: {
        name: json.name ?? '',
        price: json.price ?? '',
        discount: json.discount ?? '',
        sectionId: json.sectionId ?? '',
        model: json.model,
      },
    };
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') {
      return { ok: false, error: 'Analýza byla zrušena.' };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Chyba při komunikaci s AI analýzou.',
    };
  }
}
