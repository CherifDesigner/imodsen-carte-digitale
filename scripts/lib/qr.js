'use strict';

/**
 * Génération des QR codes de la carte de visite IMODSEN.
 *
 * API publique
 * ------------
 *   async generateQr(url, outDir[, slug]) -> Promise<string[]>
 *     Écrit `qr-<slug>.png` (1600x1600) et `qr-<slug>.svg` dans `outDir`.
 *     Retourne `[cheminPngAbsolu, cheminSvgAbsolu]` (compatible avec
 *     `qrFiles.map(...)` dans scripts/build.js).
 *     Niveau de correction H, marge de 4 modules, modules #0A2540 sur blanc.
 *     Le slug est déduit du dernier segment de l'URL si non fourni.
 *
 *   async generateQrWithLogo(url, logoPath, outDir[, slug])
 *       -> Promise<{ png, basePng, svg, slug }>
 *     Variante optionnelle : QR H + logo centré sur une pastille blanche dont
 *     le diamètre vaut 20 % du QR. Écrit `qr-<slug>-logo.png`. À n'appeler que
 *     volontairement : le QR sans logo reste la version de référence.
 *
 * Dépendances : `qrcode` (obligatoire), `sharp` (uniquement pour la variante
 * avec logo). Aucune installation n'est faite par ce module.
 */

const fs = require('node:fs/promises');
const path = require('node:path');
const QRCode = require('qrcode');

const QR_SIZE = 1600;
const QR_MARGIN = 4;
const QR_COLOR_DARK = '#0A2540';
const QR_COLOR_LIGHT = '#FFFFFF';

/**
 * Déduit un nom de fichier sûr depuis l'URL publique.
 * Exemple : https://ceo-imodsen.netlify.app/khalil-bakhsoun/ -> khalil-bakhsoun
 *
 * @param {string} url
 * @returns {string}
 */
function slugFromUrl(url) {
  let lastSegment = '';

  try {
    const parsed = new URL(url);
    const segments = parsed.pathname.split('/').filter(Boolean);
    lastSegment = segments.length > 0 ? segments[segments.length - 1] : '';
  } catch {
    // URL non absolue : on tente un nettoyage minimal du dernier segment.
    const segments = String(url).split(/[?#]/)[0].split('/').filter(Boolean);
    lastSegment = segments.length > 0 ? segments[segments.length - 1] : '';
  }

  const slug = lastSegment
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();

  return slug || 'contact';
}

/**
 * Valide l'URL et normalise le slug fourni.
 *
 * @param {string} url
 * @param {string|undefined} slug
 * @returns {{url: string, slug: string}}
 */
function prepare(url, slug) {
  if (typeof url !== 'string' || url.trim() === '') {
    throw new TypeError('generateQr: url doit être une chaîne non vide.');
  }

  const cleanUrl = url.trim();

  try {
    const parsed = new URL(cleanUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('protocole non HTTP(S)');
    }
  } catch (error) {
    throw new TypeError(
      `generateQr: URL invalide « ${cleanUrl} » (${error.message}).`
    );
  }

  const cleanSlug =
    slug === null || slug === undefined || String(slug).trim() === ''
      ? slugFromUrl(cleanUrl)
      : String(slug)
          .trim()
          .replace(/[^a-zA-Z0-9._-]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .toLowerCase();

  if (cleanSlug === '') {
    throw new TypeError('generateQr: slug invalide.');
  }

  return { url: cleanUrl, slug: cleanSlug };
}

/**
 * Options communes aux rendus PNG et SVG.
 *
 * @returns {object}
 */
function baseOptions() {
  return {
    errorCorrectionLevel: 'H',
    margin: QR_MARGIN,
    width: QR_SIZE,
    color: {
      dark: QR_COLOR_DARK,
      light: QR_COLOR_LIGHT,
    },
  };
}

/**
 * Génère le QR code PNG et SVG.
 *
 * @param {string} url URL publique encodée dans le QR.
 * @param {string} outDir Dossier de sortie (créé si nécessaire).
 * @param {string} [slug] Nom de fichier explicite (sinon déduit de l'URL).
 * @returns {Promise<string[]>} Chemins absolus [PNG, SVG].
 */
async function generateQr(url, outDir, slug) {
  const prepared = prepare(url, slug);

  if (typeof outDir !== 'string' || outDir.trim() === '') {
    throw new TypeError('generateQr: outDir doit être un chemin non vide.');
  }

  const outputDir = path.resolve(outDir);
  await fs.mkdir(outputDir, { recursive: true });

  const pngPath = path.join(outputDir, `qr-${prepared.slug}.png`);
  const svgPath = path.join(outputDir, `qr-${prepared.slug}.svg`);
  const options = baseOptions();

  await QRCode.toFile(pngPath, prepared.url, {
    ...options,
    type: 'png',
  });

  const svg = await QRCode.toString(prepared.url, {
    ...options,
    type: 'svg',
  });

  await fs.writeFile(svgPath, svg, 'utf8');

  // Tableau volontaire : le build fait `qrFiles.map(...)` pour afficher les
  // chemins. L'ordre est [PNG, SVG].
  return [pngPath, svgPath];
}

/**
 * Variante optionnelle avec logo central.
 * La pastille blanche fait 20 % du côté du QR ; le logo occupe 70 % de la
 * pastille. Le niveau H tolère largement cette occultation (~3 % de surface).
 *
 * @param {string} url
 * @param {string} logoPath Chemin du logo (PNG/JPEG).
 * @param {string} outDir
 * @param {string} [slug]
 * @returns {Promise<{png: string, slug: string, basePng: string, svg: string}>}
 */
async function generateQrWithLogo(url, logoPath, outDir, slug) {
  if (typeof logoPath !== 'string' || logoPath.trim() === '') {
    throw new TypeError('generateQrWithLogo: logoPath doit être un chemin non vide.');
  }

  // sharp est requis uniquement ici ; on le charge à la demande pour que le
  // QR standard reste utilisable sans cette dépendance.
  let sharp;
  try {
    sharp = require('sharp');
  } catch {
    throw new Error(
      'generateQrWithLogo: le paquet « sharp » est requis pour composer le logo.'
    );
  }

  const prepared = prepare(url, slug);
  const [basePng, baseSvg] = await generateQr(
    prepared.url,
    outDir,
    prepared.slug
  );
  const logoAbsolutePath = path.resolve(logoPath);

  try {
    await fs.access(logoAbsolutePath);
  } catch {
    throw new Error(`generateQrWithLogo: logo introuvable : ${logoAbsolutePath}`);
  }

  const badgeSize = Math.round(QR_SIZE * 0.2); // 320 px, soit 20 % du QR.
  const logoSize = Math.round(badgeSize * 0.7); // 224 px.
  const logoPng = await sharp(logoAbsolutePath)
    .resize(logoSize, logoSize, {
      fit: 'contain',
      background: { r: 255, g: 255, b: 255, alpha: 0 },
      withoutEnlargement: true,
    })
    .png()
    .toBuffer();

  // Pastille réellement circulaire : fond transparent + cercle blanc.
  const circleSvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${badgeSize}" height="${badgeSize}">` +
      `<circle cx="${badgeSize / 2}" cy="${badgeSize / 2}" r="${badgeSize / 2}" fill="#FFFFFF"/>` +
      '</svg>'
  );

  const badge = await sharp({
    create: {
      width: badgeSize,
      height: badgeSize,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      { input: circleSvg, top: 0, left: 0 },
      { input: logoPng, gravity: 'center' },
    ])
    .png()
    .toBuffer();

  const logoPngPath = path.join(
    path.resolve(outDir),
    `qr-${prepared.slug}-logo.png`
  );

  await sharp(basePng)
    .composite([{ input: badge, gravity: 'center' }])
    .png()
    .toFile(logoPngPath);

  return {
    png: logoPngPath,
    basePng,
    svg: baseSvg,
    slug: prepared.slug,
  };
}

module.exports = {
  generateQr,
  generateQrWithLogo,
};
