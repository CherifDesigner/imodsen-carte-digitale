'use strict';

/**
 * Optimisation des images sources pour la carte de visite IMODSEN.
 *
 * Entrées  : assets/source/logo.png
 *            assets/source/<photo de chaque personne> (data/people/*.json)
 * Sorties  : assets/build/logo-512.png
 *            assets/build/logo-128.png
 *            assets/build/favicon-64.png
 *            assets/build/people/<slug>/photo-800.jpg
 *            assets/build/people/<slug>/photo-vcard-320.jpg
 *            assets/build/people/<slug>/banner-1600.jpg (si banner défini)
 *
 * Règles :
 * - logo : contain dans un carré, sans upscale, sans trim (un logo bord à bord
 *   ne doit pas être rogné), transparence conservée (padding transparent) ;
 * - photo : cover centré, métadonnées supprimées (comportement par défaut de
 *   sharp), JPEG progressif mozjpeg ;
 * - le script est idempotent : il réécrit toujours les mêmes sorties
 *   déterministes à partir des mêmes sources.
 *
 * Usage : node scripts/optimize-images.js
 */

const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const SOURCE_DIR = path.join(PROJECT_ROOT, 'assets', 'source');
const OUTPUT_DIR = path.join(PROJECT_ROOT, 'assets', 'build');
const PEOPLE_DIR = path.join(PROJECT_ROOT, 'data', 'people');

const LOGO_SOURCE = path.join(SOURCE_DIR, 'logo.png');

const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };

/**
 * Vérifie qu'un fichier source existe et est lisible.
 *
 * @param {string} filePath
 * @param {string} label
 */
async function assertSource(filePath, label) {
  try {
    await fs.access(filePath);
  } catch {
    throw new Error(`Source ${label} introuvable ou illisible : ${filePath}`);
  }
}

/**
 * Écrit un PNG carré en « contain », sans upscale ni trim.
 * `ensureAlpha()` garantit un canal alpha pour le padding transparent, même
 * si le logo source est en RGB sans transparence.
 *
 * @param {string} source
 * @param {string} destination
 * @param {number} size
 */
async function writeLogoPng(source, destination, size) {
  await sharp(source)
    .ensureAlpha()
    .resize({
      width: size,
      height: size,
      fit: 'contain',
      background: TRANSPARENT,
      withoutEnlargement: true,
    })
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toFile(destination);
}

/**
 * Écrit un JPEG carré en « cover » centré, sans métadonnées.
 *
 * @param {string} source
 * @param {string} destination
 * @param {number} size
 * @param {number} quality
 */
async function writePhotoJpeg(source, destination, size, quality) {
  await sharp(source)
    .rotate() // applique l'orientation EXIF puis supprime les métadonnées
    .resize(size, size, { fit: 'cover', position: 'centre' })
    .jpeg({
      quality,
      mozjpeg: true,
      chromaSubsampling: '4:2:0',
    })
    .toFile(destination);
}

/**
 * Prépare la photo de bannière panoramique en allégeant l’image source.
 *
 * @param {string} source
 * @param {string} destination
 */
async function writeBannerJpeg(source, destination) {
  await sharp(source)
    .rotate()
    .resize(1600, 700, { fit: 'cover', position: 'centre' })
    .jpeg({
      quality: 84,
      mozjpeg: true,
      chromaSubsampling: '4:2:0',
    })
    .toFile(destination);
}

/**
 * Affiche les caractéristiques finales des fichiers produits.
 *
 * @param {string[]} files
 */
async function printReport(files) {
  console.log('\nImages optimisées :');

  for (const file of files) {
    const [metadata, stat] = await Promise.all([
      sharp(file).metadata(),
      fs.stat(file),
    ]);

    const dimensions =
      metadata.width && metadata.height
        ? `${metadata.width}x${metadata.height}`
        : 'dimensions inconnues';
    const sizeKb = (stat.size / 1024).toFixed(1);

    console.log(
      `  ${path.relative(PROJECT_ROOT, file).replace(/\\/g, '/')}  ` +
        `${dimensions}  ${sizeKb} Ko  (${metadata.format})`
    );
  }
}

async function readPeople() {
  const entries = await fs.readdir(PEOPLE_DIR).catch(() => []);
  const people = [];

  for (const entry of entries.filter((name) => name.endsWith('.json'))) {
    const person = JSON.parse(
      await fs.readFile(path.join(PEOPLE_DIR, entry), 'utf8')
    );
    if (!person.slug) {
      throw new Error(`La fiche ${entry} n'a pas de champ « slug ».`);
    }
    people.push(person);
  }

  return people;
}

/**
 * Optimise le portrait de chaque personne dans un dossier dédié, pour que
 * plusieurs cartes puissent coexister sans partager la même photo.
 *
 * @param {Array<{slug: string, name?: string, photo?: string, banner?: string}>} people
 * @returns {Promise<string[]>}
 */
async function writePeoplePhotos(people) {
  const outputs = [];

  for (const person of people) {
    const photoName = person.photo || 'photo.png';
    const source = path.join(SOURCE_DIR, photoName);
    await assertSource(source, `photo de ${person.name || person.slug} (${photoName})`);

    const directory = path.join(OUTPUT_DIR, 'people', person.slug);
    await fs.mkdir(directory, { recursive: true });

    const photo800 = path.join(directory, 'photo-800.jpg');
    const photo320 = path.join(directory, 'photo-vcard-320.jpg');
    await writePhotoJpeg(source, photo800, 800, 82);
    await writePhotoJpeg(source, photo320, 320, 76);
    outputs.push(photo800, photo320);

    if (person.banner) {
      const bannerSource = path.join(SOURCE_DIR, person.banner);
      await assertSource(bannerSource, `bannière de ${person.name || person.slug} (${person.banner})`);
      const bannerOutput = path.join(directory, 'banner-1600.jpg');
      await writeBannerJpeg(bannerSource, bannerOutput);
      outputs.push(bannerOutput);
    }
  }

  return outputs;
}

async function main() {
  await assertSource(LOGO_SOURCE, 'logo');

  // Dossier entièrement régénéré : évite de conserver les portraits d'une
  // personne retirée ou d'anciens fichiers d'une version précédente.
  await fs.rm(OUTPUT_DIR, { recursive: true, force: true });
  await fs.mkdir(OUTPUT_DIR, { recursive: true });

  const people = await readPeople();
  if (!people.length) {
    throw new Error('Aucune fiche dans data/people/ : impossible d’optimiser les portraits.');
  }

  const outputs = [
    path.join(OUTPUT_DIR, 'logo-512.png'),
    path.join(OUTPUT_DIR, 'logo-128.png'),
    path.join(OUTPUT_DIR, 'favicon-64.png'),
  ];

  console.log('Optimisation des images IMODSEN…');

  // Les logos sont générés depuis la source haute résolution : pas de perte
  // cumulée entre les différentes tailles.
  await writeLogoPng(LOGO_SOURCE, outputs[0], 512);
  await writeLogoPng(LOGO_SOURCE, outputs[1], 128);
  await writeLogoPng(LOGO_SOURCE, outputs[2], 64);

  outputs.push(...(await writePeoplePhotos(people)));

  await printReport(outputs);
  console.log('\nTerminé.');
}

main().catch((error) => {
  console.error(`\nÉchec de l'optimisation : ${error.message}`);
  process.exitCode = 1;
});
