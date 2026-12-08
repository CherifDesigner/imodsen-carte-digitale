'use strict';

/**
 * Tests de la fiche vCard IMODSEN.
 * Exécution : node tests/contact.test.js
 *
 * Aucun framework : `node:assert/strict` et un mini-runner. En cas d'échec,
 * le code de sortie est non nul.
 */

const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const {
  buildVCard,
  escapeValue,
  foldLine,
} = require('../scripts/lib/vcard');
const actualPerson = require('../data/people/khalil-bakhsoun.json');

const CRLF = '\r\n';
const FIXED_REV = '2026-01-02T03:04:05Z';
const PHOTO_BASE64 = Buffer.alloc(400, 0xab).toString('base64'); // 536 caractères

const person = {
  slug: 'khalil-bakhsoun',
  name: 'Khalil BAHSOUN',
  firstName: 'Khalil',
  lastName: 'BAHSOUN',
  company: 'IMODSEN',
  companyLegal: 'Imagerie Moderne du Sénégal',
  title: 'PDG IMODSEN',
  titleEn: 'CEO IMODSEN',
  phone: '+221772128332',
  phoneDisplay: '+221 77 212 83 32',
  email: 'directiongenerale.imodsen@gmail.com',
  website: 'https://www.imodsen.com/',
  address: {
    street: 'Rue Léo Frobenius prolongée, Corniche Ouest',
    city: 'Dakar',
    region: '',
    postalCode: '5027',
    country: 'Sénégal',
  },
  maps: 'https://maps.app.goo.gl/sSR3vgZnQzh7dkkU9',
  socials: {
    facebook: 'https://www.facebook.com/imodsen',
    instagram: 'https://www.instagram.com/imodsen_sn/',
    linkedin:
      'https://www.linkedin.com/company/complexe-m%C3%A9dical-imodsen',
  },
};

let passed = 0;
let failed = 0;

/**
 * Mini-runner synchrone.
 *
 * @param {string} name
 * @param {Function} fn
 */
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`ok - ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`not ok - ${name}`);
    console.error(
      String(error && error.stack ? error.stack : error)
        .split('\n')
        .map((line) => `  ${line}`)
        .join('\n')
    );
  }
}

/**
 * Lignes physiques (CRLF exclu), sans la ligne vide finale.
 *
 * @param {string} vcard
 * @returns {string[]}
 */
function physicalLines(vcard) {
  const lines = vcard.split(CRLF);
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
}

/**
 * Déplie la fiche puis renvoie ses lignes logiques.
 *
 * @param {string} vcard
 * @returns {string[]}
 */
function logicalLines(vcard) {
  return vcard
    .replace(/\r\n[ \t]/g, '')
    .split(CRLF)
    .filter((line) => line !== '');
}

/**
 * Extrait l'UID d'une fiche.
 *
 * @param {string} vcard
 * @returns {string}
 */
function uidOf(vcard) {
  const line = logicalLines(vcard).find((entry) => entry.startsWith('UID:'));
  assert.ok(line, 'UID absent');
  return line.slice('UID:'.length);
}

test('structure vCard 3.0 et CRLF stricts', () => {
  const vcard = buildVCard(person, { rev: FIXED_REV });

  assert.ok(vcard.startsWith(`BEGIN:VCARD${CRLF}`), 'BEGIN:VCARD en tête');
  assert.ok(vcard.endsWith(`END:VCARD${CRLF}`), 'END:VCARD + CRLF en fin');
  assert.ok(!vcard.endsWith(`${CRLF}${CRLF}`), 'une seule fin de fiche');
  assert.equal(/(?<!\r)\n/.test(vcard), false, 'aucun LF isolé');
  assert.equal(/\r(?!\n)/.test(vcard), false, 'aucun CR isolé');

  const lines = logicalLines(vcard);
  assert.equal(lines[0], 'BEGIN:VCARD');
  assert.equal(lines[1], 'VERSION:3.0');
  assert.ok(lines.some((line) => line.startsWith('PRODID:')));
  assert.ok(lines.some((line) => line.startsWith('REV:')));
  assert.equal(lines[lines.length - 1], 'END:VCARD');
});

test('aucune ligne physique ne dépasse 75 octets', () => {
  const vcard = buildVCard(person, {
    rev: FIXED_REV,
    photoBase64: PHOTO_BASE64,
  });

  const lines = physicalLines(vcard);
  assert.ok(lines.length > 10, 'fiche non vide');

  for (const line of lines) {
    const bytes = Buffer.byteLength(line, 'utf8');
    assert.ok(
      bytes <= 75,
      `ligne de ${bytes} octets (> 75) : ${JSON.stringify(line)}`
    );
  }
});

test('champs principaux présents', () => {
  const vcard = buildVCard(person, {
    rev: FIXED_REV,
    photoBase64: PHOTO_BASE64,
  });
  const lines = logicalLines(vcard);
  const has = (prefix) => lines.some((line) => line.startsWith(prefix));

  assert.ok(has('N:BAHSOUN;Khalil;;;'), 'N LAST;FIRST');
  assert.ok(has('FN:Khalil BAHSOUN'), 'FN');
  assert.ok(has('ORG:IMODSEN'), 'ORG');
  assert.ok(
    has('TITLE:PDG IMODSEN'),
    'TITLE français'
  );
  assert.ok(has('TEL;TYPE=CELL,VOICE:+221 77 212 83 32'), 'TEL');
  assert.ok(
    has('EMAIL;TYPE=INTERNET,WORK:directiongenerale.imodsen@gmail.com'),
    'EMAIL'
  );
  assert.ok(has('URL:https://www.imodsen.com/'), 'URL site');
  assert.ok(
    has('URL;TYPE=MAP:https://maps.app.goo.gl/sSR3vgZnQzh7dkkU9'),
    'URL itinéraire'
  );
  assert.ok(
    has(
      'ADR;TYPE=WORK:;;Rue Léo Frobenius prolongée\\, Corniche Ouest;Dakar;;5027;Sénégal'
    ),
    'ADR structurée'
  );
  assert.ok(
    has('X-SOCIALPROFILE;TYPE=facebook:https://www.facebook.com/imodsen'),
    'Facebook'
  );
  assert.ok(
    has('X-SOCIALPROFILE;TYPE=instagram:https://www.instagram.com/imodsen_sn/'),
    'Instagram'
  );
  assert.ok(
    has(
      'X-SOCIALPROFILE;TYPE=linkedin:https://www.linkedin.com/company/complexe-m%C3%A9dical-imodsen'
    ),
    'LinkedIn'
  );
  assert.ok(has('NOTE:'), 'NOTE bilingue');
  assert.ok(
    has(
      'NOTE:CEO IMODSEN / PDG IMODSEN'
    ),
    'contenu NOTE bilingue'
  );
  assert.ok(has('PHOTO;ENCODING=b;TYPE=JPEG:'), 'PHOTO');
});

test('échappement RFC des noms et valeurs', () => {
  assert.equal(
    escapeValue('a;b,c\\d\ne'),
    'a\\;b\\,c\\\\d\\ne',
    'escapeValue direct'
  );

  const weirdPerson = {
    ...person,
    firstName: 'Kha, lil\\X\nY',
    lastName: 'BAKH;SOUN',
    company: 'IMO;DS,EN',
  };
  const vcard = buildVCard(weirdPerson, { rev: FIXED_REV });
  const lines = logicalLines(vcard);
  const nLine = lines.find((line) => line.startsWith('N:'));
  const orgLine = lines.find((line) => line.startsWith('ORG:'));

  assert.equal(
    nLine,
    'N:BAKH\\;SOUN;Kha\\, lil\\\\X\\nY;;;',
    'N échappe ; , \\ et le retour ligne'
  );
  assert.equal(orgLine, 'ORG:IMO\\;DS\\,EN', 'ORG échappe ; et ,');
});

test('forme imbriquée réelle de data/people/khalil-bakhsoun.json', () => {
  const vcard = buildVCard(actualPerson, { rev: FIXED_REV });
  const lines = logicalLines(vcard);

  assert.equal(vcard.includes('[object Object]'), false, 'aucun objet stringifié');
  assert.ok(lines.includes('ORG:IMODSEN'), 'ORG depuis company.name');
  assert.ok(
    lines.includes('TITLE:PDG IMODSEN'),
    'TITLE depuis title.fr'
  );
  assert.ok(
    lines.includes('TEL;TYPE=CELL,VOICE:+221 77 212 83 32'),
    'TEL depuis phone.display'
  );
  assert.ok(
    lines.includes(
      'ADR;TYPE=WORK:;;Rue Léo Frobenius prolongée\\, Corniche Ouest;Dakar;;5027;Sénégal'
    ),
    'ADR depuis address.full'
  );
  assert.ok(
    lines.includes('URL;TYPE=MAP:https://maps.app.goo.gl/sSR3vgZnQzh7dkkU9'),
    'URL maps depuis mapsUrl'
  );
  assert.ok(
    lines.some((line) => line.startsWith('NOTE:')),
    'NOTE depuis person.note { fr, en }'
  );

  const { note, ...withoutNote } = actualPerson;
  const withoutNoteLines = logicalLines(
    buildVCard(withoutNote, { rev: FIXED_REV })
  );
  assert.ok(
    withoutNoteLines.includes('NOTE:CEO IMODSEN / PDG IMODSEN'),
    'NOTE courte par défaut avec titleShort'
  );
});

test('téléphone accepté sous forme objet { e164, display }', () => {
  const { phoneDisplay, ...withoutFlatPhone } = person;
  const withPhoneObject = {
    ...withoutFlatPhone,
    phone: { e164: '+221772128332', display: '+221 77 212 83 32' },
  };
  const vcard = buildVCard(withPhoneObject, { rev: FIXED_REV });

  assert.ok(
    logicalLines(vcard).includes(
      'TEL;TYPE=CELL,VOICE:+221 77 212 83 32'
    )
  );
});

test('UID stable, indépendant de REV et de la photo', () => {
  const expectedUid = crypto
    .createHash('sha1')
    .update('khalil-bakhsoun@ceo-imodsen.netlify.app', 'utf8')
    .digest('hex');

  const first = buildVCard(person, {
    rev: '2026-01-01T00:00:00Z',
    photoBase64: PHOTO_BASE64,
  });
  const second = buildVCard(person, {
    rev: '2030-12-31T23:59:59Z',
    note: 'Autre note',
  });

  assert.equal(uidOf(first), expectedUid, 'UID = SHA-1 du slug');
  assert.equal(uidOf(second), expectedUid, 'UID stable entre deux builds');

  const overridden = buildVCard(person, {
    rev: FIXED_REV,
    uid: 'uid-de-test@imodsen',
  });
  assert.equal(uidOf(overridden), 'uid-de-test@imodsen');
});

test('PHOTO base64 présente, repliée puis dépliable à l’identique', () => {
  const vcard = buildVCard(person, {
    rev: FIXED_REV,
    photoBase64: PHOTO_BASE64,
  });
  const lines = physicalLines(vcard);
  const photoIndex = lines.findIndex((line) =>
    line.startsWith('PHOTO;ENCODING=b;TYPE=JPEG:')
  );

  assert.ok(photoIndex !== -1, 'ligne PHOTO présente');
  assert.ok(
    lines.length > photoIndex + 1,
    'PHOTO longue : plusieurs lignes physiques'
  );
  assert.ok(
    lines[photoIndex + 1].startsWith(' '),
    'continuation PHOTO préfixée par un espace'
  );

  const unfolded = logicalLines(vcard).find((line) =>
    line.startsWith('PHOTO;ENCODING=b;TYPE=JPEG:')
  );
  assert.ok(unfolded, 'PHOTO dépliée');
  assert.equal(
    unfolded.slice('PHOTO;ENCODING=b;TYPE=JPEG:'.length),
    PHOTO_BASE64,
    'base64 intact après dépliage'
  );
});

test('PHOTO accepte un data URI sans espace parasite', () => {
  const vcard = buildVCard(person, {
    rev: FIXED_REV,
    photoBase64: `data:image/jpeg;base64,${PHOTO_BASE64}`,
  });
  const photo = logicalLines(vcard).find((line) =>
    line.startsWith('PHOTO;ENCODING=b;TYPE=JPEG:')
  );

  assert.ok(photo);
  assert.equal(
    photo.slice('PHOTO;ENCODING=b;TYPE=JPEG:'.length),
    PHOTO_BASE64
  );
});

test('photo absente si non fournie', () => {
  const vcard = buildVCard(person, { rev: FIXED_REV });
  assert.equal(
    logicalLines(vcard).some((line) => line.startsWith('PHOTO')),
    false
  );
});

test('adresse en chaîne : découpage de secours rue/ville/CP/pays', () => {
  const withStringAddress = {
    ...person,
    address: 'Rue Léo Frobenius prolongée, Corniche Ouest, Dakar 5027, Sénégal',
  };
  const vcard = buildVCard(withStringAddress, {
    rev: FIXED_REV,
    note: null,
  });
  const adr = logicalLines(vcard).find((line) => line.startsWith('ADR;'));

  assert.equal(
    adr,
    'ADR;TYPE=WORK:;;Rue Léo Frobenius prolongée\\, Corniche Ouest;Dakar;;5027;Sénégal'
  );
});

test('foldLine respecte 75 octets et ne coupe aucun caractère UTF-8', () => {
  const longAscii = 'X'.repeat(300);
  const foldedAscii = foldLine(longAscii);

  assert.equal(
    foldedAscii.replace(/\r\n /g, ''),
    longAscii,
    'dépliage ASCII identique'
  );
  assert.ok(
    foldedAscii.split(CRLF).every((line) => Buffer.byteLength(line) <= 75),
    'lignes ASCII <= 75 octets'
  );

  const unicode = `NOTE:${'é'.repeat(100)}${'😀'.repeat(40)}`;
  const foldedUnicode = foldLine(unicode);

  assert.equal(
    foldedUnicode.replace(/\r\n /g, ''),
    unicode,
    'dépliage Unicode identique'
  );

  for (const line of foldedUnicode.split(CRLF)) {
    assert.ok(
      Buffer.byteLength(line, 'utf8') <= 75,
      `ligne Unicode trop longue : ${Buffer.byteLength(line, 'utf8')} octets`
    );
    assert.equal(
      Buffer.from(line, 'utf8').toString('utf8'),
      line,
      'aucun octet UTF-8 coupé'
    );
  }
});

test('REV explicite conservé et normalisé sans millisecondes', () => {
  const vcard = buildVCard(person, {
    rev: '2026-05-06T07:08:09.123Z',
  });
  const rev = logicalLines(vcard).find((line) => line.startsWith('REV:'));

  assert.equal(rev, 'REV:2026-05-06T07:08:09Z');
});

console.log(`\n${passed} test(s) réussi(s), ${failed} échec(s).`);

if (failed > 0) {
  process.exitCode = 1;
}
