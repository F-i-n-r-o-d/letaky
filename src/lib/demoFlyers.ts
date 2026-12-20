import type { FlyerDocument, StoreId } from '../types';

interface MockProduct {
  title: string;
  subtitle: string;
  price: string;
  oldPrice: string;
  discount: string;
  tag: string;
  accent: string;
  emoji: string;
}

const ALBERT_PAGES: { heading: string; products: MockProduct[] }[] = [
  {
    heading: 'ČERSTVÉ OVOCE, ZELENINA & PEČIVO',
    products: [
      { title: 'Avokádo Hass zralé', subtitle: '1 ks · původ Peru/Španělsko', price: '29,90', oldPrice: '44,90', discount: '-33%', tag: 'ČERSTVÉ', accent: '#16a34a', emoji: '🥑' },
      { title: 'Borůvky čerstvé', subtitle: '250 g · 100 g = 27,96 Kč', price: '69,90', oldPrice: '99,90', discount: '-30%', tag: 'SUPER CENA', accent: '#2563eb', emoji: '🫐' },
      { title: 'Rajčata keříková', subtitle: '1 kg · 1. jakost', price: '49,90', oldPrice: '79,90', discount: '-37%', tag: 'AKCE', accent: '#dc2626', emoji: '🍅' },
      { title: 'Chléb Šumava kvasový', subtitle: '1200 g · z naší pekárny', price: '39,90', oldPrice: '52,90', discount: '-24%', tag: 'PEKÁRNA', accent: '#b45309', emoji: '🍞' },
      { title: 'Croissant máslový', subtitle: '60 g · při koupi 3+1 zdarma', price: '11,90', oldPrice: '15,90', discount: '-25%', tag: 'HIT', accent: '#d97706', emoji: '🥐' },
      { title: 'Okurka hadovka', subtitle: '1 ks · česká produkce', price: '16,90', oldPrice: '24,90', discount: '-32%', tag: 'ČESKÉ', accent: '#15803d', emoji: '🥒' },
    ],
  },
  {
    heading: 'MASO, MLÉČNÉ & CHLAZENÉ',
    products: [
      { title: 'Kuřecí prsní řízky', subtitle: '1 kg · chlazené, balené', price: '139,90', oldPrice: '199,90', discount: '-30%', tag: 'TOP AKCE', accent: '#dc2626', emoji: '🍗' },
      { title: 'Madeta Jihočeské máslo', subtitle: '250 g · 82 % tuku', price: '44,90', oldPrice: '64,90', discount: '-31%', tag: 'S APLIKACÍ', accent: '#0284c7', emoji: '🧈' },
      { title: 'Eidam 30 % plátky', subtitle: '100 g · vybrané druhy', price: '19,90', oldPrice: '29,90', discount: '-33%', tag: 'AKCE', accent: '#ca8a04', emoji: '🧀' },
      { title: 'Řecký jogurt bílý 0 %', subtitle: '140 g · Milko', price: '16,90', oldPrice: '23,90', discount: '-29%', tag: 'FIT', accent: '#0369a1', emoji: '🥛' },
      { title: 'Šunka nejvyšší jakosti', subtitle: '100 g · 95 % masa, pult', price: '24,90', oldPrice: '34,90', discount: '-28%', tag: 'LAHŮDKY', accent: '#e11d48', emoji: '🥓' },
      { title: 'Vejce z podestýlky M', subtitle: '10 ks · čerstvá', price: '39,90', oldPrice: '54,90', discount: '-27%', tag: 'VÝHODNĚ', accent: '#d97706', emoji: '🥚' },
    ],
  },
  {
    heading: 'TRVANLIVÉ, KÁVA & NÁPOJE',
    products: [
      { title: 'Barilla těstoviny', subtitle: '500 g · různé tvary', price: '34,90', oldPrice: '54,90', discount: '-36%', tag: 'ITÁLIE', accent: '#1d4ed8', emoji: '🍝' },
      { title: 'Tchibo Espresso Milano', subtitle: '1 kg · zrnková káva', price: '349,00', oldPrice: '549,00', discount: '-36%', tag: 'MEGA SLEVA', accent: '#78350f', emoji: '☕' },
      { title: 'Pilsner Urquell 0,5 l', subtitle: 'sklo · záloha 3 Kč', price: '28,90', oldPrice: '36,90', discount: '-21%', tag: 'PIVO', accent: '#b45309', emoji: '🍺' },
      { title: 'Mattoni perlivá 1,5 l', subtitle: 'při koupi balení 6 ks', price: '14,90', oldPrice: '21,90', discount: '-32%', tag: 'BALENÍ', accent: '#0284c7', emoji: '💧' },
      { title: 'Olivový olej Extra Virgin', subtitle: '500 ml · Borges', price: '159,00', oldPrice: '239,00', discount: '-33%', tag: 'AKCE', accent: '#65a30d', emoji: '🫒' },
      { title: 'Jar na nádobí Lemon', subtitle: '900 ml · vybrané druhy', price: '69,90', oldPrice: '109,90', discount: '-36%', tag: 'DROGERIE', accent: '#059669', emoji: '🧴' },
    ],
  },
];

const GLOBUS_PAGES: { heading: string; products: MockProduct[] }[] = [
  {
    heading: 'ŘEZNICTVÍ & PEKAŘSTVÍ GLOBUS PARDUBICE',
    products: [
      { title: 'Vepřová krkovice bez kosti', subtitle: '1 kg · z našeho řeznictví', price: '129,90', oldPrice: '189,90', discount: '-31%', tag: 'ŘEZNICTVÍ', accent: '#c2410c', emoji: '🥩' },
      { title: 'Globus Sekaná v housce', subtitle: '1 ks · čerstvě pečená teplá', price: '34,90', oldPrice: '44,90', discount: '-22%', tag: 'KLASIKA', accent: '#ea580c', emoji: '🥪' },
      { title: 'Kváskový chléb Globus', subtitle: '900 g · poctivé pekařství', price: '42,90', oldPrice: '54,90', discount: '-21%', tag: 'PEKAŘSTVÍ', accent: '#b45309', emoji: '🥖' },
      { title: 'Vídeňské párky Globus', subtitle: '100 g · 88 % masa, v přírodním střívku', price: '22,90', oldPrice: '29,90', discount: '-23%', tag: 'VLASTNÍ VÝROBA', accent: '#dc2626', emoji: '🌭' },
      { title: 'Hovězí zadní kýta', subtitle: '1 kg · mladý býk, ČR', price: '229,00', oldPrice: '299,00', discount: '-23%', tag: 'ČESKÉ MASO', accent: '#991b1b', emoji: '🍖' },
      { title: 'Tvarohový koláč s drobenkou', subtitle: '450 g · cukrářství Globus', price: '64,90', oldPrice: '84,90', discount: '-23%', tag: 'CUKRÁRNA', accent: '#d97706', emoji: '🥧' },
    ],
  },
  {
    heading: 'OVOCE, ZELENINA & MLÉČNÉ',
    products: [
      { title: 'Jablka Gala červená', subtitle: '1 kg · sady východní Čechy', price: '27,90', oldPrice: '39,90', discount: '-30%', tag: 'REGIONÁLNÍ', accent: '#dc2626', emoji: '🍎' },
      { title: 'Paprika červená kapie', subtitle: '1 kg · sladká, křupavá', price: '64,90', oldPrice: '94,90', discount: '-31%', tag: 'AKCE', accent: '#ea580c', emoji: '🫑' },
      { title: 'Parmigiano Reggiano DOP', subtitle: '150 g · zrající 24 měsíců', price: '89,90', oldPrice: '129,90', discount: '-30%', tag: 'DELIKATESY', accent: '#ca8a04', emoji: '🧀' },
      { title: 'Mléko polotučné čerstvé', subtitle: '1 l · 1,5 % tuku, PET', price: '21,90', oldPrice: '29,90', discount: '-26%', tag: 'KAŽDÝ DEN', accent: '#0284c7', emoji: '🥛' },
      { title: 'Tvaroh polotučný vanička', subtitle: '250 g · Polabské mlékárny', price: '19,90', oldPrice: '28,90', discount: '-31%', tag: 'POLABÍ', accent: '#2563eb', emoji: '🥣' },
      { title: 'Banány žluté', subtitle: '1 kg · 1. jakost', price: '24,90', oldPrice: '34,90', discount: '-28%', tag: 'TOP CENA', accent: '#eab308', emoji: '🍌' },
    ],
  },
  {
    heading: 'NÁPOJE, TRVANLIVÉ & DROGERIE',
    products: [
      { title: 'Kofola Originál 2 l', subtitle: 'vybrané příchutě', price: '29,90', oldPrice: '44,90', discount: '-33%', tag: 'AKCE', accent: '#7c2d12', emoji: '🥤' },
      { title: 'Radegast Ryze Hořká 12', subtitle: '0,5 l sklo · při koupi basy', price: '21,90', oldPrice: '28,90', discount: '-24%', tag: 'PIVO', accent: '#15803d', emoji: '🍺' },
      { title: 'Rýže Basmati Lagris', subtitle: '500 g · dlouhozrnná', price: '44,90', oldPrice: '69,90', discount: '-35%', tag: 'VÝHODNĚ', accent: '#b45309', emoji: '🍚' },
      { title: 'Persil Gel Deep Clean', subtitle: '44 praní · color / universal', price: '249,00', oldPrice: '419,00', discount: '-40%', tag: 'DROGERIE', accent: '#1d4ed8', emoji: '🫧' },
      { title: 'Toaletní papír Zewa 3v', subtitle: '16 rolí · Deluxe', price: '139,00', oldPrice: '219,00', discount: '-36%', tag: 'MEGA PACK', accent: '#7c3aed', emoji: '🧻' },
      { title: 'Lindt Excellence 70 %', subtitle: '100 g · různé druhy', price: '59,90', oldPrice: '89,90', discount: '-33%', tag: 'SLADKÉ', accent: '#9f1239', emoji: '🍫' },
    ],
  },
];

function renderMockFlyerPage(
  storeTitle: string,
  brandColor: string,
  validityLabel: string,
  pageNumber: number,
  totalPages: number,
  heading: string,
  products: MockProduct[]
): string {
  const W = 1000;
  const H = 1400;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Pozadí papíru letáku
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, W, H);

  // Hlavička obchodu
  ctx.fillStyle = brandColor;
  ctx.fillRect(0, 0, W, 155);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px system-ui, -apple-system, sans-serif';
  ctx.fillText(storeTitle, 44, 72);

  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '600 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(`UKÁZKOVÝ LETÁK · Platnost ${validityLabel}`, 44, 118);

  // Číslo stránky v hlavičce
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  roundRect(ctx, W - 160, 42, 116, 48, 24);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${pageNumber} / ${totalPages}`, W - 102, 74);
  ctx.textAlign = 'left';

  // Pruh s názvem sekce stránky
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 155, W, 56);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(heading, 44, 191);

  // Mřížka 2×3 produktových karet (ideální pro testování Snipping Toolu!)
  const cols = 2;
  const padX = 36;
  const padY = 240;
  const gap = 28;
  const cardW = (W - padX * 2 - gap) / cols;
  const cardH = 350;

  products.forEach((p, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = padX + col * (cardW + gap);
    const y = padY + row * (cardH + gap);

    // Karta se stínem
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, cardW, cardH, 20);
    ctx.fill();
    ctx.stroke();

    // Horní barevný štítek
    ctx.fillStyle = p.accent;
    roundRect(ctx, x + 20, y + 20, 130, 32, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText(p.tag, x + 32, y + 42);

    // Slevová bublina vpravo nahoře
    ctx.fillStyle = '#ef4444';
    roundRect(ctx, x + cardW - 102, y + 18, 82, 42, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.discount, x + cardW - 61, y + 47);
    ctx.textAlign = 'left';

    // Ilustrační plocha produktu
    ctx.fillStyle = '#f1f5f9';
    roundRect(ctx, x + 20, y + 68, cardW - 40, 130, 14);
    ctx.fill();
    ctx.font = '76px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.emoji, x + cardW / 2, y + 160);
    ctx.textAlign = 'left';

    // Název produktu
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 25px system-ui, sans-serif';
    ctx.fillText(p.title, x + 22, y + 236);

    ctx.fillStyle = '#64748b';
    ctx.font = '500 18px system-ui, sans-serif';
    ctx.fillText(p.subtitle, x + 22, y + 266);

    // Přeškrtnutá původní cena
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 20px system-ui, sans-serif';
    const oldText = `${p.oldPrice} Kč`;
    ctx.fillText(oldText, x + 22, y + 320);
    const oldW = ctx.measureText(oldText).width;
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 20, y + 313);
    ctx.lineTo(x + 24 + oldW, y + 313);
    ctx.stroke();

    // Akční cena ve výrazném boxu
    ctx.fillStyle = '#fef08a';
    roundRect(ctx, x + cardW - 188, y + 280, 168, 54, 12);
    ctx.fill();
    ctx.fillStyle = '#b91c1c';
    ctx.font = '900 32px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${p.price} Kč`, x + cardW - 30, y + 318);
    ctx.textAlign = 'left';
  });

  // Patička
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    'Ukázková data pro vyzkoušení režimu „Vystřihnout položku“ · Nahrajte vlastní PDF leták nebo připojte scraper',
    W / 2,
    H - 22
  );

  return canvas.toDataURL('image/webp', 0.88);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

const demoCache = new Map<StoreId, FlyerDocument>();

export function getDemoFlyer(storeId: StoreId): FlyerDocument {
  const existing = demoCache.get(storeId);
  if (existing) return existing;

  const now = new Date();
  const from = new Date(now);
  from.setDate(now.getDate() - ((now.getDay() + 4) % 7)); // poslední středa
  const to = new Date(from);
  to.setDate(from.getDate() + 6);

  const fmtIso = (d: Date) => d.toISOString().slice(0, 10);
  const fmtCz = (d: Date) => `${d.getDate()}. ${d.getMonth() + 1}.`;
  const validityLabel = `${fmtCz(from)} – ${fmtCz(to)}`;

  const isGlobus = storeId === 'globus-pardubice';
  const rawPages = isGlobus ? GLOBUS_PAGES : ALBERT_PAGES;
  const brandColor = isGlobus ? '#E87722' : '#0085CA';
  const storeTitle = isGlobus ? 'GLOBUS PARDUBICE' : 'ALBERT HYPERMARKET';

  const pages = rawPages.map((pg, i) => ({
    pageNumber: i + 1,
    imageUrl: renderMockFlyerPage(
      storeTitle,
      brandColor,
      validityLabel,
      i + 1,
      rawPages.length,
      pg.heading,
      pg.products
    ),
    width: 1000,
    height: 1400,
  }));

  const doc: FlyerDocument = {
    id: `demo-${storeId}`,
    storeId,
    title: isGlobus ? 'Akční leták Globus (Ukázka)' : 'Akční leták Albert (Ukázka)',
    validFrom: fmtIso(from),
    validTo: fmtIso(to),
    pageCount: pages.length,
    coverUrl: pages[0]?.imageUrl ?? '',
    source: 'demo',
    sourceUrl: isGlobus ? 'https://www.globus.cz/pardubice/letaky' : 'https://www.albert.cz/letaky',
    pages,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  demoCache.set(storeId, doc);
  return doc;
}
