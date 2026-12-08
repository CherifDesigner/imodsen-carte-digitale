'use strict';

/**
 * Génère une carte de visite recto-verso avec fond perdu de 3 mm :
 * - SVG vectoriels (format physique 91 × 61 mm)
 * - PNG 300 dpi (1075 × 720 px)
 * - PDF deux pages, une face par page
 * - aperçu côte à côte
 *
 * Le QR est repris du fichier validé par scripts/verify-qr.js.
 */
const fs = require('node:fs');
const path = require('node:path');
const { finished } = require('node:stream/promises');
const PDFDocument = require('pdfkit');
const sharp = require('sharp');

const ROOT = path.resolve(__dirname, '..');
const PRINT_DIR = path.join(ROOT, 'print');
const PEOPLE_DIR = path.join(ROOT, 'assets', 'build', 'people', 'khalil-bakhsoun');
const LOGO = path.join(ROOT, 'assets', 'build', 'logo-128.png');
const QR = path.join(ROOT, 'dist', 'qr', 'qr-khalil-bakhsoun.png');
const BANNER = path.join(PEOPLE_DIR, 'banner-1600.jpg');
const PORTRAIT = path.join(PEOPLE_DIR, 'photo-800.jpg');
const SLUG = 'khalil-bakhsoun';
const FILES = {
  frontSvg: path.join(PRINT_DIR, `carte-${SLUG}-recto.svg`),
  backSvg: path.join(PRINT_DIR, `carte-${SLUG}-verso.svg`),
  frontPng: path.join(PRINT_DIR, `carte-${SLUG}-recto.png`),
  backPng: path.join(PRINT_DIR, `carte-${SLUG}-verso.png`),
  pdf: path.join(PRINT_DIR, `carte-${SLUG}.pdf`),
  preview: path.join(PRINT_DIR, `carte-${SLUG}-apercu.png`),
};

const WIDTH = 1075;
const HEIGHT = 720;
const PAGE_MM_W = 91; // 85 mm fini + 3 mm de fond perdu de chaque côté
const PAGE_MM_H = 61; // 55 mm fini + 3 mm de fond perdu de chaque côté
const COLORS = {
  navy: '#0A2540',
  deep: '#071B33',
  cyan: '#0094BC',
  cyanSoft: '#74C5D7',
  ink: '#16283D',
  muted: '#516173',
  line: '#DCE5ED',
  white: '#FFFFFF',
  paper: '#F7F9FC',
};

function dataUri(file, mime) {
  return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
}

function escapeXml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function svgDocument(content) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
  width="${PAGE_MM_W}mm" height="${PAGE_MM_H}mm"
  viewBox="0 0 ${WIDTH} ${HEIGHT}">
${content}
</svg>`;
}

function frontSvg(person) {
  const banner = dataUri(BANNER, 'image/jpeg');
  const portrait = dataUri(PORTRAIT, 'image/jpeg');

  return svgDocument(`
  <defs>
    <linearGradient id="heroShade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${COLORS.deep}" stop-opacity="0.90"/>
      <stop offset="0.58" stop-color="${COLORS.navy}" stop-opacity="0.58"/>
      <stop offset="1" stop-color="${COLORS.deep}" stop-opacity="0.56"/>
    </linearGradient>
    <linearGradient id="paper" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#FFFFFF"/>
      <stop offset="1" stop-color="${COLORS.paper}"/>
    </linearGradient>
    <clipPath id="portraitClip">
      <circle cx="185" cy="472" r="87"/>
    </clipPath>
  </defs>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="${COLORS.navy}"/>
  <image x="0" y="0" width="${WIDTH}" height="292"
    preserveAspectRatio="xMidYMid slice" xlink:href="${banner}"/>
  <rect x="0" y="0" width="${WIDTH}" height="292" fill="url(#heroShade)"/>
  <path d="M0 282 C250 298 515 272 760 286 C900 294 1000 300 1075 286 L1075 720 L0 720 Z"
    fill="url(#paper)"/>
  <rect x="0" y="285" width="${WIDTH}" height="5" fill="${COLORS.cyan}"/>

  <text x="74" y="123" fill="#FFFFFF" font-family="Arial, Helvetica, sans-serif"
    font-size="52" font-weight="700" letter-spacing="-1.1">${escapeXml(person.name)}</text>
  <text x="77" y="174" fill="${COLORS.cyanSoft}" font-family="Arial, Helvetica, sans-serif"
    font-size="34" font-weight="700" letter-spacing="2.1">PDG IMODSEN</text>
  <text x="77" y="211" fill="#E5EDF5" font-family="Arial, Helvetica, sans-serif"
    font-size="18" letter-spacing="2.8">IMAGERIE MODERNE DU SÉNÉGAL</text>

  <circle cx="185" cy="472" r="99" fill="#FFFFFF"/>
  <circle cx="185" cy="472" r="94" fill="${COLORS.cyan}" opacity="0.28"/>
  <image x="98" y="385" width="174" height="174" preserveAspectRatio="xMidYMid slice"
    clip-path="url(#portraitClip)" xlink:href="${portrait}"/>
  <circle cx="185" cy="472" r="90" fill="none" stroke="#FFFFFF" stroke-width="4"/>

  <g font-family="Arial, Helvetica, sans-serif">
    <circle cx="326" cy="363" r="6" fill="${COLORS.cyan}"/>
    <text x="348" y="369" fill="${COLORS.muted}" font-size="18" font-weight="700"
      letter-spacing="2">TÉLÉPHONE</text>
    <text x="348" y="405" fill="${COLORS.ink}" font-size="31" font-weight="700">${escapeXml(person.phone.display)}</text>

    <circle cx="326" cy="451" r="6" fill="${COLORS.cyan}"/>
    <text x="348" y="457" fill="${COLORS.muted}" font-size="18" font-weight="700"
      letter-spacing="2">E-MAIL</text>
    <text x="348" y="489" fill="${COLORS.ink}" font-size="26" font-weight="600">${escapeXml(person.email)}</text>

    <circle cx="326" cy="533" r="6" fill="${COLORS.cyan}"/>
    <text x="348" y="539" fill="${COLORS.muted}" font-size="18" font-weight="700"
      letter-spacing="2">SITE WEB</text>
    <text x="348" y="571" fill="${COLORS.ink}" font-size="28" font-weight="600">${escapeXml(person.websiteDisplay)}</text>

    <circle cx="326" cy="614" r="6" fill="${COLORS.cyan}"/>
    <text x="348" y="620" fill="${COLORS.muted}" font-size="18" font-weight="700"
      letter-spacing="2">DAKAR · CORNICHE OUEST</text>
    <text x="348" y="649" fill="${COLORS.ink}" font-size="23" font-weight="500">En face de la Maison de Senghor</text>
  </g>

  <rect x="66" y="673" width="943" height="1" fill="${COLORS.line}"/>
  <text x="67" y="699" fill="${COLORS.muted}" font-family="Arial, Helvetica, sans-serif"
    font-size="14" letter-spacing="1.2">CARTE DE VISITE · DAKAR, SÉNÉGAL</text>
  `);
}

function backSvg(person) {
  const qr = dataUri(QR, 'image/png');
  const banner = dataUri(BANNER, 'image/jpeg');

  return svgDocument(`
  <defs>
    <linearGradient id="backShade" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${COLORS.navy}" stop-opacity="0.92"/>
      <stop offset="1" stop-color="${COLORS.deep}" stop-opacity="0.96"/>
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${COLORS.cyan}"/>
      <stop offset="1" stop-color="${COLORS.cyanSoft}"/>
    </linearGradient>
  </defs>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="${COLORS.deep}"/>
  <image x="0" y="0" width="${WIDTH}" height="${HEIGHT}"
    preserveAspectRatio="xMidYMid slice" xlink:href="${banner}"/>
  <rect x="0" y="0" width="${WIDTH}" height="${HEIGHT}" fill="url(#backShade)"/>
  <rect x="0" y="0" width="${WIDTH}" height="8" fill="url(#accent)"/>

  <text x="74" y="112" fill="#FFFFFF" font-family="Arial, Helvetica, sans-serif"
    font-size="21" font-weight="700" letter-spacing="4">IMODSEN</text>
  <rect x="74" y="139" width="120" height="4" rx="2" fill="${COLORS.cyan}"/>

  <text x="74" y="245" fill="#FFFFFF" font-family="Arial, Helvetica, sans-serif"
    font-size="42" font-weight="700" letter-spacing="-0.6">VOTRE CONTACT,</text>
  <text x="74" y="298" fill="${COLORS.cyanSoft}" font-family="Arial, Helvetica, sans-serif"
    font-size="42" font-weight="700" letter-spacing="-0.6">EN UN SCAN.</text>

  <text x="76" y="365" fill="#E8F0F7" font-family="Arial, Helvetica, sans-serif"
    font-size="23" font-weight="500">Scannez pour ouvrir la carte digitale</text>
  <text x="76" y="399" fill="#E8F0F7" font-family="Arial, Helvetica, sans-serif"
    font-size="23" font-weight="500">et enregistrer le contact.</text>

  <text x="76" y="464" fill="#AFC3D5" font-family="Arial, Helvetica, sans-serif"
    font-size="20" font-weight="500">Scan to open the digital card</text>
  <text x="76" y="493" fill="#AFC3D5" font-family="Arial, Helvetica, sans-serif"
    font-size="20" font-weight="500">and save the contact.</text>

  <rect x="656" y="151" width="360" height="360" rx="24" fill="#FFFFFF"/>
  <image x="686" y="181" width="300" height="300" preserveAspectRatio="xMidYMid meet"
    image-rendering="pixelated" xlink:href="${qr}"/>

  <text x="76" y="598" fill="#FFFFFF" font-family="Arial, Helvetica, sans-serif"
    font-size="21" font-weight="700">${escapeXml(person.name)}</text>
  <text x="76" y="633" fill="${COLORS.cyanSoft}" font-family="Arial, Helvetica, sans-serif"
    font-size="17" font-weight="600" letter-spacing="1.7">PDG IMODSEN</text>
  <text x="76" y="680" fill="#B7C7D6" font-family="Arial, Helvetica, sans-serif"
    font-size="18" font-weight="500">ceo-imodsen.netlify.app/khalil-bakhsoun</text>
  `);
}

async function writePng(svg, file) {
  await sharp(Buffer.from(svg), { density: 300 })
    .resize(WIDTH, HEIGHT, { fit: 'fill' })
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .withMetadata({ density: 300 })
    .toFile(file);
}

async function writePdf(frontPng, backPng, outFile) {
  const mmToPt = (mm) => (mm * 72) / 25.4;
  const pageSize = [mmToPt(PAGE_MM_W), mmToPt(PAGE_MM_H)];
  const doc = new PDFDocument({
    size: pageSize,
    margin: 0,
    compress: true,
    info: {
      Title: 'Carte de visite — Khalil BAHSOUN — IMODSEN',
      Subject: 'Carte recto-verso avec QR code vers la carte digitale',
      Author: 'IMODSEN',
    },
  });
  const stream = fs.createWriteStream(outFile);
  doc.pipe(stream);
  doc.image(frontPng, 0, 0, { width: pageSize[0], height: pageSize[1] });
  doc.addPage({ size: pageSize, margin: 0 });
  doc.image(backPng, 0, 0, { width: pageSize[0], height: pageSize[1] });
  doc.end();
  await finished(stream);
}

async function writePreview(frontPng, backPng, outFile) {
  const cardW = 900;
  const cardH = Math.round((cardW * HEIGHT) / WIDTH);
  const gap = 64;
  const labelH = 48;
  const margin = 48;
  const width = margin * 2 + cardW * 2 + gap;
  const height = margin * 2 + labelH + cardH;
  const [front, back] = await Promise.all([
    sharp(frontPng).resize(cardW, cardH).png().toBuffer(),
    sharp(backPng).resize(cardW, cardH).png().toBuffer(),
  ]);
  const label = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <rect width="100%" height="100%" fill="#EDF1F6"/>
    <text x="${margin}" y="${margin + 30}" font-family="Arial,sans-serif" font-size="20" font-weight="700" fill="#0A2540" letter-spacing="2">RECTO</text>
    <text x="${margin + cardW + gap}" y="${margin + 30}" font-family="Arial,sans-serif" font-size="20" font-weight="700" fill="#0A2540" letter-spacing="2">VERSO · QR CODE</text>
  </svg>`);
  await sharp(label)
    .composite([
      { input: front, left: margin, top: margin + labelH },
      { input: back, left: margin + cardW + gap, top: margin + labelH },
    ])
    .png()
    .toFile(outFile);
}

async function main() {
  fs.mkdirSync(PRINT_DIR, { recursive: true });
  for (const file of [LOGO, QR, BANNER, PORTRAIT]) {
    if (!fs.existsSync(file)) throw new Error(`Fichier requis introuvable : ${file}`);
  }

  const person = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'data', 'people', `${SLUG}.json`), 'utf8')
  );
  const front = frontSvg(person);
  const back = backSvg(person);

  fs.writeFileSync(FILES.frontSvg, front, 'utf8');
  fs.writeFileSync(FILES.backSvg, back, 'utf8');
  await Promise.all([
    writePng(front, FILES.frontPng),
    writePng(back, FILES.backPng),
  ]);
  await writePdf(FILES.frontPng, FILES.backPng, FILES.pdf);
  await writePreview(FILES.frontPng, FILES.backPng, FILES.preview);

  console.log('Carte IMODSEN générée :');
  for (const file of Object.values(FILES)) {
    const stat = fs.statSync(file);
    console.log(`  ${path.relative(ROOT, file).replace(/\\/g, '/')}  ${(stat.size / 1024).toFixed(1)} Ko`);
  }
  console.log('PDF : 2 pages, 91 × 61 mm (fond perdu 3 mm, format fini 85 × 55 mm).');
  console.log(`QR : https://ceo-imodsen.netlify.app/${SLUG}/`);
}

main().catch((error) => {
  console.error(`Échec de création de la carte : ${error.message}`);
  process.exitCode = 1;
});
