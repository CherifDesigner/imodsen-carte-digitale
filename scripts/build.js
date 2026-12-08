/**
 * Générateur du site statique de la carte de visite numérique.
 *
 * Sources :
 *   data/site.json                  réglages globaux + traductions d'interface
 *   data/people/<slug>.json         contenu d'une personne
 *   src/page.html                   gabarit avec jetons {{JETON}}
 *   src/styles.css, src/app.js      front-end
 *   assets/build/*                  images optimisées (voir optimize-images.js)
 *
 * Sortie : dist/ prêt à être déposé sur Netlify.
 *
 * Usage : node scripts/build.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const DATA = path.join(ROOT, 'data');
const PEOPLE = path.join(DATA, 'people');
const BUILD_ASSETS = path.join(ROOT, 'assets', 'build');
const DIST = path.join(ROOT, 'dist');
const DEPLOY = path.join(ROOT, 'deploy');
const TODAY = new Date().toISOString().slice(0, 10);

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const readText = (file) => fs.readFileSync(file, 'utf8');

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Échappement sûr pour du JSON injecté dans une balise <script>. */
function escapeJsonForScript(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function assertFile(file, label) {
  if (!fs.existsSync(file)) {
    throw new Error(`${label} introuvable : ${file}\nLance d'abord « npm run build » (ou « node scripts/optimize-images.js »).`);
  }
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function copyIfExists(from, to, label) {
  if (!fs.existsSync(from)) {
    console.warn(`  ⚠ ${label} absent : ${from}`);
    return false;
  }
  fs.copyFileSync(from, to);
  return true;
}

function absolutize(baseUrl, relative) {
  return `${baseUrl.replace(/\/+$/, '')}/${String(relative).replace(/^\/+/, '')}`;
}

/**
 * Applique les couleurs de data/site.json aux variables CSS du gabarit.
 * Les clés absentes conservent leur valeur d'origine.
 */
function applyTheme(css, theme = {}) {
  const map = {
    navy: 'navy',
    navyDeep: 'navy-deep',
    blue: 'blue',
    accent: 'cyan',
    accentSoft: 'cyan-soft',
    bg: 'page',
    card: 'card',
    text: 'ink',
    muted: 'muted',
    line: 'line',
    surface: 'surface',
    surfaceStrong: 'surface-strong',
    focus: 'focus'
  };

  let output = css;
  for (const [key, variable] of Object.entries(map)) {
    const value = theme[key];
    if (!value || !/^#[0-9a-f]{3,8}$/i.test(value)) continue;
    output = output.replace(
      new RegExp(`(--${variable}:\\s*)[^;]+;`),
      `$1${value};`
    );
  }
  return output;
}

function buildI18n(site, person) {
  const output = {};
  for (const lang of person.languages || ['fr', 'en']) {
    const ui = site.ui[lang] || {};
    output[lang] = {
      ...ui,
      htmlTitle: site.seo[lang].title,
      metaDescription: site.seo[lang].description,
      name: person.name,
      title: person.title[lang],
      titleShort: person.titleShort ? person.titleShort[lang] : person.title[lang],
      company: person.company.name,
      companyLegal: person.company.legalName,
      tagline: person.tagline[lang],
      address: person.address.short[lang],
      websiteDisplay: person.websiteDisplay,
      photoAlt: ui.photoAlt || person.name,
      logoAlt: ui.logoAlt || person.company.name
    };
  }
  return output;
}

function buildJsonLd(site, person, canonical, ogImage) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    '@id': `${canonical}#person`,
    name: person.name,
    givenName: person.firstName,
    familyName: person.lastName,
    jobTitle: person.title.fr,
    image: ogImage,
    url: canonical,
    telephone: person.phone.e164,
    email: person.email,
    worksFor: {
      '@type': 'Organization',
      name: person.company.name,
      legalName: person.company.legalName,
      url: person.website
    },
    address: {
      '@type': 'PostalAddress',
      streetAddress: person.address.full,
      addressLocality: 'Dakar',
      addressCountry: 'SN'
    },
    sameAs: [
      person.website,
      person.socials.facebook,
      person.socials.instagram,
      person.socials.linkedin
    ].filter(Boolean),
    mainEntityOfPage: canonical
  };
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Image de partage 1200×630 : bandeau navy, plaque logo, nom et fonction. */
async function makeOgImage(logoPath, outFile, person, lang = 'fr') {
  const logo = await sharp(logoPath)
    .resize(160, 160, {
      fit: 'contain',
      background: { r: 255, g: 255, b: 255, alpha: 1 }
    })
    .png()
    .toBuffer();

  const name = escapeXml(person.name);
  const title = escapeXml(person.title[lang] || person.title.fr);
  const company = escapeXml(`${person.company.name} — ${person.tagline[lang] || person.tagline.fr}`);
  const place = escapeXml(person.address.short[lang] || person.address.short.fr);
  const site = escapeXml(person.websiteDisplay);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0A2540"/>
      <stop offset="1" stop-color="#071B33"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.82" cy="0.16" r="0.72">
      <stop offset="0" stop-color="#0094BC" stop-opacity="0.42"/>
      <stop offset="1" stop-color="#0094BC" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <rect x="90" y="204" width="222" height="222" rx="34" fill="#FFFFFF"/>
  <text x="360" y="264" font-family="Segoe UI, Arial, sans-serif" font-size="58" font-weight="700" fill="#FFFFFF">${name}</text>
  <text x="360" y="322" font-family="Segoe UI, Arial, sans-serif" font-size="30" font-weight="600" fill="#74C5D7">${title}</text>
  <text x="360" y="374" font-family="Segoe UI, Arial, sans-serif" font-size="28" fill="#D7E3EF">${company}</text>
  <rect x="360" y="410" width="132" height="5" rx="2.5" fill="#0094BC"/>
  <text x="360" y="486" font-family="Segoe UI, Arial, sans-serif" font-size="25" fill="#9FB3C8">${place}</text>
  <text x="360" y="526" font-family="Segoe UI, Arial, sans-serif" font-size="25" font-weight="600" fill="#FFFFFF">${site}</text>
</svg>`;

  await sharp(Buffer.from(svg))
    .composite([{ input: logo, left: 121, top: 235 }])
    .jpeg({ quality: 91, mozjpeg: true })
    .toFile(outFile);
}

function renderPage(template, tokens) {
  const html = template.replace(/\{\{([A-Z0-9_]+)\}\}/g, (match, key) => {
    if (Object.prototype.hasOwnProperty.call(tokens, key)) return tokens[key];
    return match;
  });

  const leftovers = [...html.matchAll(/\{\{([A-Z0-9_]+)\}\}/g)].map((m) => m[1]);
  if (leftovers.length) {
    throw new Error(`Jetons non remplacés dans le gabarit : ${[...new Set(leftovers)].join(', ')}`);
  }
  return html;
}

function makeRootRedirect(site, person) {
  const target = `/${person.slug}/`;
  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <meta http-equiv="refresh" content="0; url=${target}">
  <title>${escapeHtml(person.name)} — ${escapeHtml(person.company.name)}</title>
  <link rel="canonical" href="${escapeHtml(absolutize(site.baseUrl, person.slug + '/'))}">
  <script>location.replace(${JSON.stringify(target)});</script>
</head>
<body style="margin:0;background:#0A2540;color:#fff;font-family:'Segoe UI',Arial,sans-serif;display:grid;min-height:100vh;place-items:center">
  <p>Redirection vers la carte de visite… <a href="${target}" style="color:#74C5D7">Continuer</a></p>
</body>
</html>
`;
}

function make404(site, person) {
  const target = `/${person.slug}/`;
  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>Page introuvable — ${escapeHtml(person.company.name)}</title>
  <style>
    :root{color-scheme:light}
    body{margin:0;min-height:100vh;display:grid;place-items:center;background:#EDF1F6;color:#16283D;font-family:'Segoe UI',Arial,sans-serif;padding:24px}
    main{background:#fff;max-width:420px;padding:40px 32px;border-radius:24px;box-shadow:0 24px 60px rgba(10,37,64,.12);text-align:center}
    h1{font-size:22px;margin:0 0 8px}
    p{color:#516173;line-height:1.6;margin:0 0 24px}
    a{display:inline-block;background:#0A2540;color:#fff;text-decoration:none;padding:14px 22px;border-radius:12px;font-weight:600}
  </style>
</head>
<body>
  <main>
    <h1>Page introuvable</h1>
    <p>Cette adresse ne correspond à aucune carte de visite.</p>
    <a href="${target}">Voir la carte de ${escapeHtml(person.firstName)}</a>
  </main>
</body>
</html>
`;
}

async function buildCard(site, person, template, css, js) {
  const canonical = absolutize(site.baseUrl, `${person.slug}/`);
  const outDir = path.join(DIST, person.slug);
  const assetsDir = path.join(outDir, 'assets');
  ensureDir(assetsDir);

  // --- images -------------------------------------------------------------
  const logoSource = path.join(BUILD_ASSETS, 'logo-512.png');
  const photoSource = path.join(BUILD_ASSETS, 'people', person.slug, 'photo-800.jpg');
  const faviconSource = path.join(BUILD_ASSETS, 'favicon-64.png');
  assertFile(logoSource, 'Logo optimisé');
  assertFile(photoSource, `Photo optimisée de ${person.name}`);
  const bannerSource = path.join(BUILD_ASSETS, 'people', person.slug, 'banner-1600.jpg');

  copyIfExists(logoSource, path.join(assetsDir, 'logo-512.png'), 'Logo');
  // Nom versionné pour éviter que les navigateurs/CDN servent une ancienne
  // photo après un remplacement du portrait.
  copyIfExists(photoSource, path.join(assetsDir, 'photo-800-v2.jpg'), 'Photo');
  copyIfExists(faviconSource, path.join(assetsDir, 'favicon.png'), 'Favicon');
  let bannerImage = '';
  if (person.banner) {
    assertFile(bannerSource, `Bannière optimisée de ${person.name}`);
    copyIfExists(bannerSource, path.join(assetsDir, 'banner-1600.jpg'), 'Bannière');
    bannerImage = '<img class="banner__image" src="assets/banner-1600.jpg" alt="" aria-hidden="true" width="1600" height="700" fetchpriority="high">';
  }
  await makeOgImage(
    logoSource,
    path.join(assetsDir, 'og-image.jpg'),
    person,
    person.defaultLang || 'fr'
  );

  // --- fiche contact ------------------------------------------------------
  let photoBase64 = null;
  const vcardPhoto = path.join(BUILD_ASSETS, 'people', person.slug, 'photo-vcard-320.jpg');
  if (fs.existsSync(vcardPhoto)) {
    photoBase64 = fs.readFileSync(vcardPhoto).toString('base64');
  } else {
    console.warn(`  ⚠ ${path.basename(vcardPhoto)} absent : la fiche contact sera sans photo`);
  }

  const { buildVCard } = require('./lib/vcard');
  const vcard = buildVCard(person, {
    photoBase64,
    note: person.note ? `${person.note.fr} / ${person.note.en}` : undefined
  });
  fs.writeFileSync(path.join(outDir, 'contact.vcf'), vcard, 'utf8');

  // --- i18n + JSON-LD -----------------------------------------------------
  const i18n = buildI18n(site, person);
  const ogImage = `${canonical}assets/og-image.jpg`;
  const jsonLd = buildJsonLd(site, person, canonical, ogImage);
  const seo = site.seo[person.defaultLang || 'fr'];
  const ogAlt = `${person.name} — ${person.title[person.defaultLang || 'fr']}, ${person.company.name}`;

  const tokens = {
    META_TITLE: escapeHtml(seo.title),
    META_DESCRIPTION: escapeHtml(seo.description),
    CANONICAL: escapeHtml(canonical),
    OG_IMAGE: escapeHtml(ogImage),
    OG_IMAGE_ALT: escapeHtml(ogAlt),
    JSON_LD: escapeJsonForScript(jsonLd),
    LANG: escapeHtml(person.defaultLang || 'fr'),
    NAME: escapeHtml(person.name),
    FIRST_NAME: escapeHtml(person.firstName),
    LAST_NAME: escapeHtml(person.lastName),
    TITLE: escapeHtml(person.title[person.defaultLang || 'fr']),
    COMPANY: escapeHtml(person.company.name),
    TAGLINE: escapeHtml(person.tagline[person.defaultLang || 'fr']),
    PHONE_DISPLAY: escapeHtml(person.phone.display),
    PHONE_E164: escapeHtml(person.phone.e164),
    EMAIL: escapeHtml(person.email),
    WEBSITE: escapeHtml(person.website),
    WEBSITE_DISPLAY: escapeHtml(person.websiteDisplay),
    ADDRESS: escapeHtml(person.address.short[person.defaultLang || 'fr']),
    MAPS_URL: escapeHtml(person.mapsUrl),
    FACEBOOK: escapeHtml(person.socials.facebook),
    INSTAGRAM: escapeHtml(person.socials.instagram),
    LINKEDIN: escapeHtml(person.socials.linkedin),
    PHOTO_URL: 'assets/photo-800-v2.jpg',
    LOGO_URL: 'assets/logo-512.png',
    FAVICON_URL: 'assets/favicon.png',
    BANNER_IMAGE: bannerImage,
    VCF_URL: 'contact.vcf?v=2',
    VCF_FILENAME: escapeHtml(person.vcfFilename),
    YEAR: String(new Date().getFullYear()),
    I18N_JSON: escapeJsonForScript(i18n)
  };

  const html = renderPage(template, tokens);
  fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8');

  // --- assets front -------------------------------------------------------
  // Le gabarit référence styles.css et app.js en relatif depuis index.html.
  fs.writeFileSync(path.join(outDir, 'styles.css'), css, 'utf8');
  fs.writeFileSync(path.join(outDir, 'app.js'), js, 'utf8');

  // --- QR code ------------------------------------------------------------
  try {
    const { generateQr } = require('./lib/qr');
    const qrDir = path.join(DIST, 'qr');
    ensureDir(qrDir);
    const qrFiles = await generateQr(canonical, qrDir, person.slug);
    console.log(`  QR : ${(qrFiles || []).map((f) => path.relative(ROOT, f)).join(', ')}`);
  } catch (error) {
    console.warn(`  ⚠ QR non généré : ${error.message}`);
  }

  return { canonical, outDir };
}

async function main() {
  console.log('Construction de la carte de visite numérique…');

  assertFile(path.join(SRC, 'page.html'), 'Gabarit');
  assertFile(path.join(SRC, 'styles.css'), 'CSS');
  assertFile(path.join(SRC, 'app.js'), 'JS');
  assertFile(path.join(DATA, 'site.json'), 'data/site.json');

  const site = readJson(path.join(DATA, 'site.json'));
  const template = readText(path.join(SRC, 'page.html'));
  const css = applyTheme(readText(path.join(SRC, 'styles.css')), site.theme);
  const js = readText(path.join(SRC, 'app.js'));

  const files = fs.readdirSync(PEOPLE).filter((f) => f.endsWith('.json'));
  if (!files.length) throw new Error('Aucune fiche dans data/people/');

  const people = files.map((f) => readJson(path.join(PEOPLE, f)));
  const defaultPerson = people.find((p) => p.slug === site.defaultSlug) || people[0];

  fs.rmSync(DIST, { recursive: true, force: true });
  ensureDir(DIST);

  const built = [];
  for (const person of people) {
    console.log(`\n→ ${person.name} (/${person.slug}/)`);
    const result = await buildCard(site, person, template, css, js);
    built.push({ person, ...result });
    console.log(`  Page : ${path.relative(ROOT, result.outDir)}\\index.html`);
  }

  // --- racine, 404, SEO ---------------------------------------------------
  fs.writeFileSync(path.join(DIST, 'index.html'), makeRootRedirect(site, defaultPerson), 'utf8');
  fs.writeFileSync(path.join(DIST, '404.html'), make404(site, defaultPerson), 'utf8');

  fs.writeFileSync(
    path.join(DIST, 'robots.txt'),
    `User-agent: *\nAllow: /\n\nSitemap: ${absolutize(site.baseUrl, 'sitemap.xml')}\n`,
    'utf8'
  );

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${built
  .map(
    ({ canonical }) => `  <url>
    <loc>${escapeHtml(canonical)}</loc>
    <lastmod>${TODAY}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>`
  )
  .join('\n')}
</urlset>
`;
  fs.writeFileSync(path.join(DIST, 'sitemap.xml'), sitemap, 'utf8');

  // --- fichiers Netlify ---------------------------------------------------
  // Les règles du modèle citent la fiche par défaut : on les réécrit pour que
  // la racine et les en-têtes suivent defaultSlug si le template est réutilisé.
  for (const file of ['_headers', '_redirects']) {
    const source = path.join(DEPLOY, file);
    if (!fs.existsSync(source)) {
      console.warn(`  ⚠ deploy/${file} absent`);
      continue;
    }
    const content = readText(source)
      .split('khalil-bakhsoun')
      .join(defaultPerson.slug);
    fs.writeFileSync(path.join(DIST, file), content, 'utf8');
  }

  // --- résumé -------------------------------------------------------------
  const total = fs
    .readdirSync(DIST, { recursive: true })
    .map((f) => path.join(DIST, f))
    .filter((f) => fs.statSync(f).isFile())
    .reduce((sum, f) => sum + fs.statSync(f).size, 0);

  console.log(`\nTerminé : ${built.length} carte(s), ${(total / 1024).toFixed(0)} Ko dans dist/`);
  console.log(`URL principale : ${absolutize(site.baseUrl, defaultPerson.slug + '/')}`);
  console.log('Dépose le dossier dist/ sur Netlify (drag & drop).');
}

main().catch((error) => {
  console.error(`\nÉchec du build : ${error.message}`);
  process.exitCode = 1;
});
