/**
 * Vercel Serverless Function: POST /api/analyze-snip
 *
 * Analyzuje výřez obrázku z českého supermarketového letáku pomocí Gemini Vision API (Free Tier)
 * a vrací strukturovaný JSON: { name, price, discount, sectionId }.
 *
 * Bezpečnost:
 * - GEMINI_API_KEY žije výhradně na serveru (Vercel Environment Variables).
 * - Ověřuje Firebase ID token z hlavičky Authorization proti povoleným e-mailům (VITE_ALLOWED_EMAILS).
 */

interface IncomingReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface OutgoingRes {
  status: (code: number) => OutgoingRes;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

interface AnalyzeRequestBody {
  imageBase64?: string;
  mimeType?: string;
  sections?: Array<{ id: string; name: string }>;
}

interface AnalyzeResult {
  name: string;
  price: string;
  discount: string;
  sectionId: string;
}

const DEFAULT_MODELS = ['gemini-2.5-flash-lite', 'gemini-2.5-flash'];
const MAX_BASE64_LENGTH = 1_500_000; // ~1.1 MB binárně

function getHeader(req: IncomingReq, name: string): string {
  const raw = req.headers[name.toLowerCase()] ?? req.headers[name];
  if (Array.isArray(raw)) return raw[0] ?? '';
  return raw ?? '';
}

async function verifyFirebaseUser(idToken: string): Promise<{ ok: boolean; reason?: string }> {
  const apiKey = (process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY || '').trim();
  if (!apiKey) {
    // Pokud není nastaven Firebase API klíč na serveru, vyžadujeme alespoň nenulový Bearer token
    return idToken ? { ok: true } : { ok: false, reason: 'Chybí přihlašovací token.' };
  }
  if (!idToken) {
    return { ok: false, reason: 'Přihlášení je vyžadováno.' };
  }

  const resp = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );

  if (!resp.ok) {
    return { ok: false, reason: 'Neplatný nebo expirovaný přihlašovací token.' };
  }

  const data = (await resp.json()) as { users?: Array<{ email?: string }> };
  const email = data.users?.[0]?.email?.trim().toLowerCase() ?? '';
  if (!email) {
    return { ok: false, reason: 'Nepodařilo se ověřit e-mail uživatele.' };
  }

  const allowed = (process.env.ALLOWED_EMAILS || process.env.VITE_ALLOWED_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  if (allowed.length > 0 && !allowed.includes(email)) {
    return { ok: false, reason: 'Uživatel nemá oprávnění používat AI analýzu.' };
  }

  return { ok: true };
}

async function callGeminiVision(params: {
  apiKey: string;
  model: string;
  imageBase64: string;
  mimeType: string;
  sections: Array<{ id: string; name: string }>;
}): Promise<{ ok: true; data: AnalyzeResult } | { ok: false; status: number; message: string }> {
  const { apiKey, model, imageBase64, mimeType, sections } = params;

  const sectionsListText =
    sections.length > 0
      ? sections.map((s) => `- "${s.id}": ${s.name}`).join('\n')
      : '- "ostatni": Ostatní';

  const prompt = [
    'Jsi pomocník pro český nákupní seznam. Na obrázku je výřez produktu z akčního letáku českého supermarketu (např. Albert nebo Globus).',
    'Vytáhni z obrázku stručné a přesné údaje v češtině:',
    '1. name: stručný název produktu včetně značky a gramáže/objemu, pokud jsou vidět (např. "Madeta Jihočeské máslo 250 g" nebo "Kuřecí prsní řízky 1 kg"). Nepiš do názvu cenu ani slevu.',
    '2. price: hlavní AKČNÍ cena (ne přeškrtnutá původní cena!) ve formátu např. "44,90 Kč". Pokud jsou na cenovce velké číslice a menší haléře nahoře (např. 44 a 90), zapiš je jako "44,90 Kč". Pokud cena není vidět, vrať "".',
    '3. discount: štítek slevy nebo podmínky, pokud je vidět (např. "-31 %", "2+1 zdarma", "S aplikací"), jinak "".',
    '4. sectionId: vyber JEDNO nejvhodnější id sekce obchodu z tohoto seznamu (musí přesně odpovídat id):',
    sectionsListText,
    'Pokud si u některého pole nejsi jistý, vrať prázdný řetězec "".',
  ].join('\n');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inline_data: {
                mime_type: mimeType,
                data: imageBase64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 256,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            name: { type: 'STRING' },
            price: { type: 'STRING' },
            discount: { type: 'STRING' },
            sectionId: { type: 'STRING' },
          },
          required: ['name', 'price', 'discount', 'sectionId'],
        },
      },
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    return {
      ok: false,
      status: resp.status,
      message: `Gemini API (${model}) HTTP ${resp.status}: ${errText.slice(0, 220)}`,
    };
  }

  const payload = (await resp.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  if (!rawText) {
    return { ok: false, status: 502, message: 'Gemini vrátilo prázdnou odpověď.' };
  }

  try {
    const parsed = JSON.parse(rawText) as Partial<AnalyzeResult>;
    const validIds = new Set(sections.map((s) => s.id));
    const sectionId =
      typeof parsed.sectionId === 'string' && validIds.has(parsed.sectionId)
        ? parsed.sectionId
        : '';

    return {
      ok: true,
      data: {
        name: typeof parsed.name === 'string' ? parsed.name.trim() : '',
        price: typeof parsed.price === 'string' ? parsed.price.trim() : '',
        discount: typeof parsed.discount === 'string' ? parsed.discount.trim() : '',
        sectionId,
      },
    };
  } catch {
    return { ok: false, status: 502, message: 'Nepodařilo se zparsovat JSON odpověď z AI.' };
  }
}

export default async function handler(req: IncomingReq, res: OutgoingRes) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!geminiKey) {
    res.status(503).json({
      configured: false,
      error: 'AI analýza není nastavená (chybí GEMINI_API_KEY na Vercelu).',
    });
    return;
  }

  // Ověření přihlášeného uživatele z povoleného allowlistu
  const authHeader = getHeader(req, 'authorization');
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const authCheck = await verifyFirebaseUser(idToken);
  if (!authCheck.ok) {
    res.status(401).json({ error: authCheck.reason ?? 'Neautorizovaný požadavek.' });
    return;
  }

  let body: AnalyzeRequestBody = {};
  if (typeof req.body === 'string') {
    try {
      body = JSON.parse(req.body) as AnalyzeRequestBody;
    } catch {
      res.status(400).json({ error: 'Neplatný JSON v těle požadavku.' });
      return;
    }
  } else if (req.body && typeof req.body === 'object') {
    body = req.body as AnalyzeRequestBody;
  }

  const imageBase64 = (body.imageBase64 || '').trim();
  const mimeType =
    body.mimeType === 'image/jpeg' || body.mimeType === 'image/png' ? body.mimeType : 'image/webp';
  const sections = Array.isArray(body.sections)
    ? body.sections
        .filter((s) => s && typeof s.id === 'string' && typeof s.name === 'string')
        .slice(0, 30)
    : [];

  if (!imageBase64 || imageBase64.length > MAX_BASE64_LENGTH) {
    res.status(400).json({ error: 'Chybí obrázek výřezu nebo je příliš velký.' });
    return;
  }

  const preferred = (process.env.GEMINI_MODEL || '').trim();
  const modelsToTry = preferred
    ? [preferred, ...DEFAULT_MODELS.filter((m) => m !== preferred)]
    : DEFAULT_MODELS;

  let lastError = 'AI analýza selhala.';
  for (const model of modelsToTry) {
    const result = await callGeminiVision({
      apiKey: geminiKey,
      model,
      imageBase64,
      mimeType,
      sections,
    });
    if (result.ok) {
      res.status(200).json({ ...result.data, model });
      return;
    }
    lastError = result.message;
    // Při 429 / 404 / 503 zkusíme záložní model ze seznamu
    if (result.status !== 429 && result.status !== 404 && result.status !== 503) {
      break;
    }
  }

  res.status(502).json({ error: lastError });
}
