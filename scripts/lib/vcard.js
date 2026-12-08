'use strict';

/**
 * Génération de fiches vCard 3.0 (RFC 2426) — carte de visite IMODSEN.
 *
 * API publique
 * ------------
 *   buildVCard(person, options) -> string
 *     Construit une fiche complète, CRLF stricts, UTF-8, terminée par CRLF.
 *
 *   escapeValue(value) -> string
 *     Échappe une valeur TEXT RFC 2426 : backslash, point-virgule, virgule
 *     et retours à la ligne. Les valeurs nulles/indéfinies deviennent ''.
 *
 *   foldLine(line) -> string
 *     Replie une ligne logique à 75 octets maximum par ligne physique.
 *     Les continuations sont préfixées par CRLF + un espace. Le repli se fait
 *     sur des points de code Unicode : aucun octet UTF-8 n'est coupé.
 *
 * Forme attendue de `person`
 * --------------------------
 *   {
 *     slug: 'khalil-bakhsoun',
 *     name: 'Khalil BAHSOUN',
 *     firstName: 'Khalil',
 *     lastName: 'BAHSOUN',
 *     company: 'IMODSEN',
 *     companyLegal: 'Imagerie Moderne du Sénégal',
 *     title: 'Président-Directeur Général',
 *     titleEn: 'Chief Executive Officer',
 *     phone: '+221772128332',
 *     phoneDisplay: '+221 77 212 83 32',
 *     email: 'directiongenerale.imodsen@gmail.com',
 *     website: 'https://www.imodsen.com/',
 *     address: {                       // objet recommandé
 *       street: 'Rue Léo Frobenius prolongée, Corniche Ouest',
 *       city: 'Dakar',
 *       region: '',
 *       postalCode: '5027',
 *       country: 'Sénégal'
 *     },
 *     // ou à défaut : address: 'Rue ..., Corniche Ouest, Dakar 5027, Sénégal'
 *     maps: 'https://maps.app.goo.gl/sSR3vgZnQzh7dkkU9',
 *     socials: {
 *       facebook: 'https://www.facebook.com/imodsen',
 *       instagram: 'https://www.instagram.com/imodsen_sn/',
 *       linkedin: 'https://www.linkedin.com/company/complexe-m%C3%A9dical-imodsen'
 *     }
 *   }
 *
 * Options
 * -------
 *   {
 *     photoBase64: string | Buffer, // photo JPEG encodée en base64 (ou data URI)
 *     note: string | null,          // null ou '' pour omettre la NOTE
 *     rev: string | Date,           // date ISO 8601, sinon date courante
 *     uid: string                   // force l'UID, sinon SHA-1 stable du slug
 *   }
 *
 * Décisions techniques
 * --------------------
 * - UID stable : SHA-1 hexadécimal de `<slug>@ceo-imodsen.netlify.app`.
 *   Il ne dépend ni de la date, ni de la photo : les mises à jour de la fiche
 *   sont donc reconnues comme le même contact par les carnets d'adresses.
 * - REV : ISO 8601 UTC sans millisecondes (`YYYY-MM-DDTHH:MM:SSZ`).
 * - Repliage : 75 octets pour la première ligne, 74 octets de contenu pour les
 *   suivantes (le préfixe « espace » compte dans la limite de 75).
 * - Aucune dépendance externe : `node:crypto` uniquement.
 */

const crypto = require('node:crypto');

const CRLF = '\r\n';
const MAX_LINE_BYTES = 75;
const UID_DOMAIN = 'ceo-imodsen.netlify.app';
const PRODID = '-//IMODSEN//Carte de visite digitale//FR';

/**
 * Échappe une valeur textuelle selon RFC 2426 §4.
 * L'ordre est important : le backslash doit être traité en premier.
 *
 * @param {*} value
 * @returns {string}
 */
function escapeValue(value) {
  if (value === null || value === undefined) {
    return '';
  }

  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * Replie une ligne logique à 75 octets par ligne physique (CRLF exclu).
 * Itère sur les points de code (`for...of`) afin de ne jamais couper un
 * caractère UTF-8 multi-octets. Les continuations sont préfixées d'un espace.
 *
 * @param {string} line Ligne logique, sans CRLF.
 * @returns {string} Ligne repliée, continuations séparées par CRLF + espace.
 */
function foldLine(line) {
  const text = String(line);

  if (Buffer.byteLength(text, 'utf8') <= MAX_LINE_BYTES) {
    return text;
  }

  const parts = [];
  let current = '';
  let currentBytes = 0;
  // Première ligne : 75 octets. Lignes suivantes : 74 octets de contenu,
  // car l'espace de continuation fait partie de la limite de 75 octets.
  let limit = MAX_LINE_BYTES;

  for (const character of text) {
    const characterBytes = Buffer.byteLength(character, 'utf8');

    if (currentBytes + characterBytes > limit) {
      parts.push(current);
      current = '';
      currentBytes = 0;
      limit = MAX_LINE_BYTES - 1;
    }

    current += character;
    currentBytes += characterBytes;
  }

  if (current !== '') {
    parts.push(current);
  }

  return parts.join(`${CRLF} `);
}

/**
 * Premier champ non vide, converti en chaîne nettoyée.
 *
 * @param {...*} values
 * @returns {string}
 */
function firstNonEmpty(...values) {
  for (const value of values) {
    if (value === null || value === undefined) {
      continue;
    }
    const text = String(value).trim();
    if (text !== '') {
      return text;
    }
  }
  return '';
}

/**
 * Nettoie une URI : pas de retours à la ligne, pas d'espaces de bord.
 * Une URI n'est pas une valeur TEXT : on ne doit pas échapper ses virgules
 * ni ses points-virgules (ils peuvent être significatifs dans l'URL).
 *
 * @param {*} value
 * @returns {string}
 */
function cleanUri(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/[\r\n\t]/g, '')
    .trim();
}

/**
 * Valide et normalise une photo base64.
 * Accepte un Buffer, une chaîne base64 ou un data URI.
 *
 * @param {string|Buffer|undefined|null} value
 * @returns {string} base64 sans espaces, ou '' si absent.
 */
function normalizePhoto(value) {
  if (value === null || value === undefined || value === '') {
    return '';
  }

  let base64;

  if (Buffer.isBuffer(value)) {
    base64 = value.toString('base64');
  } else {
    base64 = String(value).trim();

    const commaIndex = base64.indexOf(',');
    if (/^data:/i.test(base64) && commaIndex !== -1) {
      base64 = base64.slice(commaIndex + 1);
    }

    base64 = base64.replace(/\s+/g, '');
  }

  if (base64 === '') {
    return '';
  }

  if (base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    throw new TypeError(
      'buildVCard: photoBase64 doit être une chaîne base64 valide (ou un Buffer).'
    );
  }

  return base64;
}

/**
 * Résout la société, que le build fournisse une chaîne (`company`,
 * `companyLegal`) ou l'objet réel de data/people (`{ name, legalName }`).
 *
 * @param {object} person
 * @returns {{name: string, legal: string}}
 */
function resolveCompany(person) {
  if (
    person.company &&
    typeof person.company === 'object' &&
    !Array.isArray(person.company)
  ) {
    return {
      name: firstNonEmpty(
        person.company.name,
        person.company.shortName,
        person.company.displayName,
        person.company.legalName
      ),
      legal: firstNonEmpty(
        person.company.legalName,
        person.company.legal,
        person.companyLegal
      ),
    };
  }

  return {
    name: firstNonEmpty(person.company, person.companyLegal),
    legal: firstNonEmpty(person.companyLegal),
  };
}

/**
 * Résout les intitulés de poste.
 * Formes acceptées : `title` / `titleEn` à plat, ou l'objet réel
 * `{ title: { fr, en }, titleShort: { fr, en } }`.
 *
 * @param {object} person
 * @returns {{fr: string, en: string, shortFr: string, shortEn: string}}
 */
function resolveTitles(person) {
  let fr = '';
  let en = '';

  if (
    person.title &&
    typeof person.title === 'object' &&
    !Array.isArray(person.title)
  ) {
    fr = firstNonEmpty(person.title.fr, person.title.FR);
    en = firstNonEmpty(person.title.en, person.title.EN);
  } else {
    fr = firstNonEmpty(person.title);
  }

  en = firstNonEmpty(en, person.titleEn);
  if (fr === '') {
    fr = en;
  }
  if (en === '') {
    en = fr;
  }

  let shortFr = '';
  let shortEn = '';

  if (
    person.titleShort &&
    typeof person.titleShort === 'object' &&
    !Array.isArray(person.titleShort)
  ) {
    shortFr = firstNonEmpty(person.titleShort.fr, person.titleShort.FR);
    shortEn = firstNonEmpty(person.titleShort.en, person.titleShort.EN);
  } else {
    shortFr = firstNonEmpty(person.titleShortFr, person.titleShort);
    shortEn = firstNonEmpty(person.titleEnShort, person.titleShort);
  }

  return {
    fr,
    en,
    shortFr: shortFr || fr,
    shortEn: shortEn || en,
  };
}

/**
 * Parse « à peu près » une adresse postale en une ligne.
 * Utilisé uniquement en secours quand `person.address` est une chaîne.
 * Format supposé : rue[, complément...], ville [code postal], pays.
 *
 * @param {string} raw
 * @returns {{street: string, city: string, region: string, postalCode: string, country: string}}
 */
function parseAddressString(raw) {
  const parts = String(raw)
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length < 3) {
    return {
      street: parts.join(', '),
      city: '',
      region: '',
      postalCode: '',
      country: '',
    };
  }

  const country = parts.pop();
  const cityPostal = parts.pop();
  const street = parts.join(', ');

  // « Dakar 5027 » -> ville « Dakar », code postal « 5027 ».
  const match = cityPostal.match(/^(.*?)\s+([0-9][0-9A-Za-z-]{2,9})$/);

  return {
    street,
    city: match ? match[1].trim() : cityPostal,
    region: '',
    postalCode: match ? match[2].trim() : '',
    country,
  };
}

/**
 * Résout l'adresse depuis un objet structuré, des champs à plat ou une chaîne.
 * L'objet `person.address` est la forme recommandée.
 *
 * @param {object} person
 * @returns {{street: string, city: string, region: string, postalCode: string, country: string}}
 */
function resolveAddress(person) {
  const source = person.address;

  if (source && typeof source === 'object' && !Array.isArray(source)) {
    const structured = {
      street: firstNonEmpty(
        source.street,
        source.streetAddress,
        source.addressLine1,
        source.line1
      ),
      city: firstNonEmpty(source.city, source.locality, source.town),
      region: firstNonEmpty(source.region, source.state, source.province),
      postalCode: firstNonEmpty(
        source.postalCode,
        source.postal_code,
        source.zip,
        source.codePostal
      ),
      country: firstNonEmpty(source.country, source.countryName),
    };

    const fullAddress = firstNonEmpty(source.full, source.fullAddress);

    if (
      fullAddress &&
      (!structured.street || !structured.city || !structured.country)
    ) {
      const parsed = parseAddressString(fullAddress);
      return {
        street: structured.street || parsed.street,
        city: structured.city || parsed.city,
        region: structured.region || parsed.region,
        postalCode: structured.postalCode || parsed.postalCode,
        country: structured.country || parsed.country,
      };
    }

    return structured;
  }

  const explicit = {
    street: firstNonEmpty(
      person.addressStreet,
      person.street,
      person.addressLine1
    ),
    city: firstNonEmpty(person.addressCity, person.city),
    region: firstNonEmpty(person.addressRegion, person.region),
    postalCode: firstNonEmpty(
      person.addressPostalCode,
      person.postalCode,
      person.codePostal
    ),
    country: firstNonEmpty(person.addressCountry, person.country),
  };

  const rawAddress = firstNonEmpty(
    typeof source === 'string' ? source : '',
    person.addressFull,
    person.fullAddress
  );

  // Si seuls des champs partiels sont fournis, on les garde et on complète
  // éventuellement avec l'adresse complète.
  if (rawAddress && (!explicit.street || !explicit.city || !explicit.country)) {
    const parsed = parseAddressString(rawAddress);
    return {
      street: explicit.street || parsed.street,
      city: explicit.city || parsed.city,
      region: explicit.region || parsed.region,
      postalCode: explicit.postalCode || parsed.postalCode,
      country: explicit.country || parsed.country,
    };
  }

  return explicit;
}

/**
 * Résout le téléphone, y compris si le build fournit un objet
 * `{ e164, display }` au lieu de deux champs à plat.
 *
 * @param {object} person
 * @returns {string}
 */
function resolvePhone(person) {
  if (
    person.phone &&
    typeof person.phone === 'object' &&
    !Array.isArray(person.phone)
  ) {
    return firstNonEmpty(
      person.phoneDisplay,
      person.phone.display,
      person.phone.formatted,
      person.phone.e164,
      person.phone.number
    );
  }

  return firstNonEmpty(
    person.phoneDisplay,
    person.phone,
    person.tel,
    person.phoneE164
  );
}

/**
 * Note bilingue courte par défaut.
 *
 * @param {object} person
 * @returns {string}
 */
function defaultNote(person) {
  const company = resolveCompany(person).name;
  const titles = resolveTitles(person);
  const titleEn = titles.shortEn || titles.en;
  const titleFr = titles.shortFr || titles.fr;

  const withCompany = (title) =>
    company && !title.toLocaleLowerCase().endsWith(company.toLocaleLowerCase())
      ? `${title} — ${company}`
      : title;
  const parts = [];

  if (titleEn) {
    parts.push(withCompany(titleEn));
  }
  if (titleFr && titleFr !== titleEn) {
    parts.push(withCompany(titleFr));
  }

  return parts.join(' / ');
}

/**
 * Résout la note depuis une chaîne ou l'objet bilingue `{ fr, en }`.
 * Si aucune note n'est fournie, utilise la note courte par défaut.
 *
 * @param {object} person
 * @returns {string|null}
 */
function resolveNote(person) {
  if (typeof person.note === 'string') {
    return person.note;
  }

  if (
    person.note &&
    typeof person.note === 'object' &&
    !Array.isArray(person.note)
  ) {
    const fr = firstNonEmpty(person.note.fr, person.note.FR);
    const en = firstNonEmpty(person.note.en, person.note.EN);

    if (fr !== '' && en !== '') {
      return `${fr} / ${en}`;
    }
    return fr || en || null;
  }

  return defaultNote(person) || null;
}

/**
 * Normalise REV en date ISO 8601 UTC sans millisecondes.
 *
 * @param {string|Date|undefined} rev
 * @returns {string}
 */
function normalizeRevision(rev) {
  if (rev === null || rev === undefined || rev === '') {
    return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  }

  if (rev instanceof Date) {
    if (Number.isNaN(rev.getTime())) {
      throw new TypeError('buildVCard: options.rev est une Date invalide.');
    }
    return rev.toISOString().replace(/\.\d{3}Z$/, 'Z');
  }

  const text = String(rev).trim().replace(/[\r\n]/g, '');

  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(text)) {
    throw new TypeError(
      'buildVCard: options.rev doit être une date ISO 8601 UTC, ' +
        'par exemple 2026-01-01T12:00:00Z.'
    );
  }

  return text.replace(/\.\d+Z$/, 'Z');
}

/**
 * Construit l'UID stable de la fiche.
 *
 * @param {string} slug
 * @param {string|undefined} override
 * @returns {string}
 */
function buildUid(slug, override) {
  if (override !== null && override !== undefined && String(override).trim() !== '') {
    const uid = String(override).replace(/[\r\n]/g, '').trim();
    if (uid === '') {
      throw new TypeError('buildVCard: options.uid ne peut pas être vide.');
    }
    return uid;
  }

  return crypto
    .createHash('sha1')
    .update(`${slug}@${UID_DOMAIN}`, 'utf8')
    .digest('hex');
}

/**
 * Construit la fiche vCard 3.0.
 *
 * @param {object} person Voir la forme attendue en tête de fichier.
 * @param {object} [options]
 * @param {string|Buffer} [options.photoBase64]
 * @param {string|null} [options.note]
 * @param {string|Date} [options.rev]
 * @param {string} [options.uid]
 * @returns {string} Fiche vCard, CRLF, terminée par un CRLF.
 */
function buildVCard(person, options = {}) {
  if (!person || typeof person !== 'object' || Array.isArray(person)) {
    throw new TypeError('buildVCard: person doit être un objet.');
  }
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('buildVCard: options doit être un objet.');
  }

  const firstName = firstNonEmpty(person.firstName);
  const lastName = firstNonEmpty(person.lastName);
  const slug = firstNonEmpty(person.slug);

  if (firstName === '' || lastName === '') {
    throw new TypeError('buildVCard: person.firstName et person.lastName sont requis.');
  }
  if (slug === '') {
    throw new TypeError('buildVCard: person.slug est requis pour générer un UID stable.');
  }

  const company = resolveCompany(person).name;
  const titles = resolveTitles(person);
  const title = titles.fr || titles.en;
  const fullName = firstNonEmpty(
    person.name,
    `${firstName} ${lastName}`.trim()
  );
  const phone = resolvePhone(person);
  const email = firstNonEmpty(person.email);
  const website = firstNonEmpty(person.website, person.url);
  const maps = firstNonEmpty(person.maps, person.map, person.mapsUrl);
  const address = resolveAddress(person);
  const hasAddress = [
    address.street,
    address.city,
    address.region,
    address.postalCode,
    address.country,
  ].some((part) => part !== '');

  const uid = buildUid(slug, options.uid);
  const revision = normalizeRevision(options.rev);

  const logicalLines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `PRODID:${PRODID}`,
    `UID:${escapeValue(uid)}`,
    `REV:${revision}`,
    `N:${escapeValue(lastName)};${escapeValue(firstName)};;;`,
    `FN:${escapeValue(fullName)}`,
  ];

  if (company !== '') {
    logicalLines.push(`ORG:${escapeValue(company)}`);
  }
  if (title !== '') {
    logicalLines.push(`TITLE:${escapeValue(title)}`);
  }
  if (phone !== '') {
    logicalLines.push(`TEL;TYPE=CELL,VOICE:${escapeValue(phone)}`);
  }
  if (email !== '') {
    logicalLines.push(`EMAIL;TYPE=INTERNET,WORK:${escapeValue(email)}`);
  }
  if (website !== '') {
    logicalLines.push(`URL:${cleanUri(website)}`);
  }
  if (maps !== '') {
    // URL secondaire non standard pour ouvrir l'itinéraire depuis certains
    // carnets d'adresses ; les clients l'ignorent s'ils ne la comprennent pas.
    logicalLines.push(`URL;TYPE=MAP:${cleanUri(maps)}`);
  }
  if (hasAddress) {
    // ADR : boîte postale ; complément ; rue ; ville ; région ; code postal ; pays.
    const components = [
      '',
      '',
      address.street,
      address.city,
      address.region,
      address.postalCode,
      address.country,
    ].map((component) => escapeValue(component));
    logicalLines.push(`ADR;TYPE=WORK:${components.join(';')}`);
  }

  const socials =
    person.socials && typeof person.socials === 'object' ? person.socials : {};

  for (const network of ['facebook', 'instagram', 'linkedin']) {
    const socialUrl = firstNonEmpty(socials[network], person[network]);
    if (socialUrl !== '') {
      logicalLines.push(
        `X-SOCIALPROFILE;TYPE=${network}:${cleanUri(socialUrl)}`
      );
    }
  }

  const note =
    options.note !== undefined ? options.note : resolveNote(person);

  if (note !== null && note !== undefined) {
    const escapedNote = escapeValue(note);
    if (escapedNote !== '') {
      logicalLines.push(`NOTE:${escapedNote}`);
    }
  }

  const photoSource =
    options.photoBase64 !== undefined
      ? options.photoBase64
      : person.photoBase64;
  const photo = normalizePhoto(photoSource);

  if (photo !== '') {
    logicalLines.push(`PHOTO;ENCODING=b;TYPE=JPEG:${photo}`);
  }

  logicalLines.push('END:VCARD');

  return `${logicalLines.map(foldLine).join(CRLF)}${CRLF}`;
}

module.exports = {
  buildVCard,
  escapeValue,
  foldLine,
};
