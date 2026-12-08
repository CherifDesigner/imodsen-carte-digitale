'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const jsQR = require('jsqr');
const sharp = require('sharp');

const ROOT = path.resolve(__dirname, '..');
const PRINT = path.join(ROOT, 'print');
const FRONT = path.join(PRINT, 'carte-khalil-bakhsoun-recto.png');
const BACK = path.join(PRINT, 'carte-khalil-bakhsoun-verso.png');
const PDF = path.join(PRINT, 'carte-khalil-bakhsoun.pdf');
const EXPECTED_URL = 'https://ceo-imodsen.netlify.app/khalil-bakhsoun/';

async function main() {
  for (const file of [FRONT, BACK, PDF]) {
    assert.ok(fs.existsSync(file), `Fichier absent : ${file}`);
  }

  const [frontMeta, backMeta] = await Promise.all([
    sharp(FRONT).metadata(),
    sharp(BACK).metadata(),
  ]);
  for (const [label, meta] of [
    ['recto', frontMeta],
    ['verso', backMeta],
  ]) {
    assert.equal(meta.width, 1075, `${label} largeur PNG`);
    assert.equal(meta.height, 720, `${label} hauteur PNG`);
    assert.equal(meta.density, 300, `${label} résolution d’impression`);
  }
  console.log('ok - recto et verso 1075 × 720 px à 300 dpi');

  const qrCrop = await sharp(BACK)
    .extract({ left: 686, top: 181, width: 300, height: 300 })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const decoded = jsQR(
    new Uint8ClampedArray(qrCrop.data),
    qrCrop.info.width,
    qrCrop.info.height
  );
  assert.ok(decoded, 'QR intégré non décodable');
  assert.equal(decoded.data, EXPECTED_URL, 'destination du QR');
  console.log(`ok - QR du verso lisible : ${decoded.data}`);

  const pdf = fs.readFileSync(PDF);
  const pdfText = pdf.toString('latin1');
  const pages = (pdfText.match(/\/Type\s*\/Page\b/g) || []).length;
  assert.equal(pages, 2, 'le PDF doit contenir recto + verso');
  assert.ok(pdfText.includes('%PDF-'), 'signature PDF');
  console.log('ok - PDF recto-verso valide (2 pages)');
}

main().catch((error) => {
  console.error(`Échec de vérification : ${error.message}`);
  process.exitCode = 1;
});
