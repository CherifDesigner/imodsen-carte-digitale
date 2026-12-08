'use strict';

/**
 * Vérifie qu'un QR code PNG généré est réellement décodable.
 *
 * Usage :
 *   node scripts/verify-qr.js [url] [chemin-png]
 *
 * Valeurs par défaut :
 *   url       = https://ceo-imodsen.netlify.app/khalil-bakhsoun/
 *   chemin    = dist/qr/qr-khalil-bakhsoun.png s'il existe,
 *               sinon assets/build/qr-khalil-bakhsoun.png
 *
 * Code de sortie :
 *   0 = QR décodé et identique à l'URL attendue
 *   1 = fichier absent, QR illisible ou URL différente
 *   2 = dépendance optionnelle `jsqr` absente (aucune installation automatique)
 */

const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');

const DEFAULT_URL = 'https://ceo-imodsen.netlify.app/khalil-bakhsoun/';
const PROJECT_ROOT = path.resolve(__dirname, '..');
const DEFAULT_PNG_CANDIDATES = [
  path.join(PROJECT_ROOT, 'dist', 'qr', 'qr-khalil-bakhsoun.png'),
  path.join(PROJECT_ROOT, 'assets', 'build', 'qr-khalil-bakhsoun.png'),
];
const DEFAULT_PNG =
  DEFAULT_PNG_CANDIDATES.find((candidate) => fsSync.existsSync(candidate)) ||
  DEFAULT_PNG_CANDIDATES[0];

/**
 * Décode un buffer RGBA avec jsQR.
 *
 * @param {Function} decode
 * @param {Buffer} data
 * @param {number} width
 * @param {number} height
 * @returns {object|null}
 */
function decodeRgba(decode, data, width, height) {
  const pixels = new Uint8ClampedArray(data);
  return decode(pixels, width, height, {
    inversionAttempts: 'attemptBoth',
  });
}

async function main() {
  const args = process.argv.slice(2);

  if (args.includes('--help') || args.includes('-h')) {
    console.log(
      'Usage : node scripts/verify-qr.js [url] [chemin-png]\n' +
        `URL par défaut   : ${DEFAULT_URL}\n` +
        `PNG par défaut   : ${path.relative(PROJECT_ROOT, DEFAULT_PNG)}`
    );
    return 0;
  }

  const expectedUrl = (args[0] || DEFAULT_URL).trim();
  const pngPath = path.resolve(args[1] || DEFAULT_PNG);

  let sharp;
  try {
    sharp = require('sharp');
  } catch {
    console.error(
      'Erreur : le paquet « sharp » est requis pour lire le PNG.\n' +
        'Commande : npm install --save-dev sharp qrcode'
    );
    return 2;
  }

  let decode;
  try {
    // jsQR est optionnel et volontairement non installé par défaut.
    const jsQrModule = require('jsqr');
    decode = typeof jsQrModule === 'function' ? jsQrModule : jsQrModule.default;

    if (typeof decode !== 'function') {
      throw new Error('export jsQR introuvable');
    }
  } catch {
    console.error(
      'Vérification impossible : le paquet optionnel « jsqr » n’est pas installé.\n' +
        'Pour activer le test de décodage :\n' +
        '  npm install --save-dev jsqr\n' +
        'Puis relancer :\n' +
        `  node scripts/verify-qr.js "${expectedUrl}" "${pngPath}"`
    );
    return 2;
  }

  try {
    await fs.access(pngPath);
  } catch {
    console.error(
      `Erreur : PNG introuvable : ${pngPath}\n` +
        'Générez-le d’abord avec scripts/lib/qr.js (generateQr).'
    );
    return 1;
  }

  const { data, info } = await sharp(pngPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  if (info.channels !== 4) {
    console.error(
      `Erreur : format RGBA inattendu (${info.channels} canaux au lieu de 4).`
    );
    return 1;
  }

  if (info.width !== info.height) {
    console.warn(
      `Attention : PNG non carré (${info.width}x${info.height}), décodage tenté quand même.`
    );
  }

  let decoded = decodeRgba(decode, data, info.width, info.height);

  // Certains décodeurs sont plus à l'aise sur une image réduite ; on réessaie
  // une fois en 900 px (plus proche de la taille d'affichage d'un téléphone).
  if (!decoded && info.width > 900) {
    const resized = await sharp(pngPath)
      .ensureAlpha()
      .resize(900, 900, { fit: 'fill', kernel: 'nearest' })
      .raw()
      .toBuffer({ resolveWithObject: true });

    decoded = decodeRgba(
      decode,
      resized.data,
      resized.info.width,
      resized.info.height
    );
  }

  if (!decoded) {
    console.error(
      `Échec : aucun QR code détecté dans ${path.relative(PROJECT_ROOT, pngPath)} ` +
        `(${info.width}x${info.height}).`
    );
    return 1;
  }

  const actualUrl = String(decoded.data).trim();

  if (actualUrl !== expectedUrl) {
    console.error('Échec : le QR code a été décodé, mais son contenu diffère.');
    console.error(`  attendu : ${expectedUrl}`);
    console.error(`  décodé  : ${actualUrl}`);
    return 1;
  }

  console.log('OK : QR code décodé et conforme.');
  console.log(`  fichier : ${path.relative(PROJECT_ROOT, pngPath)}`);
  console.log(`  contenu : ${actualUrl}`);
  console.log(`  image   : ${info.width}x${info.height}`);
  return 0;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error) => {
    console.error(`Erreur inattendue : ${error.stack || error.message}`);
    process.exitCode = 1;
  });
